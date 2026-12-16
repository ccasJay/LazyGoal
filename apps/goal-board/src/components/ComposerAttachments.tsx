import { lazy, Suspense, useRef, useState } from "react";
import { FileCode, FileText, FolderTree, Network, Plus, TextSelect, X } from "lucide-react";
import { type DraftAttachment, type useTextAttachments } from "../text-attachments";
import { ReadOnlySnippet } from "./ReadOnlySnippet";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "./ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./ui/dropdown-menu";

const FileTreePane = lazy(() => import("../files/FileTreePane"));
type Controls = ReturnType<typeof useTextAttachments>;

export function AttachmentButton({ controls }: { controls: Controls }) {
  const local = useRef<HTMLInputElement>(null);
  const [picker, setPicker] = useState(false);
  const { scope, loading, editable, items } = controls;
  return <>
    <input hidden type="file" multiple aria-label="Choose local text files" ref={local}
      onChange={event => {
        const files = Array.from(event.currentTarget.files ?? []);
        event.currentTarget.value = "";
        if (files.length) void controls.importFiles(files);
      }} />
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="sm" className="composer-skill-trigger" aria-label="Attach text"
          disabled={loading || !editable || items.length >= 4}>
          <Plus size={16} aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start">
        <DropdownMenuItem onSelect={() => local.current?.click()}><FileText aria-hidden="true" />Add local text file</DropdownMenuItem>
        {scope && <DropdownMenuItem onSelect={() => setPicker(true)}><FolderTree aria-hidden="true" />Reference project file</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
    {scope && <Dialog open={picker} onOpenChange={setPicker}>
      <DialogContent className="attachment-file-picker" aria-describedby={undefined}>
        <DialogTitle>Reference project file</DialogTitle>
        <Suspense fallback={<span role="status">Loading files…</span>}>
          <FileTreePane scope={scope} visible={picker} picking onChoose={path => {
            setPicker(false);
            controls.attachProjectFile(path);
          }} />
        </Suspense>
      </DialogContent>
    </Dialog>}
  </>;
}

function displayName({ input, label }: DraftAttachment) {
  if (input.kind === "architecture") return input.propose ? "Proposal only: " + (label ?? "Architecture") : label ?? "Architecture";
  if (input.kind === "architecture-implementation") return "Confirm implementation: " + (label ?? "Architecture");
  if (input.kind === "workspace-file") return input.path.split("/").pop();
  if (input.kind === "selection") return input.name + ":" + (input.startLine === input.endLine
    ? input.startLine : input.startLine + "–" + input.endLine);
  return input.name;
}

export function AttachmentChips({ controls, blocked, locked }: { controls: Controls; blocked?: string; locked: boolean }) {
  const { items, loading, error } = controls;
  return <>
    {items.length > 0 && <>
      <div className="attachment-list" aria-label="Message attachments" role="group">
        {items.map((item, index) => {
          const { input, preview } = item;
          const name = displayName(item);
          const architecture = input.kind === "architecture" || input.kind === "architecture-implementation";
          const path = architecture ? name : input.kind === "upload" ? input.name : input.path;
          const Icon = architecture ? Network : input.kind === "selection" ? TextSelect
            : input.kind === "workspace-file" ? FileCode : FileText;
          return <div key={index} className="attachment-chip">
            <Dialog>
              <DialogTrigger asChild>
                <Button type="button" variant="ghost" size="sm" aria-label={"Preview " + name}>
                  <Icon aria-hidden="true" /><span>{name}</span>
                </Button>
              </DialogTrigger>
              <DialogContent className="attachment-preview" aria-describedby={undefined}>
                <DialogTitle>{path}</DialogTitle>
                <ReadOnlySnippet text={preview} syntaxPath={path} label="Attachment contents"
                  lineRange={input.kind === "selection" ? { start: input.startLine, count: input.endLine - input.startLine + 1 } : undefined} />
              </DialogContent>
            </Dialog>
            <Button type="button" variant="ghost" size="sm" aria-label={"Remove " + name}
              disabled={loading || locked} onClick={() => controls.remove(item)}><X aria-hidden="true" /></Button>
          </div>;
        })}
      </div>
      <span className="attachment-status">{blocked ?? "Shared with the model on send."}</span>
    </>}
    {loading && <span className="attachment-status" role="status">Reading text…</span>}
    {error && <div className="attachment-error" role="alert">
      {error}<Button type="button" size="sm" variant="ghost" aria-label="Dismiss attachment error"
        onClick={controls.clearError}><X aria-hidden="true" /></Button>
    </div>}
  </>;
}
