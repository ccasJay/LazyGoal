/**
 * 浏览器本地的主题偏好（day/night）。
 *
 * @remarks
 * 跟随 {@linkcode "./workspace-preferences"} 的 cookie 读写模式：偏好属于浏览器本地，
 * 不写入服务端 `settings.json`。读取失败或值非法时按 `day` 处理；写入同时更新
 * `document.documentElement.dataset.theme`，主题令牌层即时切换。
 *
 * @example
 * ```ts
 * document.documentElement.dataset.theme = readThemePreference() ?? "day";
 * writeThemePreference("night");
 * ```
 */

/** 主题偏好 cookie 名称（持久化 key）。 */
export const THEME_PREFERENCE_COOKIE = "lazygoal_theme";

/** 可选主题。 */
export type ThemePreference = "day" | "night";

/** 从当前文档 cookie 读取主题偏好；缺失或非法时返回 `null`（调用方按 day 处理）。 */
export function readThemePreference(): ThemePreference | null {
  if (typeof document === "undefined") return null;
  const prefix = `${THEME_PREFERENCE_COOKIE}=`;
  const raw = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length);
  return raw === "day" || raw === "night" ? raw : null;
}

/** 持久化主题偏好并即时应用到根元素（写入失败不影响当前会话切换）。 */
export function writeThemePreference(theme: ThemePreference): void {
  try {
    document.cookie = `${THEME_PREFERENCE_COOKIE}=${theme}; path=/; max-age=31536000; samesite=strict`;
  } catch {
    // 保存失败只影响下次启动的恢复，不影响本次切换。
  }
  applyThemePreference(theme);
}

/** 只把主题应用到根元素，不持久化。 */
export function applyThemePreference(theme: ThemePreference): void {
  document.documentElement.dataset.theme = theme;
}
