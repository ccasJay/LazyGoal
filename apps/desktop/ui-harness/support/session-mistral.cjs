"use strict";

const originalFetch = globalThis.fetch;
globalThis.fetch = function mistralSessionFetch(input, init = {}) {
  const url = new URL(input instanceof Request ? input.url : String(input));
  const local = url.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  const mistral = url.protocol === "https:" && url.hostname === "api.mistral.ai" && !url.port;
  if (!local && !mistral) return Promise.reject(new Error("UI session request is restricted to localhost and Mistral."));
  return originalFetch(input, { ...init, redirect: "error" });
};
