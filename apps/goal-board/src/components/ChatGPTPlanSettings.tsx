import { invoke } from "@tauri-apps/api/core";
import React, { useEffect, useRef, useState } from "react";
import { BrowserApiError, browserApi, type ChatGPTPlanState } from "../api";
import { Button } from "./ui/button";

function errorText(code: string | undefined): string | undefined {
  switch (code) {
    case undefined: return undefined;
    case "chatgpt_sign_in_expired": return "Sign-in timed out. Try again.";
    case "chatgpt_unsupported_region": return "OpenAI blocked this connection because the current network region is unsupported.";
    case "chatgpt_reconnect_required": return "Your ChatGPT authorization expired. Reconnect to continue.";
    case "chatgpt_authorization_denied": return "ChatGPT authorization was declined.";
    case "chatgpt_plan_authorization_required": return "Allow ChatGPT plan usage when signing in.";
    case "chatgpt_account_mismatch": return "Sign in with the account originally connected.";
    case "chatgpt_no_models": return "This account did not return any available models.";
    case "chatgpt_revocation_unconfirmed": return "Disconnected locally. To end remote access, disconnect LazyGoal in ChatGPT Settings.";
    default: return "Could not connect to ChatGPT. Try again.";
  }
}

export function ChatGPTPlanSettings({ onChange,supervision=false }: { readonly supervision?:boolean; readonly onChange: (connected: boolean) => void }) {
  const [state, setState] = useState<ChatGPTPlanState>();
  const [busy, setBusy] = useState(false);
  const [modelsRefreshed, setModelsRefreshed] = useState(false);
  const [actionError, setActionError] = useState<string>();
  const polling = state?.status === "pending";
  const reportedConnection = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = async (wasPending: boolean) => {
      try {
        const next = await browserApi.chatGPTPlan(controller.signal,"GET",supervision);
        if (controller.signal.aborted) return;
        setState(next);
        if (next.status === "pending") timer = setTimeout(() => { void read(true); }, 750);
        else if (next.status === "connected" && (wasPending || !reportedConnection.current)) {
          reportedConnection.current = true;
          onChange(true);
        }
      } catch {
        if (!controller.signal.aborted) setActionError("Could not read the ChatGPT connection.");
      }
    };
    void read(polling);
    return () => {
      controller.abort();
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [polling, onChange,supervision]);

  const signIn = async () => {
    setBusy(true);
    setActionError(undefined);
    setModelsRefreshed(false);
    try {
      const { authorizationURL } = await browserApi.startChatGPTPlan(supervision);
      try {
        await invoke("open_chatgpt_authorization", { url: authorizationURL });
      } catch {
        await browserApi.chatGPTPlan(undefined, "PATCH",supervision);
        throw new Error("Browser unavailable");
      }
      setState({ status: "pending" });
    } catch {
      setActionError("Could not start ChatGPT sign-in.");
    } finally { setBusy(false); }
  };

  const refreshModels = async () => {
    setBusy(true);
    setActionError(undefined);
    setModelsRefreshed(false);
    try {
      const next = await browserApi.refreshChatGPTPlanModels(supervision);
      setState(next);
      setModelsRefreshed(true);
      onChange(true);
    } catch (error) {
      if (error instanceof BrowserApiError && error.code === "chatgpt_reconnect_required") {
        setState(previous => ({ ...previous, status: "reconnect_required" }));
      }
      setActionError("Could not refresh ChatGPT models. Your last model list is still available.");
    } finally { setBusy(false); }
  };

  const finish = async (method: "PATCH" | "DELETE") => {
    setBusy(true);
    setActionError(undefined);
    setModelsRefreshed(false);
    try {
      const next = await browserApi.chatGPTPlan(undefined, method,supervision);
      setState(next);
      if (method === "DELETE") {
        reportedConnection.current = false;
        onChange(false);
      }
    } catch {
      setActionError("Could not update the ChatGPT connection. Try again.");
    } finally { setBusy(false); }
  };

  const connected = state?.status === "connected";
  const pending = state?.status === "pending";
  const problem = actionError ?? errorText(state?.error);
  const status = connected ? "Connected" : pending ? "Complete sign-in in your browser."
    : state?.status === "reconnect_required" ? "Reconnect required"
    : state?.status === "disconnected" ? "Disconnected" : "";
  return <li className="settings-provider-entry" data-testid="settings-chatgpt-plan">
    <div className="settings-provider-entry-main">
      <div className="settings-provider-heading"><strong>OpenAI</strong></div>
      <div className="settings-provider-api">
        <p className="settings-provider-subhead">ChatGPT plan</p>
        {state?.email !== undefined && <p className="settings-row-desc">{state.email}</p>}
        <div className="settings-row-desc" role="status">{connected && modelsRefreshed ? "Model list refreshed." : status}</div>
        {connected && <a className="settings-provider-link" href="https://chatgpt.com/settings/usage"
          target="_blank" rel="noopener noreferrer">View ChatGPT usage</a>}
        {problem !== undefined && <p className="settings-row-desc" role="alert">{problem}</p>}
      </div>
    </div>
    <div className="settings-row-control">
      {pending
        ? <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void finish("PATCH")}>Cancel sign-in</Button>
        : connected || state?.status === "reconnect_required"
          ? <>
            {connected && <Button type="button" variant="outline" size="sm" disabled={busy}
              onClick={() => void refreshModels()}>Refresh models</Button>}
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void signIn()}>Reconnect</Button>
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void finish("DELETE")}>Disconnect</Button>
          </>
          : <Button type="button" variant="outline" size="sm" disabled={busy}
            onClick={() => void signIn()}>Set up ChatGPT</Button>}
    </div>
  </li>;
}
