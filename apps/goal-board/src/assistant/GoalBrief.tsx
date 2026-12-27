import { MessageScroller } from "@shadcn/react/message-scroller";
import { ArrowDown, Info, LoaderCircle, Reply } from "lucide-react";
import { useCallback, type ReactNode } from "react";
import { Button } from "../components/ui/button";
import { Bubble, BubbleContent, Marker, MarkerContent, Message, MessageContent } from "../components/ui/message";
import type { SupervisionDeskState } from "../../../../packages/web-contracts/src/wire";
import { conversationEntries, type Actions, type ChatMessage, type ReplyTarget } from "./conversation";
import type { Inspection } from "./TaskPanel";
import { GoalCard } from "./GoalCard";
import { ProposalCard, ReadCard } from "./ProposalCard";

type Props = Actions & {
    desk: SupervisionDeskState;
    focusId?: string;
    requestId?: string;
    pending?: ChatMessage;
    selection?: Inspection;
    show: (selection: Inspection) => void;
    positions: Map<string, number>;
    reply: (target: ReplyTarget) => void;
    focus: (id: string) => void;
    inspect: (id: string, verification: boolean) => void;
};

function AssistantMessage({ children }: { children: ReactNode }) {
    return <Message>
        <span className="brand-mark" role="img" aria-label="Assistant" />
        <MessageContent>{children}</MessageContent>
    </Message>;
}

function TranscriptMessage({ message, reply }: { message: ChatMessage; reply: Props["reply"] }) {
    const { speaker, text, topicId, goalId } = message;
    const action = (topicId || goalId) && <Button variant="ghost" size="icon" className="reply-action"
        aria-label="Reply" onClick={() => reply(goalId ? { goalId } : { topicId })}>
        <Reply aria-hidden="true" />
    </Button>;
    if (speaker === "user") return <Message align="end" aria-label="You">
        <MessageContent>
            <Bubble><BubbleContent data-selection-content="">{text}</BubbleContent>{action}</Bubble>
            {message.replyState === "pending" && <Marker role="status">
                <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />
                <MarkerContent>Assistant is working…</MarkerContent>
            </Marker>}
            {(message.replyState === "interrupted" || message.replyState === "failed") && <Marker role="alert">
                <Info aria-hidden="true" />
                <MarkerContent>{message.replyState === "failed" ? "Assistant request failed." : "Assistant response interrupted."} Check the conversation before retrying.</MarkerContent>
            </Marker>}
        </MessageContent>
    </Message>;
    if (speaker === "host") return <Marker>
        <Info aria-hidden="true" /><MarkerContent data-selection-content="">{text}</MarkerContent>{action}
    </Marker>;
    return <AssistantMessage>
        <p data-selection-content="">{text}</p>{action}
    </AssistantMessage>;
}

function focusRequest(element: HTMLDivElement | null) {
    element?.focus({ preventScroll: true });
}

export function GoalBrief({ desk, pending, focusId, requestId, reply, focus, inspect, selection, show, positions, ...actions }: Props) {
    const scrollKey = actions.environmentId + "/" + (focusId ?? "chat");
    const restore = useCallback((node: HTMLDivElement | null) => {
        if (!node) return;
        const position = positions.get(scrollKey);
        if (position !== undefined && !requestId) {
            const frame = requestAnimationFrame(() => { node.scrollTop = position; });
            return () => cancelAnimationFrame(frame);
        }
    }, [positions, scrollKey, requestId]);
    const entries = conversationEntries(desk, focusId);
    if (pending && (!focusId || pending.goalId === focusId) && !desk.messages.some(m => m.id === pending.id)) {
        entries.push({ kind: "message", key: pending.id!, message: pending });
    }
    function render(entry: typeof entries[number]) {
        switch (entry.kind) {
            case "message":
                return <TranscriptMessage message={entry.message} reply={reply} />;
            case "read": {
                const request = <ReadCard {...actions} grant={entry.grant} />;
                return entry.grant.state === "pending" ? <AssistantMessage>{request}</AssistantMessage> : request;
            }
            case "proposal": {
                const { proposal } = entry;
                return <AssistantMessage>
                    <ProposalCard {...actions} proposal={proposal} started={focus}
                        original={desk.goals.find(g => g.id === proposal.original?.goalId)}
                        revise={() => reply({ topicId: proposal.topicId, revise: { id: proposal.id, revision: proposal.revision } })} />
                </AssistantMessage>;
            }
            case "goal":
                return <AssistantMessage>
                    <GoalCard {...actions} goal={entry.goal} index={entry.index}
                        selection={selection} show={show} activity={entry.activity} focused={focusId === entry.goal.id}
                        ask={() => focus(entry.goal.id)} details={() => inspect(entry.goal.id, false)} evidence={() => inspect(entry.goal.id, true)} />
                </AssistantMessage>;
        }
    }
    return <MessageScroller.Provider key={focusId ? "goal-" + focusId : requestId ?? "all"} autoScroll
        defaultScrollPosition={requestId ? "last-anchor" : "end"}>
        <MessageScroller.Root className="thread">
            <MessageScroller.Viewport aria-label="Conversation" className="thread-viewport"
                ref={restore}
                onScroll={({currentTarget: node}) => {
                    if (node.scrollHeight - node.scrollTop - node.clientHeight < 3) positions.delete(scrollKey);
                    else positions.set(scrollKey, node.scrollTop);
                }}>
                <MessageScroller.Content className="thread-content studio-column">
                    {entries.map(entry => <MessageScroller.Item key={entry.key} messageId={entry.key}
                        scrollAnchor={entry.key === requestId}
                        ref={entry.key === requestId ? focusRequest : undefined}
                        tabIndex={entry.key === requestId ? -1 : undefined}>
                        {render(entry)}
                    </MessageScroller.Item>)}
                </MessageScroller.Content>
            </MessageScroller.Viewport>
            <MessageScroller.Button behavior="instant" className="jump-to-latest"
                render={<Button variant="outline" size="icon" aria-label="Scroll to latest" />}>
                <ArrowDown aria-hidden="true" />
            </MessageScroller.Button>
        </MessageScroller.Root>
    </MessageScroller.Provider>;
}
