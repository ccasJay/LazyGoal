import type { ToolDefinition } from "../../tool-core/src/index";

/** Decide 阶段可见的工具发现结果。 */
export interface ToolDiscoveryResult {
    /** 本次查询命中的工具；按相关度排序，最多五项。 */
    readonly tools: readonly Pick<ToolDefinition, "id" | "description">[];
}

const stopWords = new Set(["a", "an", "and", "for", "from", "in", "of", "on", "the", "to", "with"]);

/** 统一按词比较，避免标点污染词项或把 list 匹配为 lists。 */
function discoveryWords(text: string): string[] {
    return text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{M}\p{N}_]+/gu) ?? [];
}

function contentsSearch(text: string): boolean {
    return /(?:^| )(?:search_code|grep|ripgrep|rg|(?:code|source|repository|repo) search|search (?:the )?(?:code|source|repository|repo|file contents?))(?: |$)/u.test(text)
        || /(?:搜索|查找|搜)(?:代码|源码|仓库|文件内容)|(?:代码|源码|仓库|文件内容)搜索/u.test(text);
}

function filenamesSearch(text: string): boolean {
    return /(?:^| )(?:find_files|file name search|(?:search|find) (?:files|filenames|file names?))(?: |$)/u.test(text)
        || /(?:搜索|查找|搜)文件名|文件名搜索/u.test(text);
}

function webSearch(text: string): boolean {
    return /(?:^| )(?:web(?:_search|_fetch)?|online|internet)(?: |$)/u.test(text)
        || /网页|网上|互联网|联网|网络搜索/u.test(text);
}

function allowsActionAlias(text: string): boolean {
    if (text === "" || contentsSearch(text) || filenamesSearch(text)) return false;
    const lookup = /(?:^| )(?:web_search|web_fetch|search|find|look up|lookup)(?: |$)|搜索|查找|查询|搜(?:网页|文档)/u.test(text);
    if (!lookup) return true;
    // “查找运行测试的工具”要发现执行能力；“查找如何运行测试”只查资料。
    return !webSearch(text) && /(?:^| )(?:tools?|capability|capabilities)(?: |$)|工具|能力/u.test(text);
}

const fileActions = new Set(["write_file", "edit_file", "apply_patch"]);

/** 只折叠操作与文件之间的量词、冠词和格式名；保留完整动宾短语作为别名匹配条件。 */
function fileActionQuery(text: string): string {
    return text
        .replace(/文件(?:名|夹|系统)/gu, " ")
        .replace(/\bfile (?:names?|folders?|systems?)\b/gu, " ")
        .replace(/(写入?|保存[为到]?|创建|新建|生成|编辑|修改|更新)\s*(?:一?[个份]\s*)?(?:新的?\s*)?(?:(?:[a-z][a-z0-9]{0,15}|文本)\s*)?文件/gu, "$1文件")
        .replace(/(应用|打)\s*(?:一个\s*)?补丁/gu, "$1补丁")
        .replace(/\b(write|save|create|generate|edit|modify|update) (?:(?:a|an|the) )?(?:new )?(?:[a-z][a-z0-9]{0,15} )?files?\b/gu, "$1 file")
        .replace(/\bapply (?:a|the) (patch|diff)\b/gu, "apply $1");
}

/**
 * 在当前 Run 获准的工具集合中执行稳定的名称、能力别名与描述搜索。
 *
 * @remarks
 * 先匹配完整 ID，再匹配能力别名；余下未解释的词在 ID 和描述中按词匹配。明确的
 * 本地源码或文件名搜索不回退网页搜索，搜索目标中的命令和文件操作短语不作为执行别名。
 * 并列保留授权 Profile 顺序，最多五项；发现别名不进入结果，不授予执行权限。
 *
 * @example
 * ```ts
 * const result = findTools("read file, search code", authorizedTools);
 * ```
 * @param query - Agent 搜索能力的请求。
 * @param tools - Profile、Goal 授权与 Registry 的交集。
 * @returns 命中的工具 ID 与描述，按稳定相关度排序。
 */
export function findTools(
    query: string,
    tools: readonly ToolDefinition[],
): ToolDiscoveryResult {
    const words = discoveryWords(query);
    if (words.length === 0) return { tools: [] };
    const normalizedQuery = words.join(" ");
    const mentions = (name: string, text: string): boolean => {
        const phrase = discoveryWords(name).join(" ");
        return phrase.length > 0 && ((" " + text + " ").includes(" " + phrase + " ")
            || (/\p{Script=Han}/u.test(phrase) && text.includes(phrase)));
    };

    // 即使 Profile 没有仓库搜索工具，也不能把同一个本地请求转成网页搜索。
    const sourceLookup = contentsSearch(normalizedQuery);
    const localLookup = sourceLookup || filenamesSearch(normalizedQuery);

    // 搜索目标中的动作不是执行请求。分句判断，保留并列的独立操作。
    const actionQueries: string[] = [];
    const lookupQueries: string[] = [];
    for (const part of query.normalize("NFKC").split(/[,;、。\n]/u)) {
        const text = discoveryWords(part).join(" ");
        if (allowsActionAlias(text)) actionQueries.push(text);
        else lookupQueries.push(text);
    }
    const fileQueries = actionQueries.map(fileActionQuery);
    const matches = tools.map((tool, index) => {
        const idMatched = mentions(tool.id, normalizedQuery);
        const queries = fileActions.has(tool.id) ? fileQueries
            : tool.id === "bash" ? actionQueries : [normalizedQuery];
        const aliases = (tool.discoveryAliases ?? []).filter(name => queries.some(text => mentions(name, text)));
        return { tool, index, idMatched, aliases };
    });
    const explained = new Set(matches.flatMap(({ tool, idMatched, aliases }) =>
        [...(idMatched ? [tool.id] : []), ...aliases].flatMap(discoveryWords)));
    // 表达式归一后再评分，不能把量词、格式名或另一分句的搜索目标当作操作证据。
    const actionWords = new Set(fileQueries.flatMap(discoveryWords));
    const remaining = [...new Set([...actionWords, ...lookupQueries.flatMap(discoveryWords)])]
        .filter(word => !explained.has(word) && !stopWords.has(word));
    const actionRemaining = remaining.filter(word => actionWords.has(word));

    return {
        tools: matches.flatMap(({ tool, index, idMatched, aliases }) => {
            if (tool.id === "web_search" && localLookup && !webSearch(normalizedQuery) && !idMatched && aliases.length === 0) return [];
            if (tool.id === "search_code" && !sourceLookup && !idMatched && aliases.length === 0) return [];
            const searchable = new Set(discoveryWords(tool.id.replaceAll("_", " ") + " " + tool.description));
            const terms = tool.id === "bash" || fileActions.has(tool.id) ? actionRemaining : remaining;
            const score = terms.reduce((sum, word) => sum + Number(searchable.has(word)), 0);
            const exact = idMatched ? 2 : aliases.length > 0 ? 1 : 0;
            return exact > 0 || score > 0 ? [{ tool, index, score, exact }] : [];
        })
            .sort((left, right) => right.exact - left.exact || right.score - left.score || left.index - right.index)
            .slice(0, 5)
            .map(({ tool }) => ({ id: tool.id, description: tool.description })),
    };
}
