import { browserAssistantSnapshotBinding, type BrowserAssistantCommand } from "../../../../packages/web-contracts/src/index";
import { requestJson } from "../api";
import { projectApiPath } from "../api-connection";

/** Assistant 的每次读取和提交都带显式 Environment，不随异步导航重新解释。 */
export async function assistantRequest(environmentId: string, command?: BrowserAssistantCommand, signal?: AbortSignal) {
  return requestJson(projectApiPath(environmentId, "/assistant"), (value): value is import("../../../../packages/web-contracts/src/index").BrowserAssistantSnapshot => {
    const result = browserAssistantSnapshotBinding.read(value,"reject");
    return result.ok && result.data.environmentId === environmentId;
  }, signal, command === undefined ? {} : { method: "POST", headers: {"content-type":"application/json"}, body: JSON.stringify(command) });
}
