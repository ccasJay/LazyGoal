import { validRelativePath, protectedFilePath } from "../../sandbox/src/index";

/** 只读取用户正文，忽略围栏代码与引用中的示例。 */
export function* instructionLines(text: string): Generator<string> {
    let fence: string | undefined;
    for (const raw of text.split("\n")) {
        const line = raw.trim();
        const marker = /^(?:```|~~~)/u.exec(line)?.[0];
        if (marker) {
            fence = fence === marker ? undefined : fence ?? marker;
            continue;
        }
        if (fence || !line || line.startsWith(">")) continue;
        yield line;
    }
}

/**
 * 已识别的直接 Node 测试调用。路径由实际 Bash 输入提供，不能来自模型对结果的描述。
 *
 * @example
 * ```ts
 * const invocation = parseNodeTestInvocation("node --test packages/example/test/demo.test.ts");
 * ```
 */
export interface NodeTestInvocation {
    /** 明确传给测试运行器的相对文件；空数组表示整个工作区的默认发现命令。 */
    readonly paths: readonly string[];
}

const NODE_TEST_FILE = /\.(?:[cm]?[jt]s)$/iu;
const SAFE_TOKEN = /^[A-Za-z0-9_@./-]+$/u;
const NODE_TEST_START = /(?:^|[\s`'"])(node[ \t]+--test)(?=$|[\s`'"，。；：,;:!?])/iu;

function relativePath(token: string): string | undefined {
    const path = token.replace(/^\.\//u, "").replace(/\/$/u, "");
    return SAFE_TOKEN.test(path) && !path.startsWith("-") && validRelativePath(path, false) && !protectedFilePath(path)
        ? path : undefined;
}

/**
 * 只识别能直接核对测试目标的调用。此函数不执行命令，也不改变授权规则。
 *
 * @remarks
 * 支持简单路径和 spec/TAP 报告器。组合 shell、过滤、glob、重定向与环境变量不能作为
 * 全范围验证凭据；无法解析时由普通 Bash 处理，不改变其行为。
 */
export function parseNodeTestInvocation(command: string): NodeTestInvocation | undefined {
    if (command.length > 2_048 || /[\r\n]/u.test(command)) return undefined;
    const tokens = command.trim().split(/[ \t]+/u);
    if (tokens[0] !== "node" || tokens[1] !== "--test" || tokens.length > 34) return undefined;
    const paths = new Set<string>();
    let reporter = false;
    for (let token of tokens.slice(2)) {
        if (/^--test-reporter=(?:spec|tap)$/u.test(token) && !reporter) {
            reporter = true;
            continue;
        }
        if (/^(?:"[^"]+"|'[^']+')$/u.test(token)) token = token.slice(1, -1);
        const path = relativePath(token);
        if (path === undefined || !NODE_TEST_FILE.test(path)) return undefined;
        paths.add(path);
    }
    return { paths: [...paths] };
}

/**
 * 从实际 Node 测试运行器终报中读到的计数。缺少终报或计数不一致时不生成这组数。
 *
 * @example
 * ```ts
 * const counts = readNodeTestCounts(stdout);
 * ```
 */
export type NodeTestCounts = {
    readonly tests: number;
    readonly passed: number;
    readonly failed: number;
    readonly skipped: number;
    readonly cancelled: number;
    readonly todo: number;
};

/** 同时识别 Node 默认 spec 与 TAP 的终报；忽略普通 stdout 文本中看似通过的描述。 */
export function readNodeTestCounts(stdout: string): NodeTestCounts | undefined {
    const matches = [...stdout.matchAll(/^(?:ℹ|#) (tests|suites|pass|fail|skipped|cancelled|todo) (\d+)\r?$/gmu)];
    let start = matches.length - 1;
    while (start >= 0 && matches[start]?.[1] !== "tests") start--;
    if (start < 0) return undefined;
    const parsed = new Map(matches.slice(start).map(match => [match[1], Number(match[2])]));
    const tests = parsed.get("tests");
    const passed = parsed.get("pass");
    const failed = parsed.get("fail");
    const skipped = parsed.get("skipped");
    const cancelled = parsed.get("cancelled");
    const todo = parsed.get("todo");
    const numbers = [tests, passed, failed, skipped, cancelled, todo];
    if (tests === undefined || passed === undefined || failed === undefined || skipped === undefined
        || cancelled === undefined || todo === undefined || !numbers.every(Number.isSafeInteger)
        || passed + failed + skipped + cancelled + todo !== tests) return undefined;
    return { tests, passed, failed, skipped, cancelled, todo };
}

/**
 * 持久用户消息中的一项明确测试要求。验证状态不写回模型回复或任务计划。
 *
 * @example
 * ```ts
 * const requests = readGoalVerificationRequests("Run node --test src/example.test.ts.");
 * ```
 */
export type GoalVerificationRequest =
    | { readonly kind: "node_test"; readonly scopes: readonly string[] }
    | { readonly kind: "unspecified_tests" }
    | { readonly kind: "cancel_tests" };

function requestedPaths(text: string): readonly string[] {
    const found = new Set<string>();
    for (const match of text.matchAll(/(?:^|[^A-Za-z0-9_@./-])((?:\.\/)?[A-Za-z0-9_@-]+(?:\/[A-Za-z0-9_@.-]+)+)/gu)) {
        const path = relativePath(match[1]!.replace(/[.]+$/u, ""));
        if (path !== undefined) found.add(path);
    }
    return [...found];
}

/**
 * 从用户明确提出的执行请求识别测试要求。单纯询问、说明或示例不是执行请求。
 *
 * @remarks
 * 只为现阶段可核对的 Node 命令和明确范围生成可被验证的条目。其他清楚提出的测试请求
 * 仍显示待明确，不由模型或一个成功的任意命令补成通过。省略参数而指代两个模块时，
 * 只有同一条消息中恰好能找到两条候选范围才成立。
 */
export function readGoalVerificationRequests(text: string): readonly GoalVerificationRequest[] {
    if (text.length > 32_000) return [];
    const message = [...instructionLines(text)].join("\n");
    if (/^(?:how\b|what\b|why\b|explain\b|show (?:me )?how\b|如何|怎么|怎样|说明一下)/iu.test(message)) return [];
    const clauses = message.split(/(?:[。；！？\n]|;|[.!?](?=[ \t]|$))/u).map(part => part.trim()).filter(Boolean);
    const requests: GoalVerificationRequest[] = [];
    for (const clause of clauses) {
        if (/^no (?:tests?|checks?|verification)$/iu.test(clause)
            || /\b(?:without (?:running |executing )|never (?:run |execute ))(?:any )?(?:tests?|checks?|verification)\b|(?:不要|禁止|无需|别)(?:运行|跑|执行)?(?:测试|验证)/iu.test(clause)
            || /^(?:(?:please\s+)?(?:skip|do not run|don't run)\s+(?:the\s+)?tests?|不(?:用|必|要)(?:再)?(?:执行|运行|跑)(?:任何)?测试|跳过(?:所有)?测试)(?:了)?(?:$|\b|[，,])/iu.test(clause)) {
            requests.push({ kind: "cancel_tests" });
            continue;
        }
        if (/\b(?:how (?:to|do|should)|example|tutorial)\b|怎么|怎样|如何|示例|例如|不要|不用|do not|don't/iu.test(clause)) continue;
        const command = NODE_TEST_START.exec(clause);
        const requestsExecution = /(?:^|[,;]\s*|\b(?:please|then|and|must|could you|would you|can you|need you to)\s+)(?:(?:please|then|also|finally|now)\s+)*(?:run|rerun|execute|use)\b/iu.test(clause)
            || /(?:^|[，,：:]\s*|并且?|然后)(?:请|先|再|最后|接着|然后)*(?:用|运行|执行|跑|补跑|验证|补验)/u.test(clause);
        const explicitCheck = /^(?:check|verification|tests? to run|验收|检查|验证命令|测试命令)\s*[:：]/iu.test(clause);
        if (command !== null && (requestsExecution || explicitCheck)) {
            const after = clause.slice(command.index + command[0].length);
            const exact = parseNodeTestInvocation(`node --test ${after.replace(/^[\s`'"]+|[\s`'"]+$/gu, "")}`);
            const scopes = exact?.paths.length ? exact.paths : requestedPaths(clause);
            if (scopes.length > 0 && scopes.length <= 16) {
                requests.push({ kind: "node_test", scopes });
                continue;
            }
            if (/两个模块|这两[个项]|both (?:modules|packages|targets)|two (?:modules|packages|targets)/iu.test(clause)) {
                const candidates = requestedPaths(message);
                requests.push(candidates.length === 2
                    ? { kind: "node_test", scopes: candidates } : { kind: "unspecified_tests" });
                continue;
            }
            requests.push(/\b(?:module|package|target)s?\b|模块|目标|这[个些]|上述/iu.test(clause)
                ? { kind: "unspecified_tests" } : { kind: "node_test", scopes: ["."] });
        } else if (requestsExecution && /\btests?\b|测试/u.test(clause)) {
            requests.push({ kind: "unspecified_tests" });
        }
    }
    return requests;
}
