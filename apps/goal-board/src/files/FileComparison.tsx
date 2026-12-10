import React, { lazy, Suspense, type Ref } from "react";

const ReadOnlyFileDiff = lazy(() => import("./ReadOnlyFileDiff"));

/** 比较当前草稿和已读取的磁盘版本；关闭后回到原草稿，不合并、不写盘。 */
export function FileComparison({ id, regionRef, disk, draft, path, onClose }: {
  id: string; regionRef: Ref<HTMLElement>; disk: string; draft: string; path: string; onClose: () => void;
}) {
  return <section ref={regionRef} id={id} className="files-draft-comparison" aria-label="File comparison"
    tabIndex={-1} onKeyDown={event => {
      if (event.key !== "Escape" || event.nativeEvent.isComposing || !(event.target instanceof Element)
        || !event.currentTarget.contains(event.target)) return;
      // 先关编辑器的搜索面板；导航按钮上的工具提示不拦截离开比较区。
      if (event.defaultPrevented && event.target.closest(".cm-editor")) return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }}>
    <Suspense fallback={<p role="status">Opening comparison…</p>}>
      <ReadOnlyFileDiff disk={disk} draft={draft} path={path} />
    </Suspense>
  </section>;
}
