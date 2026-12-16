import type { ArchitectureTarget, BrowserArchitectureDependency, BrowserArchitectureGraph } from "../../../web-contracts/src/index";
import { scanWorkspaceArchitecture, type ArchitectureEvidenceScope } from "./browser-architecture";

const PATH_LIMIT = 512;
const EVIDENCE_BYTES = 6 * 1024;

/**
 * 读取当前授权根的架构证据；不读取或采集质量报告，不运行项目命令。
 * @example
 * const graph = await scanArchitectureEvidence(scope);
 */
export function scanArchitectureEvidence(scope: ArchitectureEvidenceScope): Promise<BrowserArchitectureGraph> {
    return scanWorkspaceArchitecture(scope.root.path, { evidenceScope: scope, omitQuality: true });
}

function pathsOf(graph: BrowserArchitectureGraph, id: string): ReadonlySet<string> | undefined {
    const component = graph.components.find(candidate => candidate.id === id);
    if (component) return new Set(graph.files.filter(file => file.componentId === id).map(file => file.path));
    if (graph.files.some(file => file.path === id)) return new Set([id]);
    const group = id === "apps" ? "app" : id === "packages" ? "package" : undefined;
    if (group && graph.components.some(component => component.kind === group)) {
        const components = new Set(graph.components.filter(component => component.kind === group).map(component => component.id));
        return new Set(graph.files.filter(file => components.has(file.componentId)).map(file => file.path));
    }
    const descendants = graph.files.filter(file => file.path.startsWith(id + "/")).map(file => file.path);
    return descendants.length ? new Set(descendants) : undefined;
}

/**
 * 只报告扫描器找到的静态证据。有向连接可为单文件对、组件或目录的聚合；无匹配时拒绝，
 * 不回退到近似名称、逆向连接或存在另一条连接的同名文件。
 * @example
 * const result = describeArchitectureTarget(graph, { kind: "edge", from: "packages/a", to: "packages/b" });
 */
export function describeArchitectureTarget(graph: BrowserArchitectureGraph, target: ArchitectureTarget) {
    const ruleStatus = graph.ruleStatus ?? "loaded";
    if (target.kind === "node") {
        const crate = graph.externalCrates?.find(entry => entry.id === target.id);
        if (crate) {
            const evidence = boundedEvidence(crate.referencedBy.filter(path => path.length <= PATH_LIMIT));
            return { label: target.id, text: JSON.stringify({ target, ruleStatus, package: crate.package,
                fileCount: crate.referencedBy.length, evidence, omitted: crate.referencedBy.length - evidence.length }) };
        }
        const files = pathsOf(graph, target.id);
        if (!files) return undefined;
        const incoming = graph.dependencies.filter(edge => files.has(edge.to) && !files.has(edge.from));
        const outgoing = graph.dependencies.filter(edge => files.has(edge.from) && !files.has(edge.to));
        return evidenceSummary(target.id, graph, target, [...outgoing, ...incoming], {
            fileCount: files.size, incoming: incoming.length, outgoing: outgoing.length,
        });
    }
    const from = pathsOf(graph, target.from);
    const to = pathsOf(graph, target.to);
    if (!from || !to) return undefined;
    const edges = graph.dependencies.filter(edge => from.has(edge.from) && to.has(edge.to));
    if (!edges.length) return undefined;
    return evidenceSummary(target.from + " → " + target.to, graph, target, edges);
}

function evidenceSummary(label: string, graph: BrowserArchitectureGraph, target: ArchitectureTarget,
    edges: readonly BrowserArchitectureDependency[], counts: { fileCount: number; incoming: number; outgoing: number } | undefined = undefined) {
    const evidence = boundedEvidence(edges.filter(edge => edge.from.length <= PATH_LIMIT && edge.to.length <= PATH_LIMIT)
        .map(edge => ({ ...edge, kind: edge.kind ?? "static-import" })));
    return { label, text: JSON.stringify({
        target, ...counts, ruleStatus: graph.ruleStatus ?? "loaded", count: edges.length,
        violations: edges.filter(edge => edge.violation !== undefined).length, evidence, omitted: edges.length - evidence.length,
        limits: "Indexed static relationships only. Imports may be type-only; edges are not runtime calls.",
    }, null, 2) };
}

function boundedEvidence<T>(items: readonly T[]): T[] {
    const bounded: T[] = [];
    let remaining = EVIDENCE_BYTES;
    for (const item of items) {
        remaining -= Buffer.byteLength(JSON.stringify(item, null, 2)) + 32;
        if (remaining < 0 || bounded.length === 12) break;
        bounded.push(item);
    }
    return bounded;
}
