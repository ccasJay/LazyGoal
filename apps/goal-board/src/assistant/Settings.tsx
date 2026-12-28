import { useState } from "react";
import { Check, ChevronRight, Folder, Layers, Plus, Unplug } from "lucide-react";
import { OPENCODE_GO_RESPONSES_BASE_URL } from "../../../../packages/web-contracts/src/index";
import type { SupervisionRoles, SupervisionSnapshot } from "../../../../packages/web-contracts/src/wire";
import { ChatGPTPlanSettings } from "../components/ChatGPTPlanSettings";
import { Button } from "../components/ui/button";
import { DialogTitle } from "../components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "../components/ui/field";
import { Input } from "../components/ui/input";
import { NativeSelect, NativeSelectOption } from "../components/ui/native-select";
import { chooseProjectDirectory } from "../desktop-selection";
import { EnvironmentRoleFields, roles } from "./EnvironmentRoleFields";
import type { Environment, Save } from "./conversation";

export type SettingsPage = "settings" | "environments" | "model" | "create" | "connections";
type SetupProps = {
    connections: SupervisionSnapshot["connections"];
    busy: boolean;
    save: Save;
};
type Props = SetupProps & {
    page: SettingsPage;
    initialFolder: string;
    environments: Environment[];
    current?: Environment;
    open: (page: SettingsPage | null) => void;
    select: (id: string) => void;
    reload: () => Promise<void>;
    setError: (message: string) => void;
};

function Connections({ connections, save, busy, reload, onSaved }: SetupProps & {
    reload: Props["reload"]; onSaved: () => void;
}) {
    const [connectionId, setConnectionId] = useState("");
    const [provider, setProvider] = useState("custom");
    const editing = connections.find(c => c.id === connectionId);
    const go = editing ? editing.endpoint === OPENCODE_GO_RESPONSES_BASE_URL : provider === "go";
    const editable = connections.filter(c => c.id !== "codex-login");
    return <>
        <DialogTitle>Connections</DialogTitle>
        <ul><ChatGPTPlanSettings onChange={reload} /></ul>
        <form key={JSON.stringify([connectionId, editing?.revision, provider])} onSubmit={async event => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const result = await save({
                kind: "connection", protocol: "responses", label: String(form.get("name")).trim(),
                endpoint: String(form.get("endpoint")).trim(), secret: String(form.get("secret")),
                ...(editing && { id: editing.id, revision: editing.revision }),
            });
            if (result) onSaved();
        }}>
            <FieldGroup>
                {editable.length > 0 && <Field>
                    <FieldLabel htmlFor="connection">Responses connection</FieldLabel>
                    <NativeSelect id="connection" value={connectionId} onChange={event => {
                        setConnectionId(event.target.value);
                        setProvider("custom");
                    }}>
                        <NativeSelectOption value="">New connection</NativeSelectOption>
                        {editable.map(c => <NativeSelectOption value={c.id} key={c.id}>{c.label}</NativeSelectOption>)}
                    </NativeSelect>
                </Field>}
                {!editing && <Field>
                    <FieldLabel htmlFor="provider">Provider</FieldLabel>
                    <NativeSelect id="provider" value={provider} onChange={event => setProvider(event.target.value)}>
                        <NativeSelectOption value="custom">Custom Responses</NativeSelectOption>
                        <NativeSelectOption value="go">OpenCode Go</NativeSelectOption>
                    </NativeSelect>
                </Field>}
                <Field>
                    <FieldLabel htmlFor="connection-name">Name</FieldLabel>
                    <Input id="connection-name" name="name" required maxLength={150}
                        defaultValue={editing?.label ?? (go ? "OpenCode Go" : "")} />
                </Field>
                <Field>
                    <FieldLabel htmlFor="endpoint">Responses base URL</FieldLabel>
                    <Input id="endpoint" name="endpoint" type="url" required readOnly={go}
                        defaultValue={go ? OPENCODE_GO_RESPONSES_BASE_URL : editing?.endpoint} />
                </Field>
                <Field>
                    <FieldLabel htmlFor="secret">API key</FieldLabel>
                    <Input id="secret" name="secret" type="password" autoComplete="off" required maxLength={8192} />
                </Field>
            </FieldGroup>
            {editing && <p className="setup-note">Saving creates a new revision. Existing environments keep their previous binding.</p>}
            <div className="studio-actions"><Button type="submit" disabled={busy}>Save connection</Button></div>
        </form>
    </>;
}

function readBindings(form: FormData, connections: SetupProps["connections"]) {
    return Object.fromEntries(roles.map(role => {
        const field = form.has("customize") ? role : "assistant";
        const connection = connections.find(c => c.id === form.get(field))!;
        return [role, {
            runtimeId: "codex", profileId: role, connectionId: connection.id,
            revision: connection.revision, modelId: String(form.get(field + "Model")).trim(),
        }];
    })) as SupervisionRoles;
}

function NewEnvironment({ connections, busy, save, select, setError, initialFolder }: SetupProps & Pick<Props, "select" | "setError" | "initialFolder">) {
    const [root, setRoot] = useState(initialFolder);
    const [name, setName] = useState(initialFolder.split("/").at(-1) ?? "");
    async function choose() {
        try {
            const folder = await chooseProjectDirectory();
            if (!folder) return;
            setRoot(folder);
            if (!name || name === root.split("/").at(-1)) setName(folder.split("/").at(-1) ?? "");
        } catch {
            setError("Cannot open the folder picker.");
        }
    }
    return <>
        <DialogTitle>New environment</DialogTitle>
        <form onSubmit={async event => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const bindings = readBindings(form, connections);
            const result = await save({ kind: "environment", name: name.trim(), root,
                workers: Number(form.get("workers")), bindings });
            const created = result?.environments.at(-1);
            if (created) select(created.id);
        }}>
            <FieldGroup>
                <Field>
                    <FieldLabel htmlFor="repository">Git repository</FieldLabel>
                    <div className="folder-picker">
                        <Input id="repository" required value={root} onChange={e => setRoot(e.target.value)} placeholder="Repository path" />
                        <Button type="button" variant="secondary" onClick={choose}>Choose folder…</Button>
                    </div>
                </Field>
                <Field>
                    <FieldLabel htmlFor="environment-name">Name</FieldLabel>
                    <Input id="environment-name" name="name" required maxLength={150} value={name} onChange={e => setName(e.target.value)} />
                </Field>
                <EnvironmentRoleFields connections={connections} />
                <details>
                    <summary><ChevronRight aria-hidden="true" />Advanced</summary>
                    <Field orientation="horizontal">
                        <FieldLabel htmlFor="workers">Parallel workers</FieldLabel>
                        <Input id="workers" type="number" name="workers" min={1} defaultValue={1} required />
                    </Field>
                </details>
            </FieldGroup>
            <div className="studio-actions"><Button type="submit" disabled={busy}>Create environment</Button></div>
        </form>
    </>;
}

export function Settings(props: Props) {
    const { current, connections, page, open, select, environments } = props;
    const create = () => open(connections.length ? "create" : "connections");
    if (page === "connections" || (page === "create" && !connections.length)) {
        return <>
            <Connections {...props} onSaved={() => open(current ? null : "create")} />
            {!current && connections.length > 0 &&
                <Button variant="secondary" onClick={create}>New environment<ChevronRight data-icon="inline-end" /></Button>}
        </>;
    }
    if (page === "create") return <NewEnvironment {...props} />;
    if (page === "environments") return <>
        <DialogTitle>Environments</DialogTitle>
        <div className="studio-list">
            {environments.map(env => <Button key={env.id} variant="ghost" className="studio-choice"
                aria-current={env.id === current?.id} onClick={() => select(env.id)}>
                <Folder data-icon="inline-start" />
                <span>{env.name}<small>{env.repository.root}</small></span>
                {env.id === current?.id && <Check data-icon="inline-end" />}
            </Button>)}
            <Button className="studio-choice" variant="ghost" onClick={create}><Plus data-icon="inline-start" />New environment</Button>
        </div>
    </>;
    if (page === "model" && current) {
        const { desk, bindings } = current;
        const active = desk.goals.some(goal => !["accepted", "failed", "cancelled"].includes(goal.state))
            || desk.messages.some(message => message.replyState === "pending");
        const hasApprovals = desk.proposals?.some(p => p.state === "pending" || p.state === "revising")
            || desk.explorations?.some(g => g.state === "pending" || g.state === "approved");
        return <>
            <DialogTitle>Environment models</DialogTitle>
            <form key={JSON.stringify([current.id, bindings])} onSubmit={async event => {
                event.preventDefault();
                const next = readBindings(new FormData(event.currentTarget), connections);
                if (await props.save({ kind: "models", id: current.id, previous: bindings, bindings: next })) open(null);
            }}>
                <EnvironmentRoleFields connections={connections} bindings={bindings} />
                <p className="setup-note">Future messages may share conversation context with the selected Assistant connection.</p>
                {active ? <p className="setup-note">Wait for the Assistant and all goals to finish before switching models.</p>
                    : hasApprovals && <p className="setup-note">Changing models expires pending proposals and file access approvals.</p>}
                <div className="studio-actions">
                    <Button type="button" variant="ghost" onClick={() => open("connections")}>Connections</Button>
                    <Button type="submit" disabled={props.busy || active}>Save models</Button>
                </div>
            </form>
        </>;
    }
    return <>
        <DialogTitle>Settings</DialogTitle>
        <div className="studio-list">
            <Button className="studio-choice" variant="ghost" onClick={() => open("environments")}>
                <Folder data-icon="inline-start" /><span>Environments<small>{current?.name}</small></span><ChevronRight data-icon="inline-end" />
            </Button>
            {current && <Button className="studio-choice" variant="ghost" onClick={() => open("model")}>
                <Layers data-icon="inline-start" /><span>Assistant model<small>{current.bindings.assistant.modelId}</small></span><ChevronRight data-icon="inline-end" />
            </Button>}
            <Button className="studio-choice" variant="ghost" onClick={() => open("connections")}>
                <Unplug data-icon="inline-start" /><span>Connections</span><ChevronRight data-icon="inline-end" />
            </Button>
        </div>
    </>;
}
