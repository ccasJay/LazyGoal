import { useCallback, useEffect, useState } from "react";
import { listProjectRegistry, type DesktopRegisteredProject } from "../desktop-projects";
import { describeProjectFailure } from "../desktop-project-presentation";

/** 登记表变化后广播的事件名；已挂载的读取方收到后重新读取。 */
export const PROJECT_REGISTRY_EVENT = "lazygoal:project-registry-changed";

/**
 * 通知所有登记表读取方重新读取。
 *
 * @remarks
 * 添加或移除目录、切换主目录、打开或关闭项目都会改变登记表状态。写入方在服务端受理后
 * 广播该事件，由读取方各自重新获取，因此界面只有服务端返回这一份权威结果。
 *
 * @example
 * ```ts
 * refreshProjectRegistry();
 * ```
 */
export function refreshProjectRegistry(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(PROJECT_REGISTRY_EVENT));
}

/** 侧栏与项目概览共用的登记表读取结果。 */
export interface ProjectRegistryState {
  /** 最近一次成功读取的项目；尚未成功时为 `null`。 */
  readonly projects: readonly DesktopRegisteredProject[] | null;
  /** 最近一次读取失败的原因；成功后清除。 */
  readonly error: string | null;
  /** 重新读取登记表。 */
  readonly refresh: () => void;
}

/**
 * 读取宿主的项目登记表并跟随变化重新读取。
 *
 * @remarks
 * 挂载时读取一次；{@link PROJECT_REGISTRY_EVENT} 触发或调用 `refresh` 时重新读取。重新
 * 读取失败保留上一次成功结果并报告原因，避免侧栏在瞬时失败时整体消失。卸载会中止尚未
 * 完成的请求，迟到的旧响应不写入状态。
 *
 * @returns 当前项目列表、读取失败原因与手动刷新入口。
 * @example
 * ```tsx
 * const { projects, error, refresh } = useProjectRegistry();
 * ```
 */
export function useProjectRegistry(): ProjectRegistryState {
  const [projects, setProjects] = useState<readonly DesktopRegisteredProject[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const refresh = useCallback(() => setReloadToken(value => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    listProjectRegistry(controller.signal).then(
      (value) => {
        if (controller.signal.aborted) return;
        setProjects(value);
        setError(null);
      },
      (cause: unknown) => {
        if (controller.signal.aborted) return;
        setError(describeProjectFailure(cause));
      },
    );
    return () => controller.abort();
  }, [reloadToken]);

  useEffect(() => {
    const onChange = () => setReloadToken(value => value + 1);
    window.addEventListener(PROJECT_REGISTRY_EVENT, onChange);
    return () => window.removeEventListener(PROJECT_REGISTRY_EVENT, onChange);
  }, []);

  return { projects, error, refresh };
}
