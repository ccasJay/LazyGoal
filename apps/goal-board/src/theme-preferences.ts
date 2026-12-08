/**
 * 浏览器本地的主题偏好（day/night）。
 *
 * @remarks
 * 跟随 {@linkcode "./workspace-preferences"} 的"浏览器本地偏好不写入服务端 settings.json"原则，
 * 但持久化载体使用 `window.localStorage` 而非 cookie：真机验收（WDIO harness，Tauri webview，
 * origin 为 `tauri://localhost` 自定义 scheme）证实 WKWebView 对自定义 scheme 的
 * `document.cookie` 写入会被静默忽略，同会话读回为空，导致重启后主题回退 day；
 * localStorage 在同一环境可靠。读取失败或值非法时按 `day` 处理；写入失败不影响
 * 当前会话切换。写入同时更新 `document.documentElement.dataset.theme`，主题令牌层即时切换。
 *
 * @example
 * ```ts
 * document.documentElement.dataset.theme = readThemePreference() ?? "day";
 * writeThemePreference("night");
 * ```
 */

/** 主题偏好的 localStorage 键（持久化 key，值 `day|night`）。 */
export const THEME_PREFERENCE_STORAGE_KEY = "lazygoal_theme";

/** 可选主题。 */
export type ThemePreference = "day" | "night";

/** 从当前文档的 localStorage 读取主题偏好；缺失、不可访问或非法时返回 `null`（调用方按 day 处理）。 */
export function readThemePreference(): ThemePreference | null {
  if (typeof document === "undefined") return null;
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(THEME_PREFERENCE_STORAGE_KEY);
  } catch {
    return null;
  }
  return raw === "day" || raw === "night" ? raw : null;
}

/** 持久化主题偏好并即时应用到根元素（写入失败不影响当前会话切换）。 */
export function writeThemePreference(theme: ThemePreference): void {
  try {
    window.localStorage.setItem(THEME_PREFERENCE_STORAGE_KEY, theme);
  } catch {
    // 保存失败只影响下次启动的恢复，不影响本次切换。
  }
  applyThemePreference(theme);
}

/** 只把主题应用到根元素，不持久化。 */
export function applyThemePreference(theme: ThemePreference): void {
  document.documentElement.dataset.theme = theme;
}
