import { workspacePreferenceKey } from "./workspace-preferences";

const GOAL_EFFORT_PREFIX = "lazygoal_goal_effort_";

/**
 * 按 Goal 保存的推理档位偏好。
 *
 * @remarks
 * 记录选择档位时的模型身份，恢复时要求供应商、连接名与模型 ID 全部匹配，并且模型
 * 仍声明该档位。`connectionName` 为 `null` 表示启动连接没有名字。记录只存在当前
 * 浏览器的 `localStorage`，不随服务端或其它设备同步。
 *
 * @example
 * ```ts
 * const stored: StoredGoalEffortPreference = {
 *   provider: "openai",
 *   connectionName: "primary",
 *   modelId: "gpt-5",
 *   effort: "high",
 * };
 * ```
 */
export interface StoredGoalEffortPreference {
  /** 模型目录声明的供应商族。 */
  readonly provider: string;
  /** 模型目录声明的连接名；启动连接为 `null`。 */
  readonly connectionName: string | null;
  /** 选择档位时使用的模型标识。 */
  readonly modelId: string;
  /** 已选推理档位；恢复时还会与模型当前声明的档位对账。 */
  readonly effort: string;
}

function storageKey(workspaceRoot: string, goalId: string): string {
  return `${GOAL_EFFORT_PREFIX}${workspacePreferenceKey(workspaceRoot)}_${goalId}`;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

/** 解码一条存储记录；字段缺失或类型不符时返回 `undefined`。 */
function decodeStoredGoalEffort(raw: string | null): StoredGoalEffortPreference | undefined {
  if (raw === null) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return undefined;
  const record = parsed as Record<string, unknown>;
  if (!isNonEmptyString(record.provider)) return undefined;
  if (!isNonEmptyString(record.modelId)) return undefined;
  if (!isNonEmptyString(record.effort)) return undefined;
  if (record.connectionName !== null && typeof record.connectionName !== "string") return undefined;
  return {
    provider: record.provider,
    connectionName: record.connectionName,
    modelId: record.modelId,
    effort: record.effort,
  };
}

/**
 * 读取某个 Goal 已保存的推理档位偏好。
 *
 * @remarks
 * 键由工作区根目录的稳定散列与 Goal ID 组成，工作区之间互不覆盖。存储内容无法解析、
 * 字段缺失或类型不符时视为没有记录；存储不可用时同样返回 `undefined`。
 *
 * @param workspaceRoot - 服务端报告的工作区根目录。
 * @param goalId - 目标 Goal 的稳定标识。
 * @returns 已保存的记录；没有有效记录时返回 `undefined`。
 *
 * @example
 * ```ts
 * const stored = readGoalEffortPreference("/repo", "goal-1");
 * ```
 */
export function readGoalEffortPreference(
  workspaceRoot: string,
  goalId: string,
): StoredGoalEffortPreference | undefined {
  try {
    return decodeStoredGoalEffort(window.localStorage.getItem(storageKey(workspaceRoot, goalId)));
  } catch {
    return undefined;
  }
}

/**
 * 保存某个 Goal 的推理档位偏好。
 *
 * @remarks
 * 同一工作区与 Goal 只保留最新一条记录。存储不可用或已满时忽略失败，界面仍使用内存
 * 状态，不阻断会话操作。
 *
 * @param workspaceRoot - 服务端报告的工作区根目录。
 * @param goalId - 目标 Goal 的稳定标识。
 * @param value - 要保存的模型身份与档位。
 *
 * @example
 * ```ts
 * writeGoalEffortPreference("/repo", "goal-1", {
 *   provider: "openai",
 *   connectionName: null,
 *   modelId: "gpt-5",
 *   effort: "high",
 * });
 * ```
 */
export function writeGoalEffortPreference(
  workspaceRoot: string,
  goalId: string,
  value: StoredGoalEffortPreference,
): void {
  try {
    window.localStorage.setItem(storageKey(workspaceRoot, goalId), JSON.stringify(value));
  } catch {
    // 存储不可用时只保留本次会话内的选择。
  }
}

/**
 * 删除某个 Goal 的推理档位偏好。
 *
 * @remarks
 * 用户把档位选回 Default 时调用；存储不可用时忽略失败。
 *
 * @param workspaceRoot - 服务端报告的工作区根目录。
 * @param goalId - 目标 Goal 的稳定标识。
 *
 * @example
 * ```ts
 * clearGoalEffortPreference("/repo", "goal-1");
 * ```
 */
export function clearGoalEffortPreference(workspaceRoot: string, goalId: string): void {
  try {
    window.localStorage.removeItem(storageKey(workspaceRoot, goalId));
  } catch {
    // 存储不可用时没有需要清理的持久化记录。
  }
}
