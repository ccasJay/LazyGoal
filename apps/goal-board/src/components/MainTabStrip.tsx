import { useId, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { Code2, File, FileDiff, FolderTree, History, ListChecks, ListTree, Network, Pin, X } from "lucide-react";
import { TabsList, TabsTrigger } from "./ui/tabs";
import { DockButton } from "./DockChrome";
import { mainTabTitle, type MainTab, type MainTabs } from "../main-work-area";
import { isDirtyFileDraft, type createFileEditorDrafts } from "../files/file-editor-drafts";

const temporaryTabDescription = "Temporary tab. Opening another file from the tree may replace it.";

function TabIcon({ tab }: { tab: MainTab }) {
  if (tab.kind === "architecture") return <Network aria-hidden="true" />;
  if (tab.kind === "trajectory") return <ListTree aria-hidden="true" />;
  if (tab.kind === "plan") return <ListChecks aria-hidden="true" />;
  if (tab.kind === "files") return <FolderTree aria-hidden="true" />;
  if (tab.kind === "document" && tab.target.kind === "changes") return <FileDiff aria-hidden="true" />;
  if (tab.kind === "document" && tab.target.kind === "function") return <Code2 aria-hidden="true" />;
  if (tab.kind === "document" && tab.target.kind === "record") return <History aria-hidden="true" />;
  return <File aria-hidden="true" />;
}

/** 主区使用 Radix 手动激活标签；方向键只移动焦点，Delete 关闭所在标签。 */
export function MainTabStrip({ state, editorDrafts, filesScopeKey, onClose, onPin }: {
  state: MainTabs;
  editorDrafts: ReturnType<typeof createFileEditorDrafts>;
  filesScopeKey: string | null;
  onClose: (id: MainTab["id"], restoreFocus: boolean) => void;
  onPin: (id: MainTab["id"]) => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const descriptionId = useId();
  const dirtyTabs = useSyncExternalStore(editorDrafts.subscribe, () => filesScopeKey === null ? "" : state.tabs
    .filter(tab => tab.kind === "document" && tab.target.kind === "current" && isDirtyFileDraft(editorDrafts.read(filesScopeKey, tab.target.path)))
    .map(tab => tab.id).join("\n"), () => "");
  const dirtyIds = new Set(dirtyTabs.split("\n"));
  useLayoutEffect(() => {
    const bar = list.current, active = bar?.querySelector("[data-active]");
    if (!bar || !active || !bar.clientWidth) return;
    const outer = bar.getBoundingClientRect(), item = active.getBoundingClientRect();
    if (item.left < outer.left) bar.scrollLeft -= outer.left - item.left;
    else if (item.right > outer.right) bar.scrollLeft += item.right - outer.right;
  }, [state.active, state.tabs.length]);
  if (state.tabs.length === 0) return <header className="dock-header main-tabbar"><h2>Main Work Area</h2></header>;

  return <TabsList className="main-tabbar" ref={list} aria-label="Main work area tabs">
    {state.tabs.map((tab, index) => {
      const { title, label, path } = mainTabTitle(tab);
      const preview = tab.kind === "document" && tab.preview;
      const dirtyDescription = dirtyIds.has(tab.id) ? `${descriptionId}-dirty-${index}` : undefined;
      const previewDescription = preview ? `${descriptionId}-temporary` : undefined;
      const description = [previewDescription, dirtyDescription].filter(Boolean).join(" ") || undefined;
      const tooltip = path && label !== title ? `${label} — ${path}` : path ?? title;
      return <div className="main-tab" key={tab.id} data-active={state.active === tab.id || undefined} data-preview={preview || undefined}>
        <TabsTrigger className="main-tab-trigger" data-main-tab={tab.id} value={tab.id} aria-label={label} aria-describedby={description}
          title={preview ? `${tooltip}\n${temporaryTabDescription} Choose Keep open to retain it.` : tooltip}
          onDoubleClick={() => { if (preview) onPin(tab.id); }}
          onKeyDown={event => {
            if (event.key === "Delete") {
              event.preventDefault(); onClose(tab.id, true);
            }
          }}>
          <TabIcon tab={tab} /><span>{title}</span>
          {dirtyDescription && <span className="main-tab-dirty" aria-hidden="true" />}
        </TabsTrigger>
        {previewDescription && <span id={previewDescription} className="sr-only">{temporaryTabDescription}</span>}
        {dirtyDescription && <span id={dirtyDescription} className="sr-only">Unsaved changes</span>}
        {preview && <DockButton label={`Keep open: ${label}`} aria-describedby={previewDescription}
          className="main-tab-action main-tab-keep" onClick={() => onPin(tab.id)}>
          <Pin aria-hidden="true" />Keep open
        </DockButton>}
        <DockButton label={`Close ${label}`} className="main-tab-action" onClick={() => onClose(tab.id, true)}>
          <X aria-hidden="true" />
        </DockButton>
      </div>;
    })}
  </TabsList>;
}
