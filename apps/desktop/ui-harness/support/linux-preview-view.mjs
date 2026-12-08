/** Read the real WebView via standard WebDriver; keep references inside the page. */
export function readLinuxPreviewView() {
  const heading = document.querySelector("h1");
  const message = document.querySelector(".bootstrap-screen p")?.textContent ?? "";
  const view = {
    documentState: document.readyState,
    rootChildren: document.getElementById("root")?.childElementCount,
    startup: /^(Connecting to|Reconnecting to|Cannot connect to|The LazyGoal backend stopped)/.exec(message)?.[0],
  };
  if (!heading) return { ...view, visible: false };
  const style = getComputedStyle(heading);
  return {
    ...view,
    visible: heading.getClientRects().length > 0 && style.visibility === "visible" && style.opacity !== "0",
    heading: heading.innerText,
    text: document.body.innerText,
  };
}
