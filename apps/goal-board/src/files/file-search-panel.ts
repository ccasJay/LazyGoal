import {
  closeSearchPanel, findNext, findPrevious, getSearchQuery, replaceAll, replaceNext,
  SearchQuery, selectMatches, setSearchQuery,
} from "@codemirror/search";
import type { EditorState } from "@codemirror/state";
import { runScopeHandlers, type EditorView, type Panel } from "@codemirror/view";
import { createImeEnterGuard } from "../composer-keyboard";

const maxCount = 1000;
const maxTextLength = 100_000;
const smallDocumentLength = 4096;
const countDelay = 90;
const maxCountTime = 12;

type MatchRange = { from: number; to: number };
type MatchCount = { ranges: MatchRange[]; truncated: boolean };

/** 只统计可承受的非重叠结果，不改变 CodeMirror 的导航和替换规则。 */
export function countFileSearchMatches(query: SearchQuery, state: EditorState): MatchCount | undefined {
  if (!query.valid || state.doc.length > (query.regexp ? smallDocumentLength : maxTextLength)) return;
  const ranges: MatchRange[] = [];
  // 小文件的纯文本扫描已有固定上限，不因渲染线程被短暂抢占而丢失结果。
  const deadline = query.regexp || state.doc.length > smallDocumentLength ? performance.now() + maxCountTime : undefined;
  const cursor = query.getCursor(state);
  for (;;) {
    const match = cursor.next();
    if (match.done) return { ranges, truncated: false };
    if (ranges.length === maxCount) return { ranges, truncated: true };
    if (deadline !== undefined && performance.now() > deadline) return;
    ranges.push(match.value);
  }
}

/** 只有选区精确对应一个非空结果时才显示序号；零宽结果不能与普通光标混为一谈。 */
export function fileSearchCountLabel(count: MatchCount, selection: MatchRange) {
  const { ranges, truncated } = count;
  if (!ranges.length) return "0/0";
  const index = selection.from === selection.to ? -1 : ranges.findIndex(range => range.from === selection.from && range.to === selection.to);
  return `${index < 0 ? "—" : index + 1}/${ranges.length}${truncated ? "+" : ""}`;
}

const searchFlags = [
  ["caseSensitive", "Match case", "Aa"],
  ["wholeWord", "Match whole word", "ab"],
  ["regexp", "Use regular expression", ".*"],
] as const;

function matchParametersChanged(before: EditorState, after: EditorState) {
  const a = getSearchQuery(before), b = getSearchQuery(after);
  return a.search !== b.search || a.literal !== b.literal || a.test !== b.test
    || searchFlags.some(([flag]) => a[flag] !== b[flag])
    || b.wholeWord && before.languageDataAt("wordChars", before.selection.main.head).join("")
      !== after.languageDataAt("wordChars", after.selection.main.head).join("");
}

/** 用文件工作区的紧凑工具栏呈现 CodeMirror 自己的搜索状态和命令。 */
export function createFileSearchPanel(view: EditorView): Panel {
  const document = view.dom.ownerDocument;
  const dom = document.createElement("div");
  dom.className = "cm-search files-search-panel";
  const row = document.createElement("div");
  row.className = "files-search-row";
  const field = document.createElement("div");
  field.className = "files-search-field";
  function input(label: string) {
    const control = document.createElement("input");
    control.type = "text";
    control.autocomplete = "off";
    control.spellcheck = false;
    control.placeholder = label;
    control.setAttribute("aria-label", label);
    return control;
  }
  function button(label: string, glyph: string, onClick: () => void, className = "") {
    const control = document.createElement("button");
    control.type = "button";
    control.textContent = glyph;
    control.className = className;
    control.title = label;
    control.setAttribute("aria-label", label);
    control.addEventListener("click", onClick);
    return control;
  }
  const find = input("Find");
  find.placeholder = "Search…";
  find.setAttribute("main-field", "true");
  const replacement = input("Replace");
  replacement.className = "files-search-replacement-input";
  const replacementRow = document.createElement("div");
  replacementRow.className = "files-search-row files-search-replace";
  replacementRow.hidden = true;
  function setReplace(expanded: boolean) {
    replacementRow.hidden = !expanded;
    replaceToggle.setAttribute("aria-expanded", String(expanded));
  }
  const replaceToggle = button("Toggle replace", "⇄", () => {
    setReplace(replacementRow.hidden);
    (replacementRow.hidden ? replaceToggle : replacement).focus();
  });
  replaceToggle.setAttribute("aria-expanded", "false");
  const replace = button("Replace match", "Replace", () => replaceNext(view), "files-search-action");
  const replaceEverything = button("Replace all matches", "Replace all", () => replaceAll(view), "files-search-action");
  replacementRow.append(replacement, replace, replaceEverything);

  const options = document.createElement("div");
  options.className = "files-search-options";
  const optionList = document.createElement("div");
  optionList.setAttribute("role", "group");
  optionList.setAttribute("aria-label", "Match options");
  optionList.className = "files-search-option-list";
  function setOptions(expanded: boolean) {
    optionsToggle.setAttribute("aria-expanded", String(expanded));
    options.dataset.expanded = String(expanded);
  }
  const optionsToggle = button("Search options", "⋯", () => setOptions(options.dataset.expanded !== "true"), "files-search-options-toggle");
  setOptions(false);
  options.addEventListener("focusout", event => {
    if (!options.contains(event.relatedTarget as Node | null)) setOptions(false);
  });
  const flags = searchFlags.map(([flag, label, glyph]) => {
    const control = button(label, glyph, () => {
      const query = getSearchQuery(view.state);
      view.dispatch({ effects: setSearchQuery.of(new SearchQuery({ ...query, [flag]: !query[flag] })) });
    }, flag === "wholeWord" ? "files-search-word" : "");
    optionList.append(control);
    return { flag, control };
  });
  const selectAll = button("Select all matches", "≡", () => selectMatches(view), "files-search-select-all");
  optionList.append(selectAll);
  options.append(optionsToggle, optionList);
  field.append(find, options);

  const previous = button("Previous match", "↑", () => findPrevious(view));
  const next = button("Next match", "↓", () => findNext(view));
  const close = button("Close search", "×", () => closeSearchPanel(view));
  const count = document.createElement("span");
  count.className = "files-search-result-count";
  count.setAttribute("aria-hidden", "true");
  const status = document.createElement("span");
  status.className = "sr-only";
  status.setAttribute("role", "status");
  const navigation = document.createElement("div");
  navigation.className = "files-search-navigation";
  navigation.append(previous, next, count, close);
  row.append(field, replaceToggle, navigation);
  dom.append(row, replacementRow, status);

  const ime = createImeEnterGuard();
  let composing: HTMLInputElement | undefined;
  let countTimer: number | undefined;
  let matches: MatchCount | undefined;
  function commit() {
    const query = getSearchQuery(view.state);
    const selected = new SearchQuery({ ...query, search: find.value, replace: replacement.value });
    if (!selected.eq(query)) view.dispatch({ effects: setSearchQuery.of(selected) });
  }
  for (const control of [find, replacement]) {
    control.addEventListener("compositionstart", () => { composing = control; ime.start(); });
    control.addEventListener("compositionend", event => { composing = undefined; ime.end(event.timeStamp); commit(); });
    control.addEventListener("blur", () => { if (composing === control) composing = undefined; ime.reset(); });
    control.addEventListener("input", event => {
      if (!composing && !(event as InputEvent).isComposing) commit();
    });
  }
  function syncControls() {
    const query = getSearchQuery(view.state);
    if (composing !== find && find.value !== query.search) find.value = query.search;
    if (composing !== replacement && replacement.value !== query.replace) replacement.value = query.replace;
    find.setAttribute("aria-invalid", String(!!query.search && !query.valid));
    for (const { flag, control } of flags) control.setAttribute("aria-pressed", String(query[flag]));
    for (const control of [previous, next, selectAll, replace, replaceEverything]) control.disabled = !query.valid;
    replaceToggle.hidden = view.state.readOnly;
    if (view.state.readOnly && !replacementRow.hidden) {
      if (replacementRow.contains(document.activeElement) || document.activeElement === replaceToggle) find.focus();
      setReplace(false);
    }
  }
  function announce(message: string) {
    if (status.textContent !== message) status.textContent = message;
  }
  function scheduleCount() {
    window.clearTimeout(countTimer);
    matches = undefined;
    const state = view.state, query = getSearchQuery(state);
    count.textContent = !query.search ? "0/0" : query.valid ? "—" : "Invalid";
    announce(query.search && !query.valid ? "Invalid regular expression." : "");
    if (!query.valid) return;
    countTimer = window.setTimeout(() => {
      matches = countFileSearchMatches(query, state);
      if (!matches) {
        announce("Match count is unavailable for this search.");
      } else {
        count.textContent = fileSearchCountLabel(matches, view.state.selection.main);
        announce(matches.truncated ? `More than ${matches.ranges.length} matches.`
          : `${matches.ranges.length} ${matches.ranges.length === 1 ? "match" : "matches"}.`);
      }
    }, countDelay);
  }
  dom.addEventListener("keydown", event => {
    if (ime.keyDown(event) !== "normal") return;
    if (event.key === "Escape" && options.dataset.expanded === "true" && options.contains(document.activeElement)) {
      event.preventDefault();
      setOptions(false);
      optionsToggle.focus();
    } else if (runScopeHandlers(view, event, "search-panel")) {
      event.preventDefault();
    } else if (event.key === "Enter" && event.target === find) {
      event.preventDefault();
      (event.shiftKey ? findPrevious : findNext)(view);
    } else if (event.key === "Enter" && event.target === replacement) {
      event.preventDefault();
      replaceNext(view);
    }
  });
  dom.addEventListener("keyup", event => ime.keyUp(event.key));
  syncControls();
  return {
    dom,
    top: true,
    mount() { find.focus({ preventScroll: true }); find.select(); scheduleCount(); },
    update(update) {
      if (update.docChanged || matchParametersChanged(update.startState, update.state)) scheduleCount();
      else if (matches && update.selectionSet) count.textContent = fileSearchCountLabel(matches, view.state.selection.main);
      if (update.startState.readOnly !== update.state.readOnly || getSearchQuery(update.startState) !== getSearchQuery(update.state)) syncControls();
    },
    destroy() { window.clearTimeout(countTimer); },
  };
}
