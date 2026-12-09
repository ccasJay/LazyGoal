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
  file_not_writable: "This file is read-only. It will not be replaced.",
  file_metadata_unsupported: "This file has additional permissions or metadata that would not be preserved. Your draft was kept.",
  file_mixed_line_endings: "This file uses mixed line endings. It is available to read, but not to edit.",
  file_version_changed: "The disk file changed. Your draft was kept. Compare the versions before reloading.",
  file_save_unconfirmed: "Could not confirm what was saved. Your draft and any recovery copy were kept. Check the disk version.",
  file_save_unavailable: "Could not save this file. Your draft was kept.",
  file_previous_unavailable: "There is no previous version for this file.",
  file_recovery_unavailable: "Could not read the recovery copy. This file was not changed by that check.",
};
export function fileError(error: unknown): string {
  return error instanceof BrowserApiError ? meanings[error.code] ?? "Could not read this entry." : "Could not read this entry.";
}
