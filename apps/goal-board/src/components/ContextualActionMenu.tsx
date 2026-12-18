import React, { useEffect, useRef, useState, type ReactElement, type RefObject } from "react";
import { Ellipsis } from "lucide-react";
import { cn } from "../ui-utils";
import { Button } from "./ui/button";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from "./ui/context-menu";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./ui/dropdown-menu";

export interface ContextualAction {
  readonly id: string;
  readonly label: string;
  readonly description?: string;
  readonly disabled?: boolean;
  readonly destructive?: boolean;
  /** 动作将焦点交给对话框、输入栏等其他控件。 */
  readonly movesFocus?: boolean;
  readonly onSelect: (opener: HTMLElement) => void;
}

interface Props {
  readonly label: string;
  readonly actions: readonly ContextualAction[];
  readonly disabled?: boolean;
  /** 集合控件可能把键盘焦点设在可见行的父节点上。 */
  readonly keyboardTarget?: RefObject<HTMLElement | null>;
  readonly onOpenChange?: (open: boolean) => void;
  readonly renderRow: (menuButton: ReactElement) => ReactElement;
}

/** 同一行的右键菜单与更多按钮共用动作定义，业务与授权由调用方持有。 */
export function ContextualActionMenu({ label, actions, disabled, keyboardTarget, onOpenChange, renderRow }: Props) {
  const [mode, setMode] = useState<"context" | "button" | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  // undefined 沿用 Radix 行为；null 保留由动作转移的焦点。
  const closeFocus = useRef<HTMLElement | null | undefined>(undefined);

  const showFromKeyboard = (event: Pick<KeyboardEvent, "key" | "shiftKey" | "target" | "defaultPrevented" | "preventDefault" | "stopPropagation">) => {
    if (disabled || event.defaultPrevented || (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10"))) return;
    event.preventDefault();
    event.stopPropagation();
    opener.current = event.target instanceof HTMLElement ? event.target : button.current;
    closeFocus.current = undefined;
    setMode("button");
    onOpenChange?.(true);
  };

  useEffect(() => {
    const element = keyboardTarget?.current;
    if (!element) return;
    // React Aria 树的方向键焦点在 treeitem，而不是树行内的按钮。
    const handleKey = (event: KeyboardEvent) => { if (event.target === element) showFromKeyboard(event); };
    element.addEventListener("keydown", handleKey);
    return () => element.removeEventListener("keydown", handleKey);
  });

  const menuChanged = (next: "context" | "button", open: boolean) => {
    if (open) closeFocus.current = undefined;
    setMode(current => open ? next : current === next ? null : current);
    if (open || mode === next) onOpenChange?.(open);
  };

  const onEscapeKeyDown = () => { closeFocus.current = opener.current ?? button.current; };
  const onCloseAutoFocus = (event: Event) => {
    const restore = closeFocus.current;
    closeFocus.current = undefined;
    opener.current = null;
    if (restore === undefined) return;
    event.preventDefault();
    if (restore?.isConnected && restore.getClientRects().length) restore.focus({ preventScroll: true });
  };

  const items = (Item: typeof ContextMenuItem | typeof DropdownMenuItem) => actions.map(action => (
    <Item key={action.id} disabled={disabled || action.disabled}
      aria-label={action.description ? action.label : undefined} aria-description={action.description}
      className={cn(action.description && "contextual-action-described", "relative flex cursor-default select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
        action.destructive && "text-destructive focus:text-destructive")}
      onSelect={() => {
        const target = opener.current ?? button.current;
        if (!target) return;
        closeFocus.current = action.movesFocus ? null : target;
        action.onSelect(target);
      }}>
      {action.label}{action.description && <span>{action.description}</span>}
    </Item>
  ));

  return <ContextMenu modal={false} open={mode === "context"} onOpenChange={open => menuChanged("context", open)}>
    <ContextMenuTrigger asChild data-contextual-target="" disabled={disabled}
      onKeyDown={showFromKeyboard}
      onContextMenu={event => {
        if (disabled) return;
        opener.current = keyboardTarget?.current
          ?? (event.target instanceof Element ? event.target.closest<HTMLElement>("button") : null)
          ?? button.current;
      }}>
      {renderRow(
        <DropdownMenu modal={false} open={mode === "button"} onOpenChange={open => {
          if (open) opener.current = button.current;
          menuChanged("button", open);
        }}>
          <DropdownMenuTrigger asChild>
            <Button ref={button} type="button" variant="ghost" size="sm" className="contextual-action-trigger"
              aria-label={label} disabled={disabled}>
              <Ellipsis aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" aria-label={label} onCloseAutoFocus={onCloseAutoFocus} onEscapeKeyDown={onEscapeKeyDown}>
            {items(DropdownMenuItem)}
          </DropdownMenuContent>
        </DropdownMenu>,
      )}
    </ContextMenuTrigger>
    <ContextMenuContent aria-label={label} onCloseAutoFocus={onCloseAutoFocus} onEscapeKeyDown={onEscapeKeyDown}>
      {items(ContextMenuItem)}
    </ContextMenuContent>
  </ContextMenu>;
}
