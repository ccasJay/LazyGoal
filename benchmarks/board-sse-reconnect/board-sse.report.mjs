const TIMING_FIELDS = ["cutToAllow", "allowToLinked", "cutToLinked"];

function median(values) {
  const sorted = values.toSorted((a, b) => a - b);
  const half = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
}

export function validateSample(sample) {
  const facts = sample.invariants;
  if (sample.schemaVersion !== 1 || sample.scenario !== "board-sse-reconnect" ||
      sample.fixtureVersion !== 1 || sample.mode !== "macos-native-wdio" || sample.model !== "offline-scripted" ||
      facts?.sameRun !== true || facts?.middleEmittedDuringGap !== true ||
      facts?.namingRequests !== 1 || facts?.modelStreams !== 1 || facts?.persistedAnswers !== 1 ||
      facts?.observedToolEvents !== 0 || sample.board?.openedBeforeCut !== 1 ||
      sample.board?.openedAfterRecovery !== 2 || !Number.isSafeInteger(sample.board?.gatedRetries) ||
      sample.board.gatedRetries < 1 || typeof sample.board.middleVisibleWhenLinked !== "boolean" ||
      sample.time?.unit !== "ms" || TIMING_FIELDS.some(key => !Number.isFinite(sample.time[key]) || sample.time[key] < 0)) {
    throw new Error("A native reconnect sample is missing verified scenario evidence.");
  }
}

export function timingSummary(attempts, requested) {
  if (attempts.length !== requested || attempts.some(attempt => attempt.status !== "passed")) {
    return { status: "not-aggregated", reason: "incomplete-samples" };
  }
  if (attempts.length < 3) return { status: "not-aggregated", reason: "fewer-than-three-samples" };
  const build = attempts[0].build;
  if (typeof build?.headSha !== "string" || typeof build?.builtAt !== "string" ||
      attempts.some(({ build: current, headSha, workingTreeDirty }) =>
        current?.builtAt !== build.builtAt || current.headSha !== build.headSha ||
        current.workingTreeDirty !== false || workingTreeDirty !== false || headSha !== build.headSha)) {
    return { status: "not-aggregated", reason: "unverified-identical-clean-build" };
  }
  return {
    status: "median", unit: "ms", sampleCount: attempts.length,
    values: Object.fromEntries(TIMING_FIELDS.map(key => [key, median(attempts.map(attempt => attempt.sample.time[key]))])),
  };
}
