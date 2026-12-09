import { Button } from "../components/ui/button";
import type { FileTarget } from "./files-state";
import type { FilesScope } from "./files-context";

export default function FilesPane({ onClose }: {
  scope: FilesScope; target: FileTarget; layout: "wide" | "medium" | "narrow"; onClose: () => void;
}) {
  return <section className="goal-files-workbench" aria-label="Files">
    <div className="ui-toolbar"><h2>Files</h2><Button variant="ghost" size="sm" onClick={onClose}>Back to chat</Button></div>
    <div className="ui-empty"><p>Select a file to read.</p></div>
  </section>;
}
