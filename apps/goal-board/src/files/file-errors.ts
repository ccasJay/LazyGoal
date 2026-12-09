import { BrowserApiError } from "../api";

const meanings: Record<string, string> = {
  invalid_file_request: "This file location is invalid.",
  file_access_denied: "Access to this entry is not allowed.",
  goal_root_unmounted: "The execution folder is no longer mounted for this project.",
  goal_root_unassigned: "This Goal has no recorded execution folder.",
  goal_root_missing: "The recorded execution folder is missing.",
  goal_not_found: "This Goal is no longer available.",
  file_not_found: "This entry no longer exists.",
  file_too_large: "This file exceeds the 256 KiB preview limit.",
  file_not_text: "This is not a UTF-8 text file.",
  file_not_regular: "Only regular text files can be previewed.",
  directory_cursor_stale: "This folder changed. Reload it from the first page.",
  function_unavailable: "This function has no verified source location.",
  function_source_changed: "The source changed. Refresh the architecture graph to locate this function.",
  file_read_unavailable: "Could not read the execution folder.",
};
export function fileError(error: unknown): string {
  return error instanceof BrowserApiError ? meanings[error.code] ?? "Could not read this entry." : "Could not read this entry.";
}
