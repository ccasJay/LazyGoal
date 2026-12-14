import { isRecord } from "../packages/contracts/src/index";
import type { ResultRow } from "./benchmark.report";

function text(value: unknown) {
    return String(value ?? "—").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

const styles = `
*{box-sizing:border-box}
body{margin:0;background:#f5f7fb;color:#192945;font:15px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;font-variant-numeric:tabular-nums}
main{max-width:1120px;margin:0 auto;padding:40px 32px}
header,footer,.summary{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
header{padding-bottom:18px;border-bottom:1px solid #d8deeb}
.brand{font-weight:700;letter-spacing:-.4px;font-size:18px}
.brand:before{content:"";display:inline-block;width:14px;height:14px;background:#5054c8;border-radius:4px 4px 4px 0;vertical-align:-1px;margin-right:9px}
h1{margin:0;font-size:18px;font-weight:500}
summary{cursor:pointer;padding:18px 24px;list-style:none}
summary::-webkit-details-marker{display:none}
summary .title{display:inline-flex;gap:12px;align-items:center;flex-wrap:wrap}
summary .title:before{content:"+";color:#5054c8}
details[open] summary .title:before{content:"−"}
summary:focus-visible{outline:2px solid #5054c8;outline-offset:-3px}
summary p{margin:4px 0 0 26px}
details[open] summary{border-bottom:1px solid #e3e7ef}
.details{padding:14px 24px;color:#56667f;font-size:13px}
p{margin:0;color:#51627b}
details{background:white;border:1px solid #d8deeb;border-radius:16px;margin-top:22px;overflow:hidden}
dl{margin:0;padding:24px;display:grid;grid-template-columns:repeat(4,1fr);gap:16px}
dt,th,time,footer{color:#56667f;font-size:13px;font-weight:500}
dd{margin:5px 0 0;font-weight:650;font-size:26px;letter-spacing:-.025em}
.scroll{overflow:auto}
table{width:100%;border-collapse:collapse;white-space:nowrap;text-align:right;font-size:14px}
td,th{padding:16px 18px;border-top:1px solid #e3e7ef}
th{background:#f8f9fd}td:first-child,th:first-child{text-align:left;padding-left:24px}
td:last-child,th:last-child{padding-right:24px}
td:first-child{font-weight:600}td:nth-child(2){min-width:182px;width:29%}
.bar{display:flex;align-items:center;gap:12px}
.track{flex:1;background:#f0f2f8;border-radius:3px;overflow:hidden}
.track span{display:block;height:10px;background:#5054c8}
.bar small{font-size:13px;min-width:65px}
.ok{color:#06725e}.other{color:#a04321}
footer{margin-top:30px;border-top:1px solid #d8deeb;padding-top:16px;overflow-wrap:anywhere}
@media(max-width:680px){main{padding:22px 14px}dl{grid-template-columns:1fr 1fr;padding:18px}td,th{padding:12px}summary{padding:14px}}
@media print{main{padding:0}.scroll{overflow:visible}*{print-color-adjust:exact}td,th{padding:10px 5px}}
`;

function format(value: unknown) {
    return typeof value === "number" ? value.toLocaleString("en-US", { maximumFractionDigits: 1 }) : "—";
}

function describeEnvironment(host: unknown) {
    if (!isRecord(host)) return "Machine details were not recorded for this batch.";
    const hardware = typeof host.totalMemoryBytes === "number"
        ? `${text(host.cpuModel)} / ${format(host.logicalCpus)} logical CPUs / ${format(host.totalMemoryBytes / 2 ** 30)} GiB`
        : "Hardware details unavailable";
    return `${text(host.platform)} ${text(host.osRelease)} / ${text(host.arch)} / ${hardware} / Node ${text(host.nodeVersion)}`;
}

function section(rows: ResultRow[], registry: Record<string, unknown>, open: boolean) {
    const batch = rows[0]!;
    const search = batch.suite === "file-search";
    const passed = rows.filter(row => row.status === "passed").length;
    const peak = Math.max(...rows.map(row => row.peakRssBytes ?? 0));
    const longest = Math.max(1, ...rows.map(row => row.elapsedMs));
    const duration = rows.reduce((sum, row) => sum + row.elapsedMs, 0);
    const metrics = [
        ["Passed", `${passed} / ${batch.requested}`],
        search
            ? ["All targets seen", rows.filter(row => row.metrics.allHitsMs != null).length]
            : ["Streaming resumed", rows.filter(row => row.metrics.streamingAfterLink === true).length],
        ["Total elapsed", `${format(duration / 1000)} s`],
        ["Runner peak RSS", peak ? `${format(peak / 2 ** 20)} MiB` : "—"],
    ];
    const columns = search ? ["Case", "Elapsed", "All hits at call", "Calls", "Peak MiB", "Outcome"]
        : ["Sample", "Elapsed", "Reconnect ms", "Catch-up ms", "Peak MiB", "Outcome"];
    const contents = rows.map(row => {
        const values = search ? [row.metrics.callsToAllHits, row.metrics.toolCalls]
            : [row.metrics.cutToLinkedMs, row.metrics.linkedToMiddleMs];
        const outcome = String(row.reason ?? row.status).replaceAll("_", " ").replace(/^./, first => first.toUpperCase());
        return `<tr><td>${text(row.caseId)}</td>
<td><div class="bar"><div class="track"><span style="width:${100 * row.elapsedMs / longest}%"></span></div>
<small>${format(row.elapsedMs)} ms</small></div></td>
${values.map(value => `<td>${format(value)}</td>`).join("")}
<td>${row.peakRssBytes === null ? "—" : format(row.peakRssBytes / 2 ** 20)}</td>
<td class="${row.status === "passed" ? "ok" : "other"}">${text(outcome)}</td></tr>`;
    });
    const label = search ? "File search" : "Board SSE reconnect";
    const description = batch.mode === "replay" ? "Scripted replay" : batch.model;
    const note = search
        ? "Passing requires the exact path list in JSON and tool evidence for each path."
        : "Elapsed time includes harness setup. Reconnect and catch-up use the WebView clock.";
    return `<details${open ? " open" : ""}>
<summary><div class="summary"><strong class="title">${label} / ${text(description)}</strong>
<time>${text(batch.startedAt.replace("T", " ").slice(0, 19))} UTC</time></div>
<p>${text(batch.mode)} / ${text(batch.head?.slice(0, 8))}${batch.dirty ? " (modified)" : ""} / ${rows.length} of ${text(batch.requested)} measured</p></summary>
<dl>${metrics.map(([key, value]) => `<div><dt>${text(key)}</dt><dd>${text(value)}</dd></div>`).join("")}</dl>
<div class="scroll" tabindex="0"><table><thead><tr>${columns.map(key => `<th scope="col">${key}</th>`).join("")}</tr></thead>
<tbody>${contents.join("\n")}</tbody></table></div>
<div class="details">${note}<br>${describeEnvironment(registry[batch.environmentId])}<br>Batch ${text(batch.batchId)}</div></details>`;
}

/** 每个场景和模式展开最近一次测量，历史批次仍可独立查看。 */
export function renderReport(rows: ResultRow[], registry: Record<string, unknown>) {
    const batches = Map.groupBy(rows, row => row.batchId);
    const latest = new Set<string>();
    const ordered = [...batches.values()].sort((left, right) => right[0]!.startedAt.localeCompare(left[0]!.startedAt));
    const sections = ordered.map(batch => {
        const key = batch[0]!.suite + "/" + batch[0]!.mode;
        const open = !latest.has(key);
        latest.add(key);
        return section(batch, registry, open);
    });
    return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Benchmarks | LazyGoal</title><style>${styles}</style></head>
<body><main><header><span class="brand">LazyGoal</span><h1>Benchmark results</h1></header>
${sections.join("\n")}
<footer>Peak RSS is the Node runner's high-water mark through each measurement. Child processes are excluded. A dash indicates unavailable data.</footer>
</main></body></html>\n`;
}
