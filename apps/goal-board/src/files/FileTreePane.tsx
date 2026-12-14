import { useContext, useState } from "react";
import { TextAttachments } from "../text-attachments";
import { Folder, FolderTree, RefreshCw } from "lucide-react";
import { DockButton } from "../components/DockChrome";
import { pathDisplayName } from "../desktop-project-presentation";
import { FileTree, useFileTree } from "./FileTree";
import type { FilesScope } from "./files-context";
import "./files.css";

/** 文件树在可见期间刷新执行根与展开层，缓存布局不推断磁盘状态。 */
export default function FileTreePane({ scope, visible, selected, onChoose, picking }: {
  picking?: boolean;
  scope: FilesScope; visible: boolean; selected?: string; onChoose: (path: string, trigger: HTMLElement) => void;
}) {
  const controls = useContext(TextAttachments);
  const tree = useFileTree(scope, visible);
  const [menuPath, setMenuPath] = useState<string>();
  return <section className="docked-tree" aria-label="File tree">
    {!picking && <header className="dock-header"><h2><FolderTree aria-hidden="true" />File Tree</h2>
      <DockButton label="Refresh file tree" onClick={tree.refresh}><RefreshCw aria-hidden="true" /></DockButton>
    </header>}
    <div className="docked-tree-root" title={scope.root}><Folder size={15} aria-hidden="true" />
      <div><strong>Execution folder</strong><span>{scope.root === undefined ? "Unavailable" : pathDisplayName(scope.root)}</span></div>
    </div>
    <FileTree tree={tree} selected={selected}
      attachmentMenu={!picking && controls?.editable && !controls.loading ? {
        menuPath, setMenuPath, attach: controls.attachProjectFile,
      } : undefined} onChoose={(path, row) => {
      const trigger = row ?? document.activeElement;
      if (trigger instanceof HTMLElement) onChoose(path, trigger);
    }} />
  </section>;
}
