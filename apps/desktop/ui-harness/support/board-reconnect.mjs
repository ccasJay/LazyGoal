import assert from "node:assert/strict";
import { rename, writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";

import modelScenario from "./model-scenario.cjs";
import { waitFor } from "./processes.mjs";

/** 串行化到隔离的测试页面；只控制本项目、新 Goal 的 Board SSE GET，不动模型或其他请求。 */
export function installBoardReconnectProbe(projectId) {
  if (window.__lazyGoalBoardReconnect) throw new Error("Reconnect probe is already installed.");
  const nativeFetch = window.fetch;
  const records = new Map();
  const memory = {};
  let selected;

  const sample = name => {
    const bytes = window.performance.memory?.usedJSHeapSize;
    memory[name] = Number.isSafeInteger(bytes) && bytes > 0 ? bytes : null;
  };
  function track(input, init) {
    const request = input instanceof Request ? input : undefined;
    const url = new URL(request?.url ?? String(input), window.location.href);
    const path = /^\/api\/projects\/([^/]+)\/api\/goals\/([^/]+)\/events$/.exec(url.pathname);
    if (path === null || url.protocol !== "http:" || url.hostname !== "127.0.0.1" ||
        url.search !== "" || decodeURIComponent(path[1]) !== projectId ||
        (init?.method ?? request?.method ?? "GET") !== "GET") return nativeFetch.call(window, input, init);
    const headers = new Headers(init?.headers ?? request?.headers);
    if (headers.get("accept") !== "text/event-stream") return nativeFetch.call(window, input, init);
    const goalId = decodeURIComponent(path[2]);
    if (selected !== undefined && selected.id !== goalId) return nativeFetch.call(window, input, init);
    if (!records.has(goalId)) {
      if (records.size >= 8) throw new Error("Too many Goal streams in the reconnect probe.");
      records.set(goalId, { id: goalId, url: url.href, headers, active: new Set(), opened: 0, blocked: 0 });
    }
    const record = records.get(goalId);
    if (url.href !== record.url) return nativeFetch.call(window, input, init);
    if (record.paused) {
      record.blocked += 1;
      return Promise.reject(new TypeError("The test disconnected only this Board subscription."));
    }
    const upstream = init?.signal ?? request?.signal;
    const controller = new AbortController();
    const lease = { controller, opened: false };
    record.active.add(lease);
    const forwardAbort = () => controller.abort();
    const detach = () => {
      record.active.delete(lease);
      upstream?.removeEventListener("abort", forwardAbort);
    };
    controller.signal.addEventListener("abort", detach, { once: true });
    if (upstream?.aborted) controller.abort();
    else upstream?.addEventListener("abort", forwardAbort, { once: true });
    return nativeFetch.call(window, input, { ...init, signal: controller.signal }).then(response => {
      if (response.ok && response.headers.get("content-type")?.includes("text/event-stream") &&
          !controller.signal.aborted) {
        record.opened += 1;
        lease.opened = true;
      } else detach();
      return response;
    }, error => {
      controller.abort();
      throw error;
    });
  }
  window.fetch = track;

  function acceptWitness(record, event, fullText) {
    const witness = record.witness;
    if (event.goalId !== record.id) throw new Error();
    if (event.type === "state_sync") {
      witness.runId ??= event.state.runId;
      witness.status = event.state.runStatus;
      if (event.state.runId !== witness.runId) throw new Error();
    } else if (event.type === "run_status_changed" || event.type === "run_result") {
      if (event.runId !== witness.runId) throw new Error();
      if (event.type === "run_status_changed") witness.status = event.status;
      else witness.result = event.result;
    } else if (event.type === "tool_activity" || (event.type === "activity" && event.activity.kind.startsWith("tool_"))) {
      witness.tools += 1;
    } else if (event.type === "activity" && event.activity.kind === "assistant_text_delta") {
      const { sourceKey, startOffset, text } = event.activity;
      witness.sourceKey ??= sourceKey;
      if (event.runId !== witness.runId || sourceKey !== witness.sourceKey ||
          startOffset !== witness.text.length || !fullText.startsWith(witness.text + text)) throw new Error();
      witness.text += text;
    } else if (event.type === "stream_fault" || event.type === "closed") {
      throw new Error();
    }
  }

  async function watch(record, fullText) {
    if (selected !== undefined || ![...record.active].some(item => item.opened)) {
      throw new Error("Witness requires an already open Board SSE.");
    }
    selected = record;
    const controller = new AbortController();
    record.witnessController = controller;
    record.witness = { runId: null, sourceKey: null, text: "", tools: 0, result: null, status: null, error: null };
    // 不经 Board 包装层；授权头只在页面闭包内复用，不导出到验收产物。
    const timeout = window.setTimeout(() => controller.abort(), 12_000);
    let response;
    try {
      response = await nativeFetch.call(window, record.url, { headers: record.headers, signal: controller.signal });
    } finally { window.clearTimeout(timeout); }
    if (!response.ok || response.body === null || !response.headers.get("content-type")?.includes("text/event-stream")) {
      await response.body?.cancel();
      throw new Error("Independent witness could not subscribe.");
    }
    void (async () => {
      let buffer = "";
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      try {
        while (true) {
          const next = await reader.read();
          if (next.done) throw new Error();
          buffer += decoder.decode(next.value, { stream: true });
          let boundary;
          while ((boundary = /\r?\n\r?\n/.exec(buffer)) !== null) {
            const data = buffer.slice(0, boundary.index).split(/\r?\n/)
              .filter(line => line.startsWith("data:")).map(line => line.slice(5).trimStart()).join("\n");
            buffer = buffer.slice(boundary.index + boundary[0].length);
            if (data !== "") acceptWitness(record, JSON.parse(data), fullText);
          }
          if (buffer.length > 262_144) throw new Error();
        }
      } catch {
        if (!controller.signal.aborted) record.witness.error = "witness-disconnected-or-invalid";
      } finally {
        await reader.cancel().catch(() => {});
        reader.releaseLock();
      }
    })();
  }

  function runView(record) {
    const runElements = [...document.querySelectorAll("#dock-chat [data-run-id]")];
    const run = runElements.find(element => element.dataset.runId === record?.witness?.runId);
    const texts = selector => [...(run?.querySelectorAll(selector) ?? [])]
      .filter(item => item.getClientRects().length > 0 && item.scrollWidth <= item.clientWidth)
      .map(item => item.innerText.trim());
    return {
      runIds: [...new Set(runElements.map(element => element.dataset.runId))],
      rendered: run?.innerText ?? "",
      partial: texts(".message.assistant.transient-message .message-body"),
      progress: texts(".message.assistant .timeline-output-excerpt"),
      answers: texts(".message.assistant:not(.transient-message) .message-body"),
    };
  }

  // 在页面内记录第一次出现，防止 WebDriver 轮询把后续流式更新和最终答复合并为一次观测。
  function observeRecovery(record, middle) {
    const recovery = {
      middleVisibleAt: null, middleVisibility: null, middleSurface: null, postLinkFrames: [], finalReleaseAt: null,
    };
    record.recovery = recovery;
    function measure(atLink = false) {
      const { partial, progress, answers } = runView(record);
      // 重连后的阶段正文有时显示在折叠的 Progress 摘要中，不能只看 Generating。
      function surfaceOf(segment) {
        if (partial.some(text => text.includes(segment))) return "generating";
        if (progress.some(text => text.includes(segment))) return "progress";
        if (answers.some(text => text.includes(segment))) return "answer";
        return null;
      }
      const now = atLink ? record.linkedAt : window.performance.now();
      const surface = surfaceOf(middle);
      if (recovery.middleVisibleAt === null && surface !== null) {
        recovery.middleSurface = surface;
        recovery.middleVisibleAt = now;
        if (atLink) recovery.middleVisibility = "at-link";
        else if (recovery.postLinkFrames.length === 0) recovery.middleVisibility = "before-next-frame";
        else if (recovery.finalReleaseAt === null) recovery.middleVisibility = "after-next-frame";
        else recovery.middleVisibility = "after-final-release";
      }
      const frame = recovery.postLinkFrames.at(-1);
      if (frame && frame.visibleAt === null && recovery.finalReleaseAt === null &&
          record.witness.status === "running" && answers.length === 0) {
        frame.surface = surfaceOf(record.pendingText);
        if (frame.surface !== null) frame.visibleAt = now;
      }
    }
    measure(true);
    record.observer = new MutationObserver(() => measure());
    record.observer.observe(document.querySelector("#dock-chat"), {
      subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["class", "hidden", "style"],
    });
    record.measure = measure;
  }

  window.__lazyGoalBoardReconnect = async ({ kind, id, fullText, middle, next }) => {
    if (kind === "restore") {
      if (window.fetch === track) window.fetch = nativeFetch;
      for (const record of records.values()) {
        record.observer?.disconnect();
        record.witnessController?.abort();
        // 非场景订阅仍由页面拥有；只关闭场景的测试连接。
        if (record === selected) for (const lease of record.active) lease.controller.abort();
      }
      delete window.__lazyGoalBoardReconnect;
      return;
    }
    const record = records.get(id);
    if (kind === "read") {
      return {
        ...runView(record), ...record?.recovery,
        opened: record?.opened ?? 0, active: record?.active.size ?? 0, blocked: record?.blocked ?? 0,
        cutAt: record?.cutAt ?? null, openedBeforeCut: record?.openedBeforeCut ?? null,
        releasedAt: record?.releasedAt ?? null, linkedAt: record?.linkedAt ?? null, memory,
        witness: record?.witness ?? null, connection: document.querySelector("button[data-dock-connection]")?.dataset.dockConnection ?? null,
        status: document.querySelector("#dock-chat .session-state .task-state")?.textContent.trim() ?? null,
        stopVisible: [...document.querySelectorAll("#dock-chat button.stop-run")].some(item => item.getClientRects().length > 0),
        continuationReady: !!document.querySelector('#dock-chat textarea[aria-label="Continue this Goal"]:not(:disabled)'),
      };
    }
    if (record === undefined) throw new Error("The Board did not request the selected Goal SSE.");
    if (kind === "watch") return watch(record, fullText);
    if (record !== selected) throw new Error("The action is outside the isolated reconnect Goal.");
    if (kind === "cut") {
      const open = [...record.active].filter(lease => lease.opened);
      if (record.cutAt !== undefined || open.length !== 1) throw new Error("Expected exactly one open Board SSE before cutting.");
      sample("beforeCut");
      record.cutAt = window.performance.now();
      record.openedBeforeCut = record.opened;
      record.paused = true;
      open[0].controller.abort();
    } else if (kind === "allow") {
      if (!record.paused || record.blocked === 0) throw new Error("The Board has not attempted a gated retry.");
      sample("duringGap");
      record.releasedAt = window.performance.now();
      record.paused = false;
    } else if (kind === "linked") {
      if (record.releasedAt === undefined || record.opened <= record.openedBeforeCut) {
        throw new Error("No new Board SSE has opened.");
      }
      record.linkedAt = window.performance.now();
      observeRecovery(record, middle);
      sample("afterLink");
    } else if (kind === "release-next" || kind === "release-final") {
      record.measure();
      if (kind === "release-next") {
        record.pendingText = next;
        record.recovery.postLinkFrames.push({ releasedAt: window.performance.now(), visibleAt: null, surface: null });
      } else record.recovery.finalReleaseAt = window.performance.now();
    } else if (kind === "terminal") {
      record.measure();
      record.observer.disconnect();
      sample("afterTerminal");
    } else throw new Error("Unknown reconnect probe command.");
  };
}

// 也序列化到页面：WDIO 和 Dot 的 Chromium 验收共用探针。
export function boardReconnectCommand(command) {
  return window.__lazyGoalBoardReconnect?.(command);
}

export function validateReconnectGap(evidence, runId, firstText, prefix) {
  assert.ok(evidence.cutAt !== null && evidence.active === 0 &&
    evidence.blocked > 0 && evidence.opened === evidence.openedBeforeCut,
  "the real Board subscription must be absent while its retry is gated");
  assert.equal(evidence.connection, "reconnecting");
  assert.equal(evidence.witness?.runId, runId);
  assert.equal(evidence.witness?.status, "running");
  assert.equal(evidence.witness?.result, null);
  assert.equal(evidence.witness?.text, prefix, "the same Run must emit the distinct middle frame during the gap");
  assert.equal(evidence.witness?.tools, 0);
  const gapText = prefix.slice(firstText.length).trim();
  assert.ok(evidence.rendered.includes(firstText) && !evidence.rendered.includes(gapText) &&
    evidence.partial.length <= 1 && evidence.partial.every(text => firstText.startsWith(text)) &&
    evidence.answers.length === 0, "the disconnected Board must show only the observed prefix");
}

export function validateReconnectFinal(evidence, snapshot, runId, segments) {
  const expected = segments.join("");
  assert.equal(evidence.witness?.runId, runId);
  assert.equal(evidence.witness?.status, "completed");
  if (evidence.witness?.result !== null) assert.equal(evidence.witness?.result, "completed");
  assert.equal(evidence.witness?.tools, 0);
  assert.equal(evidence.witness?.text, expected, "the wire text must be complete and ordered");
  assert.deepEqual(evidence.runIds, [runId]);
  assert.deepEqual(evidence.partial, []);
  assert.deepEqual(evidence.answers, [expected]);
  let previous = -1;
  for (const segment of segments.map(text => text.trim())) {
    const position = evidence.rendered.indexOf(segment);
    assert.ok(position > previous && evidence.rendered.lastIndexOf(segment) === position,
      "each segment must appear once and in order in the visible Run");
    previous = position;
  }
  assert.equal(evidence.status, "Finished");
  assert.equal(evidence.stopVisible, false);
  assert.equal(evidence.continuationReady, true);
  assert.equal(snapshot.state.run.id, runId);
  assert.equal(snapshot.state.run.status, "completed");
  assert.ok((snapshot.state.completedRuns ?? []).every(run => run.runId === runId),
    "persistent history must not contain another Run");
  assert.deepEqual(snapshot.state.messages.filter(message => message.role === "assistant" && message.purpose === "answer")
    .map(message => [message.runId, message.content]), [[runId, expected]]);
}

export function reconnectDiagnostics({ evidence, mode, receipts }) {
  assert.ok(Number.isFinite(evidence.middleVisibleAt), "The missing frame must be visible by the final answer.");
  assert.equal(evidence.postLinkFrames.length, 2);
  const postLinkFrames = evidence.postLinkFrames.map(frame => frame.surface);
  const { afterTerminal, afterLink, duringGap, beforeCut } = evidence.memory;
  const heap = [beforeCut, duringGap, afterLink, afterTerminal].every(Number.isSafeInteger)
    ? {
        status: "available", unit: "bytes", source: "performance.memory.usedJSHeapSize",
        scope: "estimated Board browser JS heap, not process RSS or peak",
        absolute: { beforeCut, duringGap, afterLink, afterTerminal },
        deltaFromBeforeCut: { duringGap: duringGap - beforeCut, afterLink: afterLink - beforeCut,
          afterTerminal: afterTerminal - beforeCut },
      }
    : { status: "unsupported", source: "performance.memory.usedJSHeapSize", unit: "bytes" };
  return {
    schemaVersion: 1, scenario: "board-sse-reconnect", fixtureVersion: 1, mode, model: "offline-scripted",
    host: { platform: process.platform, architecture: process.arch, nodeVersion: process.version },
    time: {
      source: "browser performance.now()", unit: "ms",
      cutToAllow: evidence.releasedAt - evidence.cutAt,
      allowToLinked: evidence.linkedAt - evidence.releasedAt,
      cutToLinked: evidence.linkedAt - evidence.cutAt,
      linkedToMiddle: evidence.middleVisibleAt - evidence.linkedAt,
    },
    board: { openedBeforeCut: evidence.openedBeforeCut, openedAfterRecovery: evidence.opened,
      gatedRetries: evidence.blocked, middleVisibleWhenLinked: evidence.middleVisibility === "at-link",
      middleVisibility: evidence.middleVisibility, middleSurface: evidence.middleSurface,
      postLinkFrames, streamingAfterLink: postLinkFrames.every(surface => surface !== null) },
    invariants: { sameRun: true, middleEmittedDuringGap: true, postLinkEmittedWhileRunning: true, ...receipts,
      observedToolEvents: evidence.witness.tools },
    rendererHeap: heap,
  };
}

/** 只保存探针实际读到的状态与计数，不保存文本、请求头、URL 或身份。 */
function reconnectEvidence({ mode, status, phase, observed, originalRunId, postLinkEmittedWhileRunning }) {
  const witness = observed?.witness;
  return {
    schemaVersion: 1, scenario: "board-sse-reconnect", fixtureVersion: 1, mode, status, phase,
    observation: observed ? {
      connection: observed.connection,
      opened: observed.opened, active: observed.active, gatedRetries: observed.blocked,
      cutAt: observed.cutAt, releasedAt: observed.releasedAt, linkedAt: observed.linkedAt,
      middleVisibleAt: observed.middleVisibleAt, middleVisibility: observed.middleVisibility,
      middleSurface: observed.middleSurface, postLinkFrames: observed.postLinkFrames, finalReleaseAt: observed.finalReleaseAt,
      postLinkEmittedWhileRunning,
      visibleRuns: observed.runIds.length, visibleAnswers: observed.answers.length,
      witness: witness ? {
        status: witness.status, result: witness.result, toolEvents: witness.tools,
        textCharacters: witness.text.length,
        sameRun: originalRunId === undefined ? null : witness.runId === originalRunId,
      } : null,
    } : null,
  };
}

/** 两个重连后增量分开放行，只有在下一段放行前可见才计为一次流式更新。 */
export async function runBoardReconnect({ fixture, projectId, evaluate, createGoal, snapshot, reportPath, evidencePath, mode, capture }) {
  const replay = modelScenario.createReconnectModelScenario(fixture);
  const [first, middle, next, following, last] = fixture.frames;
  const prefix = first.text + middle.text;
  const segments = fixture.frames.map(frame => frame.text);
  const expected = segments.join("");
  let id, originalRunId, observed;
  let postLinkEmittedWhileRunning = false;
  let phase = "install-probe";
  let installed = false;
  const command = (kind, args) => evaluate(boardReconnectCommand, { kind, id, ...args });
  const read = async () => {
    observed = await command("read");
    return observed;
  };
  async function saveEvidence(status) {
    if (evidencePath === undefined) return;
    const partial = evidencePath + ".partial";
    const data = reconnectEvidence({ mode, status, phase, observed, originalRunId, postLinkEmittedWhileRunning });
    await writeFile(partial, JSON.stringify(data, null, 2) + "\n", { mode: 0o600 });
    await rename(partial, evidencePath);
  }
  const wait = (predicate, message, timeoutMs = 12_000) => waitFor(async () => {
    replay.assertHealthy();
    const data = await read();
    assert.equal(data.witness?.error ?? null, null, "the separate real SSE witness must stay connected");
    return predicate(data);
  }, { timeoutMs, message });

  try {
    await evaluate(installBoardReconnectProbe, projectId);
    installed = true;
    phase = "create-goal";
    id = await createGoal(fixture);
    assert.ok(id, "Goal creation must return the new Goal identity");
    phase = "initial-subscription";
    await wait(data => data.connection === "linked" && data.opened === 1 && replay.accepted("stream"),
      "The Board must open its first real SSE and the one model stream must start.");
    phase = "witness-sync";
    await command("watch", { fullText: expected });
    await wait(data => data.witness?.status === "running", "The witness must sync to the running Goal.");
    const initial = await read();
    const runId = initial.witness.runId;
    assert.ok(runId);
    originalRunId = runId;
    const firstSnapshot = await snapshot(id);
    assert.equal(firstSnapshot.definition.title, fixture.title);
    assert.equal(firstSnapshot.state.run.id, runId);

    phase = "first-frame";
    await writeFile(first.release, "");
    await wait(data => data.partial.length === 1 && data.partial[0] === first.text &&
      data.witness?.text === first.text && data.stopVisible, "The first frame must be visibly streamed before the drop.");
    await capture?.("before-cut");

    // 先落盘已确认的首帧，再开始浏览器计时；计时段内不写诊断文件。
    await saveEvidence("running");
    phase = "disconnect";
    await command("cut");
    await wait(data => data.connection === "reconnecting" && data.active === 0 && data.blocked > 0,
      "The opened Board SSE must be aborted and its retry gated.");
    phase = "middle-frame";
    await writeFile(middle.release, "");
    await wait(data => data.witness?.text === prefix, "The original Run must emit the middle frame during the gap.");
    const gap = await read();
    validateReconnectGap(gap, runId, first.text, prefix);
    assert.equal(replay.outcome("stream"), undefined, "The model stream must remain active during the gap.");
    await capture?.("during-gap");

    phase = "relink";
    await command("allow");
    await wait(data => data.connection === "linked" && data.opened === gap.opened + 1,
      "The actual Board retry must receive a fresh authoritative sync.");
    await command("linked", { middle: middle.text.trim() });
    const linked = await read();
    assert.equal(linked.witness.status, "running");
    assert.equal(linked.witness.runId, runId);
    assert.equal(replay.outcome("stream"), undefined);
    assert.deepEqual(linked.runIds, [runId]);
    assert.ok(linked.partial.every(text => prefix.startsWith(text)) && linked.partial.length <= 1);
    await capture?.("relinked");

    // 先给缺失内容单独的补显机会，再放行非终态增量。末段在见证增量后继续扣留，避免用终答证明流式恢复。
    phase = "post-link-frame";
    await delay(500);
    let continued = prefix;
    for (const [index, frame] of [next, following].entries()) {
      phase = `post-link-frame-${index + 1}`;
      continued += frame.text;
      await command("release-next", { next: frame.text.trim() });
      await writeFile(frame.release, "");
      await wait(data => data.witness?.text === continued, "The original Run must stream a new frame after relinking.");
      await delay(1_000);
      const streaming = await read();
      assert.equal(streaming.connection, "linked");
      assert.equal(streaming.active, 1);
      assert.equal(streaming.witness.runId, runId);
      assert.equal(streaming.witness.status, "running");
      assert.equal(streaming.witness.result, null);
      assert.equal(streaming.witness.text, continued);
      assert.equal(streaming.witness.error, null);
      assert.equal(replay.outcome("stream"), undefined);
      assert.deepEqual(streaming.runIds, [runId]);
      assert.deepEqual(streaming.answers, []);
      await capture?.(phase);
    }
    postLinkEmittedWhileRunning = true;

    phase = "terminal-answer";
    await command("release-final");
    await writeFile(last.release, "");
    await wait(data => data.witness?.status === "completed" && data.status === "Finished" && data.answers.length > 0 && data.partial.length === 0,
    "The witness and Board must finish and replace transient text with the committed answer.");
    await command("terminal");
    const final = await read();
    const committed = await snapshot(id);
    validateReconnectFinal(final, committed, runId, segments);
    replay.assertComplete();
    await capture?.("finished");
    // Once-only model receipts reject duplicates; count the accepted calls, not stream frames.
    const receipts = {
      namingRequests: Number(replay.accepted("title")),
      modelStreams: Number(replay.accepted("stream")),
      persistedAnswers: committed.state.messages.filter(message =>
        message.role === "assistant" && message.purpose === "answer").length,
    };
    phase = "write-sample";
    const report = reconnectDiagnostics({ evidence: final, mode, receipts });
    if (reportPath !== undefined) await writeFile(reportPath, JSON.stringify(report, null, 2) + "\n");
    phase = "complete";
    await saveEvidence("verified");
    return report;
  } catch (error) {
    // 原始失败由 WDIO 记录；证据文件无法写入时，不以写盘异常覆盖原始失败。
    await saveEvidence("failed").catch(() => {});
    throw error;
  } finally {
    // 放行缺失 gate 后再退出，避免失败时留下挂起测试模型或监听器。
    if (installed) {
      try {
        await Promise.all(fixture.frames.map(frame => writeFile(frame.release, "", { flag: "a" })));
      } finally { await command("restore"); }
    }
  }
}
