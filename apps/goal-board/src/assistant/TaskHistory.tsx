import { useState } from "react";
import { CircleAlert, CircleCheck, CircleX, Clock3, FolderGit2, MessageCircle, PanelLeft, Search } from "lucide-react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { goalStatus, type Environment, type Goal } from "./conversation";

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

function groupName(timestamp?: number) {
    if (!timestamp) return "Earlier";
    const date = new Date(timestamp);
    const today = new Date();
    if (date.toDateString() === today.toDateString()) return "Today";
    today.setDate(today.getDate() - 1);
    if (date.toDateString() === today.toDateString()) return "Yesterday";
    return date.toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric" });
}

type Props = {
    environment: Environment;
    focused?: Goal;
    collapse: () => void;
    home: () => void;
    chat: () => void;
    select: (id: string) => void;
    environments: () => void;
    unread: Set<string>;
};

export function TaskHistory({ environment, focused, collapse, home, chat, select, environments, unread }: Props) {
    const [query, search] = useState("");
    const goals = environment.desk.goals;
    const needle = query.trim().toLowerCase();
    const visible = goals.map((goal, i) => ({ goal, index: goals.length - i - 1 }))
        .filter(({ goal }) => goal.brief.objective.toLowerCase().includes(needle));
    return <nav aria-label="Task history" className="task-history">
        <div className="task-bar">
            <Button className="identity" variant="ghost" aria-label="LazyGoal home" onClick={home}>
                <span className="brand-mark" aria-hidden="true" />LazyGoal
            </Button>
            <Button size="icon" variant="ghost" aria-label="Hide history" onClick={collapse}><PanelLeft /></Button>
        </div>
        <Button variant="ghost" className="history-item" aria-current={!focused ? "page" : undefined} onClick={chat}>
            <MessageCircle />Assistant
        </Button>
        <label className="task-search">
            <Search aria-hidden="true" />
            <Input type="search" placeholder="Search tasks" aria-label="Search tasks" value={query}
                onChange={event => search(event.target.value)} />
        </label>
        <div className="task-scroll">
            {visible.map(({ goal, index }, i) => {
                const group = groupName(goal.createdAt);
                const status = goalStatus(goal);
                return <div key={goal.id}>
                    {(!i || groupName(visible[i - 1]?.goal.createdAt) !== group) && <h2>{group}</h2>}
                    <Button className="history-item" variant="ghost" aria-current={goal.id === focused?.id ? "page" : undefined}
                        title={goal.brief.objective + " · " + status.label} onClick={() => select(goal.id)}>
                        <Glyph index={index} />
                        <span className="truncate">{goal.brief.objective}</span>
                        {unread.has(goal.id) && <i className="unread" aria-label="New result" />}
                        <span data-tone={status.tone} className="goal-symbol"><StatusIcon tone={status.tone} />
                            <span className="sr-only">{status.label}</span>
                        </span>
                    </Button>
                </div>;
            })}
            {query && !visible.length && <p className="request-note">No matching tasks</p>}
        </div>
        <Button variant="ghost" className="history-item" aria-label="Switch environment" onClick={environments}>
            <FolderGit2 /><span className="truncate">{environment.name}</span>
        </Button>
    </nav>;
}
