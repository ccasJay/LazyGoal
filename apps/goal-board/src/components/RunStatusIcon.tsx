import React from "react";
import { Check, Circle, CircleAlert, Clock3, Square } from "lucide-react";

/**
 * 在会话顶栏和 Activity 的 Run 标题中，用同一图形表示 Run 状态。
 *
 * @remarks
 * 图标是相邻状态文字的装饰。顶栏可传入等待状态以表示需要用户处理的交互。
 */
export function RunStatusIcon({ status }: { readonly status: string }) {
  const props = { "aria-hidden": true, className: "run-status-icon" } as const;
  switch (status) {
    case "waiting": return <Clock3 {...props} />;
    case "completed": return <Check {...props} />;
    case "failed": return <CircleAlert {...props} />;
    case "cancelled": return <Square {...props} />;
    default: return <Circle {...props} className="run-status-icon run-status-dot" fill="currentColor" stroke="none" />;
  }
}
