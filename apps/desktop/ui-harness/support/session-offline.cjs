"use strict";
// The scripted fixture may delegate unknown provider requests to fetch. For an
// exploratory session never delegate externally; reserve only the fixture origin.
const scripted = globalThis.fetch;
globalThis.fetch = function isolatedFetch(input, init) {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (url.protocol !== "http:" || !["127.0.0.1","localhost","[::1]"].includes(url.hostname)) {
    return Promise.reject(new Error("Offline UI session: external network request blocked."));
  }
  return scripted(input, init);
};
