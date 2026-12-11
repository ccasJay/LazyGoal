import type { BrowserArchitectureQualityFunction } from "../../../../packages/web-contracts/src/index";

export type QualityTone = "good" | "watch" | "risk" | "neutral";

export function createQualitySummary() {
  return {
    files: 0,
    operations: 0,
    crap: { functions: 0, total: 0, totalSquares: 0, maximum: 0, unverified: 0, stale: 0 },
    mutation: { functions: 0, killed: 0, survived: 0, uncovered: 0, sites: 0, unverified: 0, stale: 0 },
  };
}

export type ArchitectureQualitySummary = ReturnType<typeof createQualitySummary>;

export function addFileQuality(summary: ArchitectureQualitySummary, rows: readonly BrowserArchitectureQualityFunction[]): void {
  if (rows.length === 0) return;
  summary.files += 1;
  summary.operations += rows.length;
  for (const row of rows) {
    const coverage = row.coverage;
    if (coverage?.crap !== undefined) {
      if (coverage.freshness === "stale") summary.crap.stale += 1;
      else if (coverage.freshness === "unknown") summary.crap.unverified += 1;
      else {
        summary.crap.functions += 1;
        summary.crap.total += coverage.crap;
        summary.crap.totalSquares += coverage.crap ** 2;
        summary.crap.maximum = Math.max(summary.crap.maximum, coverage.crap);
      }
    }
    const mutation = row.mutation;
    if (mutation === undefined) continue;
    if (mutation.freshness === "stale") summary.mutation.stale += 1;
    else if (mutation.freshness === "unknown") summary.mutation.unverified += 1;
    else {
      summary.mutation.functions += 1;
      summary.mutation.killed += mutation.killed;
      summary.mutation.survived += mutation.survived;
      summary.mutation.uncovered += mutation.uncovered;
      summary.mutation.sites += mutation.sites;
    }
  }
}

export function crapStatistics(summary: ArchitectureQualitySummary["crap"]) {
  if (summary.functions === 0) return undefined;
  const mean = summary.total / summary.functions;
  const deviation = Math.sqrt(Math.max(0, summary.totalSquares / summary.functions - mean ** 2));
  return { mean, deviation, risk: mean + deviation, maximum: summary.maximum };
}

export function mutationRatio(mutation: { killed: number; survived: number }): number | undefined {
  const executed = mutation.killed + mutation.survived;
  return executed === 0 ? undefined : mutation.killed / executed;
}

export function crapTone(score: number | undefined): QualityTone {
  return score === undefined ? "neutral" : score <= 8 ? "good" : score <= 12 ? "watch" : "risk";
}

export function mutationTone(ratio: number | undefined): QualityTone {
  return ratio === undefined ? "neutral" : ratio > 0.9 ? "good" : ratio > 0.8 ? "watch" : "risk";
}

export const percent = (ratio: number) => `${Math.round(ratio * 100)}%`;
