import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import type { DiagnosticsReport } from "../diagnostics";
import { launchEnvironment, type HarnessEnvironment } from "../view-registry";
import { executeStep } from "./runner";
import type { FlowStep, FlowStepResult, UiFlow } from "./types";

type ComposerControl = "permission" | "model" | "sendStop";
type FrameBox = Readonly<{ x: number; y: number; width: number; height: number }>;
type FrameMessage = Readonly<{ runId: string; itemId: string; characters: number }>;
type KeyFramePhase = "beforeSend" | "running" | "firstText" | "firstGrowth" | "committedReply" | "final" | "failure";

type TextChange = FrameMessage & {
  readonly frameIndex: number;
  readonly kind: "appeared" | "grew" | "disappeared" | "committed";
};

/**
 * 截图后立即采样的页面事实，用于和截图交叉核对。
 *
 * @example
 * ```ts
 * const firstFacts: ObservationFrameFacts | undefined = report.frames[0]?.facts;
 * ```
 */
export interface ObservationFrameFacts {
  /** 输入区主按钮的可访问名称。 */
  readonly sendLabel: string | null;
  /** 当前 Run 状态栏文本；与时间线中显示的历史 Run 摘要分开记录。 */
  readonly currentRunStatus: string | null;
  /** 所有可见 Run 的状态文本。 */
  readonly runStatuses: readonly string[];
  /** 所有可见 Run 的结果文本。 */
  readonly runResults: readonly string[];
  /** 已渲染的消息正文数量。 */
  readonly messageCount: number;
  /** 临时助手正文块；未在流式生成时为空数组。 */
  readonly liveResponses: readonly string[];
  /** 可见临时正文的 Run、展示项身份与字符数。 */
  readonly transientMessages: readonly FrameMessage[];
  /** 可见正式答复的 Run、展示项身份与字符数。 */
  readonly committedReplies: readonly FrameMessage[];
  /** 视口内输入栏控件的布局，单位为 CSS 像素。 */
  readonly composerControls: Readonly<Partial<Record<ComposerControl, FrameBox>>>;
  /** 已渲染的步骤、活动组与工具标题。 */
  readonly progressTitles: readonly string[];
  /** 底部状态栏文本。 */
  readonly statusbar: string | null;
  /** 页面上的错误提示文本。 */
  readonly errorBanner: string | null;
}

/** 一帧连续观察画面。 */
export interface ObservationFrame {
  readonly index: number;
  /** 相对录制开始的毫秒数。 */
  readonly capturedAtMs: number;
  /** 该帧对应的流程阶段。 */
  readonly label: string;
  /** 截图文件路径。 */
  readonly path: string;
  readonly facts: ObservationFrameFacts;
}

/**
 * 交互执行与录制证据的独立结果。预算用尽只影响中间帧。
 *
 * @example
 * ```ts
 * const report: ObservationReport = await observeFlow(sendMessageFlow);
 * if (!report.captureOk) console.error(report.captureErrors);
 * ```
 */
export interface ObservationReport {
  /** 交互和录制均成功时为 true。 */
  readonly ok: boolean;
  /** 环境、步骤与运行时诊断均通过时为 true。 */
  readonly flowOk: boolean;
  /** 首尾帧均已保存且采集过程无错误时为 true。 */
  readonly captureOk: boolean;
  /** 有中间采样因总预算被跳过时为 true。 */
  readonly limitReached: boolean;
  /** 采集失败和已经写出的截图路径，按发生顺序排列。 */
  readonly captureErrors: readonly {
    readonly stage: "startup" | "screenshot" | "facts";
    readonly label: string;
    readonly message: string;
    readonly path?: string;
  }[];
  readonly flowId: string;
  readonly view: string;
  /** 已采到的阶段和对应帧序号。序号引用 frames[].index。 */
  readonly keyFrames: Readonly<Partial<Record<KeyFramePhase, number>>>;
  /** 首个运行帧减去发送前帧的控件位置和尺寸。 */
  readonly controlDeltas: Readonly<Partial<Record<ComposerControl, FrameBox>>>;
  /** 当前回复 Run 中采到的正文变化，按帧排序。 */
  readonly textChanges: readonly TextChange[];
  /** 正式答复可见前采到的同一临时正文增长次数。 */
  readonly observedGrowthCount: number;
  /** 截图与 manifest 所在目录。 */
  readonly outDir: string;
  readonly manifestPath: string;
  readonly frames: readonly ObservationFrame[];
  readonly steps: readonly FlowStepResult[];
  readonly diagnostics?: DiagnosticsReport;
  readonly error?: string;
}

/** 连续观察选项。 */
export interface ObserveOptions {
  /** 正整数毫秒；默认 400。 */
  readonly intervalMs?: number;
  /** 输出目录；默认 `ui-harness/visual/artifacts/observations/<flow>-<timestamp>`。 */
  readonly outDir?: string;
  /** 包含首尾截图的总帧预算，最少为 2，默认 80。 */
  readonly maxFrames?: number;
}

const FRAME_FACTS_EXPRESSION = `(() => {
  const text = (selector) => document.querySelector(selector)?.textContent?.trim() ?? null;
  const box = (node) => {
    const rect = node?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0
      || rect.right <= 0 || rect.bottom <= 0 || rect.left >= innerWidth || rect.top >= innerHeight
      || getComputedStyle(node).visibility !== "visible") return undefined;
    const { x, y, width, height } = rect;
    return { x, y, width, height };
  };
  const messages = (selector) => Array.from(document.querySelectorAll(selector)).flatMap((node) => {
    const { runId, itemId } = node.dataset;
    const body = node.querySelector(".message-body");
    const characters = body?.textContent?.trim().length ?? 0;
    return runId && itemId && characters > 0 && box(body) ? [{ runId, itemId, characters }] : [];
  });
  const send = document.querySelector(".composer-actions .send");
  const status = text(".task-state");
  return {
    sendLabel: send?.getAttribute("aria-label") ?? send?.textContent?.trim() ?? null,
    currentRunStatus: status,
    runStatuses: Array.from(document.querySelectorAll(".timeline-run-status")).map((node) => node.textContent?.trim() ?? ""),
    runResults: Array.from(document.querySelectorAll(".timeline-run-result")).map((node) => node.textContent?.trim() ?? ""),
    messageCount: document.querySelectorAll(".message-content").length,
    liveResponses: Array.from(document.querySelectorAll(".transient-message .message-body")).map((node) => node.textContent?.trim() ?? ""),
    transientMessages: messages(".message.assistant.transient-message"),
    committedReplies: messages(".message.assistant:not(.transient-message):not([data-purpose='process']):not([data-purpose='notice'])"),
    composerControls: {
      permission: box(document.querySelector(".composer .permission-trigger")),
      model: box(document.querySelector(".composer .current-model-control")),
      sendStop: box(send),
    },
    progressTitles: Array.from(document.querySelectorAll(".timeline-step-summary, .timeline-step-trigger, .timeline-activity-heading")).map((node) => node.textContent?.trim() ?? ""),
    statusbar: text(".statusbar"),
    errorBanner: text(".command-error") ?? text("[role='alert']"),
  };
})()`;

function frameLabel(step: FlowStep | undefined, index: number): string {
  return step === undefined ? `step-${index + 1}` : `step-${index + 1}-${step.action}`;
}

function summarizeFrames(frames: readonly ObservationFrame[], runId?: string) {
  const keyFrames: Partial<Record<KeyFramePhase, number>> = {};
  const controlDeltas: Partial<Record<ComposerControl, FrameBox>> = {};
  const textChanges: TextChange[] = [];
  const terminal = frames.at(-1);
  if (terminal?.label === "final" || terminal?.label === "failure") {
    keyFrames[terminal.label] = terminal.index;
  }
  if (runId === undefined) return { keyFrames, controlDeltas, textChanges, observedGrowthCount: 0 };

  const beforeSend = frames.find((frame) => frame.label === "before-send");
  if (beforeSend !== undefined) keyFrames.beforeSend = beforeSend.index;
  const replyFrames = beforeSend === undefined ? frames : frames.slice(beforeSend.index + 1);
  const running = replyFrames.find((frame) => frame.facts.currentRunStatus === "Running");
  if (running !== undefined) keyFrames.running = running.index;
  for (const control of ["permission", "model", "sendStop"] as const) {
    const before = beforeSend?.facts.composerControls[control];
    const after = running?.facts.composerControls[control];
    if (before === undefined || after === undefined) continue;
    controlDeltas[control] = {
      x: after.x - before.x,
      y: after.y - before.y,
      width: after.width - before.width,
      height: after.height - before.height,
    };
  }

  let previousMessages = new Map<string, FrameMessage>();
  const committedIds = new Set<string>();
  for (const frame of replyFrames) {
    const frameIndex = frame.index;
    const messages = frame.facts.transientMessages.filter((message) => message.runId === runId);
    const currentMessages = new Map(messages.map((message) => [message.itemId, message]));
    for (const message of messages) {
      const previous = previousMessages.get(message.itemId);
      if (previous === undefined) {
        keyFrames.firstText ??= frameIndex;
        textChanges.push({ ...message, frameIndex, kind: "appeared" });
      } else if (message.characters > previous.characters) {
        keyFrames.firstGrowth ??= frameIndex;
        textChanges.push({ ...message, frameIndex, kind: "grew" });
      }
    }
    for (const message of previousMessages.values()) {
      if (!currentMessages.has(message.itemId)) {
        textChanges.push({ ...message, frameIndex, kind: "disappeared" });
      }
    }
    previousMessages = currentMessages;

    for (const message of frame.facts.committedReplies) {
      if (message.runId !== runId || committedIds.has(message.itemId)) continue;
      committedIds.add(message.itemId);
      keyFrames.committedReply ??= frameIndex;
      textChanges.push({ ...message, frameIndex, kind: "committed" });
    }
  }

  const committedFrame = keyFrames.committedReply ?? Infinity;
  const observedGrowthCount = textChanges.filter((change) =>
    change.kind === "grew" && change.frameIndex < committedFrame,
  ).length;
  return { keyFrames, controlDeltas, textChanges, observedGrowthCount };
}

/**
 * 在流程执行期间连续渲染并截图单个 Goal 的工作流。
 *
 * @remarks
 * 录制在独立循环中进行，与流程步骤并发：流程负责触发状态迁移，录制负责按固定
 * 间隔保留画面与页面事实。终止后写出 `manifest.json`，供视觉分析逐帧核对。
 *
 * @param flow - 要驱动并录制的流程。
 * @param options - 间隔、输出目录与帧数上限。
 * @returns 已写入 manifest 的观察报告，包含采集失败时保留的证据。
 * @throws 采样参数无效或报告无法写入时抛出异常。
 * @example
 * ```ts
 * const report = await observeFlow(sendMessageFlow, { intervalMs: 500 });
 * ```
 */
export async function observeFlow(
  flow: UiFlow,
  options: ObserveOptions = {},
): Promise<ObservationReport> {
  const intervalMs = options.intervalMs ?? 400;
  const maxFrames = options.maxFrames ?? 80;
  if (!Number.isInteger(intervalMs) || intervalMs < 1 || intervalMs > 2_147_483_647) {
    throw new Error("Observation interval must be a positive integer in milliseconds (maximum 2147483647).");
  }
  if (!Number.isSafeInteger(maxFrames) || maxFrames < 2) {
    throw new Error("Observation frame budget must be an integer of at least 2.");
  }
  const startedAt = performance.now();
  const outDir = options.outDir
    ?? resolve(import.meta.dirname, `../../visual/artifacts/observations/${flow.id}-${Date.now()}`);
  await mkdir(outDir, { recursive: true });
  const manifestPath = join(outDir, "manifest.json");
  const captureErrors: ObservationReport["captureErrors"][number][] = [];
  const writeReport = async (report: ObservationReport): Promise<ObservationReport> => {
    await writeFile(manifestPath, JSON.stringify(report, null, 2), "utf8");
    return report;
  };

  let env: HarnessEnvironment;
  try {
    env = await launchEnvironment({
      view: flow.view,
      goalId: flow.goalId,
      scenario: flow.scenario,
    });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    captureErrors.push({ stage: "startup", label: "initial", message });
    return writeReport({
      ok: false,
      flowOk: false,
      captureOk: false,
      limitReached: false,
      captureErrors,
      ...summarizeFrames([]),
      flowId: flow.id,
      view: flow.view,
      outDir,
      manifestPath,
      frames: [],
      steps: [],
      error: message,
    });
  }

  const frames: ObservationFrame[] = [];
  const steps: FlowStepResult[] = [];
  const stopSampling = new AbortController();
  let activeLabel = "initial";
  let failureMessage: string | undefined;
  let captureAttempts = 0;
  let limitReached = false;

  const capture = async (label: string): Promise<void> => {
    captureAttempts += 1;
    const path = join(outDir, `frame-${String(captureAttempts).padStart(4, "0")}-${label}.png`);
    try {
      await env.page.screenshot({ path, animations: "disabled", timeout: 5000 });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      captureErrors.push({ stage: "screenshot", label, message });
      return;
    }
    const capturedAtMs = Math.round(performance.now() - startedAt);
    try {
      const facts = await env.page.evaluate<ObservationFrameFacts>(FRAME_FACTS_EXPRESSION);
      frames.push({ index: frames.length, capturedAtMs, label, path, facts });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      captureErrors.push({ stage: "facts", label, message, path });
    }
  };

  let captureQueue: Promise<void> = Promise.resolve();
  const captureMiddle = (label: string): Promise<void> => {
    captureQueue = captureQueue.then(() => {
      if (captureAttempts >= maxFrames - 1) {
        limitReached = true;
        return;
      }
      return capture(label);
    });
    return captureQueue;
  };

  try {
    await capture("initial");
    const loop = (async () => {
      while (!stopSampling.signal.aborted && !limitReached) {
        await sleep(intervalMs, undefined, { signal: stopSampling.signal }).catch((error) => {
          if (!stopSampling.signal.aborted) throw error;
        });
        if (!stopSampling.signal.aborted) await captureMiddle(activeLabel);
      }
    })();

    try {
      for (const [index, step] of flow.steps.entries()) {
        activeLabel = frameLabel(step, index);
        if (step.action === "click" && step.captureBefore === "send") {
          await captureMiddle("before-send");
        }
        const stepStartedAt = performance.now();
        try {
          const detail = await executeStep(env, flow, step);
          steps.push({ index, action: step.action, ok: true, detail, durationMs: Math.round(performance.now() - stepStartedAt) });
          await captureMiddle(`${activeLabel}-done`);
        } catch (cause) {
          const detail = cause instanceof Error ? cause.message : String(cause);
          steps.push({ index, action: step.action, ok: false, detail, durationMs: Math.round(performance.now() - stepStartedAt) });
          failureMessage = `step ${index + 1} (${step.action}) failed: ${detail}`;
          break;
        }
      }
    } finally {
      stopSampling.abort();
      await loop;
      await captureQueue;
      const failed = failureMessage !== undefined || !env.diagnostics.getReport().ok;
      await capture(failed ? "failure" : "final");
    }
  } finally {
    await env.cleanup();
  }

  const diagnostics = env.diagnostics.getReport();
  const flowOk = failureMessage === undefined && diagnostics.ok;
  const captureOk = captureErrors.length === 0;
  const captureError = captureErrors[0];
  const error = failureMessage
    ?? (captureError === undefined ? undefined : `Frame ${captureError.stage} failed (${captureError.label}): ${captureError.message}`);
  return writeReport({
    ok: flowOk && captureOk,
    flowOk,
    captureOk,
    limitReached,
    captureErrors,
    ...summarizeFrames(frames, flow.observeReplyRunId),
    flowId: flow.id,
    view: flow.view,
    outDir,
    manifestPath,
    frames,
    steps,
    diagnostics,
    ...(error === undefined ? {} : { error }),
  });
}
