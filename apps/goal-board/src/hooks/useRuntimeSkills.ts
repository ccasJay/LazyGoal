import { useEffect, useState } from "react";
import { browserApi } from "../api";
import type { SkillListState } from "../composer-skills";

const loading = { status: "loading" } as const;

/** 项目/Goal 变化时隔离旧查询；重读时按本次请求实际返回的信息展示。 */
export function useRuntimeSkills(projectId: string | undefined, goalId: string | undefined, revision: string | undefined) {
  const key = projectId === undefined ? null : JSON.stringify([projectId, goalId]);
  const [request, setRequest] = useState(0);
  const [result, setResult] = useState<{ key: string; state: SkillListState }>();
  useEffect(() => {
    if (key === null || projectId === undefined) return;
    const controller = new AbortController();
    // 合并同一轮紧邻的 Activity 提交，不能把流式文本逐帧转成目录请求。
    const timer = window.setTimeout(() => {
      void browserApi.readRuntimeSkills(projectId, goalId, controller.signal).then(catalog => {
        if (!controller.signal.aborted) setResult({ key, state: { status: "ready", catalog } });
      }, () => {
        if (!controller.signal.aborted) setResult({ key, state: { status: "unavailable" } });
      });
    }, 120);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [key, projectId, goalId, revision, request]);
  return {
    list: key !== null && result?.key === key ? result.state : loading,
    retry: () => {
      if (key !== null && result?.state.status !== "ready") setResult({ key, state: loading });
      setRequest(value => value + 1);
    },
  };
}
