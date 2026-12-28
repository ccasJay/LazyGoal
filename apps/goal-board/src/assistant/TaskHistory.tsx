import { useEffect, useRef, useState } from "react";
import { CircleAlert, CircleCheck, CircleX, Clock3, Ellipsis, Folder, FolderOpen, MessageCircle, PanelLeft, Plus, Search, Settings2, SquarePen } from "lucide-react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../components/ui/collapsible";
import { Popover, PopoverContent, PopoverTrigger } from "../components/ui/popover";
import { historyGroup, type Environment } from "./conversation";

const colors = ["#7161dc", "#127c88", "#c5642c", "#4471d0", "#aa4596", "#478358", "#b45168", "#6d53b3"];
const profiles = [
    [12, 19, 6, 15, 0], [12, 19, 9, 11, 0], [8, 12, 5, 45, 7], [5, 13, 6, 72, 6],
    [9, 16, 5, 40, 3], [6, 12, 8, 60, 7], [7, 13, 4, 360 / 7, 6], [10, 10, 9, 36, 9],
] as const;

export function Glyph({ index }: { index: number }) {
    const [count, rx, ry, angle, offset] = profiles[index % profiles.length]!;
    const cycle = Math.floor(index / profiles.length);
    const color = colors[index] ?? "hsl(" + index * 137.508 % 360 + " 55% 44%)";
    return <svg className="glyph" viewBox="0 0 44 44" fill="none" aria-hidden="true" stroke={color} strokeWidth={index < 2 ? 1 : 1.24}>
        {Array.from({ length: count }, (_, i) => <ellipse key={i} cx={22 + offset} cy={22} rx={rx} ry={ry}
            transform={`rotate(${i * angle + cycle * 9} 22 22) rotate(${index === 4 ? 30 : index === 6 ? 18 : 0} ${22 + offset} 22)`} />)}
    </svg>;
}

export function StatusIcon({ tone }: { tone: string }) {
    if (tone === "live") return <span className="signal-pulse" aria-hidden="true"><i /><i /><i /><i /></span>;
    const Icon = tone === "success" ? CircleCheck : tone === "warning" ? CircleAlert : tone === "danger" ? CircleX : Clock3;
    return <Icon aria-hidden="true" />;
}

type Props = {
    environments: Environment[];
    currentId: string;
    focusedId?: string;
    collapse: () => void;
    home: () => void;
    select: (environmentId: string, goalId?: string) => void;
    create: () => void;
    settings: () => void;
    unread: Set<string>;
    query: string;
    search: (query: string) => void;
    all: Set<string>;
    showAll: (id: string, show: boolean) => void;
    folded: Set<string>;
    fold: (id: string, closed: boolean) => void;
};

function EnvironmentInfo({ environment }: { environment: Environment }) {
    const count = environment.desk.goals.length;
    return <Popover>
        <PopoverTrigger asChild>
            <Button variant="ghost" size="icon" className="environment-action" aria-label={"Details for " + environment.name}><Ellipsis /></Button>
        </PopoverTrigger>
        <PopoverContent className="environment-info" side="right" align="start" collisionPadding={12} aria-label={environment.name}>
            <strong><Folder aria-hidden="true" />{environment.name}</strong>
            <p><MessageCircle aria-hidden="true" />{count} {count === 1 ? "task" : "tasks"}</p>
            <p className="environment-path" data-selection-content=""><FolderOpen aria-hidden="true" />{environment.repository.root}</p>
            <details>
                <summary><Settings2 aria-hidden="true" />Environment settings</summary>
                <dl>
                    {Object.entries(environment.bindings).map(([role, binding]) =>
                        <div key={role}><dt>{role}</dt><dd>{binding.modelId}</dd></div>)}
                    <div><dt>Parallel workers</dt><dd>{environment.workers}</dd></div>
                </dl>
            </details>
        </PopoverContent>
    </Popover>;
}

export function TaskHistory({
    environments, currentId, focusedId, collapse, home, select, create, settings,
    unread, folded, fold, query, search, all, showAll,
}: Props) {
    const list = useRef<HTMLDivElement>(null);
    const needle = query.trim().toLowerCase();
    const [searchFolds, setSearchFolds] = useState<Set<string>>(new Set());
    function toggle(id: string, open: boolean) {
        if (!needle) return fold(id, !open);
        const next = new Set(searchFolds);
        if (open) next.delete(id);
        else next.add(id);
        setSearchFolds(next);
    }
    const groups = environments.map(environment => {
        const current = environment.id === currentId;
        const group = historyGroup(environment.desk, unread, current ? focusedId : undefined);
        const matches = environment.name.toLowerCase().includes(needle);
        const tasks = group.tasks.filter(({ goal }) => matches || goal.brief.objective.toLowerCase().includes(needle));
        return { environment, current, ...group, tasks, matches };
    }).filter(group => group.matches || group.tasks.length);

    useEffect(() => {
        if (!needle) list.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest" });
    }, [currentId, focusedId, needle]);
    return <nav aria-label="Task history" className="task-history">
        <div className="task-bar">
            <Button className="identity" variant="ghost" aria-label="LazyGoal home" onClick={home}>
                <span className="brand-mark" aria-hidden="true" />LazyGoal
            </Button>
            <Button size="icon" variant="ghost" aria-label="Hide history" onClick={collapse}><PanelLeft /></Button>
        </div>
        <label className="task-search">
            <Search aria-hidden="true" />
            <Input type="search" placeholder="Search tasks" aria-label="Search tasks" value={query}
                onChange={event => { setSearchFolds(new Set()); search(event.target.value); }} />
        </label>
        <div className="environment-title">
            <h2>Environments</h2>
            <Button size="icon" variant="ghost" aria-label="New environment" onClick={create}><Plus /></Button>
        </div>
        <div className="task-scroll" ref={list}>
            {groups.map(({ environment, current, tasks, summary, requests }) => {
                const { id, name } = environment;
                const expanded = !(needle ? searchFolds : folded).has(id);
                const Icon = expanded ? FolderOpen : Folder;
                const full = all.has(id);
                return <Collapsible className="environment-group" key={id} data-current={current}
                    open={expanded} onOpenChange={open => toggle(id, open)}>
                    <div className="environment-row">
                        <CollapsibleTrigger asChild>
                            <Button variant="ghost" className="environment-name" title={name + " · " + environment.repository.root}
                                aria-label={(expanded ? "Collapse " : "Expand ") + name}>
                                <Icon aria-hidden="true" /><span className="truncate">{name}</span>
                            </Button>
                        </CollapsibleTrigger>
                        {!expanded && summary && <span className="goal-symbol" data-tone={summary.tone}
                            title={summary.label + " · " + summary.count}>
                            {summary.tone === "unread" ? <i className="unread" /> : <><StatusIcon tone={summary.tone} />{summary.count}</>}
                            <span className="sr-only">{summary.label}</span>
                        </span>}
                        <EnvironmentInfo environment={environment} />
                        <Button variant="ghost" size="icon" className="environment-action"
                            aria-label={"Open Assistant in " + name} title="Open Assistant" onClick={() => select(id)}>
                            <SquarePen aria-hidden="true" />
                        </Button>
                    </div>
                    <CollapsibleContent className="environment-tasks">
                        <Button variant="ghost" className="environment-chat" aria-label={name + " Assistant"}
                            aria-current={current && !focusedId ? "page" : undefined} onClick={() => select(id)}>
                            <MessageCircle aria-hidden="true" />Assistant
                            {requests > 0 && <span className="goal-symbol" data-tone="warning">
                                <StatusIcon tone="warning" />{requests}<span className="sr-only">Pending requests</span>
                            </span>}
                        </Button>
                        {tasks.map(({ goal, index, status, visible, isNew }) => (needle || full || visible) &&
                            <Button key={goal.id} className="history-item" variant="ghost"
                                aria-current={current && goal.id === focusedId ? "page" : undefined}
                                title={goal.brief.objective + " · " + status.label} onClick={() => select(id, goal.id)}>
                                <Glyph index={index} />
                                <span className="truncate">{goal.brief.objective}</span>
                                {isNew && <i className="unread" aria-label="New result" />}
                                <span data-tone={status.tone} className="goal-symbol"><StatusIcon tone={status.tone} />
                                    <span className="sr-only">{status.label}</span>
                                </span>
                            </Button>)}
                        {!needle && tasks.some(task => !task.visible) &&
                            <Button className="history-more" variant="ghost" aria-expanded={full}
                                onClick={() => showAll(id, !full)}>{full ? "Show less" : "Show more"}</Button>}
                    </CollapsibleContent>
                </Collapsible>;
            })}
            {!groups.length && <p className="request-note">No matching tasks</p>}
        </div>
        <Button variant="ghost" className="history-item" onClick={settings}><Settings2 />Settings</Button>
    </nav>;
}
