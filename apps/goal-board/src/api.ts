import {isRecord} from "../../../packages/web-contracts/src/index";
import {apiUrl,readAccessToken} from "./api-connection";

export class BrowserApiError extends Error {
    constructor(readonly code:string,readonly status:number){super(code);}
}
export const browserApi = {
  get hasAccessToken(): boolean {
    return readAccessToken().length > 0;
  },

  chatGPTPlan(signal?: AbortSignal, method: "GET" | "PATCH" | "DELETE" = "GET") {
    return requestJson("/api/supervision/login", isChatGPTPlanState, signal, { method });
  },

  refreshChatGPTPlanModels() {
    return requestJson("/api/supervision/login/models", isChatGPTPlanState, undefined, { method: "POST" });
  },

  startChatGPTPlan() {
    return requestJson("/api/supervision/login", (value): value is { authorizationURL: string } =>
      isRecord(value) && typeof value.authorizationURL === "string", undefined, { method: "POST" });
  },

};
/** 脱敏的套餐登录状态、账户显示信息与可操作的失败原因。 */
export type ChatGPTPlanState = {
  readonly status: "idle" | "pending" | "connected" | "disconnected" | "failed" | "reconnect_required";
  readonly email?: string;
  readonly error?: string;
};

function isChatGPTPlanState(value: unknown): value is ChatGPTPlanState {
  return isRecord(value) && typeof value.status === "string"
    && ["idle", "pending", "connected", "disconnected", "failed", "reconnect_required"].includes(value.status)
    && (value.email === undefined || typeof value.email === "string")
    && (value.error === undefined || typeof value.error === "string");
}

export async function requestJson<T>(
  path: string,
  guard: (value: unknown) => value is T,
  signal?: AbortSignal,
  init: RequestInit = {},
): Promise<T> {
  const response = await fetch(apiUrl(path), {
    ...init,
    headers: authorizedHeaders(init.headers),
    ...(signal === undefined ? {} : { signal }),
  });
  if (!response.ok) throw await responseError(response);
  const value: unknown = await response.json();
  if (!guard(value)) throw new Error("invalid_api_response");
  return value;
}

function authorizedHeaders(input?: HeadersInit): Headers {
  const currentToken = readAccessToken();
  if (currentToken.length === 0) throw new Error("browser_session_token_missing");
  const headers = new Headers(input);
  headers.set("authorization", `Bearer ${currentToken}`);
  if (!headers.has("accept")) headers.set("accept", "application/json");
  return headers;
}

async function responseError(response: Response): Promise<BrowserApiError> {
  let value: unknown;
  try {
    value = await response.json();
  } catch {
    value = undefined;
  }
  const body = isRecord(value) ? value : {};
  return new BrowserApiError(typeof body.error==="string"?body.error:"request_failed",response.status);
}
