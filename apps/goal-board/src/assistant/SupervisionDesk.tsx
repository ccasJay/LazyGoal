import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronRight, History, MessageCircle, Settings2 } from "lucide-react";
import { Alert, AlertDescription } from "../components/ui/alert";
import { Button } from "../components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "../components/ui/dialog";
import { Separator } from "../components/ui/separator";
import { chooseProjectDirectory } from "../desktop-selection";
import type { SupervisionSnapshot } from "../../../../packages/web-contracts/src/wire";
import { Composer } from "./Composer";
import { GoalBrief } from "./GoalBrief";
import { GoalDetails, GoalList } from "./GoalCard";
import { Horizon } from "./Horizon";
import { Settings, type SettingsPage } from "./Settings";
import { useSupervisionFeed } from "./useSupervisionFeed";
import { pendingRequestId, type ReplyTarget } from "./conversation";

type Panel = SettingsPage | "history" | { goalId: string; verification: boolean };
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
    const [view, setView] = useState<View>(hasHistory ? "conversation" : "home");
    const [panel, setPanel] = useState<Panel | null>(null);
    const [folder, setFolder] = useState("");
    const [target, setTarget] = useState<ReplyTarget>();
    const [draft, setDraft] = useState("");
    const [posting, setPosting] = useState<{ id: string; text: string; goalId?: string }>();
    const pendingMessage = useRef<{ content: string; id: string } | null>(null);
    const input = useRef<HTMLTextAreaElement>(null);
    const home = view === "home";
    const focused = typeof view === "object" && "goalId" in view ? desk?.goals.find(g => g.id === view.goalId) : undefined;
    const requestId = typeof view === "object" && "requestId" in view ? view.requestId : undefined;
    const inspected = panel && typeof panel === "object" ? desk?.goals.find(g => g.id === panel.goalId) : undefined;
    const hasConnections = data.connections.length > 0;
    const review = desk && pendingRequestId(desk, focused?.id);

    useEffect(() => {
        function shortcut(event: KeyboardEvent) {
            if (event.isComposing || panel || !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
            event.preventDefault();
            setPanel("history");
        }
        window.addEventListener("keydown", shortcut);
        return () => window.removeEventListener("keydown", shortcut);
    }, [panel]);

    function open(page: Panel | null) {
        setError("");
        setPanel(page);
    }
    function navigate(next: View) {
        setView(next);
        setTarget(undefined);
        setPanel(null);
        if (typeof next === "string" || "goalId" in next) input.current?.focus({ preventScroll: true });
    }
    function changeEnvironment(id: string) {
        if (current?.id === id) return open(null);
        const next = data.environments.find(e => e.id === id);
        if (current) setDraft("");
        pendingMessage.current = null;
        setFolder("");
        setPosting(undefined);
        select(id);
        navigate(next?.desk.messages.length || next?.desk.goals.length ? "conversation" : "home");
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
        navigate({ goalId });
    }
    function reply(next?: ReplyTarget) {
        setTarget(next);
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
            setDraft(value => value === draft ? "" : value);
            setTarget(value => value === target ? undefined : value);
        }
    }

    return <div className="app-frame" data-view={home ? "home" : "thread"}>
        <header className="windowbar">
            <Button className="identity" variant="ghost" aria-label="LazyGoal home" onClick={() => navigate("home")}>
                <span className="brand-mark" aria-hidden="true" /><span className="wordmark">LazyGoal</span>
            </Button>
            {!home && <Button variant="ghost" className="thread-name" onClick={() => open("history")}>
                <span className="truncate">{focused?.brief.objective ?? current?.name}</span><ChevronDown data-icon="inline-end" />
            </Button>}
            <nav aria-label="Workspace">
                <Button variant="ghost" aria-label="History" className="history-button" onClick={() => open("history")}>
                    <History data-icon="inline-start" /><span>History</span>
                </Button>
                <Separator orientation="vertical" />
                <Button variant="ghost" size="icon" aria-label="Settings" onClick={() => open("settings")}><Settings2 /></Button>
            </nav>
        </header>
        {!panel && <Feedback {...feed} />}
        <main className="studio">
            {home && <h1>What’s the goal?</h1>}
            {!home && current && <GoalBrief key={current.id} desk={current.desk} environmentId={current.id} busy={busy} save={save}
                requestId={requestId}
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
                        <Button size="sm" variant="ghost" onClick={() => open("history")}>
                            View all<ChevronRight data-icon="inline-end" />
                        </Button>
                    </div>
                    <GoalList goals={desk.goals.slice(0, 3)} onSelect={focus} />
                </>}
            </section>}
        </main>
        <Dialog open={panel !== null} onOpenChange={visible => { if (!visible) setPanel(null); }}>
            <DialogContent className="studio-dialog" aria-describedby={undefined}
                onCloseAutoFocus={event => { event.preventDefault(); input.current?.focus({ preventScroll: true }); }}>
                {panel && <Feedback {...feed} />}
                {panel === "history" ? <>
                    <DialogTitle>History</DialogTitle>
                    {hasHistory && current ? <div className="studio-list">
                        <Button className="studio-choice" variant="ghost" onClick={() => navigate("conversation")}>
                            <MessageCircle data-icon="inline-start" /><span>{current.name} conversation</span><ChevronRight data-icon="inline-end" />
                        </Button>
                        <GoalList goals={current.desk.goals} onSelect={focus} />
                    </div> : <p className="request-note">No conversations yet.</p>}
                </> : typeof panel === "string" ?
                    <Settings page={panel} current={current} initialFolder={folder} connections={data.connections} environments={data.environments}
                        save={save} busy={busy} select={changeEnvironment} setError={setError} reload={reload} open={open} />
                    : panel && inspected && current && <GoalDetails goal={inspected} verification={panel.verification}
                        proposal={current.desk.proposals?.find(p => p.goalId === inspected.id)}
                        environmentId={current.id} busy={busy} save={save} />}
            </DialogContent>
        </Dialog>
    </div>;
}
