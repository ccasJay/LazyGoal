import { useEffect, useRef, useState } from "react";
import { ChevronRight, MessageCircle, PanelLeft, PanelRight, Settings2 } from "lucide-react";
import { Alert, AlertDescription } from "../components/ui/alert";
import { Button } from "../components/ui/button";
import { Dialog, DialogContent } from "../components/ui/dialog";
import { Sheet, SheetContent, SheetTitle } from "../components/ui/sheet";
import { Glyph, TaskHistory } from "./TaskHistory";
import { TaskPanel, type Inspection } from "./TaskPanel";
import { chooseProjectDirectory } from "../desktop-selection";
import type { SupervisionSnapshot } from "../../../../packages/web-contracts/src/wire";
import { Composer } from "./Composer";
import { GoalBrief } from "./GoalBrief";
import { GoalDetails, GoalList } from "./GoalCard";
import { Horizon } from "./Horizon";
import { Settings, type SettingsPage } from "./Settings";
import { useSupervisionFeed } from "./useSupervisionFeed";
import { goalStatus, pendingRequestId, type ReplyTarget } from "./conversation";

type Panel = SettingsPage | { goalId: string; verification: boolean };
type Feed = ReturnType<typeof useSupervisionFeed>;
type View = "home" | "conversation" | { goalId: string } | { requestId: string };

function Feedback({ stale, error, reload }: Pick<Feed, "stale" | "error" | "reload">) {
    if (!stale && !error) return null;
    return <Alert className="studio-feedback" role={error ? "alert" : "status"}>
        <AlertDescription>
            {error && <p>{error}</p>}
            {stale && <p>Showing the last snapshot. Decisions unavailable until refreshed.</p>}
        </AlertDescription>
        {stale && <Button variant="secondary" size="sm" onClick={() => reload()}>Refresh</Button>}
    </Alert>;
}

function useNarrow(query: string) {
    const [narrow, set] = useState(() => matchMedia(query).matches);
    useEffect(() => {
        const media = matchMedia(query);
        const update = () => set(media.matches);
        media.addEventListener("change", update);
        return () => media.removeEventListener("change", update);
    }, [query]);
    return narrow;
}

export function SupervisionDesk() {
    const feed = useSupervisionFeed();
    if (!feed.data) return <main className="ui-empty bootstrap-screen">
        <span className="brand-mark" aria-hidden="true" />
        <p role="status">Connecting to LazyGoal…</p>
        {feed.stale && <Button variant="ghost" onClick={() => feed.reload()}>Retry</Button>}
    </main>;
    return <Workspace data={feed.data} feed={feed} />;
}

function Workspace({ data, feed }: { data: SupervisionSnapshot; feed: Feed }) {
    const { save, busy, select, selected, setError, reload } = feed;
    const current = data.environments.find(e => e.id === selected) ?? data.environments[0];
    const desk = current?.desk;
    const hasHistory = Boolean(desk?.messages.length || desk?.goals.length || desk?.proposals?.length || desk?.explorations?.length);
    const [view, setView] = useState<View>(() => {
        try {
            const goalId = localStorage.getItem("lazygoal.focusedGoal");
            if (goalId && desk?.goals.some(goal => goal.id === goalId)) return { goalId };
        } catch { /* Navigation still works without local storage. */ }
        return hasHistory ? "conversation" : "home";
    });
    const [query, search] = useState("");
    const [all, setAll] = useState<Set<string>>(new Set());
    function showAll(id: string, show: boolean) {
        const next = new Set(all);
        if (show) next.add(id);
        else next.delete(id);
        setAll(next);
    }
    const [folded, setFolded] = useState(() => {
        const ids = new Set<string>();
        try {
            for (const env of data.environments) {
                if (localStorage.getItem("lazygoal.folded." + env.id)) ids.add(env.id);
            }
        } catch { /* Keep expansion state in memory. */ }
        return ids;
    });
    function fold(id: string, closed: boolean) {
        if (folded.has(id) === closed) return;
        const next = new Set(folded);
        if (closed) next.add(id);
        else next.delete(id);
        setFolded(next);
        try {
            if (closed) localStorage.setItem("lazygoal.folded." + id, "1");
            else localStorage.removeItem("lazygoal.folded." + id);
        } catch { /* Keep expansion state in memory. */ }
    }
    const [panel, setPanel] = useState<Panel | null>(null);
    const [folder, setFolder] = useState("");
    const [drafts, setDrafts] = useState<Record<string, { text: string; target?: ReplyTarget }>>({});
    const [collapsed, collapse] = useState(false);
    const [drawer, setDrawer] = useState(false);
    const [selection, show] = useState<Inspection>();
    const mobile = useNarrow("(max-width: 819px)");
    const compact = useNarrow("(max-width: 1180px)");
    const overlay = mobile || (compact && !!selection);
    const positions = useRef(new Map<string, number>());
    const seen = useRef(new Map<string, string>());
    const [unread, setUnread] = useState(new Set<string>());
    const [posting, setPosting] = useState<{ id: string; text: string; goalId?: string }>();
    const pendingMessage = useRef<{ content: string; id: string } | null>(null);
    const input = useRef<HTMLTextAreaElement>(null);
    const home = view === "home";
    const focused = typeof view === "object" && "goalId" in view ? desk?.goals.find(g => g.id === view.goalId) : undefined;
    const requestId = typeof view === "object" && "requestId" in view ? view.requestId : undefined;
    const inspected = panel && typeof panel === "object" ? desk?.goals.find(g => g.id === panel.goalId) : undefined;
    const hasConnections = data.connections.length > 0;
    const review = desk && pendingRequestId(desk, focused?.id);

    const contextKey = (current?.id ?? "") + "/" + (focused?.id ?? "chat");
    const { text: draft, target } = drafts[contextKey] ?? {text:""};
    function setDraft(text: string) {
        setDrafts(previous => ({...previous, [contextKey]: {text, target}}));
    }
    useEffect(() => {
        const next = new Set(unread);
        for (const environment of data.environments) {
            for (const goal of environment.desk.goals) {
                const before = seen.current.get(goal.id);
                if (goal.id === focused?.id) next.delete(goal.id);
                else if (before && before !== goal.state && ["accepted", "failed", "blocked"].includes(goal.state)) next.add(goal.id);
                seen.current.set(goal.id, goal.state);
            }
        }
        if (next.size !== unread.size || [...next].some(id => !unread.has(id))) setUnread(next);
    }, [data.environments, focused, unread]);

    useEffect(() => {
        try {
            if (focused?.id) localStorage.setItem("lazygoal.focusedGoal", focused.id);
            else localStorage.removeItem("lazygoal.focusedGoal");
        } catch { /* Navigation still works without local storage. */ }
    }, [focused?.id]);

    function viewAll() {
        if (!current) return;
        visit(current.id);
        showAll(current.id, true);
        history();
    }
    function history() {
        if (overlay) setDrawer(true);
        else collapse(false);
    }
    useEffect(() => {
        function shortcut(event: KeyboardEvent) {
            if (event.isComposing || event.defaultPrevented || panel || drawer) return;
            if (event.key === "Escape" && selection) show(undefined);
            if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k" || !current) return;
            event.preventDefault();
            history();
            requestAnimationFrame(() => document.querySelector<HTMLInputElement>(".task-search input")?.focus());
        }
        window.addEventListener("keydown", shortcut);
        return () => window.removeEventListener("keydown", shortcut);
    });

    function open(page: Panel | null) {
        setError("");
        setPanel(page);
    }
    function navigate(next: View) {
        search("");
        setView(next);
        show(undefined);
        setDrawer(false);
        setPanel(null);
        if (typeof next === "string" || "goalId" in next) input.current?.focus({ preventScroll: true });
    }
    function visit(id: string, goalId?: string) {
        fold(id, false);
        if (current?.id !== id) {
            if (!current) setDrafts({[id + "/chat"]: {text:draft}});
            pendingMessage.current = null;
            setFolder("");
            setPosting(undefined);
            select(id);
        }
        navigate(goalId ? { goalId } : "conversation");
    }
    function changeEnvironment(id: string) {
        if (current?.id === id) return open(null);
        visit(id);
        const next = data.environments.find(e => e.id === id);
        if (!next?.desk.messages.length && !next?.desk.goals.length) setView("home");
    }
    async function chooseFolder() {
        try {
            const path = await chooseProjectDirectory();
            if (!path) return;
            setFolder(path);
            open(hasConnections ? "create" : "connections");
        } catch {
            setError("Cannot open the folder picker.");
        }
    }
    function focus(goalId: string) {
        if (current) visit(current.id, goalId);
    }
    function reply(next?: ReplyTarget) {
        setDrafts(previous => ({...previous, [contextKey]: {text:draft, target:next}}));
        input.current?.focus({ preventScroll: true });
    }
    async function send() {
        if (!current) return open(hasConnections ? "create" : "connections");
        const context = target ?? (focused ? { goalId: focused.id } : {});
        const content = JSON.stringify([current.id, draft, context]);
        if (pendingMessage.current?.content !== content) {
            pendingMessage.current = { content, id: crypto.randomUUID() };
        }
        const { id } = pendingMessage.current;
        setPosting({ id, text: draft, goalId: focused?.id ?? context.goalId });
        if (home || requestId) setView("conversation");
        input.current?.focus({ preventScroll: true });
        const next = await save({ kind: "ask", environmentId: current.id, revision: current.desk.revision,
            message: draft, messageId: id, ...context });
        if (pendingMessage.current?.id !== id) return;
        setPosting(undefined);
        if (next) {
            pendingMessage.current = null;
            setDrafts(previous => {
                const entry = previous[contextKey];
                return entry?.text === draft && entry.target === target ? {...previous, [contextKey]: {text:""}} : previous;
            });
        }
    }

    function sidebarPanel(page: SettingsPage) {
        setDrawer(false);
        setFolder("");
        open(page);
    }
    const sidebar = current && <TaskHistory environments={data.environments} currentId={current.id}
        query={query} search={search} all={all} showAll={showAll}
        focusedId={focused?.id} folded={folded} fold={fold} select={visit} unread={unread}
        collapse={() => overlay ? setDrawer(false) : collapse(true)} home={() => navigate("home")}
        create={() => sidebarPanel("create")} settings={() => sidebarPanel("settings")} />;
    const first = focused?.delegations[0];
    const detail = focused && current && selection && <TaskPanel
        key={selection.kind === "worker" ? selection.id : focused.candidate}
        goal={focused} environmentId={current.id} selection={selection} show={show}
        ask={() => {
            if (mobile) show(undefined);
            const worker = selection.kind === "worker" && focused.delegations.find(w => w.id === selection.id);
            if (worker && !draft) setDraft("Worker " + (focused.delegations.indexOf(worker) + 1) + " · " + worker.instruction.slice(0, 160) + "\n");
            requestAnimationFrame(() => input.current?.focus());
        }} />;

    return <div className="focus-layout">
        {!overlay && !collapsed && sidebar}
        {overlay && drawer && <Sheet open onOpenChange={setDrawer}>
            <SheetContent side="left" className="history-sheet" showCloseButton={false} aria-describedby={undefined}>
                <SheetTitle className="sr-only">History</SheetTitle>{sidebar}
            </SheetContent>
        </Sheet>}
        <div className="app-frame" data-view={home ? "home" : "thread"}>
            <header className={!current ? "windowbar" : "task-bar conversation-bar"}>
                {!current ? <Button className="identity" variant="ghost" aria-label="LazyGoal home" onClick={() => navigate("home")}>
                    <span className="brand-mark" aria-hidden="true" /><span className="wordmark">LazyGoal</span>
                </Button> : <>
                    {(collapsed || overlay) && <Button variant="ghost" size="icon" aria-label="Show history" onClick={history}><PanelLeft /></Button>}
                    <span className="environment-crumb truncate" title={current.name}>{current.name}</span>
                    <span className="crumb-divider" aria-hidden="true">/</span>
                    {focused && desk && <Glyph index={desk.goals.length - desk.goals.indexOf(focused) - 1} />}
                    <strong className="thread-name truncate" title={focused?.brief.objective}>{focused?.brief.objective ?? "Assistant"}</strong>
                    {focused && <small>{goalStatus(focused).label}</small>}
                </>}
                <nav aria-label="Workspace">
                    {focused && <Button variant="ghost" size="icon" aria-label="Back to Assistant" onClick={() => navigate("conversation")}><MessageCircle /></Button>}
                    {first && <Button variant="ghost" size="icon" aria-label="Toggle activity" aria-expanded={!!detail}
                        onClick={() => show(selection ? undefined : {kind:"worker", id:first.id})}><PanelRight /></Button>}
                    {(!current || collapsed || overlay) && <Button variant="ghost" size="icon" aria-label="Settings"
                        onClick={() => open("settings")}><Settings2 /></Button>}
                </nav>
            </header>
            {!panel && <Feedback {...feed} />}
            <main className="studio">
                {home && <h1>What’s the goal?</h1>}
                {!home && current && <GoalBrief key={current.id} desk={current.desk} environmentId={current.id} busy={busy} save={save}
                    requestId={requestId} selection={selection} show={show} positions={positions.current}
                    focusId={focused?.id} focus={focus} reply={reply} inspect={(goalId, verification) => open({ goalId, verification })}
                    pending={posting && { ...posting, speaker: "user" }} />}
                <div className="composer-dock">
                    {home && <Horizon />}
                    {!home && focused && review && <div className="studio-column review-link">
                        <Button variant="secondary" size="sm" onClick={() => navigate({ requestId: review })}>
                            Review other requests<ChevronRight data-icon="inline-end" />
                        </Button>
                    </div>}
                    <Composer current={current} goal={focused} target={target} home={home} hasConnections={hasConnections}
                        busy={busy} posting={Boolean(posting)} input={input} draft={draft} edit={setDraft}
                        clear={() => reply()} send={send} chooseFolder={chooseFolder} open={open} />
                </div>
                {home && hasHistory && desk && <section className="studio-column recent" aria-label="Recent goals">
                    {(review || !desk.goals.length) && <Button variant="secondary" onClick={() => navigate(review ? { requestId: review } : "conversation")}>
                        <MessageCircle data-icon="inline-start" />{review ? "Review requests" : "Continue conversation"}
                        <ChevronRight data-icon="inline-end" />
                    </Button>}
                    {desk.goals.length > 0 && <>
                        <div className="recent-title">
                            <h2>Recent goals</h2>
                            <Button size="sm" variant="ghost" onClick={viewAll}>
                                View all<ChevronRight data-icon="inline-end" />
                            </Button>
                        </div>
                        <GoalList goals={desk.goals.slice(0, 3)} onSelect={focus} />
                    </>}
                </section>}
            </main>
        </div>
        {mobile && detail ? <Sheet open onOpenChange={visible => { if (!visible) show(undefined); }}>
            <SheetContent showCloseButton={false} className="detail-sheet" aria-describedby={undefined}>
                <SheetTitle className="sr-only">Task details</SheetTitle>{detail}
            </SheetContent>
        </Sheet> : detail}
        <Dialog open={panel !== null} onOpenChange={visible => { if (!visible) setPanel(null); }}>
            <DialogContent className="studio-dialog" aria-describedby={undefined}
                onCloseAutoFocus={event => { event.preventDefault(); input.current?.focus({ preventScroll: true }); }}>
                {panel && <Feedback {...feed} />}
                {typeof panel === "string" ?
                    <Settings page={panel} current={current} initialFolder={folder} connections={data.connections} environments={data.environments}
                        save={save} busy={busy} select={changeEnvironment} setError={setError} reload={reload} open={open} />
                    : panel && inspected && current && <GoalDetails goal={inspected} verification={panel.verification}
                        proposal={current.desk.proposals?.find(p => p.goalId === inspected.id)}
                        environmentId={current.id} busy={busy} save={save} />}
            </DialogContent>
        </Dialog>
    </div>;
}
