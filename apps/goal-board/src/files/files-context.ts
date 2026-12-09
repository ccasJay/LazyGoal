import { createContext } from "react";
import type { FileTarget } from "./files-state";

export type FilesScope = { projectId: string; goalId: string; hostEpoch: string; root?: string };
export const FilesContext = createContext<{
  scope: FilesScope;
  open: (target: FileTarget, trigger: HTMLElement) => void;
} | null>(null);
