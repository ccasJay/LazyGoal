import type { Goal, SkillSelection } from "../../../../packages/runtime/src/index";
import type { RequestSkills } from "../../../../packages/model-request/src/index";
import { listRuntimeSkills, loadRuntimeSkill } from "../skill-catalog";

/** 对外错误只有安全的目录 ID 与恢复动作；运行时将它归为上下文来源失败，而不是模型格式错误。 */
class SkillUnavailableError extends Error {
    readonly code = "SKILL_UNAVAILABLE";
    constructor(id: string) {
        super(`SKILL_UNAVAILABLE: ${id} is missing, changed, or no longer permitted. Remove or reselect the Skill and send a new message.`);
    }
}

/** 创建宿主范围内的 Skill 入口。每次访问重新核验根/版本；不依赖 UI 目录、历史或跨 Goal 缓存。 */
export function createRuntimeSkillAccess(home: string, resolveRoot: (goal: Goal) => Promise<string | null>) {
    const same = (a: SkillSelection, b: SkillSelection) => a.id === b.id && a.version === b.version;
    const canAutoLoad = (goal: Goal) => goal.state.run.purpose === undefined
        && goal.definition.profile.toolIds.includes("load_skill")
        && (goal.definition.triggerContext?.authorization.toolIds.includes("load_skill") ?? true);
    return {
        async available(goal: Goal, selection: SkillSelection): Promise<boolean> {
            if (!canAutoLoad(goal)) return false;
            const pinned = goal.state.activeSkill;
            if (pinned?.source === "user" && !same(pinned, selection)) return false;
            return (await listRuntimeSkills(home, await resolveRoot(goal))).some(item => same(item, selection));
        },
        async read(goal: Goal, allowDiscovery: boolean): Promise<RequestSkills | undefined> {
            if (goal.state.run.purpose !== undefined) return undefined;
            allowDiscovery = allowDiscovery && canAutoLoad(goal);
            const active = goal.state.activeSkill;
            if (!active && !allowDiscovery) return undefined;
            const root = await resolveRoot(goal);
            const items = await listRuntimeSkills(home, root);
            if (active && (!items.some(item => same(item, active)) || active.source === "agent" && !allowDiscovery)) {
                throw new SkillUnavailableError(active.id);
            }
            const selected = active ? await loadRuntimeSkill(home, root, active) : undefined;
            if (active && !selected) throw new SkillUnavailableError(active.id);
            const catalog = allowDiscovery ? items.map(({ id, description, version }) => ({ id, description, version })) : [];
            return selected || catalog.length ? { catalog, ...(selected ? { active: {
                id: selected.info.id, version: selected.info.version, body: selected.body,
            } } : {}) } : undefined;
        },
    };
}
