import { useCallback, useEffect, useRef, useState } from "react";

import { BrowserApiError } from "../api";
import type { GoalArchitectureApi } from "./goal-architecture";

const METRICS_POLL_INTERVAL_MS = 750;

/** 组件层级指标采集按钮的展示与操作状态。 */
export interface ArchitectureMetricsRefresh {
    /** 服务端已确认支持或不支持采集；`undefined` 表示尚未确认。 */
    readonly available: boolean | undefined;
    /** 启动中或采集进行中；按钮应保持禁用并显示采集状态。 */
    readonly busy: boolean;
    /** 采集失败原因；状态查询失败不写入该字段。 */
    readonly failure: string | null;
    /** 最近一次状态查询失败；与采集失败分开提示。 */
    readonly statusUnavailable: boolean;
    /** 启动当前范围的采集。 */
    readonly start: () => void;
}

/**
 * 管理组件层级的指标采集任务状态。
 *
 * @remarks
 * 只在 `scope` 存在时查询服务端状态。进入层级时若任务仍在运行会继续轮询；若已完成
 * 快照比图上数据更新，会立即请求重新读取架构图，因此离开组件期间完成的采集在返回时
 * 也能生效。页面只在服务端确认存在采集端口后显示启动按钮；服务端明确拒绝采集时，
 * 页面展示不可用状态。采集失败与状态查询失败分别记录，离开层级或卸载会中止尚未完成
 * 的请求。
 *
 * @param options - 当前可采集范围、图中最新采集时间与成功后回调。
 * @returns 按钮状态、失败提示与启动方法。
 *
 * @example
 * ```tsx
 * const metrics = useArchitectureMetricsRefresh({ scope: collectableScope, onSucceeded: onRefresh });
 * ```
 */
export function useArchitectureMetricsRefresh(options: {
    /** 当前 Goal 的架构数据入口；切换 Goal 后旧请求不会写入新状态。 */
    readonly api: GoalArchitectureApi;
    readonly scope: string | undefined;
    /** 当前组件在图中的最新快照采集时间；用于判断完成状态是否尚未反映到图上。 */
    readonly graphCollectedAt: string | undefined;
    readonly onSucceeded: () => void;
}): ArchitectureMetricsRefresh {
    const { api, scope } = options;
    const succeededRef = useRef(options.onSucceeded);
    const graphCollectedAtRef = useRef(options.graphCollectedAt);
    useEffect(() => {
        succeededRef.current = options.onSucceeded;
        graphCollectedAtRef.current = options.graphCollectedAt;
    });
    const [collecting, setCollecting] = useState(false);
    const [starting, setStarting] = useState(false);
    const [available, setAvailable] = useState<boolean | undefined>(undefined);
    const [failure, setFailure] = useState<string | null>(null);
    const [statusUnavailable, setStatusUnavailable] = useState(false);

    useEffect(() => {
        setCollecting(false);
        setStarting(false);
        setAvailable(undefined);
        setFailure(null);
        setStatusUnavailable(false);
        if (scope === undefined) return;
        const controller = new AbortController();
        api.readMetricsRefresh(scope, controller.signal).then(
            (status) => {
                if (controller.signal.aborted) return;
                setAvailable(true);
                if (status.state === "running") {
                    setCollecting(true);
                } else if (status.state === "succeeded"
                    && isNewerSnapshot(status.collectedAt, graphCollectedAtRef.current)) {
                    succeededRef.current();
                }
            },
            (error: unknown) => {
                if (controller.signal.aborted) return;
                if (isRefreshUnavailable(error)) {
                    setAvailable(false);
                    return;
                }
                setStatusUnavailable(true);
            },
        );
        return () => controller.abort();
    }, [scope]);

    useEffect(() => {
        if (!collecting || scope === undefined) return;
        const controller = new AbortController();
        let timer: ReturnType<typeof setTimeout> | undefined;
        let cancelled = false;
        const poll = async (): Promise<void> => {
            try {
                const status = await api.readMetricsRefresh(scope, controller.signal);
                if (cancelled) return;
                setAvailable(true);
                setStatusUnavailable(false);
                if (status.state === "running") {
                    timer = setTimeout(poll, METRICS_POLL_INTERVAL_MS);
                    return;
                }
                setCollecting(false);
                if (status.state === "succeeded") {
                    setFailure(null);
                    succeededRef.current();
                } else if (status.state === "failed") {
                    setFailure(status.error);
                }
            } catch (error: unknown) {
                if (cancelled || controller.signal.aborted) return;
                if (isRefreshUnavailable(error)) {
                    setAvailable(false);
                    setCollecting(false);
                    return;
                }
                setStatusUnavailable(true);
                timer = setTimeout(poll, METRICS_POLL_INTERVAL_MS);
            }
        };
        void poll();
        return () => {
            cancelled = true;
            controller.abort();
            if (timer !== undefined) clearTimeout(timer);
        };
    }, [api, collecting, scope]);

    const start = useCallback(() => {
        if (scope === undefined) return;
        setFailure(null);
        setStatusUnavailable(false);
        setStarting(true);
        api.startMetricsRefresh(scope).then(
            (status) => {
                setStarting(false);
                if (status.state === "running") {
                    setAvailable(true);
                    setCollecting(true);
                } else if (status.state === "succeeded") {
                    succeededRef.current();
                } else if (status.state === "failed") {
                    setFailure(status.error);
                }
            },
            (error: unknown) => {
                setStarting(false);
                if (isRefreshUnavailable(error)) {
                    setAvailable(false);
                    setFailure(null);
                    return;
                }
                setFailure(startFailureText(error));
            },
        );
    }, [api, scope]);

    return {
        available,
        busy: collecting || starting,
        failure,
        statusUnavailable,
        start,
    };
}

function isRefreshUnavailable(error: unknown): boolean {
    return error instanceof BrowserApiError && error.code === "metrics_refresh_unavailable";
}

function isNewerSnapshot(collectedAt: string, current: string | undefined): boolean {
    return current === undefined || collectedAt > current;
}

function startFailureText(error: unknown): string {
    if (error instanceof BrowserApiError) {
        if (error.code === "metrics_refresh_in_progress") return "Another metrics refresh is already running.";
        if (error.code === "metrics_refresh_unavailable") return "Metrics refresh is unavailable on this server.";
        if (error.code === "metrics_scope_invalid") return "This scope cannot be refreshed.";
    }
    return "Could not start metrics refresh.";
}
