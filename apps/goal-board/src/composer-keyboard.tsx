import { createContext, useContext, useState, type ReactNode } from "react";

type SendMode = "enter" | "modifier";
const MODE_KEY = "lazygoal-composer-send-mode";
const IME_COMMIT_WINDOW_MS = 32;
const isMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
const ComposerKeyboardContext = createContext({
    mode: "enter" as SendMode,
    setMode: (_mode: SendMode) => {},
    saveFailed: false,
});

/** 窗口共用的发送首选项，持久化于该 Desktop WebView 的本地存储。 */
export function ComposerKeyboardProvider({ children }: { readonly children: ReactNode }) {
    const [mode, setMode] = useState<SendMode>(() => {
        try { return localStorage.getItem(MODE_KEY) === "modifier" ? "modifier" : "enter"; }
        catch { return "enter"; }
    });
    const [saveFailed, setSaveFailed] = useState(false);
    return <ComposerKeyboardContext.Provider value={{
        mode, saveFailed, setMode: next => {
            setMode(next);
            try {
                localStorage.setItem(MODE_KEY, next);
                setSaveFailed(false);
            } catch {
                setSaveFailed(true);
            }
        },
    }}>{children}</ComposerKeyboardContext.Provider>;
}

/** 返回当前平台的实际快捷键，并为设置和输入区提供一致的英文提示。 */
export function useComposerKeyboard() {
    const preferences = useContext(ComposerKeyboardContext);
    const mac = isMac();
    const modifierLabel = mac ? "Cmd+Enter" : "Ctrl+Enter";
    return {
        ...preferences,
        modifierLabel,
        shortcut: preferences.mode === "enter" ? "Enter" as const : mac ? "Meta+Enter" as const : "Control+Enter" as const,
        shortcutLabel: preferences.mode === "enter" ? "Enter" : modifierLabel,
    };
}

/**
 * 输入法组合归输入法处理；有些 WebView 会在同一次确认键的 keydown 前报告 compositionend。
 * 只留一个极短的一次性尾随键机会；Enter 的 keyup、下一个键或失焦都退出该保护。
 *
 * @example
 * ```ts
 * const ime = createImeEnterGuard();
 * ime.start();
 * ime.end(100);
 * ime.keyDown({ key: "Enter", keyCode: 13, isComposing: false, timeStamp: 101 }); // "commit"
 * ```
 */
export function createImeEnterGuard() {
    let composing = false;
    let sawEnter = false;
    let enterHeld = false;
    let ended: number | null = null;
    const reset = () => { composing = false; sawEnter = false; enterHeld = false; ended = null; };
    return {
        start() { reset(); composing = true; },
        end(timestamp: number) {
            composing = false;
            ended = !sawEnter || enterHeld ? timestamp : null;
        },
        keyDown(event: Pick<KeyboardEvent, "key" | "keyCode" | "isComposing" | "timeStamp">): "composing" | "commit" | "normal" {
            if (composing || event.isComposing || event.keyCode === 229) {
                if (event.key === "Enter") { sawEnter = true; enterHeld = true; }
                return "composing";
            }
            const delay = ended === null ? Infinity : event.timeStamp - ended;
            ended = null;
            return event.key === "Enter" && delay >= 0 && delay <= IME_COMMIT_WINDOW_MS ? "commit" : "normal";
        },
        keyUp(key: string) {
            if (key === "Enter") { enterHeld = false; ended = null; }
        },
        reset,
    };
}
