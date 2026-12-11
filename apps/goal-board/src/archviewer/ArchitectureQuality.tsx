import { useRef } from "react";
import { ArrowUpRight, ChevronRight, X } from "lucide-react";

import type {
  BrowserArchitectureCrapFreshness,
  BrowserArchitectureQualityFunction,
} from "../../../../packages/web-contracts/src/index";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "../components/ui/dialog";
import { formatCrapScore, type ArchitectureNode } from "./architecture-graph";
import {
  crapStatistics, crapTone, mutationRatio, mutationTone, percent, type ArchitectureQualitySummary,
} from "./quality-summary";

type OpenQuality = (trigger: HTMLButtonElement) => void;

export function QualityMarks({ summary, title, onOpen }: {
  readonly summary: ArchitectureQualitySummary;
  readonly title: string;
  readonly onOpen: OpenQuality;
}) {
  const c = crapStatistics(summary.crap)?.risk;
  const m = mutationRatio(summary.mutation);
  const hasMutation = summary.mutation.functions + summary.mutation.stale + summary.mutation.unverified > 0;
  const hasCrap = c !== undefined || summary.crap.stale + summary.crap.unverified > 0 || !hasMutation;
  const name = `Open quality details for ${title}`;
  return (
    <button type="button" className="architecture-quality-marks" aria-haspopup="dialog"
      aria-label={name} title={name} onClick={(event) => onOpen(event.currentTarget)}>
      {hasCrap && (
        <span aria-hidden="true" data-quality-metric="crap" data-quality-tone={crapTone(c)}
          title={c === undefined ? "No source-matched CRAP score" : `CRAP mean + standard deviation: ${formatCrapScore(c)}`}>C</span>
      )}
      {hasMutation && (
        <span aria-hidden="true" data-quality-metric="mutation" data-quality-tone={mutationTone(m)}
          title={m === undefined ? "No source-matched executed-mutation score" : `Mutation score: ${percent(m)} of executed sites`}>M</span>
      )}
    </button>
  );
}

export function ArchitectureQualityBrief({ node, hasDiagnostics, onOpen }: {
  readonly node: ArchitectureNode;
  readonly hasDiagnostics: boolean;
  readonly onOpen: OpenQuality;
}) {
  const summary = node.quality;
  const c = summary === undefined ? undefined : crapStatistics(summary.crap)?.risk;
  const m = summary === undefined ? undefined : mutationRatio(summary.mutation);
  const title = node.moduleSummary?.title ?? node.label;
  return (
    <div className="architecture-quality-brief">
      <p>
        {summary === undefined ? "No quality report" : c === undefined && m === undefined ? "No verified quality score" : (
          <>
            {c !== undefined && <span>CRAP <strong>{formatCrapScore(c)}</strong></span>}
            {c !== undefined && m !== undefined && " · "}
            {m !== undefined && <span>Mutation <strong>{percent(m)}</strong></span>}
          </>
        )}
      </p>
      {(summary !== undefined || hasDiagnostics) && (
        <button type="button" aria-haspopup="dialog" aria-label={`Open quality details for ${title}`}
          onClick={(event) => onOpen(event.currentTarget)}>
          Details <ArrowUpRight size={12} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

function freshnessLabel(freshness: BrowserArchitectureCrapFreshness): string {
  return freshness === "current" ? "Source matched" : freshness === "stale" ? "Source changed" : "Source unverified";
}

function staleLabel(freshness: BrowserArchitectureCrapFreshness | undefined): string {
  return freshness === "stale" ? "stale" : freshness === "unknown" ? "unverified" : "";
}

function siteCount(count: number): string {
  return `${count} ${count === 1 ? "site" : "sites"}`;
}

const QUALITY_NODE_KIND: Readonly<Record<ArchitectureNode["kind"], string>> = {
  group: "Group", component: "Component", directory: "Directory", file: "File", external: "External crate",
};

export function ArchitectureQualityDialog({ node, path, diagnostics, onClose, onRestoreFocus }: {
  readonly node: ArchitectureNode | undefined;
  readonly path: string | undefined;
  readonly diagnostics: readonly string[];
  readonly onClose: () => void;
  readonly onRestoreFocus: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  return (
    <Dialog open={node !== undefined} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="architecture-quality-dialog" overlayClassName="architecture-quality-backdrop"
        showCloseButton={false}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          heading.current?.focus({ preventScroll: true });
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          onRestoreFocus();
        }}>
        {node !== undefined && (
          <>
            <header className="architecture-quality-dialog-bar">
              <DialogTitle ref={heading} tabIndex={-1}>
                {node.moduleSummary?.title ?? node.label}<span className="sr-only"> quality details</span>
              </DialogTitle>
              <DialogClose className="architecture-quality-close" aria-label="Close quality details">
                <X size={16} aria-hidden="true" />
              </DialogClose>
            </header>
            <div className="architecture-quality-dialog-body">
              <DialogDescription className="sr-only">{QUALITY_NODE_KIND[node.kind]}: {path ?? node.id}</DialogDescription>
              <ArchitectureQualityReport node={node} path={path ?? node.id} diagnostics={diagnostics} />
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function ArchitectureQualityReport({ node, path = node.id, diagnostics }: {
  readonly node: ArchitectureNode;
  readonly path?: string;
  readonly diagnostics: readonly string[];
}) {
  const summary = node.quality;
  const files = node.qualityFiles ?? [];
  const showFileGroups = files.length > 1;
  const excludesScores = summary !== undefined && summary.crap.stale + summary.crap.unverified
    + summary.mutation.stale + summary.mutation.unverified > 0;
  return (
    <>
      {summary === undefined ? (
        <p className="architecture-quality-no-report">No quality report for this item.</p>
      ) : files.length > 0 && (
        <div className="architecture-quality-table-scroll" tabIndex={0} aria-label="Scrollable function quality results" role="region">
          <table className="architecture-quality-table">
            <caption className="sr-only">Function quality results</caption>
            <colgroup><col className="architecture-quality-function-col" /></colgroup>
            <colgroup span={3} />
            <colgroup span={3} />
            <thead>
              <tr>
                <th scope="col" rowSpan={2}>Function</th>
                <th scope="colgroup" colSpan={3}>CRAP</th>
                <th scope="colgroup" colSpan={3}>Mutation</th>
              </tr>
              <tr>
                <th scope="col">CRAP</th>
                <th scope="col"><abbr title="Cyclomatic complexity">CC</abbr></th>
                <th scope="col"><abbr title="Coverage">Cov</abbr></th>
                <th scope="col">Killed</th>
                <th scope="col">Survived</th>
                <th scope="col">Uncovered</th>
              </tr>
            </thead>
            {files.map((file) => (
              <tbody key={file.path}>
                {showFileGroups && (
                  <tr className="architecture-quality-file-row">
                    <th scope="rowgroup" colSpan={7}>
                      <code title={file.path}>{file.path.startsWith(`${path}/`) ? file.path.slice(path.length + 1) : file.path}</code>
                    </th>
                  </tr>
                )}
                {file.quality?.map((row, index) => (
                  <QualityTableRow key={`${row.line}:${row.owner ?? ""}:${row.name}:${index}`} row={row} />
                ))}
              </tbody>
            ))}
          </table>
        </div>
      )}
      {(summary !== undefined || diagnostics.length > 0) && (
        <details className="architecture-quality-info">
          <summary>
            <ChevronRight size={12} aria-hidden="true" />
            <span>Report info</span>
            {excludesScores ? <small>Stale or unverified values aren’t scored</small>
              : diagnostics.length > 0 && <small>Reports incomplete</small>}
          </summary>
          <div className="architecture-quality-info-content">
            <p className="architecture-quality-location"><code>{path}</code><span>{QUALITY_NODE_KIND[node.kind]}</span></p>
            {files.length === 1 && files[0] !== undefined && files[0].path !== path && (
              <p className="architecture-quality-location">Reported file <code>{files[0].path}</code></p>
            )}
            {summary !== undefined && <QualityTotals summary={summary} fileCount={node.fileCount} />}
            {diagnostics.length > 0 && (
              <p className="architecture-quality-note">Reports incomplete: {diagnostics.join(", ")}.</p>
            )}
          </div>
        </details>
      )}
    </>
  );
}

function QualityTotals({ summary, fileCount }: { readonly summary: ArchitectureQualitySummary; readonly fileCount: number }) {
  const c = crapStatistics(summary.crap);
  const m = mutationRatio(summary.mutation);
  const { mutation } = summary;
  const excluded = [
    summary.crap.stale > 0 ? `${summary.crap.stale} stale CRAP` : "",
    summary.crap.unverified > 0 ? `${summary.crap.unverified} unverified CRAP` : "",
    mutation.stale > 0 ? `${mutation.stale} stale mutation` : "",
    mutation.unverified > 0 ? `${mutation.unverified} unverified mutation` : "",
  ].filter(Boolean).join(" · ");
  const partial = mutation.sites - mutation.killed - mutation.survived - mutation.uncovered;
  return (
    <div className="architecture-quality-totals">
      <p>
        <strong>CRAP</strong>
        {c === undefined ? <span className="architecture-quality-note">No source-matched score</span> : (
          <>
            <span>Risk {formatCrapScore(c.risk)} (mean + standard deviation)</span>
            <span className="architecture-quality-note">{formatCrapScore(c.mean)} mean · {formatCrapScore(c.maximum)} max · {formatCrapScore(c.deviation)} σ · {summary.crap.functions} scored</span>
          </>
        )}
      </p>
      <p>
        <strong>Mutation</strong>
        {m === undefined ? (
          <span className="architecture-quality-note">{mutation.functions === 0 ? "No source-matched results"
            : mutation.sites === 0 ? "No mutation sites" : "No executed mutations"}</span>
        ) : <span>{percent(m)} of executed (killed ÷ (killed + survived))</span>}
        {mutation.sites > 0 && (
          <span className="architecture-quality-note">{mutation.killed} killed · {mutation.survived} survived · {mutation.uncovered} uncovered</span>
        )}
        {partial > 0 && <span className="architecture-quality-note">{siteCount(partial)} not evaluated</span>}
      </p>
      <p className="architecture-quality-note">
        <span>{summary.files} of {fileCount} {fileCount === 1 ? "file" : "files"} reported</span>
        {excluded !== "" && <span>Excluded from scores: {excluded}</span>}
      </p>
    </div>
  );
}

function QualityTableRow({ row }: { readonly row: BrowserArchitectureQualityFunction }) {
  const { coverage, mutation } = row;
  const name = row.owner === undefined ? row.name : `${row.owner}.${row.name}`;
  const coverageValue = coverage?.ratio === undefined ? undefined : percent(coverage.ratio);
  const coverageName = coverageValue === undefined ? undefined
    : [coverageValue, coverage?.kind, "coverage"].filter(Boolean).join(" ");
  const coverageDescription = coverage === undefined ? undefined
    : `${coverage.tool === "c8" ? "c8" : "Crapper"} · ${freshnessLabel(coverage.freshness)}`;
  const mutationDescription = mutation === undefined ? undefined : `Mutator · ${freshnessLabel(mutation.freshness)}`;
  const cStale = staleLabel(coverage?.freshness);
  const mStale = staleLabel(mutation?.freshness);
  const partial = mutation === undefined ? 0 : mutation.sites - mutation.killed - mutation.survived - mutation.uncovered;
  const notes = [
    cStale === "" ? null : { text: `C ${cStale}`, label: `CRAP ${cStale}` },
    mStale === "" ? null : { text: `M ${mStale}`, label: `Mutation ${mStale}` },
    partial > 0 ? { text: `${siteCount(partial)} not evaluated`, label: `${siteCount(partial)} not evaluated` } : null,
  ].filter((note) => note !== null);
  return (
    <tr>
      <th scope="row">
        <code title={name}>{name}</code>
        {notes.length > 0 && (
          <small title={notes.map((note) => note.label).join(" · ")}>
            <span className="sr-only">{notes.map((note) => note.label).join(" · ")}</span>
            <span aria-hidden="true">{notes.map((note) => note.text).join(" · ")}</span>
          </small>
        )}
      </th>
      <td data-quality-freshness={coverage?.freshness} title={coverageDescription}
        aria-label={coverage?.crap === undefined ? "No CRAP score" : `${formatCrapScore(coverage.crap)} CRAP, ${coverageDescription}`}>
        {coverage?.crap === undefined ? "–" : formatCrapScore(coverage.crap)}
      </td>
      <td data-quality-freshness={coverage?.freshness} title={coverageDescription}>{coverage?.complexity ?? "–"}</td>
      <td data-quality-freshness={coverage?.freshness}
        title={coverageName === undefined ? coverageDescription : `${coverageName} · ${coverageDescription}`}
        aria-label={coverageName === undefined ? "Coverage unavailable" : `${coverageName}, ${coverageDescription}`}>
        {coverageValue ?? "–"}
      </td>
      {mutation === undefined ? (
        <td colSpan={3} className="architecture-quality-no-mutations">No mutation report</td>
      ) : mutation.sites === 0 ? (
        <td colSpan={3} className="architecture-quality-no-mutations" title={mutationDescription}>No mutation sites</td>
      ) : (
        <>
          <td data-quality-freshness={mutation.freshness} title={mutationDescription}>{mutation.killed}</td>
          <td data-quality-freshness={mutation.freshness} title={mutationDescription}>{mutation.survived}</td>
          <td data-quality-freshness={mutation.freshness} title={mutationDescription}>{mutation.uncovered}</td>
        </>
      )}
    </tr>
  );
}
