const contentSelector = "[data-selection-content], .ui-readonly";

function selectionContent(node: Node | null): Element | null {
  const element = node?.nodeType === 1 ? node as Element : node?.parentElement;
  return element?.closest(contentSelector) ?? null;
}

/**
 * 将桌面全选限制在当前可复制内容，但不接管输入框或编辑器的选区。
 *
 * @remarks 在 keydown 冒泡期运行，保留已由子控件处理的快捷键。没有明确内容时只禁止浏览器整页全选；
 * 焦点在页面根时，仅两个端点均在同一内容里的现有选区可以提供作用域。
 */
export function handleDesktopSelectAll(document: Document, event: KeyboardEvent): void {
  if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey
    || event.metaKey === event.ctrlKey || event.key.toLowerCase() !== "a") return;

  const focused = document.activeElement;
  if (focused?.closest("input, textarea, [data-selection-native]")
    || (focused as HTMLElement | null)?.isContentEditable) return;

  event.preventDefault();
  const selection = document.getSelection();
  if (selection === null) return;
  const focusedContent = selectionContent(focused);
  if (focusedContent !== null) {
    selection.selectAllChildren(focusedContent);
  } else if (focused === document.body || focused === document.documentElement) {
    const anchorContent = selectionContent(selection.anchorNode);
    if (anchorContent !== null && anchorContent === selectionContent(selection.focusNode)) {
      selection.selectAllChildren(anchorContent);
    }
  }
}
