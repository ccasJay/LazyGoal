import { Folder, GitBranch } from "lucide-react";
import { pathDisplayName } from "../desktop-project-presentation";
import type { WorkspaceHeader } from "../workspace-header";

export function WorkspaceContext({ location }: { location: WorkspaceHeader }) {
  const { path, label, branch, branchLabel, note } = location;
  const branchText = branch ?? branchLabel;
  const folderName = path === undefined ? label : pathDisplayName(path);
  return (
    <div className="session-workspace" aria-label="Execution workspace">
      <span className="workspace-branch" title={branchText} aria-label={`Branch: ${branchText}`}>
        <GitBranch size={13} aria-hidden="true" />
        <span>{branchText}</span>
      </span>
      <span className="workspace-divider" aria-hidden="true">/</span>
      <span className="workspace-location" title={path === undefined ? label : note === undefined ? path : `${path} (${note})`}
        aria-label={path === undefined ? label : `${label}: ${path}${note === undefined ? "" : `. ${note}`}`}>
        <Folder size={13} aria-hidden="true" />
        <span>{folderName}{note === undefined ? "" : ` · ${note}`}</span>
      </span>
    </div>
  );
}
