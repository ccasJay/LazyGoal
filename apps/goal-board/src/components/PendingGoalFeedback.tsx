import { LoaderCircle } from "lucide-react";

/** 在创建收据确认前显示提交原文，不把它当成已保存的会话消息。 */
export function PendingGoalFeedback({ text }: { text: string }) {
  return <div className="draft-submit-preview">
    <p className="draft-submit-text">{text}</p>
    <span className="draft-submit-status" role="status">
      <LoaderCircle size={14} className="activity-spinner" aria-hidden="true" />Creating Goal…
    </span>
  </div>;
}
