import { isFillArgs, isWindowDimension } from "./commands.mjs";

function replaceTextareaValue(element, text) {
  if (!(element instanceof HTMLTextAreaElement)) return "other-control";

  function editable() {
    if (!element.isConnected || element.matches(':disabled, [aria-readonly="true"]') || element.readOnly
        || element.closest('[inert], [aria-disabled="true"], [aria-hidden="true"]')) return false;
    const { width, height } = element.getBoundingClientRect();
    if (!(width > 0 && height > 0) || getComputedStyle(element).visibility !== "visible") return false;
    for (let node = element; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.opacity === "0" || style.contentVisibility === "hidden") return false;
    }
    return true;
  }

  if (!editable()) return "not-editable";
  const value = text.replace(/\r\n?/g, "\n");
  if (element.maxLength >= 0 && value.length > element.maxLength) return "too-long";
  const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
  element.focus();
  if (!editable() || !element.matches(":focus")) return "not-editable";

  // The prototype setter changes the actual value without updating React's per-element tracker.
  setValue.call(element, value);
  element.setSelectionRange(value.length, value.length);
  element.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true, inputType: "insertReplacementText" }));
  return element.value === value ? "filled" : "not-taken";
}

export async function dispatchSessionAction(call, { name, args }) {
  if (name === "resize") {
    const { width, height } = args;
    if (!isWindowDimension(width) || !isWindowDimension(height)) throw Error("Invalid window dimensions.");
    // Forward only validated dimensions to WDIO's native window command.
    await call("exec", { code: `await browser.setWindowSize(${width}, ${height});`, history: false });
    return;
  }
  if (name !== "fill") return call(name, args);
  const { target, text } = args;
  if (!isFillArgs(target, text)) throw Error("Fill requires an element ref and at most 4000 characters.");

  // Only a fixed operation can use the private WDIO bridge. The CLI cannot supply code, selectors or URLs.
  // Resolve the live ref in the same session; both user arguments are serialized as data, not source fragments.
  let result;
  try {
    result = await call("exec", {
      code: `return await browser.execute(${replaceTextareaValue}, await ref(${JSON.stringify(target)}), ${JSON.stringify(text)});`,
      history: false,
    });
  } catch (error) {
    if (["REF_NOT_FOUND", "REF_STALE"].includes(error?.code)) {
      throw Error(`Fill target ${target} is no longer available; take a fresh snapshot.`);
    }
    throw Error("The textarea fill could not be confirmed; observe before retrying.");
  }

  switch (result.data?.value) {
    case "filled": return;
    case "other-control":
      if (!/[\r\n\t]/u.test(text)) return call(name, args);
      throw Error("Newlines and tabs require the current textarea ref.");
    case "not-editable": throw Error(`Fill target ${target} is not a visible, editable textarea.`);
    case "too-long": throw Error(`The text exceeds the maximum length for textarea ${target}.`);
    case "not-taken": throw Error(`Textarea ${target} did not retain the filled value.`);
    default: throw Error("The textarea fill returned an unknown result; observe before retrying.");
  }
}
