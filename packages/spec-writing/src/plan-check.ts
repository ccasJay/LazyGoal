const REQUIRED_FIELDS = ["feature", "status", "risk", "created_at", "delivered_at", "supersedes", "superseded_by"];
const SECTIONS = ["目标与范围", "结构图", "用户故事", "验收标准", "决策", "风险与否定性保证", "任务", "执行记录"];
const ACCEPTANCE_HEADER = ["ID", "故事", "类型", "当", "系统应", "验证"];
const DIAGRAM_TYPES = new Set(["flowchart", "graph", "sequenceDiagram", "stateDiagram-v2", "stateDiagram", "classDiagram", "erDiagram"]);
const BUDGETS = [
    ["目标与范围", 2, "SPEC-501"],
    ["结构图", 24, "SPEC-507"],
    ["验收标准", 12, "SPEC-502"],
    ["决策", 5, "SPEC-503"],
    ["风险与否定性保证", 3, "SPEC-504"],
    ["任务", 12, "SPEC-505"],
    ["执行记录", 5, "SPEC-506"],
] as const;

type ReportIssue = (code: string, message: string) => void;

export function checkPlanShape(feature: string, content: string): readonly { code: string; message: string }[] {
    const issues: { code: string; message: string }[] = [];
    let reportedLength = 0;
    const report: ReportIssue = (code, message) => {
        if (issues.length >= 20 || reportedLength >= 4_000) return;
        const bounded = message.length <= 300 ? message : message.slice(0, 300) + "…";
        issues.push({ code, message: bounded });
        reportedLength += code.length + bounded.length;
    };

    const lines = content.split(/\r\n|[\n\r\x0b\x0c\x1c-\x1e\x85\u2028\u2029]/u);
    const frontmatterEnd = lines.findIndex((line, index) => index > 0 && line.trim() === "---");
    if (lines[0]?.trim() !== "---" || frontmatterEnd < 0) {
        report("SPEC_FRONTMATTER_INVALID", "The draft must start with a closed YAML frontmatter block.");
        return issues;
    }
    const fields = parseFields(lines.slice(1, frontmatterEnd));
    const status = fields.get("status");
    const risk = fields.get("risk");
    if (status !== "proposed") report("SPEC_STATUS_INVALID", 'Frontmatter status must be "proposed".');
    if (risk !== "low" && risk !== "medium" && risk !== "high") {
        report("SPEC_RISK_INVALID", "Frontmatter risk must be low, medium, or high.");
    }
    if (issues.length > 0) return issues;
    if (!fields.has("feature")) {
        report("SPEC_FRONTMATTER_INVALID", "The draft must declare its feature in the frontmatter.");
        return issues;
    }
    for (const field of REQUIRED_FIELDS) {
        if (!fields.has(field)) report("SPEC-102", `Frontmatter is missing ${field}.`);
    }
    if (fields.get("feature") !== feature) {
        report("SPEC-107", `Frontmatter feature must match the submitted feature "${feature}".`);
    }

    const sections = readSections(lines.slice(frontmatterEnd + 1));
    for (const name of SECTIONS) {
        if (!sections.has(name)) report("SPEC-105", `Missing section ## ${name}.`);
    }
    const actual = [...sections.keys()].filter(name => SECTIONS.includes(name));
    const expected = SECTIONS.filter(name => sections.has(name));
    if (actual.some((name, index) => name !== expected[index])) {
        report("SPEC-106", `Use this section order: ${expected.join(" > ")}.`);
    }

    const diagram = sections.get("结构图");
    if (diagram !== undefined) checkDiagram(diagram, report);
    const acceptance = sections.get("验收标准");
    const { header, rows } = readTable(acceptance ?? []);
    if (acceptance !== undefined) checkAcceptance(sections.get("用户故事") ?? [], header, rows, report);
    const tasks = sections.has("任务") ? checkTasks(sections.get("任务")!, rows, report) : [];
    for (const [section, limit, code] of BUDGETS) {
        const body = sections.get(section);
        if (body === undefined) continue;
        const lines = body.map(line => line.trim()).filter(Boolean);
        const count = section === "目标与范围" ? lines.filter(line => !line.startsWith("|")).length
            : section === "结构图" ? lines.length
            : section === "任务" ? tasks.length
            : section === "执行记录" ? lines.filter(line => line.startsWith("-")).length
            : readTable(body).rows.length;
        if (count > limit) report(code, `Section ${section} has ${count} items. The limit is ${limit}.`);
    }
    return issues;
}

function parseFields(lines: readonly string[]): ReadonlyMap<string, string> {
    const fields = new Map<string, string>();
    for (const line of lines) {
        const colon = line.indexOf(":");
        if (colon < 0) continue;
        const key = line.slice(0, colon).trim();
        const value = line.slice(colon + 1).trim();
        if (key.length > 0 && !key.startsWith("#")) {
            fields.set(key, value.replace(/^(['"])(.*)\1$/u, "$2"));
        }
    }
    return fields;
}

function readSections(lines: readonly string[]): ReadonlyMap<string, readonly string[]> {
    const sections = new Map<string, string[]>();
    let section: string[] | undefined;
    for (const line of lines) {
        const heading = /^##\s+(.+?)\s*$/u.exec(line)?.[1];
        if (heading === undefined) {
            section?.push(line);
            continue;
        }
        section = [];
        sections.set(heading, section);
    }
    return sections;
}

function checkDiagram(lines: readonly string[], report: ReportIssue): void {
    let open: { info: string; firstLine?: string } | undefined;
    const blocks: NonNullable<typeof open>[] = [];
    for (const raw of lines) {
        const line = raw.trim();
        if (open === undefined) {
            if (line.startsWith("```")) open = { info: line.slice(3).trim() };
        } else if (line === "```") {
            blocks.push(open);
            open = undefined;
        } else if (open.firstLine === undefined && line.length > 0 && !line.startsWith("%%")) {
            open.firstLine = line;
        }
    }
    const block = blocks[0];
    const diagramType = /^[A-Za-z][A-Za-z0-9-]*/u.exec(block?.firstLine ?? "")?.[0];
    if (open !== undefined || blocks.length !== 1 || block?.info.split(/\s+/u)[0]?.toLowerCase() !== "mermaid"
        || diagramType === undefined || !DIAGRAM_TYPES.has(diagramType)) {
        report("SPEC-108", "Include exactly one closed Mermaid fence with a supported diagram type.");
    }
}

function readTable(lines: readonly string[]): { header: string[]; rows: string[][] } {
    let header: string[] | undefined;
    const rows: string[][] = [];
    for (const raw of lines) {
        const line = raw.trim();
        if (!line.startsWith("|")) {
            if (rows.length > 0) break;
            continue;
        }
        const cells = line.replace(/^\|+|\|+$/gu, "").split("|").map(cell => cell.trim());
        if (header === undefined) header = cells;
        else if (!/^[|:\- ]+$/u.test(line)) rows.push(cells);
    }
    return { header: header ?? [], rows };
}

function checkAcceptance(
    storyLines: readonly string[],
    header: readonly string[],
    rows: readonly string[][],
    report: ReportIssue,
): void {
    if (header.length !== ACCEPTANCE_HEADER.length || ACCEPTANCE_HEADER.some((name, index) => name !== header[index])) {
        report("SPEC-201", `The acceptance table must use | ${ACCEPTANCE_HEADER.join(" | ")} |.`);
    }
    const stories = new Set<string>();
    const duplicates = new Set<string>();
    for (const line of storyLines) {
        for (const match of line.matchAll(/\*\*(S\d+)\*\*/gu)) {
            const id = match[1]!;
            if (stories.has(id)) duplicates.add(id);
            stories.add(id);
        }
    }
    for (const id of [...duplicates].sort()) report("SPEC-202", `Story ${id} appears more than once.`);

    const seen = new Set<string>();
    const references = new Set<string>();
    for (const row of rows) {
        if (row.length !== 6) {
            report("SPEC-201", `An acceptance row has ${row.length} columns. It must have 6.`);
            continue;
        }
        const [id, story, , , , verification] = row as [string, string, string, string, string, string];
        if (seen.has(id)) report("SPEC-202", `Acceptance ID ${id} appears more than once.`);
        seen.add(id);
        for (const reference of story.match(/S\d+/gu) ?? []) references.add(reference);
        if (verification === "" || verification === "-" || verification === "—") {
            report("SPEC-206", `Add verification for ${id}.`);
        }
    }
    for (const id of [...stories].sort()) {
        if (!references.has(id)) report("SPEC-205", `Story ${id} is missing an acceptance row.`);
    }
    for (const id of [...references].sort()) {
        if (!stories.has(id)) report("SPEC-207", `Acceptance criteria reference undefined story ${id}.`);
    }
}

function checkTasks(lines: readonly string[], rows: readonly string[][], report: ReportIssue): readonly number[] {
    const criteria = new Set(rows.flatMap(row => row[0] === undefined ? [] : [row[0]]));
    const covered = new Set<string>();
    const tasks: { number: number; references: readonly string[] }[] = [];
    for (const line of lines) {
        const match = /^- \[[ xX]\] \/\/TODO (\d+)\.\s*(.*)$/u.exec(line);
        if (match !== null) tasks.push({ number: Number(match[1]), references: match[2]?.match(/R\d+(?:\.\d+)*/gu) ?? [] });
        else if (line.trim().startsWith("- [")) report("SPEC-301", `Use the numbered task format: ${line.trim()}`);
    }
    const numbers = tasks.map(task => task.number);
    if (numbers.some((number, index) => number !== index + 1)) report("SPEC-302", "Number tasks consecutively starting at 1.");
    for (const task of tasks) {
        for (const id of task.references) {
            covered.add(id);
            if (!criteria.has(id)) report("SPEC-203", `Task ${task.number} references undefined acceptance ID ${id}.`);
        }
    }
    for (const id of [...criteria].sort()) {
        if (!covered.has(id)) report("SPEC-204", `Add a task covering ${id}.`);
    }
    return numbers;
}
