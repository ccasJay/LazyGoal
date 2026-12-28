import type { SupervisionCommand, SupervisionDeskState, SupervisionSnapshot } from "../../../../packages/web-contracts/src/wire";

export type Environment = SupervisionSnapshot["environments"][number];
export type Goal = SupervisionDeskState["goals"][number];
export type Proposal = NonNullable<SupervisionDeskState["proposals"]>[number];
export type Exploration = NonNullable<SupervisionDeskState["explorations"]>[number];
export type ChatMessage = SupervisionDeskState["messages"][number];
export type ReplyTarget = Pick<Extract<SupervisionCommand, { kind: "ask" }>, "goalId" | "topicId" | "revise">;
export type Save = (command: SupervisionCommand) => Promise<SupervisionSnapshot | undefined>;
export type Actions = { environmentId: string; busy: boolean; save: Save };

type Entry =
    | { kind: "message"; key: string; message: ChatMessage }
    | { kind: "read"; key: string; grant: Exploration }
    | { kind: "proposal"; key: string; proposal: Proposal }
    | { kind: "goal"; key: string; goal: Goal; index: number; activity: ChatMessage[] };

/** 按明确的委托或 Goal 身份归组。消息顺序只决定卡片位置，不能决定授权和回复的归属。 */
export function conversationEntries(desk: SupervisionDeskState, focusId?: string): Entry[] {
    const byTopic = new Map(desk.proposals?.map(p => [p.topicId, p]));
    const activity = new Map<string, ChatMessage[]>();
    const firstTopic = new Map<string, number>();
    const lastTopic = new Map<string, number>();
    const lastGoal = new Map<string, number>();
    const entries: Entry[] = [];

    for (const message of desk.messages) {
        const goalId = message.goalId ?? (message.topicId && byTopic.get(message.topicId)?.goalId);
        if (focusId && goalId !== focusId) continue;
        if (message.speaker === "host" && message.goalId) {
            const events = activity.get(message.goalId) ?? [];
            events.push(message);
            activity.set(message.goalId, events);
        } else {
            entries.push({ kind: "message", key: message.id ?? "message-" + entries.length, message });
        }
        if (message.topicId) {
            if (!firstTopic.has(message.topicId)) firstTopic.set(message.topicId, entries.length);
            lastTopic.set(message.topicId, entries.length);
        }
        if (goalId) lastGoal.set(goalId, entries.length);
    }

    const cards = new Map<number, Entry[]>();
    function place(position: number | undefined, card: Entry) {
        const index = position ?? entries.length;
        const group = cards.get(index) ?? [];
        group.push(card);
        cards.set(index, group);
    }
    for (const grant of desk.explorations ?? []) {
        if (focusId && byTopic.get(grant.topicId)?.goalId !== focusId) continue;
        const position = grant.state === "pending" ? lastTopic : firstTopic;
        place(position.get(grant.topicId), { kind: "read", key: grant.id, grant });
    }
    if (!focusId) {
        for (const proposal of desk.proposals ?? []) {
            if (proposal.state !== "started") {
                place(lastTopic.get(proposal.topicId), { kind: "proposal", key: proposal.id, proposal });
            }
        }
    }
    for (const [index, goal] of [...desk.goals].reverse().entries()) {
        if (focusId && goal.id !== focusId) continue;
        place(lastGoal.get(goal.id), {
            kind: "goal", key: goal.id, goal, index, activity: activity.get(goal.id) ?? [],
        });
    }
    return [...(cards.get(0) ?? []), ...entries.flatMap((item, i) => [item, ...(cards.get(i + 1) ?? [])])];
}

/** 返回待处理卡片的消息标识。执行决定属于 Goal 卡片，已聚焦的 Goal 无需跳转。 */
export function pendingRequestId(desk: SupervisionDeskState, exceptGoal?: string) {
    return desk.explorations?.find(grant => grant.state === "pending")?.id
        ?? desk.proposals?.find(proposal => proposal.state === "pending")?.id
        ?? desk.goals.find(goal => goal.id !== exceptGoal && goal.decisions.some(d => d.state === "pending"))?.id;
}

export function canCancel(goal: Goal) {
    return ["queued", "running", "reviewing", "blocked"].includes(goal.state);
}

/** 拒绝追加额度后宿主仍保留执行阶段。只展示已用尽的额度，不推断 Goal 已终止。 */
function exhaustedAfterDecline(goal: Goal) {
    return goal.remaining === 0 && goal.reserved === 0 && goal.decisions.at(-1)?.state === "declined";
}

export function goalStatus(goal: Goal) {
    if (goal.state === "accepted") return { label: "Accepted", tone: "success" };
    if (goal.state === "failed") return { label: "Failed", tone: "danger" };
    if (goal.state === "cancelled") return { label: "Cancelled", tone: "muted" };
    if (goal.state === "stopping") return { label: "Stopping", tone: "warning" };
    if (goal.decisions.some(item => item.state === "pending")) return { label: "Needs approval", tone: "warning" };
    if (goal.state === "blocked") return { label: "Blocked", tone: "warning" };
    if (goal.decisions.some(item => item.state === "unavailable")) return { label: "Decision unavailable", tone: "warning" };
    if (exhaustedAfterDecline(goal)) return { label: "Turn limit reached", tone: "warning" };
    if (goal.state === "reviewing") return { label: goal.evidence.length ? "In review" : "Verifying", tone: "live" };
    if (goal.state === "running") return { label: "Running", tone: "live" };
    if (goal.state === "queued") return { label: "Queued", tone: "muted" };
    return { label: goal.state, tone: "muted" };
}

export function historyGroup(desk: SupervisionDeskState, unread: Set<string>, focusedId?: string) {
    const requests = (desk.proposals?.filter(p => p.state === "pending").length ?? 0)
        + (desk.explorations?.filter(e => e.state === "pending").length ?? 0);
    let attention = requests;
    let failed = 0;
    let active = 0;
    let newResults = 0;
    const tasks = desk.goals.map((goal, i) => {
        const status = goalStatus(goal);
        const running = canCancel(goal) || goal.state === "stopping";
        if (status.tone === "warning" && goal.state !== "stopping") attention++;
        else if (goal.state === "failed") failed++;
        else if (running) active++;
        const isNew = unread.has(goal.id);
        if (isNew) newResults++;
        return {
            goal, status, isNew, index: desk.goals.length - 1 - i,
            visible: i < 5 || running || isNew || goal.id === focusedId,
        };
    });
    const summary = [
        { count: attention, tone: "warning", label: "Need attention" },
        { count: failed, tone: "danger", label: "Failed" },
        { count: active, tone: "live", label: "In progress" },
        { count: newResults, tone: "unread", label: "New results" },
    ].find(item => item.count > 0);
    return { requests, tasks, summary };
}
