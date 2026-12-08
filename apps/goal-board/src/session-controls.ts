/**
 * 会话输入控制的纯决策逻辑。
 *
 * @remarks
 * 这里只保存与 DOM 无关的语义：按键如何解释、一次提交冻结什么身份与载荷、受理结果
 * 如何区分明确拒绝与结果不明。真实受理、授权与执行仍由 Runtime 决定；本模块不发送
 * 请求，也不保存草稿正文。
 */

/** 一次按键在普通输入框中的语义。 */
export type ComposerKeyOutcome =
  | { readonly kind: "submit" }
  | { readonly kind: "newline" }
  | { readonly kind: "ignore" }
  | { readonly kind: "suppress" };

/**
 * 解释输入框的一次按键。
 *
 * @remarks
 * 默认仅无修饰的 Enter 提交。快捷键模式使用当前平台的 Command 或 Control；
 * 其余 Enter 保留输入行为。组合、229 和按住同一提交键时不提交。
 *
 * @param event - 按键事件的关键字段。
 * @returns 该按键的语义。
 * @example
 * ```ts
 * resolveComposerKey({ key: "Enter", shiftKey: false, isComposing: false }).kind; // "submit"
 * ```
 */
export function resolveComposerKey(event: {
  readonly key: string;
  readonly shiftKey: boolean;
  readonly isComposing: boolean;
  readonly keyCode?: number;
  readonly altKey?: boolean;
  readonly ctrlKey?: boolean;
  readonly metaKey?: boolean;
  readonly repeat?: boolean;
  readonly shortcut?: "Enter" | "Meta+Enter" | "Control+Enter";
}): ComposerKeyOutcome {
  if (event.key !== "Enter" || event.isComposing || event.keyCode === 229) return { kind: "ignore" };
  const shortcut = event.shortcut ?? "Enter";
  const matches = !event.shiftKey && !event.altKey
    && Boolean(event.metaKey) === (shortcut === "Meta+Enter")
    && Boolean(event.ctrlKey) === (shortcut === "Control+Enter");
  return matches ? { kind: event.repeat ? "suppress" : "submit" } : { kind: "newline" };
}
