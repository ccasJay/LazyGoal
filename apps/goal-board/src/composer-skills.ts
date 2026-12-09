import type { BrowserSkillCatalog, BrowserSkillSelection } from "../../../packages/web-contracts/src/index";

export type SkillListState =
  | { readonly status: "loading" }
  | { readonly status: "unavailable" }
  | { readonly status: "ready"; readonly catalog: BrowserSkillCatalog };

export type ComposerSkillControls = {
  readonly list: SkillListState;
  readonly retry: () => void;
  readonly selection: BrowserSkillSelection | null | undefined;
  readonly select: (selection: BrowserSkillSelection | null | undefined, removePrefixThrough?: number) => void;
};

/**
 * 美元前缀只在草稿开头有意义。引号、代码、转义、行内变量、`$ echo` 和 `${NAME}` 都不匹配。
 *
 * @remarks 提交只接受目录的精确名称；输入建议按名称前缀过滤，且光标必须位于名称末尾。
 */
export function skillPrefix(draft: string, caret?: number | null) {
  const match = /^ {0,3}\$([a-z0-9-]{0,64})(?=$|[ \t\r\n])/u.exec(draft);
  if (match === null || (caret !== undefined && caret !== match[0].length)
    || (match[1] === "" && match[0].length !== draft.length)) return null;
  return { query: match[1]!, end: match[0].length };
}

/** 从带技能前缀的消息中保留实际任务，不修改内部空白。 */
export function skillTaskText(draft: string, prefixEnd: number): string {
  return draft.slice(prefixEnd).replace(/^[ \t]*/u, "");
}

/** 目录确认唯一的完整名称后才将前缀写入控制命令；同名必须由用户确定来源。 */
export function inspectTypedSkill(draft: string, list: SkillListState) {
  const prefix = skillPrefix(draft);
  if (prefix === null || prefix.query === "") return { kind: "plain" } as const;
  if (list.status !== "ready") return { kind: "choose" } as const;
  const exact = list.catalog.skills.filter(skill => skill.name === prefix.query);
  if (exact.length === 0) return { kind: "plain" } as const;
  const [skill] = exact;
  if (exact.length > 1 || skill === undefined) return { kind: "choose" } as const;
  return { kind: "matched", selection: { id: skill.id, version: skill.version },
    content: skillTaskText(draft, prefix.end), prefixEnd: prefix.end } as const;
}

/** 只按真实名称过滤；保留来源不同的同名项。 */
export function matchingSkills(skills: BrowserSkillCatalog["skills"], query: string): BrowserSkillCatalog["skills"] {
  return skills.filter(skill => skill.name.startsWith(query));
}

/** 只读取目录和动作记录共同使用的安全标识，不从描述或正文猜测技能。 */
export function skillIdentity(id: string) {
  const match = /^(global|project):([a-z0-9]+(?:-[a-z0-9]+)*)$/u.exec(id);
  return match === null ? undefined : { name: match[2]!, location: match[1] === "global" ? "Global" : "Project" };
}
