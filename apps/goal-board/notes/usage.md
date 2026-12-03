# Goal board

The React workspace runs inside the LazyGoal Desktop WebView and reads real Goal summaries and saved sessions through the desktop sidecar's project-level HTTP/SSE surface. With no restorable session it opens the Architecture view of the current workspace; the workspace mark, breadcrumb and close-session control return there. It supports creating a Goal from an initial intent, searching active and archived Goals, viewing committed messages and steps, following temporary activity, answering the current structured request, stopping a Worker, and explicitly recovering a confirmed Worker exit. Archive and unarchive live in the Goal information panel. Existing Goals do not accept ordinary follow-up messages. The page does not keep sample Goals; only workspace layout and the selected Goal are stored in a workspace-scoped cookie.

## Build and run

The page is built into the desktop bundle and loaded by the Tauri WebView:

```sh
npm run build:web
npm run desktop
```

`npm run desktop` rebuilds the page and starts the desktop development app, which launches the sidecar and injects the backend connection. The desktop build also supports `npm run build:web` followed by the packaged app; there is no standalone browser entry.

## Approval revision and re-execution

When a tool call waits for approval, the approval region shows the complete tool input. Use **Edit parameters** to change the same tool's input as JSON, then **Preview changes** to run a read-only review: the region shows the original parameters, the final parameters and the recomputed scope. Editing again or changing the authorization scope invalidates the previous review, and the approval button only confirms the parameters currently under review. Cancelling the editor leaves the original request untouched.

A tool result with an unknown effect is shown as a separate recovery notice: it offers **Retry action** and **Do not run again**, and never offers parameter editing or ongoing authorization. If a Worker exits while a Run is active, recovery also requires an explicit confirmation that the last action may have had unknown external effects before the saved checkpoint can resume.
