import type { Ref } from "react";
import { ArrowUp, ChevronDown, Folder, GitCommitHorizontal, LoaderCircle, X } from "lucide-react";
import { Button } from "../components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupTextarea } from "../components/ui/input-group";
import { Separator } from "../components/ui/separator";
import type { Environment, Goal, ReplyTarget } from "./conversation";
import type { SettingsPage } from "./Settings";

type Props = {
    current?: Environment;
    goal?: Goal;
    target?: ReplyTarget;
    home: boolean;
    hasConnections: boolean;
    busy: boolean;
    posting: boolean;
    input: Ref<HTMLTextAreaElement>;
    draft: string;
    edit: (text: string) => void;
    clear: () => void;
    send: () => void;
    chooseFolder: () => void;
    open: (page: SettingsPage) => void;
};

export function Composer({ current, goal, target, home, hasConnections, busy, posting, input, draft, edit, clear, send, chooseFolder, open }: Props) {
    const desk = current?.desk;
    const proposal = desk?.proposals?.find(p => p.topicId === target?.topicId);
    const replyLabel = desk?.goals.find(g => g.id === target?.goalId)?.brief.objective
        ?? proposal?.brief.objective
        ?? desk?.messages.find(m => m.topicId === target?.topicId && m.speaker === "user")?.text;
    const selected = goal && desk?.proposals?.find(p => p.goalId === goal.id);
    const baseline = selected?.repository.baseline ?? proposal?.repository.baseline ?? current?.repository.baseline;
    const placeholder = target?.revise ? "Suggest a change…" : goal ? "Ask about this goal…"
        : home ? "Ask a question or delegate a task…" : "Message Assistant…";

    return <form aria-label="Ask Assistant" className="composer studio-column" onSubmit={event => {
        event.preventDefault();
        if (!busy && draft.trim()) send();
    }}>
        <InputGroup>
            {target && <Button type="button" variant="secondary" className="reply-target" onClick={clear} aria-label="Clear reply target">
                <span className="truncate">{target.revise ? "Revising" : "Replying to"} {replyLabel ?? "this request"}</span>
                <X data-icon="inline-end" />
            </Button>}
            <label className="sr-only" htmlFor="assistant-input">Message Assistant</label>
            <div className="message-field" data-text={draft}>
                <InputGroupTextarea ref={input} autoFocus id="assistant-input" name="message" required maxLength={4096}
                    value={draft} rows={2} placeholder={placeholder} onChange={event => edit(event.target.value)}
                    onKeyDown={event => {
                        if (event.key !== "Enter" || event.shiftKey) return;
                        event.preventDefault();
                        if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229 || event.repeat) return;
                        if (draft.trim()) event.currentTarget.form?.requestSubmit();
                    }} />
            </div>
            <InputGroupAddon align="block-end">
                <div className="composer-context">
                    <Button type="button" variant="ghost" aria-label={current ? "Environment" : "Choose folder"}
                        onClick={() => current ? open("environments") : chooseFolder()}>
                        <Folder data-icon="inline-start" /><span className="truncate">{current?.name ?? "Choose folder"}</span>
                        <ChevronDown data-icon="inline-end" />
                    </Button>
                    {baseline && <span className="composer-baseline">
                        <Separator orientation="vertical" /><GitCommitHorizontal aria-hidden="true" />
                        <span className="sr-only">{selected || proposal ? "Baseline" : "Registered commit"}</span>
                        {baseline.slice(0, 7)}
                    </span>}
                </div>
                <Button className="composer-model" type="button" variant="ghost" aria-label={current ? "Assistant model" : "Connections"}
                    onClick={() => open(current ? "model" : "connections")}>
                    <span className="truncate">{current?.bindings.assistant.modelId ?? (hasConnections ? "Connections" : "Connect model")}</span>
                    <ChevronDown data-icon="inline-end" />
                </Button>
                <Button type="submit" className="send-message" size="icon" aria-label="Send message" disabled={busy || !draft.trim()}>
                    {posting ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <ArrowUp aria-hidden="true" />}
                </Button>
            </InputGroupAddon>
        </InputGroup>
    </form>;
}
