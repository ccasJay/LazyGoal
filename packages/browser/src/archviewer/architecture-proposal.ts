import { isRecord, type BrowserArchitectureGraph, type BrowserArchitectureProposalCounts,
    type BrowserArchitectureProposalLayer, type BrowserArchitectureProposalReview } from "../../../web-contracts/src/index";
import { isRunEnded, trajectoryVisibility, type GoalStore, type TrajectoryEvent, type TrajectoryStore } from "../../../runtime/src/index";

const PROPOSAL_TOOL = "propose_architecture";

/**
 * 材料始终来自真实扫描；提案只能为已有组件指定按外层到内层排列的虚拟分组。
 * @example
 * const draft: ArchitectureProposalInput = { title: "Layers", revision, layers: [{ name: "Outer", components: ["apps/ui"] }] };
 */
export interface ArchitectureProposalInput {
    readonly title: string;
    readonly revision: string;
    readonly layers: readonly BrowserArchitectureProposalLayer[];
}

export type PublishedProposal = ArchitectureProposalInput & {
    readonly kind: "architecture_proposal";
    readonly baseline: BrowserArchitectureProposalCounts;
};

/** 包含实际 Run 终态核验的提案；失败和取消只允许比较。 */
export type ReviewedProposal = PublishedProposal & { readonly implementationAllowed: boolean };

/**
 * 在当前证据上建立只读提案。成员必须来自已有图；不会写文件、添加或删除任何依赖。
 * @example
 * const proposal = buildArchitectureProposal(graph, draft);
 */
export function buildArchitectureProposal(graph: BrowserArchitectureGraph, input: ArchitectureProposalInput) {
    if (graph.contextRevision !== input.revision) return { ok: false as const, error: "architecture_proposal_stale" };
    if (!validInput(input) || missingMembers(graph, input.layers).length) {
        return { ok: false as const, error: "architecture_proposal_invalid" };
    }
    const proposal: PublishedProposal = {
        kind: "architecture_proposal",
        title: input.title,
        revision: input.revision,
        layers: input.layers.map(({ name, components }) => ({ name, components: [...components] })),
        baseline: projectCounts(graph, input.layers),
    };
    return { ok: true as const, proposal };
}

/**
 * 使用同一批文件依赖重新聚合当前/虚拟分组；旧提案仍可比较但不可直接用于实施。
 * @example
 * const comparison = reviewArchitectureProposal(published, freshlyScanned);
 */
export function reviewArchitectureProposal(
    proposal: PublishedProposal, graph: BrowserArchitectureGraph, implementationAllowed = false,
): BrowserArchitectureProposalReview {
    if (!graph.contextRevision) throw new Error("Scoped architecture evidence is required");
    const missing = missingMembers(graph, proposal.layers);
    return {
        title: proposal.title,
        baselineRevision: proposal.revision,
        currentRevision: graph.contextRevision,
        layers: proposal.layers,
        baseline: proposal.baseline,
        current: projectCounts(graph, proposal.layers),
        missing,
        implementationAllowed: implementationAllowed && missing.length === 0 && proposal.revision === graph.contextRevision,
    };
}

/**
 * 在真实已提交的工具调用与 Observation 配对后读取提案，不能只依靠助手文字或未提交事件。
 * @example
 * const proposals = publishedArchitectureProposals(committedTrajectory);
 */
export function publishedArchitectureProposals(events: readonly TrajectoryEvent[]) {
    const candidates = new Map<string, PublishedProposal>();
    const records: { readonly sequence: number; readonly proposal: PublishedProposal }[] = [];
    for (const event of events) {
        const { payload } = event;
        const key = JSON.stringify([event.goalId, event.runId, event.executionUnitId, event.actionId]);
        if (payload.type === "tool_finished" && payload.toolId === PROPOSAL_TOOL && "readOnly" in event && event.readOnly === true
            && payload.observation.kind === "success" && validPublished(payload.observation.output)) {
            candidates.set(key, payload.observation.output);
        } else if (payload.type === "observation_recorded") {
            const candidate = candidates.get(key);
            candidates.delete(key);
            if (candidate && payload.observation.kind === "success" && validPublished(payload.observation.output)
                && JSON.stringify(payload.observation.output) === JSON.stringify(candidate)) {
                records.push({ sequence: event.sequence, proposal: candidate });
            }
        }
    }
    return records;
}

/**
 * 从所属 Goal 的当前提交水位读取已终结 Run 的单个提案。其他 Goal、未提交或已排除的事件不可访问。
 * @example
 * const proposal = await readPublishedArchitectureProposal(goals, trajectory, goalId, runId, sequence);
 */
export async function readPublishedArchitectureProposal(
    goals: Pick<GoalStore, "restore">, trajectories: Pick<TrajectoryStore, "readWithBoundary">,
    goalId: string, runId: string, sequence: number,
): Promise<ReviewedProposal | undefined> {
    if (!Number.isSafeInteger(sequence) || sequence <= 0) return undefined;
    const goal = await goals.restore(goalId);
    if (!goal) return undefined;
    const current = goal.state.run.id === runId ? goal.state.run : undefined;
    const historical = current === undefined ? goal.state.completedRuns?.find(run => run.runId === runId) : undefined;
    const run = current ?? historical;
    if (!run || !isRunEnded(run.status)) return undefined;
    const { committedThroughSequence, excludedSequences } = trajectoryVisibility(goal, runId);
    if (sequence > committedThroughSequence) return undefined;
    const result = await trajectories.readWithBoundary({ goalId, runId, toSequence: sequence, excludedSequences }, committedThroughSequence);
    const proposal = publishedArchitectureProposals(result.committed).find(record => record.sequence === sequence)?.proposal;
    return proposal === undefined ? undefined : { ...proposal, implementationAllowed: run.status === "completed" && run.architectureProposalDismissed !== true };
}

/** 构成正式实施 Run 附件的唯一文本投影；不接受客户端拼装的证据。 */
export function approvedArchitectureGroupingText(proposal: PublishedProposal): string {
    return JSON.stringify({ approvedArchitectureGrouping: { title: proposal.title, layers: proposal.layers },
        reminder: "These are existing virtual layer groups, not new dependencies. Check current sources and re-scan after any authorized changes." });
}

function missingMembers(graph: BrowserArchitectureGraph, layers: readonly BrowserArchitectureProposalLayer[]): string[] {
    const existing = new Set(graph.components.map(({ id }) => id));
    return layers.flatMap(({ components }) => components.filter(id => !existing.has(id)));
}

function projectCounts(graph: BrowserArchitectureGraph, layers: readonly BrowserArchitectureProposalLayer[]): BrowserArchitectureProposalCounts {
    const owners = new Map(graph.files.map(file => [file.path, file.componentId] as const));
    const rank = new Map(layers.flatMap((layer, i) => layer.components.map(id => [id, i] as const)));
    let actualViolations = 0, outward = 0, unranked = 0, crossLayer = 0;
    for (const edge of graph.dependencies) {
        if (edge.violation !== undefined) actualViolations++;
        const from = owners.get(edge.from), to = owners.get(edge.to);
        if (from === undefined || to === undefined || from === to) continue;
        const origin = rank.get(from), destination = rank.get(to);
        if (origin === undefined || destination === undefined) unranked++;
        else if (origin !== destination) {
            crossLayer++;
            if (origin > destination) outward++;
        }
    }
    return { relationships: graph.dependencies.length, actualViolations, crossLayer, outward, unranked,
        ruleStatus: graph.ruleStatus ?? "loaded" };
}

function validInput(value: unknown): value is ArchitectureProposalInput {
    if (!isRecord(value) || !label(value.title, 80) || typeof value.revision !== "string" || !/^[0-9a-f]{64}$/u.test(value.revision)
        || !Array.isArray(value.layers) || value.layers.length === 0 || value.layers.length > 10) return false;
    const names = new Set<string>();
    const members = new Set<string>();
    for (const layer of value.layers) {
        if (!isRecord(layer) || !label(layer.name, 50)
            || !Array.isArray(layer.components) || layer.components.length < 1 || layer.components.length > 24) return false;
        const key = layer.name.normalize("NFKC").toLowerCase();
        if (names.has(key)) return false;
        names.add(key);
        for (const id of layer.components) {
            if (!label(id, 512) || members.has(id)) return false;
            members.add(id);
        }
    }
    return members.size <= 72 && Buffer.byteLength(JSON.stringify(value.layers)) <= 10 * 1024;
}

function validPublished(value: unknown): value is PublishedProposal {
    if (!isRecord(value) || value.kind !== "architecture_proposal" || !validInput(value) || !isRecord(value.baseline)) return false;
    const { relationships, actualViolations, crossLayer, outward, unranked, ruleStatus } = value.baseline;
    return [relationships, actualViolations, crossLayer, outward, unranked]
        .every(n => typeof n === "number" && Number.isSafeInteger(n) && n >= 0)
        && (ruleStatus === "loaded" || ruleStatus === "missing" || ruleStatus === "invalid");
}

function label(value: unknown, limit: number): value is string {
    return typeof value === "string" && value.length > 0 && value.length <= limit
        && value.trim() === value && !/[\p{Cc}\p{Cf}]/u.test(value);
}
