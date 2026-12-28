import React, {useEffect, useState} from "react";
import {Button} from "../components/ui/button";
import {Checkbox} from "../components/ui/checkbox";
import {Field, FieldGroup, FieldLabel, FieldLegend, FieldSet} from "../components/ui/field";
import {Input} from "../components/ui/input";
import {NativeSelect, NativeSelectOption} from "../components/ui/native-select";
import {requestJson, BrowserApiError} from "../api";
import {OPENCODE_GO_RESPONSES_BASE_URL, openCodeGoModelCatalogBinding} from "../../../../packages/web-contracts/src/index";
import type {OpenCodeGoModelCatalog, SupervisionRoles, SupervisionSnapshot} from "../../../../packages/web-contracts/src/wire";

export const roles = ["assistant", "supervisor", "worker", "verifier"] as const;
type Role = typeof roles[number];
type Connections = SupervisionSnapshot["connections"];
type CatalogState = {catalog: OpenCodeGoModelCatalog} | {error: string};
const valid = (value: unknown): value is OpenCodeGoModelCatalog => openCodeGoModelCatalogBinding.read(value, "reject").ok;

export function goConnectionError(error: unknown) {
    if (!(error instanceof BrowserApiError)) return undefined;
    switch (error.code) {
        case "opencode_go_key_rejected": return "OpenCode Go rejected the API key. Check its subscription and model-list permission.";
        case "opencode_go_catalog_unavailable": return "Cannot load OpenCode Go models. Try again.";
        case "opencode_go_model_unavailable": return "A selected OpenCode Go model is no longer available. Refresh models.";
        default: return undefined;
    }
}

export function EnvironmentRoleFields({connections, bindings}: {connections: Connections; bindings?: SupervisionRoles}) {
    const [customize, setCustomize] = useState(() => roles.some(role => bindings && (
        bindings[role].connectionId !== bindings.assistant.connectionId ||
        bindings[role].modelId !== bindings.assistant.modelId ||
        bindings[role].revision !== bindings.assistant.revision
    )));
    const [choices, setChoices] = useState<Partial<Record<Role, string>>>({});
    const [models, setModels] = useState<Record<string, string>>({});
    const [catalogs, setCatalogs] = useState<Record<string, CatalogState>>({});
    const [refresh, setRefresh] = useState(0);
    const current = roles.filter(role => role === "assistant" || customize).map(role => ({
        role,
        connection: connections.find(c => c.id === (choices[role] ?? bindings?.[role].connectionId)) ?? (bindings ? undefined : connections[0]),
    }));
    const targets = Array.from(new Map(current.map(item => item.connection)
        .filter((connection): connection is Connections[number] => connection?.endpoint === OPENCODE_GO_RESPONSES_BASE_URL)
        .map(connection => [connection.id, [connection.id, connection.revision] as const])).values());
    const key = JSON.stringify(targets);
    useEffect(() => {
        const abort = new AbortController();
        const selected = JSON.parse(key) as Array<[string, number]>;
        setCatalogs({});
        for (const [connectionId, revision] of selected) {
            const params = new URLSearchParams({connectionId, revision: String(revision)});
            void requestJson("/api/supervision/opencode-go/models?" + params.toString(), valid, abort.signal)
                .then(catalog => {
                    if (catalog.connectionId !== connectionId || catalog.revision !== revision) throw Error("Stale model catalog");
                    if (!abort.signal.aborted) setCatalogs(previous => ({...previous, [connectionId]:{catalog}}));
                })
                .catch(error => {
                    if (!abort.signal.aborted) setCatalogs(previous => ({...previous, [connectionId]:{
                        error: goConnectionError(error) ?? "Cannot load OpenCode Go models.",
                    }}));
                });
        }
        return () => abort.abort();
    }, [key, refresh]);
    return <>
        {current.map(({role, connection}) => {
            const go = connection?.endpoint === OPENCODE_GO_RESPONSES_BASE_URL;
            const state = connection && catalogs[connection.id];
            const catalog = state && "catalog" in state && state.catalog.revision === connection.revision ? state.catalog : undefined;
            const initial = bindings?.[role];
            const selection = JSON.stringify([role, connection?.id, connection?.revision]);
            const model = models[selection] ?? (initial && initial.connectionId === connection?.id ? initial.modelId : "");
            function chooseModel(value: string) {
                setModels(previous => ({...previous, [selection]: value}));
            }
            return <FieldSet key={role} className="role-fields">
                <FieldLegend>{customize ? role[0].toUpperCase() + role.slice(1) : "All roles"}</FieldLegend>
                <FieldGroup>
                <Field><FieldLabel htmlFor={role}>Connection</FieldLabel>
                <NativeSelect id={role} name={role} aria-label={role + " connection"} required value={connection?.id ?? ""} onChange={event => {
                    const id = event.target.value;
                    setChoices(previous => ({...previous, [role]:id}));
                }}>
                    {!connection && <NativeSelectOption value="" disabled>Choose connection</NativeSelectOption>}
                    {connections.map(c => <NativeSelectOption value={c.id} key={c.id}>{c.label}</NativeSelectOption>)}
                </NativeSelect></Field>
                <Field key={selection}>
                <FieldLabel htmlFor={role + "Model"}>Model</FieldLabel>{go
                    ? <NativeSelect id={role + "Model"} name={role + "Model"} aria-label={role + " model"} required
                        value={catalog?.models.some(item => item.id === model) ? model : ""} onChange={event => chooseModel(event.target.value)}>
                        <NativeSelectOption value="" disabled>{catalog ? "Choose model" : state && "error" in state ? "Models unavailable" : "Loading models…"}</NativeSelectOption>
                        {catalog?.models.map(model => <NativeSelectOption key={model.id} value={model.id}>{model.name}</NativeSelectOption>)}
                    </NativeSelect>
                    : <Input required value={model} onChange={event => chooseModel(event.target.value)} id={role + "Model"} name={role + "Model"} maxLength={256} placeholder="Model ID" aria-label={role + " model"}/>}
                </Field>
                </FieldGroup>
                {go && state && "error" in state && <p role="alert">{state.error}</p>}
            </FieldSet>;
        })}
        {targets.length > 0 && <Button type="button" variant="outline" onClick={() => setRefresh(value => value + 1)}>Refresh models</Button>}
        <Field orientation="horizontal" className="customize-roles">
            <Checkbox id="customize" name="customize" checked={customize} onCheckedChange={value => setCustomize(value === true)} />
            <FieldLabel htmlFor="customize">Choose models by role</FieldLabel>
        </Field>
    </>;
}
