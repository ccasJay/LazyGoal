const TIMING_FIELDS = ["cutToAllow", "allowToLinked", "cutToLinked", "linkedToMiddle"];
const MIDDLE_VISIBILITIES = ["at-link", "before-next-frame", "after-next-frame", "after-final-release"];

function matchesTiming(recorded, measured) {
  return Math.abs(recorded - measured) <= Number.EPSILON * Math.max(1, Math.abs(recorded), Math.abs(measured)) * 4;
}

function median(values) {
  const sorted = values.toSorted((a, b) => a - b);
  const half = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
}

export function validateSample(sample) {
  const { invariants: facts, board, time } = sample;
  if (sample.schemaVersion !== 1 || sample.scenario !== "board-sse-reconnect" ||
      sample.fixtureVersion !== 1 || sample.mode !== "macos-native-wdio" || sample.model !== "offline-scripted" ||
      facts?.sameRun !== true || facts?.middleEmittedDuringGap !== true ||
      facts?.namingRequests !== 1 || facts?.modelStreams !== 1 || facts?.persistedAnswers !== 1 ||
      facts?.observedToolEvents !== 0 || facts?.postLinkEmittedWhileRunning !== true ||
      board?.openedBeforeCut !== 1 || board?.openedAfterRecovery !== 2 ||
      !Number.isSafeInteger(board?.gatedRetries) || board.gatedRetries < 1 ||
      !MIDDLE_VISIBILITIES.includes(board.middleVisibility) ||
      board.middleVisibleWhenLinked !== (board.middleVisibility === "at-link") ||
      (board.middleVisibleWhenLinked && time?.linkedToMiddle !== 0) ||
      !["generating", "progress", "answer"].includes(board.middleSurface) ||
      (board.middleSurface === "answer" && board.middleVisibility !== "after-final-release") ||
      !Array.isArray(board.postLinkFrames) || board.postLinkFrames.length !== 2 ||
      !board.postLinkFrames.every(surface => [null, "generating", "progress"].includes(surface)) ||
      board.streamingAfterLink !== board.postLinkFrames.every(surface => surface !== null) ||
      time?.unit !== "ms" || TIMING_FIELDS.some(key => !Number.isFinite(time[key]) || time[key] < 0)) {
    throw new Error("A native reconnect sample is missing verified scenario evidence.");
  }
}

function ordered(...points) {
  return points.every((point, i) => Number.isFinite(point) && point >= 0 && (i === 0 || point >= points[i - 1]));
}

function matchesFrame(frame, surface, deadline) {
  if (frame?.surface !== surface) return false;
  return surface === null ? frame.visibleAt === null : ordered(frame.releasedAt, frame.visibleAt, deadline);
}

export function validateEvidence({ board, time, scenario, fixtureVersion, mode }, evidence) {
  const observation = evidence.observation;
  if (evidence.schemaVersion !== 1 || evidence.scenario !== scenario ||
      evidence.fixtureVersion !== fixtureVersion || evidence.mode !== mode ||
      evidence.status !== "verified" || evidence.phase !== "complete" ||
      observation?.opened !== board.openedAfterRecovery || observation.visibleRuns !== 1 ||
      observation.visibleAnswers !== 1 || observation.witness?.sameRun !== true ||
      observation.postLinkEmittedWhileRunning !== true || observation.middleVisibility !== board.middleVisibility ||
      observation.middleSurface !== board.middleSurface ||
      !Array.isArray(observation.postLinkFrames) || observation.postLinkFrames.length !== 2) {
    throw new Error("The native reconnect evidence is incomplete or inconsistent.");
  }

  const { cutAt, releasedAt, linkedAt, middleVisibleAt, finalReleaseAt } = observation;
  const [first, second] = observation.postLinkFrames;
  if (!ordered(cutAt, releasedAt, linkedAt, first?.releasedAt, second?.releasedAt, finalReleaseAt) ||
      !matchesFrame(first, board.postLinkFrames[0], second.releasedAt) ||
      !matchesFrame(second, board.postLinkFrames[1], finalReleaseAt)) {
    throw new Error("The native reconnect frame evidence is incomplete or inconsistent.");
  }

  // 同一毫秒内也可能依次发生放行和 DOM 更新，以页面记录的阶段区分边界。
  const phases = {
    "at-link": middleVisibleAt === linkedAt,
    "before-next-frame": ordered(linkedAt, middleVisibleAt, first.releasedAt),
    "after-next-frame": ordered(first.releasedAt, middleVisibleAt, finalReleaseAt),
    "after-final-release": ordered(finalReleaseAt, middleVisibleAt),
  };
  if (!phases[board.middleVisibility] ||
      !matchesTiming(time.cutToAllow, releasedAt - cutAt) ||
      !matchesTiming(time.allowToLinked, linkedAt - releasedAt) ||
      !matchesTiming(time.cutToLinked, linkedAt - cutAt) ||
      !matchesTiming(time.linkedToMiddle, middleVisibleAt - linkedAt)) {
    throw new Error("The native reconnect sample does not match its observed timing or visibility phase.");
  }
}

function observationSummary(attempts) {
  const samples = attempts.filter(attempt => attempt.status === "passed" && attempt.sample !== undefined)
    .map(attempt => attempt.sample);
  return {
    sampleCount: samples.length,
    streamingAfterLinkPassed: samples.filter(sample => sample.board.streamingAfterLink).length,
    middleVisibilityCounts: Object.fromEntries(MIDDLE_VISIBILITIES.map(phase => [
      phase, samples.filter(sample => sample.board.middleVisibility === phase).length,
    ])),
  };
}

export function timingSummary(attempts, requested) {
  const observations = observationSummary(attempts);
  if (attempts.length !== requested || attempts.some(attempt => attempt.status !== "passed")) {
    return { status: "not-aggregated", reason: "incomplete-samples", observations };
  }
  if (attempts.length < 3) return { status: "not-aggregated", reason: "fewer-than-three-samples", observations };
  const build = attempts[0].build;
  if (typeof build?.headSha !== "string" || typeof build?.builtAt !== "string" ||
      attempts.some(({ build: current, headSha, workingTreeDirty }) =>
        current?.builtAt !== build.builtAt || current.headSha !== build.headSha ||
        current.workingTreeDirty !== false || workingTreeDirty !== false || headSha !== build.headSha)) {
    return { status: "not-aggregated", reason: "unverified-identical-clean-build", observations };
  }
  return {
    status: "median", unit: "ms", sampleCount: attempts.length,
    observations,
    values: Object.fromEntries(TIMING_FIELDS.map(key => [key, median(attempts.map(attempt => attempt.sample.time[key]))])),
  };
}
