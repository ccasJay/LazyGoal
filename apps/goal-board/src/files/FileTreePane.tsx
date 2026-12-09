import { Folder, FolderTree } from "lucide-react";
import { pathDisplayName } from "../desktop-project-presentation";
import { FileTree, useFileTree } from "./FileTree";
import type { FilesScope } from "./files-context";
import "./files.css";

/** 独立文件树只在首次显示或展开目录时读取对应 Goal 的授权执行根。 */
export default function FileTreePane({ scope, visible, selected, onChoose }: {
  scope: FilesScope; visible: boolean; selected?: string; onChoose: (path: string, trigger: HTMLElement) => void;
}) {
  const tree = useFileTree(scope, visible);
  return <section className="docked-tree" aria-label="File tree">
    <header className="dock-header"><h2><FolderTree aria-hidden="true" />File Tree</h2></header>
    <div className="docked-tree-root" title={scope.root}><Folder size={15} aria-hidden="true" />
      <div><strong>Execution folder</strong><span>{scope.root === undefined ? "Unavailable" : pathDisplayName(scope.root)}</span></div>
    </div>
    <FileTree tree={tree} selected={selected} onChoose={(path, row) => {
      const trigger = row ?? document.activeElement;
      if (trigger instanceof HTMLElement) onChoose(path, trigger);
    }} />
  </section>;
}
