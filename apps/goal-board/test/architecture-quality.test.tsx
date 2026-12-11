import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { BrowserArchitectureQualityFunction } from "../../../packages/web-contracts/src/index";
import { ArchitectureQualityBrief, ArchitectureQualityReport, QualityMarks } from "../src/archviewer/ArchitectureQuality";
import type { ArchitectureNode } from "../src/archviewer/architecture-graph";
import { addFileQuality, createQualitySummary } from "../src/archviewer/quality-summary";

(globalThis as { React?: typeof React }).React = React;

const current: BrowserArchitectureQualityFunction = {
  name: "settleInvoice",
  line: 2,
  coverage: { tool: "c8", freshness: "current", complexity: 9, ratio: 0.25, kind: "branch", crap: 43.171875 },
  mutation: { freshness: "current", killed: 8, survived: 4, uncovered: 3, sites: 16 },
};

const old: BrowserArchitectureQualityFunction = {
  name: "nextInvoiceId",
  line: 12,
  coverage: { tool: "crapper", freshness: "unknown", complexity: 7, ratio: 0.2, crap: 50 },
  mutation: { freshness: "stale", killed: 1, survived: 0, uncovered: 0, sites: 1 },
};

const base: ArchitectureNode = {
  id: "src/table.ts", label: "table", kind: "file", detail: "src/table.ts", hasChildren: false, fileCount: 1,
};

function withReport(rows: readonly BrowserArchitectureQualityFunction[]): ArchitectureNode {
  const quality = createQualitySummary();
  addFileQuality(quality, rows);
  return { ...base, quality, qualityFiles: [{ path: base.id, componentId: "src", quality: rows }] };
}

function report(node: ArchitectureNode, diagnostics: string[] = []) {
  return renderToStaticMarkup(React.createElement(ArchitectureQualityReport, { node, diagnostics }));
}

test("the two compact canvas marks are a single accessible dialog trigger", () => {
  const summary = withReport([current, old]).quality!;
  const marks = renderToStaticMarkup(React.createElement(QualityMarks, { title: "table", summary, onOpen: () => {} }));
  assert.equal(marks.match(/<button/g)?.length, 1);
  assert.match(marks, /aria-haspopup="dialog" aria-label="Open quality details for table"/);
  assert.match(marks, /CRAP mean \+ standard deviation: 43\.2/);
  assert.match(marks, /Mutation score: 67% of executed sites/);

  const oldOnly = renderToStaticMarkup(React.createElement(QualityMarks, {
    title: "table", summary: withReport([old]).quality!, onOpen: () => {},
  }));
  assert.match(oldOnly, /No source-matched CRAP score/);
  assert.doesNotMatch(oldOnly, /50\.0|100%/);
});

test("the dialog table groups all six metrics and marks excluded raw results", () => {
  const html = report(withReport([current, old]));
  assert.match(html, /scope="colgroup" colSpan="3">CRAP/);
  assert.match(html, /scope="colgroup" colSpan="3">Mutation/);
  assert.match(html, /25% branch coverage/);
  assert.match(html, /CRAP unverified · Mutation stale/);
  assert.match(html, />C unverified · M stale</);
  assert.match(html, /Stale or unverified values aren’t scored/);
  assert.match(html, /data-quality-freshness="unknown"[^>]*>50\.0</);
  assert.match(html, /data-quality-freshness="stale"[^>]*>1</);
  assert.match(html, /8 killed · 4 survived · 3 uncovered/);
  assert.match(html, /1 site not evaluated/);
});

test("missing reports have no click target, fake metrics, or empty table", () => {
  const html = report(base);
  const brief = renderToStaticMarkup(React.createElement(ArchitectureQualityBrief, {
    node: base, hasDiagnostics: false, onOpen: () => {},
  }));
  assert.match(html, /No quality report for this item\./);
  assert.doesNotMatch(html, /<table|Run tests/);
  assert.match(brief, /No quality report/);
  assert.doesNotMatch(brief, /<button/);
});

test("zero mutation sites are distinct from a missing report or a passing score", () => {
  const html = report(withReport([{
    name: "value", line: 1, mutation: { freshness: "current", killed: 0, survived: 0, uncovered: 0, sites: 0 },
  }]), ["1 invalid report"]);
  assert.match(html, /colSpan="3"[^>]*>No mutation sites</);
  assert.match(html, /Reports incomplete: 1 invalid report\./);
  assert.doesNotMatch(html, /0%|100%|No mutation report/);
});

test("metadata is collapsed after the numeric table; only multiple report files are grouped", () => {
  const node = withReport([current]);
  const single = report(node);
  const info = single.indexOf('<details class="architecture-quality-info">');
  assert.ok(info > single.indexOf("</table>") && !single.slice(0, info).includes("Risk 43.2"));
  assert.match(single.slice(info), /Report info[\s\S]*mean \+ standard deviation/);
  assert.doesNotMatch(single, /scope="rowgroup"/);

  const otherFile = { path: "src/nested/other.ts", componentId: "src", quality: [old] };
  const component = { ...node, id: "src", kind: "component" as const,
    qualityFiles: [...node.qualityFiles!, otherFile], fileCount: 2 };
  const grouped = report(component);
  assert.match(grouped, /scope="rowgroup"[^>]*><code title="src\/table.ts">table.ts/);
  assert.match(grouped, /scope="rowgroup"[^>]*><code title="src\/nested\/other.ts">nested\/other.ts/);
});
