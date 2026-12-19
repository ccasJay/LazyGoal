import { browserControlIntentCommandBinding, type BrowserControlIntentCommand } from "../../../../packages/web-contracts/src/index";

/** 首次提交的命令；会话内重试必须复用同一身份及完整载荷。 */
export type DraftStartCommand = Extract<BrowserControlIntentCommand, { kind: "create_session" }>;
/** 手动草稿的启动模式；首次受理后冻结在原创建命令中。 */
export type DraftGoalMode = NonNullable<DraftStartCommand["goalMode"]>;
type Reference = Omit<DraftStartCommand, "intent" | "textAttachments">;
/** 本标签页可恢复的收据索引；只有仍挂载的页面持有任务正文。 */
export type DraftStartAttempt = Reference & { digest: string; command?: DraftStartCommand; retryable: boolean; reserved?: boolean; allowEdit?: boolean };

/** 按原消息正文及有序附件生成比对值；刷新后不会从摘要恢复或自动提交正文。 */
export async function draftTextDigest(text: string, attachments?: DraftStartCommand["textAttachments"]): Promise<string> {
  const source = attachments?.length ? "\0text-attachments:" + JSON.stringify([text, attachments]) : text;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(source));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

/** 按项目读取本标签页未确认的提交，恢复后必须先查询服务端。 */
export function readDraftStart(key: string): DraftStartAttempt | null {
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const { reference, digest } = JSON.parse(raw);
    if (typeof digest !== "string" || !/^[0-9a-f]{64}$/.test(digest)) return null;
    const read = browserControlIntentCommandBinding.read({ ...reference, intent: "" }, "strip");
    if (!read.ok || read.data.kind !== "create_session" || !read.data.modelId || read.data.intentId !== read.data.inputId) return null;
    const { intent: _empty, textAttachments: _private, ...validated } = read.data;
    return { ...validated, digest, retryable: false };
  } catch { return null; }
}

/** 存储不透明身份、模型／技能选择及正文摘要，不存任务、密钥、响应或执行内容。 */
export function rememberDraftStart(key: string, attempt: DraftStartAttempt | null): void {
  try {
    if (attempt === null) window.sessionStorage.removeItem(key);
    else {
      const { command: _memoryOnly, retryable: _mustRecheck, reserved: _mustRevalidate, allowEdit: _mustReject, digest, ...reference } = attempt;
      window.sessionStorage.setItem(key, JSON.stringify({ reference, digest }));
    }
  } catch { /* 存储受限时，本窗口的内存记录仍然有效。 */ }
}
