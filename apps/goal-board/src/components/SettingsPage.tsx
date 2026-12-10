import { Button } from "./ui/button";
import { ChatGPTPlanSettings } from "./ChatGPTPlanSettings";
import { isDesktopRuntime } from "../api-connection";
import { Command, CommandInput, CommandItem, CommandList } from "./ui/command";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { FieldSet } from "./ui/field";
import { Input } from "./ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { RadioGroup, RadioGroupItem } from "./ui/radio-group";
import { readThemePreference, writeThemePreference, type ThemePreference } from "../theme-preferences";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";

import { ChevronLeft, ChevronRight, ExternalLink, Eye, EyeOff, Plus, Search } from "lucide-react";

import { browserApi, BrowserApiError } from "../api";
import { modelSourceKey, type ModelConnection } from "../model-directory";
import { errorMessage } from "../types";
import {
  PROVIDER_PRESETS,
  PROVIDER_PROTOCOLS,
  matchProviderPresets,
  matchesProviderPreset,
  providerFamilyAcceptsEndpoint,
  providerFamilyRequiresEndpoint,
  providerProtocolLabel,
  uniqueConnectionName,
  type ProviderPreset,
  type ProviderProtocol,
} from "../provider-presets";
import {
  buildConnectionDeleteEdit,
  buildConnectionEdit,
  createConnectionDraft,
  createDiscoveredModelDraft,
  createModelDraft,
  isDiscoverableProviderModel,
  saveSettingsEdits,
  settingsErrorText,
  type SettingsClient,
  type SettingsConnectionDraft,
  type SettingsEditPlan,
  type SettingsModelDraft,
} from "../settings-draft";
import type {
  BrowserProviderModel,
  BrowserProviderModelQuery,
  BrowserSettings,
  BrowserSettingsConnection,
  BrowserSettingsDiagnostic,
  BrowserSettingsEdit,
  BrowserSettingsSelection,
} from "../../../../packages/web-contracts/src/index";

import { useComposerKeyboard } from "../composer-keyboard";

const CONFLICT_NOTICE = "Settings changed while you were editing. Your draft is unchanged; saving applies only your edits to the latest settings.";
const CHATGPT_PLAN_NAME = "chatgpt-plan";

const settingsClient: SettingsClient = {
  read: signal => browserApi.getSettings(signal),
  write: input => browserApi.writeSettings(input),
};

type ActivityWidth = "standard" | "wide";

type SettingsSectionDefinition = {
  readonly value: string;
  readonly label: string;
  /** 当前搜索词命中的行数；为零的分区在筛选时从侧栏隐藏。 */
  readonly matchCount: number;
  /** 该分区是否存在可筛选的行；表单页没有可筛选的行。 */
  readonly searchable: boolean;
  readonly content: ReactNode;
  readonly footer?: ReactNode;
};

/** AI 页发起创建时的目标：协议或预设。 */
export type ProviderCreateTarget =
  | { readonly kind: "protocol"; readonly protocol: ProviderProtocol }
  | { readonly kind: "preset"; readonly preset: ProviderPreset };

type EditorState =
  | { readonly kind: "list" }
  | { readonly kind: "edit"; readonly baseline: BrowserSettingsConnection; readonly version: string; readonly draft: SettingsConnectionDraft; readonly preset?: ProviderPreset }
  | { readonly kind: "create"; readonly draft: SettingsConnectionDraft; readonly target: ProviderCreateTarget };

type PresetModelResult = {
  readonly request: BrowserProviderModelQuery;
  readonly attempt: number;
} & (
  | { readonly kind: "loaded"; readonly models: readonly BrowserProviderModel[] }
  | { readonly kind: "failed"; readonly message: string }
);

function usePresetModels(editor: EditorState, preset: ProviderPreset | undefined, settingsVersion: string | undefined) {
  const draft = editor.kind === "list" ? undefined : editor.draft;
  const apiKey = draft?.apiKey.trim();
  const name = editor.kind === "edit" ? editor.draft.name : undefined;
  const hasSavedKey = editor.kind === "edit" && editor.draft.hasApiKey;
  const family = draft?.family;
  const baseURL = family !== undefined && providerFamilyAcceptsEndpoint(family)
    ? draft?.baseURL.trim() || (family === "openai-compatible" ? preset?.endpoint : undefined)
    : undefined;
  const request = useMemo<BrowserProviderModelQuery | undefined>(() => {
    if (preset === undefined || family === undefined || (!apiKey && !hasSavedKey)) return undefined;
    return { family, ...(name ? { name } : {}), ...(apiKey ? { apiKey } : {}), ...(baseURL ? { baseURL } : {}) };
  }, [preset, family, name, apiKey, hasSavedKey, baseURL, settingsVersion]);

  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<PresetModelResult>();
  useEffect(() => {
    setResult(undefined);
    if (request === undefined) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void browserApi.fetchProviderModels(request, controller.signal).then(({ models }) => {
        if (!controller.signal.aborted) setResult({ request, attempt, kind: "loaded", models });
      }).catch((cause: unknown) => {
        if (!controller.signal.aborted) setResult({ request, attempt, kind: "failed", message: errorMessage(cause) });
      });
    }, request.apiKey === undefined ? 0 : 500);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [request, attempt]);

  const current = result?.request === request && result?.attempt === attempt ? result : undefined;
  return {
    current,
    loading: request !== undefined && current === undefined,
    retry: () => setAttempt(value => value + 1),
  };
}

/** 设置分组标题；可带一个右侧动作。 */
function SettingsGroup(props: { readonly label: string; readonly children?: ReactNode }) {
  return <div className="settings-group">{props.label}{props.children}</div>;
}

/**
 * 单条设置：左侧标题与说明，右侧控件。
 *
 * @remarks
 * `htmlFor` 让标题成为控件的标签；`titleId` 供 `aria-labelledby` 等外部引用。
 */
function SettingsRow(props: {
  readonly title: ReactNode;
  readonly titleId?: string;
  readonly htmlFor?: string;
  readonly description?: ReactNode;
  readonly children?: ReactNode;
}) {
  return (
    <div className="settings-row">
      <div className="settings-row-main">
        <div className="settings-row-title" id={props.titleId}>
          {props.htmlFor === undefined ? props.title : <label htmlFor={props.htmlFor}>{props.title}</label>}
        </div>
        {props.description !== undefined && <p className="settings-row-desc">{props.description}</p>}
      </div>
      {props.children !== undefined && <div className="settings-row-control">{props.children}</div>}
    </div>
  );
}

/** 设置弹窗的两栏外壳：侧栏负责分区导航与筛选，内容区负责滚动与固定操作栏。 */
function SettingsLayout(props: {
  readonly navSections: readonly SettingsSectionDefinition[];
  readonly activeSection: SettingsSectionDefinition | undefined;
  readonly onSelectSection: (value: string) => void;
  readonly query: string;
  readonly onQueryChange: (value: string) => void;
  readonly searchable: boolean;
  readonly before?: ReactNode;
}) {
  return (
    <div className="settings-page">
      <aside className="settings-side">
        {props.searchable && <div className="settings-search">
          <Search size={13} aria-hidden="true" />
          <input type="search" value={props.query} placeholder="Search settings" aria-label="Search settings"
            onChange={event => props.onQueryChange(event.target.value)} />
        </div>}
        <nav className="settings-nav" aria-label="Settings">
          {props.navSections.map(section => <button
            key={section.value}
            type="button"
            aria-current={props.activeSection?.value === section.value ? "page" : undefined}
            onClick={() => props.onSelectSection(section.value)}
          >{section.label}</button>)}
        </nav>
        <div className="settings-side-foot"><kbd>Esc</kbd><span>Close settings</span></div>
      </aside>
      <div className="settings-content">
        {props.activeSection === undefined
          ? <div className="settings-scroll"><p className="settings-empty-note">No settings match this search.</p></div>
          : <>
            <div className="settings-scroll">
              {props.before}
              {props.activeSection.content}
            </div>
            {props.activeSection.footer !== undefined && <div className="settings-foot">{props.activeSection.footer}</div>}
          </>}
      </div>
    </div>
  );
}

/** 设置文件中的可定位诊断；非空时写入操作应全部禁用。 */
export function SettingsDiagnostics(props: {
  readonly title: string;
  readonly diagnostics: readonly BrowserSettingsDiagnostic[];
}) {
  if (props.diagnostics.length === 0) return null;
  return (
    <div className="settings-diagnostics" role="alert" data-testid="settings-diagnostics">
      <p className="settings-diagnostics-title">{props.title}</p>
      <ul className="settings-diagnostics-list">
        {props.diagnostics.map((item, index) => <li key={`${item.path}:${index}`}>
          <code>{item.path}</code>
          <span>{item.message}</span>
        </li>)}
      </ul>
    </div>
  );
}

/**
 * AI 页：供应商预设与 `settings.json` 中已声明连接的统一列表。
 *
 * @remarks
 * 预设聚合所有匹配连接；未匹配的连接按用户保存的连接名展示。
 * 凭据只以“已保存”与掩码呈现，列表数据本身不含明文。
 */
export function AiSection(props: {
  readonly connections: readonly BrowserSettingsConnection[];
  readonly presets: readonly ProviderPreset[];
  readonly onAdd: (target: ProviderCreateTarget) => void;
  readonly onEdit: (connection: BrowserSettingsConnection) => void;
  readonly chatGPTPlan?: ReactNode;
}) {
  const { matched, others } = matchProviderPresets(props.connections, props.presets);
  return <>
    <div className="settings-page-head">
      <div>
        <h3 className="settings-page-title">AI</h3>
        <p className="settings-page-sub">Each connection uses credentials saved on this device to access a model provider.</p>
      </div>
      <AddProviderMenu onSelect={props.onAdd} />
    </div>
    <ul className="settings-provider-list">
      {props.chatGPTPlan}
      {props.presets.map(preset => {
        const connections = matched.get(preset.id) ?? [];
        return <li key={preset.id} className="settings-provider-entry" data-testid={`settings-preset-${preset.id}`}>
          <div className="settings-provider-entry-main">
            <div className="settings-provider-heading">
              <ProviderPresetIcon preset={preset} />
              <strong>{preset.name}</strong>
              {connections.length > 0 && <span className="settings-provider-state">Configured</span>}
            </div>
            <div className="settings-provider-api">
              <p className="settings-provider-subhead">API key</p>
              <p className="settings-row-desc">
                <a className="settings-provider-link" href={preset.apiKeyURL} target="_blank" rel="noopener noreferrer"
                  aria-label={`Open API keys for ${preset.name}`}>
                  Open API keys<ExternalLink size={12} aria-hidden="true" />
                </a>
              </p>
            </div>
          </div>
          {connections.length === 0 && <div className="settings-row-control">
            <Button variant="ghost" size="sm" type="button" className="secondary"
              aria-label={`Set up ${preset.name}`} onClick={() => props.onAdd({ kind: "preset", preset })}>
              Set up<ChevronRight size={13} aria-hidden="true" />
            </Button>
          </div>}
          {connections.length > 0 && <ul className="settings-provider-connections" aria-label={`${preset.name} connections`}>
            {connections.map(connection => <li key={connection.name}>
              <span className="settings-row-desc">Connection: {connection.name}</span>
              <ConnectionSetupButton connection={connection} onEdit={props.onEdit} />
            </li>)}
          </ul>}
        </li>;
      })}
      {others.map(connection => <li key={`${connection.family}/${connection.name}`} className="settings-provider-entry"
        data-testid={`settings-connection-${connection.family}-${connection.name}`}>
        <div className="settings-provider-entry-main">
          <div className="settings-provider-heading">
            <strong>{providerProtocolLabel(connection.family)}</strong>
          </div>
          <p className="settings-row-desc">Connection: {connection.name}</p>
          <ConnectionFacts connection={connection} />
        </div>
        <div className="settings-row-control">
          <ConnectionSetupButton connection={connection} onEdit={props.onEdit} />
        </div>
      </li>)}
    </ul>
    {props.presets.length === 0 && others.length === 0 && <p className="settings-empty-note">No providers are available.</p>}
  </>;
}

function ConnectionSetupButton({ connection, onEdit }: {
  readonly connection: BrowserSettingsConnection;
  readonly onEdit: (connection: BrowserSettingsConnection) => void;
}) {
  return <Button variant="ghost" size="sm" type="button" className="secondary"
    aria-label={`Set up connection ${connection.name}`} onClick={() => onEdit(connection)}>
    Set up<ChevronRight size={13} aria-hidden="true" />
  </Button>;
}

/** 预设供应商的品牌图标；未登记图标的预设不渲染。 */
function ProviderPresetIcon(props: { readonly preset: ProviderPreset }) {
  switch (props.preset.icon) {
    case "opencode":
      return <svg viewBox="0 0 240 300" width="16" height="20" className="shrink-0" aria-hidden="true" focusable="false">
        <path d="M180 240H60V120H180V240Z" fill="#D2D2D2" />
        <path d="M180 60H60V240H180V60ZM240 300H0V0H240V300Z" fill="#1F1F1F" />
      </svg>;
    case "mistral":
      return <svg className="settings-provider-icon" viewBox="0 0 129 91" aria-hidden="true" focusable="false">
        <rect x="18.292" y="0" width="18.293" height="18.123" fill="#ffd800" />
        <rect x="91.473" y="0" width="18.293" height="18.123" fill="#ffd800" />
        <rect x="18.292" y="18.121" width="36.586" height="18.123" fill="#ffaf00" />
        <rect x="73.181" y="18.121" width="36.586" height="18.123" fill="#ffaf00" />
        <rect x="18.292" y="36.243" width="91.476" height="18.122" fill="#ff8205" />
        <rect x="18.292" y="54.37" width="18.293" height="18.123" fill="#fa500f" />
        <rect x="54.883" y="54.37" width="18.293" height="18.123" fill="#fa500f" />
        <rect x="91.473" y="54.37" width="18.293" height="18.123" fill="#fa500f" />
        <rect x="0" y="72.504" width="54.89" height="18.123" fill="#e10500" />
        <rect x="73.181" y="72.504" width="54.89" height="18.123" fill="#e10500" />
      </svg>;
    default:
      return null;
  }
}

/** 一个已声明连接的端点、模型数与凭据状态。 */
function ConnectionFacts(props: { readonly connection: BrowserSettingsConnection }) {  const { connection } = props;
  return <>
    <p className="settings-row-desc">{connection.baseURL ?? "Provider default endpoint"}</p>
    <p className="settings-provider-meta">
      <span>{connection.models.length} {connection.models.length === 1 ? "model" : "models"}</span>
      {connection.hasApiKey
        ? <span>Credential saved</span>
        : <span className="settings-row-warning">No credential saved.</span>}
    </p>
  </>;
}

/** 已知供应商使用预设配置，自定义连接由用户选择调用协议。 */
function AddProviderMenu(props: { readonly onSelect: (target: ProviderCreateTarget) => void }) {
  return <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button variant="ghost" size="sm" type="button" className="primary">
        <Plus size={14} aria-hidden="true" />Add Provider
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="settings-add-menu">
      <DropdownMenuGroup>
        {PROVIDER_PRESETS.map(preset => <DropdownMenuItem key={preset.id}
          onSelect={() => props.onSelect({ kind: "preset", preset })}>
          {preset.name}
        </DropdownMenuItem>)}
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>Custom provider</DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="settings-add-menu">
            <DropdownMenuGroup>
              {PROVIDER_PROTOCOLS.map(protocol => <DropdownMenuItem key={protocol.family}
                onSelect={() => props.onSelect({ kind: "protocol", protocol })}>
                <span className="settings-add-item">
                  <span>{protocol.label}</span>
                  <span className="settings-add-item-desc">{protocol.description}</span>
                </span>
              </DropdownMenuItem>)}
            </DropdownMenuGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      </DropdownMenuGroup>
    </DropdownMenuContent>
  </DropdownMenu>;
}

/**
 * 连接编辑表单：身份、端点、凭据与模型列表。
 *
 * @remarks
 * 预设显示自动发现的状态。自定义连接可浏览目录并手动编辑模型草稿。
 * 凭据输入不回显已保存值，留空表示保留原凭据。
 */
export function ProviderEditor(props: {
  readonly draft: SettingsConnectionDraft;
  readonly creating: boolean;
  /** 创建页标题；编辑页使用供应商品牌或协议名称。 */
  readonly title: string;
  /** 匹配到的内置预设品牌，与连接名分别展示。 */
  readonly presetName?: string | undefined;
  /** 连接详情里展示的协议名称。 */
  readonly protocolLabel: string;
  /** 该协议是否必须声明端点。 */
  readonly requiresEndpoint: boolean;
  /** 内置预设使用的只读地址；自定义连接沿用家族的端点编辑规则。 */
  readonly presetEndpoint?: string | undefined;
  /** 预设目录的读取状态。自定义连接省略本字段，显示模型编辑控件。 */
  readonly presetModels?: ReactNode;
  readonly busy: boolean;
  readonly conflict?: string | undefined;
  readonly onChange: (draft: SettingsConnectionDraft) => void;
  readonly onCancel: () => void;
}) {
  const fieldId = useId();
  const [revealed, setRevealed] = useState(false);
  const nameId = `${fieldId}-name`;
  const urlId = `${fieldId}-url`;
  const keyId = `${fieldId}-key`;
  const update = (patch: Partial<SettingsConnectionDraft>) => props.onChange({ ...props.draft, ...patch });
  const updateModel = (index: number, patch: Partial<SettingsModelDraft>) => {
    props.onChange({
      ...props.draft,
      models: props.draft.models.map((model, current) => current === index ? { ...model, ...patch } : model),
    });
  };
  const removeModel = (index: number) => {
    props.onChange({ ...props.draft, models: props.draft.models.filter((_, current) => current !== index) });
  };
  const [browseOpen, setBrowseOpen] = useState(false);
  const [browseLoading, setBrowseLoading] = useState(false);
  const [browseError, setBrowseError] = useState<string | null>(null);
  const [browseModels, setBrowseModels] = useState<readonly BrowserProviderModel[] | null>(null);
  const [browseQuery, setBrowseQuery] = useState("");
  const browseAbort = useRef<AbortController | null>(null);

  useEffect(() => () => {
    browseAbort.current?.abort();
  }, []);

  const draftBaseURL = providerFamilyAcceptsEndpoint(props.draft.family) ? props.draft.baseURL.trim() : "";
  const hasCredential = props.draft.apiKey.trim().length > 0 || (!props.creating && props.draft.hasApiKey);
  const normalizedBrowseQuery = browseQuery.trim().toLowerCase();
  const browseResults = (browseModels ?? []).filter(model =>
    `${model.name} ${model.id}`.toLowerCase().includes(normalizedBrowseQuery));

  const addDiscoveredModel = (model: BrowserProviderModel) => {
    if (props.draft.models.some(existing => existing.id.trim() === model.id)) return;
    props.onChange({
      ...props.draft,
      models: [...props.draft.models, createDiscoveredModelDraft(model)],
    });
  };

  /** 打开时按当前草稿的凭据与端点读取在线目录；关闭或重开时取消上一次请求。 */
  const openBrowse = (open: boolean) => {
    browseAbort.current?.abort();
    setBrowseOpen(open);
    if (!open) return;
    setBrowseQuery("");
    setBrowseError(null);
    setBrowseModels(null);
    if (!hasCredential) {
      setBrowseError("Enter an API key first.");
      return;
    }
    if (props.requiresEndpoint && draftBaseURL.length === 0) {
      setBrowseError("Enter an endpoint first.");
      return;
    }
    const controller = new AbortController();
    browseAbort.current = controller;
    setBrowseLoading(true);
    void browserApi.fetchProviderModels({
      family: props.draft.family,
      ...(props.creating ? {} : { name: props.draft.name }),
      ...(props.draft.apiKey.trim() === "" ? {} : { apiKey: props.draft.apiKey }),
      ...(draftBaseURL === "" ? {} : { baseURL: draftBaseURL }),
    }, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setBrowseModels(result.models.filter(isDiscoverableProviderModel));
    }).catch((failure: unknown) => {
      if (controller.signal.aborted) return;
      setBrowseError(errorMessage(failure));
    }).finally(() => {
      if (!controller.signal.aborted) setBrowseLoading(false);
    });
  };

  const acceptsEndpoint = providerFamilyAcceptsEndpoint(props.draft.family);
  const displayName = props.creating ? props.title : props.presetName ?? props.protocolLabel;

  return (
    <form className="settings-provider-form" data-testid="settings-provider-form"
      aria-label={props.creating ? props.title : `Set up ${displayName} connection ${props.draft.name}`}
      onSubmit={(event: FormEvent<HTMLFormElement>) => event.preventDefault()}>
      <button className="settings-back" type="button" onClick={props.onCancel}>
        <ChevronLeft size={13} aria-hidden="true" />AI
      </button>
      <h3 className="settings-page-title">{props.creating ? props.title : displayName}</h3>
      {props.conflict !== undefined && <p className="ui-feedback settings-notice settings-error" role="alert">{props.conflict}</p>}
      <FieldSet className="settings-fields" disabled={props.busy}>
        <SettingsGroup label="Identity" />
        {props.presetName !== undefined && <SettingsRow title="Provider"><span className="settings-value">{props.presetName}</span></SettingsRow>}
        {props.creating
          ? <SettingsRow title="Connection name" htmlFor={nameId}
            description="This label identifies the connection in the model picker. Keep the suggested name or choose another unique name.">
            <Input id={nameId} className="settings-input" value={props.draft.name} placeholder="e.g. personal" required
              onChange={event => update({ name: event.target.value })} />
          </SettingsRow> : <SettingsRow title="Connection name"><span className="settings-value">{props.draft.name}</span></SettingsRow>}

        <SettingsGroup label="Connection" />
        <SettingsRow title="Protocol"><span className="settings-value">{props.protocolLabel}</span></SettingsRow>
        {props.presetEndpoint !== undefined && <SettingsRow title="Endpoint">
          <span className="settings-value">{props.presetEndpoint}</span>
        </SettingsRow>}
        {acceptsEndpoint && props.presetEndpoint === undefined && <SettingsRow title={props.requiresEndpoint ? "Endpoint" : "Endpoint override"} htmlFor={urlId}
          description={props.requiresEndpoint
            ? "Required. The API base URL, for example https://api.example.com/v1."
            : "Leave blank to use the provider default. Only families that accept an override use this value."}>
          <Input id={urlId} className="settings-input" type="url" value={props.draft.baseURL}
            placeholder="https://api.example.com/v1" required={props.requiresEndpoint}
            onChange={event => update({ baseURL: event.target.value })} />
        </SettingsRow>}
        <SettingsRow title="API key" htmlFor={keyId}
          description={props.draft.hasApiKey
            ? "A key is saved. Leave blank to keep it."
            : "No key is saved. Enter one to use this connection."}>
          <div className="settings-key-field">
            <input id={keyId} type={revealed ? "text" : "password"} autoComplete="new-password" value={props.draft.apiKey}
              placeholder={props.draft.hasApiKey ? "••••••••••••" : "Enter your API key"}
              onChange={event => update({ apiKey: event.target.value })} />
            <Button variant="ghost" size="icon" type="button" className="settings-reveal"
              aria-label={revealed ? "Hide API key" : "Show API key"} aria-pressed={revealed}
              onClick={() => setRevealed(value => !value)}>
              {revealed ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
            </Button>
          </div>
        </SettingsRow>

        {props.presetModels !== undefined ? <>
          <SettingsGroup label="Models" />
          {props.presetModels}
        </> : <>
        <SettingsGroup label="Models">
          <div className="settings-model-actions">
            <Button variant="ghost" size="sm" type="button" className="secondary"
              onClick={() => props.onChange({ ...props.draft, models: [...props.draft.models, createModelDraft()] })}>
              <Plus size={14} aria-hidden="true" />Add model
            </Button>
            <Popover open={browseOpen} onOpenChange={openBrowse}>
              <PopoverTrigger asChild>
                <Button variant="ghost" size="sm" type="button" className="secondary"
                  data-testid="settings-browse-models" disabled={props.busy}>
                  <Search size={14} aria-hidden="true" />Browse provider models
                </Button>
              </PopoverTrigger>
              <PopoverContent className="settings-model-browse" align="start" side="bottom" sideOffset={6}>
                <Command shouldFilter={false} loop>
                  <CommandInput name="provider-model-search" aria-label="Search provider models"
                    placeholder="Search provider models…" value={browseQuery} onValueChange={setBrowseQuery} />
                  {browseError !== null
                    ? <p className="settings-model-browse-note settings-error" role="alert">{browseError}</p>
                    : browseLoading
                      ? <p className="settings-model-browse-note" role="status">Loading models…</p>
                      : browseModels === null
                        ? null
                        : browseResults.length === 0
                          ? <p className="settings-model-browse-note">No text-capable models returned.</p>
                          : <CommandList className="settings-model-browse-list">
                            {browseResults.map(model => {
                              const added = props.draft.models.some(existing => existing.id.trim() === model.id);
                              return <CommandItem key={model.id} value={model.id} disabled={added}
                                data-testid={`settings-discovered-model-${model.id}`}
                                onSelect={() => addDiscoveredModel(model)}>
                                <span className="settings-model-browse-main">
                                  <span>{model.name}</span>
                                  <small>{model.id}{model.contextWindowTokens === undefined ? "" : ` · ${model.contextWindowTokens} tokens`}</small>
                                </span>
                                {added && <span className="settings-model-added">Added</span>}
                              </CommandItem>;
                            })}
                          </CommandList>}
                  <div className="settings-model-browse-foot">
                    <Button variant="ghost" size="sm" type="button" onClick={() => setBrowseOpen(false)}>Done</Button>
                  </div>
                </Command>
              </PopoverContent>
            </Popover>
          </div>
        </SettingsGroup>
        {props.draft.models.length === 0
          ? <p className="settings-empty-note">No models are declared. Add one to use this connection.</p>
          : <ul className="settings-model-list">
            {props.draft.models.map((model, index) => <li key={index} className="settings-model-row"
              data-testid={`settings-model-${index}`}>
              <label className="settings-model-field">
                <span>Model ID</span>
                <Input value={model.id} placeholder="Model ID" required
                  onChange={event => updateModel(index, { id: event.target.value })} />
              </label>
              <label className="settings-model-field">
                <span>Context window</span>
                <Input value={model.contextWindow} placeholder="Tokens" inputMode="numeric" pattern="[0-9]*" autoComplete="off" required
                  onChange={event => updateModel(index, { contextWindow: event.target.value })} />
              </label>
              <label className="settings-model-field">
                <span>Max output</span>
                <Input value={model.maxOutputTokens} placeholder="Optional" inputMode="numeric" pattern="[0-9]*" autoComplete="off"
                  onChange={event => updateModel(index, { maxOutputTokens: event.target.value })} />
              </label>
              <Button variant="ghost" size="sm" type="button" className="secondary settings-model-remove"
                aria-label={`Remove model ${model.id.trim().length === 0 ? index + 1 : model.id}`}
                onClick={() => removeModel(index)}>Remove</Button>
            </li>)}
          </ul>}
        </>}
      </FieldSet>
    </form>
  );
}

/**
 * 列出仍引用该连接的设置字段。
 *
 * @remarks
 * 删除只看 `providers.<family>.<name>`；旧 `selection` 与 `gepa.reflection` 仍按连接坐标引用，
 * 因此删除前要点名来源。服务端保存时继续校验引用，悬空写入以 `settings_invalid` 与诊断拒绝。
 */
function connectionReferences(
  settings: BrowserSettings | undefined,
  connection: BrowserSettingsConnection,
): readonly string[] {
  if (settings === undefined) return [];
  const references = (selection: BrowserSettingsSelection | undefined): boolean =>
    selection !== undefined && selection.family === connection.family && selection.name === connection.name;
  return [
    references(settings.selection) ? "the default selection (selection)" : null,
    references(settings.gepa?.reflection) ? "the GEPA reflection selection (gepa.reflection)" : null,
  ].filter((entry): entry is string => entry !== null);
}

/**
 * 拼出删除连接确认的完整说明。
 *
 * @param references - 仍引用该连接的设置字段说明，来自 {@link connectionReferences}。
 * @returns 确认句；没有其它引用时只保留 Goal 恢复提示。
 * @example
 * ```ts
 * deleteConnectionConfirmation(["the default selection (selection)"]);
 * ```
 */
export function deleteConnectionConfirmation(references: readonly string[]): string {
  const resumeNote = "Delete this connection? Goals that use it need another model selection on resume.";
  return references.length === 0
    ? resumeNote
    : `${resumeNote} Settings that still reference it: ${references.join(" and ")}.`;
}

/**
 * 连接编辑页的固定操作栏。
 *
 * @remarks
 * 提交在设置文件存在诊断、身份已失效或草稿未构成合法输入时禁用，并就地说明原因。
 */
export function ProviderEditorActions(props: {
  readonly creating: boolean;
  readonly plan?: SettingsEditPlan | undefined;
  readonly busy: boolean;
  readonly canTestConnection?: boolean | undefined;
  readonly testConnectionNote?: string | undefined;
  readonly testingConnection?: boolean | undefined;
  readonly testConnectionResult?: { readonly kind: "success" | "error"; readonly message: string } | undefined;
  readonly blocked: boolean;
  readonly missing: boolean;
  /** 删除确认中要说明的引用来源；为空表示没有其它设置引用该连接。 */
  readonly deleteReferences?: readonly string[] | undefined;
  readonly onTestConnection?: (() => void) | undefined;
  readonly onSave: () => void;
  readonly saveLabel?: string | undefined;
  readonly onCancel: () => void;
  readonly onDelete?: (() => void) | undefined;
}) {
  const [confirming, setConfirming] = useState(false);
  if (confirming) {
    return <div className="settings-foot-confirm" role="group" aria-label="Delete connection">
      <p>{deleteConnectionConfirmation(props.deleteReferences ?? [])}</p>
      <span className="settings-foot-spacer" />
      <Button variant="ghost" size="sm" type="button" className="secondary"
        onClick={() => setConfirming(false)}>Cancel</Button>
      <Button variant="ghost" size="sm" type="button" className="secondary settings-delete"
        onClick={() => { setConfirming(false); props.onDelete?.(); }}>Delete connection</Button>
    </div>;
  }
  const note = props.missing
    ? "This connection no longer exists. Cancel, then add it again if you still need it."
    : props.blocked ? "Resolve the settings issues before saving."
      : props.plan?.kind === "invalid" ? props.plan.message
        : undefined;
  const warning = props.missing || props.blocked || props.plan?.kind === "invalid";
  const testingConnection = props.testingConnection ?? false;
  const canSave = !props.busy && !testingConnection && !props.blocked && !props.missing && props.plan?.kind === "edits";
  const canTestConnection = props.canTestConnection ?? false;

  return <>
    {props.onDelete !== undefined && <Button variant="ghost" size="sm" type="button" className="secondary settings-delete"
      disabled={props.busy || testingConnection || props.blocked} onClick={() => setConfirming(true)}>Delete connection</Button>}
    <span className="settings-foot-spacer" />
    {note !== undefined && <span className={`settings-foot-note${warning ? " is-warning" : ""}`} role="status">{note}</span>}
    {props.testConnectionNote !== undefined && <span className="settings-foot-note" role="status">{props.testConnectionNote}</span>}
    {props.testConnectionResult !== undefined && <span className={`settings-foot-note${props.testConnectionResult.kind === "error" ? " is-warning" : ""}`}
      role={props.testConnectionResult.kind === "error" ? "alert" : "status"} data-testid="settings-test-provider-result">
      {props.testConnectionResult.message}
    </span>}
    {!props.creating && props.onTestConnection !== undefined && <Button variant="ghost" size="sm" type="button" className="secondary"
      data-testid="settings-test-provider" disabled={props.busy || testingConnection || !canTestConnection}
      onClick={props.onTestConnection}>{testingConnection ? "Testing…" : "Test connection"}</Button>}
    <Button variant="ghost" size="sm" type="button" className="secondary" disabled={props.busy}
      onClick={props.onCancel}>Cancel</Button>
    <Button variant="ghost" size="sm" type="button" className="primary" data-testid="settings-save"
      disabled={!canSave} onClick={props.onSave}>{props.busy ? "Saving…" : props.saveLabel ?? "Save changes"}</Button>
  </>;
}

/** 该小节首版不在可写路径白名单内；只读展示并指向文件本身。 */
function ReadOnlyNote() {
  return <p className="settings-readonly-note">
    This section cannot be changed here yet. Edit <code>settings.json</code> directly.
  </p>;
}

/** 上下文预算的只读展示。 */
export function ContextSection(props: { readonly settings: BrowserSettings }) {
  const context = props.settings.context;
  return <>
    <h3 className="settings-page-title">Context</h3>
    <ReadOnlyNote />
    <SettingsGroup label="Budget" />
    <SettingsRow title="Epoch limit tokens">
      <span className="settings-value">{context?.epochLimitTokens ?? "Not set"}</span>
    </SettingsRow>
    <SettingsRow title="Compact threshold percent">
      <span className="settings-value">
        {context?.compactThresholdPercent === undefined ? "Not set" : `${context.compactThresholdPercent}%`}
      </span>
    </SettingsRow>
  </>;
}

/** 执行模式与工作区根的只读展示。 */
export function ExecutionSection(props: { readonly settings: BrowserSettings }) {
  return <>
    <h3 className="settings-page-title">Execution</h3>
    <ReadOnlyNote />
    <SettingsGroup label="Runtime" />
    <SettingsRow title="Execution mode">
      <span className="settings-value">{props.settings.executionMode ?? "Not set"}</span>
    </SettingsRow>
    <SettingsRow title="Workspace root">
      <span className="settings-value">{props.settings.workspaceRoot ?? "Not set"}</span>
    </SettingsRow>
  </>;
}

/** 浏览器本地显示偏好；由外层持有并且立即生效。 */
export function AppearanceSection(props: {
  readonly appearance: {
    readonly activityWidth: ActivityWidth;
    readonly onActivityWidthChange: (width: ActivityWidth) => void;
    readonly saveError?: string | undefined;
  };
}) {
  const widthId = useId();
  const themeId = useId();
  const [theme, setTheme] = useState<ThemePreference>(() => readThemePreference() ?? "day");
  return <>
    <h3 className="settings-page-title">Appearance</h3>
    <p className="settings-page-sub">Display preferences for this browser. They apply immediately.</p>
    <SettingsRow title="Theme" titleId={themeId}
      description="Day and night palettes. Applies immediately and is remembered for the next launch.">
      <RadioGroup className="ui-segmented settings-segmented" aria-labelledby={themeId} value={theme}
        onValueChange={value => {
          if (value === "day" || value === "night") {
            setTheme(value);
            writeThemePreference(value);
          }
        }}>
        <RadioGroupItem value="day">Day</RadioGroupItem>
        <RadioGroupItem value="night">Night</RadioGroupItem>
      </RadioGroup>
    </SettingsRow>
    <SettingsGroup label="Layout" />
    <SettingsRow title="Activity width" titleId={`${widthId}-label`}
      description="Applies to Activity and the message composer in this browser.">
      <RadioGroup className="ui-segmented settings-segmented" aria-labelledby={`${widthId}-label`} value={props.appearance.activityWidth}
        onValueChange={value => {
          if (value === "standard" || value === "wide") props.appearance.onActivityWidthChange(value);
        }}>
        <RadioGroupItem value="standard">Standard</RadioGroupItem>
        <RadioGroupItem value="wide">Wide</RadioGroupItem>
      </RadioGroup>
    </SettingsRow>
    {props.appearance.saveError !== undefined && <p className="settings-row-warning" role="alert">{props.appearance.saveError}</p>}
  </>;
}

/**
 * 设置页容器：读取 `settings.json` 的脱敏投影，并管理分区、草稿、写入与冲突。
 *
 * @remarks
 * 所有写入经 `PATCH /api/settings` 按字段路径提交，并携带读取时的版本令牌。
 * 冲突时重新读取设置但保留草稿；文件存在诊断时禁用提交。
 *
 * @example
 * ```tsx
 * <SettingsPage activityWidth="standard" onActivityWidthChange={() => {}} />
 * ```
 */
export function SettingsPage(props: {
  readonly activityWidth?: ActivityWidth;
  readonly onActivityWidthChange?: (width: ActivityWidth) => void;
  readonly widthSaveError?: string | undefined;
  /** 首次使用界面选定的预设；普通设置页无此参数。 */
  readonly initialPresetId?: string | undefined;
  /** 仅在用户明确从首屏保存预设后继续选择目录。 */
  readonly onFirstConnectionSaved?: (() => void) | undefined;
  /** 关闭承载设置的外层弹窗。 */
  readonly onClose?: () => void;
  /** 写入已确认的连接坐标；在设置回读前触发。 */
  readonly onProvidersCommitted?: (connections: readonly ModelConnection[]) => void;
}) {
  const keyboard = useComposerKeyboard();
  const openedPreset = useRef(false);
  const [settings, setSettings] = useState<BrowserSettings | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const [notice, setNotice] = useState<string | undefined>(undefined);
  const [conflict, setConflict] = useState<string | undefined>(undefined);
  const [conflictChoice, setConflictChoice] = useState<{
    readonly version: string;
    readonly choice: "draft" | "latest";
  } | undefined>(undefined);
  const [rejected, setRejected] = useState<{ readonly title: string; readonly diagnostics: readonly BrowserSettingsDiagnostic[] } | undefined>(undefined);
  const [testingProvider, setTestingProvider] = useState(false);
  const [providerTestResult, setProviderTestResult] = useState<{
    readonly kind: "success" | "error";
    readonly message: string;
  } | undefined>(undefined);
  const providerTestAbort = useRef<AbortController | null>(null);
  const [section, setSection] = useState("ai");
  const [query, setQuery] = useState("");
  const [editor, setEditor] = useState<EditorState>({ kind: "list" });
  const preset = editor.kind === "edit" ? editor.preset
    : editor.kind === "create" && editor.target.kind === "preset" ? editor.target.preset : undefined;
  const discovery = usePresetModels(editor, preset, editor.kind === "edit" ? editor.version : settings?.version.sha256);

  const loadSettings = useCallback(async () => {
    try {
      setSettings(await browserApi.getSettings());
      setError(undefined);
      setRejected(undefined);
    } catch (cause) {
      setSettings(undefined);
      setError(describeError(cause));
    }
  }, []);
  const onChatGPTPlanChange = useCallback((connected: boolean) => {
    props.onProvidersCommitted?.([{ family: "openai", name: CHATGPT_PLAN_NAME, deleted: !connected }]);
    void loadSettings();
  }, [loadSettings, props.onProvidersCommitted]);

  useEffect(() => { void loadSettings(); }, [loadSettings]);
  useEffect(() => () => {
    const controller = providerTestAbort.current;
    providerTestAbort.current = null;
    controller?.abort();
  }, []);

  const submit = useCallback(async (edits: readonly BrowserSettingsEdit[], successNotice: string): Promise<boolean> => {
    if (settings === undefined) return false;
    setBusy(true);
    setError(undefined);
    setNotice(undefined);
    setConflict(undefined);
    setRejected(undefined);
    try {
      const outcome = await saveSettingsEdits(settingsClient, settings, edits, () => {
        const changed = new Map<string, ModelConnection>();
        for (const edit of edits) {
          const [section, family, name] = edit.path;
          if (section !== "providers" || typeof family !== "string" || typeof name !== "string") continue;
          changed.set(modelSourceKey(family, name), { family, name, deleted: edit.path.length === 3 && edit.value === undefined });
        }
        props.onProvidersCommitted?.([...changed.values()]);
      });
      if (outcome.kind === "saved_read_failed") {
        setSettings(undefined);
        setError("Settings were saved, but could not be reloaded. Select Reload to try again.");
        return true;
      }
      if (outcome.kind === "rejected") {
        setError(settingsErrorText(outcome.error));
        if (outcome.diagnostics.length > 0) {
          setRejected({ title: "This change was rejected. Fix the reported fields and try again.", diagnostics: outcome.diagnostics });
        }
        return false;
      }
      setSettings(outcome.settings);
      if (outcome.kind === "conflict") {
        // 保留编辑器与草稿：重新读取只替换已加载视图与版本令牌。
        setConflict(CONFLICT_NOTICE);
        return false;
      }
      setNotice(successNotice);
      return true;
    } catch (cause) {
      setError(describeError(cause));
      return false;
    } finally {
      setBusy(false);
    }
  }, [settings, props.onProvidersCommitted]);

  const closeEditor = () => {
    providerTestAbort.current?.abort();
    providerTestAbort.current = null;
    setTestingProvider(false);
    setProviderTestResult(undefined);
    setEditor({ kind: "list" });
    setConflict(undefined);
    setConflictChoice(undefined);
  };

  const original = editor.kind === "edit" && settings !== undefined
    ? settings.providers.find(connection => connection.family === editor.draft.family && connection.name === editor.draft.name)
    : undefined;
  const missing = editor.kind === "edit" && original === undefined;
  // settings.json 的连接名在所有协议下全局唯一，名称区分大小写。
  const duplicate = editor.kind === "create"
    ? settings?.providers.find(connection => connection.name === editor.draft.name.trim())
    : undefined;
  const blocked = settings !== undefined && settings.diagnostics.length > 0;
  const testConnectionDirty = editor.kind === "edit" && original !== undefined
    && (editor.draft.baseURL.trim() !== (original.baseURL ?? "") || editor.draft.apiKey.trim().length > 0);
  const canTestConnection = editor.kind === "edit" && original !== undefined && original.hasApiKey
    && !testConnectionDirty && !blocked && !missing && !busy;
  const testConnectionNote = editor.kind !== "edit" ? undefined
    : testConnectionDirty ? "Save the endpoint and API key before testing this connection."
      : original?.hasApiKey === false ? "Save an API key before testing this connection."
        : undefined;
  const draft = editor.kind === "list" ? undefined : editor.draft;
  const models = [...(draft?.models ?? [])];
  const knownIds = new Set(models.map(model => model.id));
  const unavailableModels: { readonly model: BrowserProviderModel; readonly reason: string }[] = [];
  let missingCapacity = 0;
  if (discovery.current?.kind === "loaded") {
    for (const model of discovery.current.models) {
      if (knownIds.has(model.id)) continue;
      knownIds.add(model.id);
      if (!isDiscoverableProviderModel(model)) {
        unavailableModels.push({
          model,
          reason: model.isTextGeneration === false ? "Text generation unavailable" : "Tool calls unavailable",
        });
        continue;
      }
      const context = model.contextWindowTokens;
      if (context === undefined || !Number.isSafeInteger(context) || context <= 0
        || (preset?.family === "opencode-go" && model.maxOutputTokens === undefined)
        || (model.maxOutputTokens !== undefined && (!Number.isSafeInteger(model.maxOutputTokens)
          || model.maxOutputTokens <= 0 || model.maxOutputTokens >= context))) {
        missingCapacity += 1;
        unavailableModels.push({ model, reason: "Missing or incompatible capacity limits" });
        continue;
      }
      models.push({
        ...createDiscoveredModelDraft(model),
        source: {
          id: model.id,
          displayName: model.name,
          contextWindowTokens: context,
          ...(model.supportsTools === undefined ? {} : { tools: model.supportsTools }),
        },
      });
    }
  }
  const presetModelFeedback = preset === undefined ? undefined
    : discovery.loading ? <p className="settings-empty-note" role="status">Loading models…</p>
      : discovery.current?.kind === "failed" ? <div className="settings-model-actions">
        <p className="settings-row-warning" role="alert">{discovery.current.message}</p>
        <Button variant="ghost" size="sm" type="button" className="secondary" onClick={discovery.retry}>Retry</Button>
      </div>
        : discovery.current?.kind === "loaded" ? <p className="settings-empty-note" role="status">
          {models.length === 0 ? "No usable models found."
            : `${models.length} ${models.length === 1 ? "model" : "models"} ${models.length === draft?.models.length
              ? "configured." : "available in the model selector after saving."}`}
          {missingCapacity > 0 && ` ${missingCapacity} ${missingCapacity === 1 ? "model has" : "models have"} missing or incompatible capacity limits.`}
        </p>
          : <p className="settings-empty-note">Enter an API key to load models.</p>;
  const presetModelContent = preset === undefined ? undefined : <>
    {presetModelFeedback}
    {models.length > 0 && <ul className="settings-model-list" aria-label="Provider models">
      {models.map((model, index) => <li key={model.id} className="settings-preset-model">
        <span className="settings-model-browse-main">
          <span>{model.source?.displayName ?? model.id}</span>
          {model.source?.displayName !== undefined && model.source.displayName !== model.id && <small>{model.id}</small>}
        </span>
        <span className="settings-model-added">{index < (draft?.models.length ?? 0) ? "Configured" : "Available after saving"}</span>
      </li>)}
    </ul>}
    {unavailableModels.length > 0 && <details><summary>Unavailable models ({unavailableModels.length})</summary>
      <ul className="settings-model-list">{unavailableModels.map(({ model, reason }) => <li key={model.id} className="settings-preset-model">
        <span className="settings-model-browse-main">
          <span>{model.name}</span>
          {model.name !== model.id && <small>{model.id}</small>}
        </span>
        <span className="settings-model-added">{reason}</span>
      </li>)}
    </ul></details>}
  </>;
  const plan = editor.kind === "list" || missing ? undefined
    : duplicate !== undefined ? { kind: "invalid" as const, message: "This connection name is already in use." }
    : providerFamilyRequiresEndpoint(editor.draft.family) && editor.draft.baseURL.trim().length === 0
      ? { kind: "invalid" as const, message: "An endpoint is required for the OpenAI compatible protocol." }
      : preset !== undefined && (discovery.loading || discovery.current?.kind === "failed"
        || (discovery.current?.kind === "loaded" && models.length === 0))
        ? undefined
        : buildConnectionEdit(editor.kind === "edit" ? editor.baseline : undefined, { ...editor.draft, models },
          editor.kind === "edit" && original !== undefined && settings !== undefined ? {
            latest: original,
            versionChanged: settings.version.sha256 !== editor.version,
            ...(conflictChoice?.version === settings.version.sha256 ? { choice: conflictChoice.choice } : {}),
          } : undefined);

  const saveEditor = async () => {
    if (editor.kind === "list" || plan?.kind !== "edits") return;
    if (plan.edits.length === 0) {
      setNotice("No changes to save.");
      closeEditor();
      return;
    }
    if (await submit(plan.edits, "Settings saved.")) {
      closeEditor();
      if (editor.kind === "create" && editor.target.kind === "preset" && editor.target.preset.id === props.initialPresetId) props.onFirstConnectionSaved?.();
    }
  };

  const testProviderConnection = async () => {
    if (editor.kind !== "edit" || !canTestConnection || testingProvider) return;
    const controller = new AbortController();
    providerTestAbort.current = controller;
    setProviderTestResult(undefined);
    setTestingProvider(true);
    try {
      const result = await browserApi.testProvider(editor.draft.name, controller.signal);
      if (controller.signal.aborted) return;
      setProviderTestResult(result.ok
        ? { kind: "success", message: `Connection succeeded. Found ${result.modelCount} online models.` }
        : { kind: "error", message: providerConnectionTestError(result.error) });
    } catch (cause) {
      if (controller.signal.aborted) return;
      setProviderTestResult({ kind: "error", message: providerConnectionTestError(cause) });
    } finally {
      if (providerTestAbort.current === controller) {
        providerTestAbort.current = null;
        setTestingProvider(false);
      }
    }
  };

  const deleteConnection = async () => {
    if (original === undefined) return;
    const deleted = await submit(
      [buildConnectionDeleteEdit(original)],
      "Connection deleted. Goals that used it need another model selection on resume.",
    );
    if (deleted) closeEditor();
  };

  const startEdit = (connection: BrowserSettingsConnection) => {
    setQuery("");
    setNotice(undefined);
    setConflict(undefined);
    setRejected(undefined);
    setProviderTestResult(undefined);
    const preset = PROVIDER_PRESETS.find(candidate => matchesProviderPreset(connection, candidate));
    if (settings === undefined) return;
    setConflictChoice(undefined);
    setEditor({ kind: "edit", baseline: connection, version: settings.version.sha256, draft: createConnectionDraft(connection), preset });
  };

  const startCreate = (target: ProviderCreateTarget) => {
    setQuery("");
    setNotice(undefined);
    setConflict(undefined);
    setRejected(undefined);
    setProviderTestResult(undefined);
    const connections = settings?.providers ?? [];
    const draft: SettingsConnectionDraft = target.kind === "preset"
      ? {
        family: target.preset.family,
        name: uniqueConnectionName(target.preset.id === target.preset.family ? `${target.preset.id}-default` : target.preset.id, connections),
        baseURL: providerFamilyRequiresEndpoint(target.preset.family) ? target.preset.endpoint : "",
        apiKey: "",
        hasApiKey: false,
        models: [],
      }
      : {
        family: target.protocol.family,
        name: "",
        baseURL: "",
        apiKey: "",
        hasApiKey: false,
        models: [],
      };
    setConflictChoice(undefined);
    setEditor({ kind: "create", draft, target });
  };

  useEffect(() => {
    if (openedPreset.current || settings === undefined || !props.initialPresetId) return;
    openedPreset.current = true;
    const selected = PROVIDER_PRESETS.find(item => item.id === props.initialPresetId);
    if (selected !== undefined) {
      const existing = settings.providers.find(item => matchesProviderPreset(item, selected));
      if (existing !== undefined) startEdit(existing);
      else startCreate({ kind: "preset", preset: selected });
    }
  }, [props.initialPresetId, settings]);

  const selectSection = (value: string) => {
    setSection(value);
    setQuery("");
    if (value !== "ai") closeEditor();
  };

  const normalizedQuery = query.trim().toLowerCase();
  const matches = (text: string) => normalizedQuery.length === 0 || text.toLowerCase().includes(normalizedQuery);
  const matchingPresets = PROVIDER_PRESETS.filter(preset =>
    matches([preset.name, preset.description, preset.protocol.label, preset.endpoint].join(" ")));
  const visibleConnections = settings === undefined ? [] : settings.providers.filter(connection =>
    (connection.family !== "openai" || connection.name !== CHATGPT_PLAN_NAME || connection.hasApiKey)
    && (matchingPresets.some(preset => matchesProviderPreset(connection, preset))
      || matches([connection.family, connection.name, connection.baseURL ?? "", ...connection.models.flatMap(model => [model.id, model.displayName])].join(" "))));
  const visiblePresets = PROVIDER_PRESETS.filter(preset => matchingPresets.includes(preset)
    || visibleConnections.some(connection => matchesProviderPreset(connection, preset)));
  const aiEntries = matchProviderPresets(visibleConnections, visiblePresets);
  const showChatGPTPlan = isDesktopRuntime() && matches("openai chatgpt plan subscription");
  const aiMatchCount = visiblePresets.length + aiEntries.others.length + Number(showChatGPTPlan);
  const contextText = [
    "context epoch limit tokens compact threshold percent",
    settings?.context?.epochLimitTokens === undefined ? "" : String(settings.context.epochLimitTokens),
    settings?.context?.compactThresholdPercent === undefined ? "" : String(settings.context.compactThresholdPercent),
  ].join(" ");
  const executionText = [
    "execution mode workspace root", settings?.executionMode ?? "", settings?.workspaceRoot ?? "",
  ].join(" ");

  const listFooter = <>
    <Button variant="ghost" size="sm" type="button" className="secondary" disabled={busy}
      onClick={() => void loadSettings()}>Reload</Button>
    <span className="settings-foot-spacer" />
    {props.onClose !== undefined && <Button variant="ghost" size="sm" type="button" className="secondary"
      onClick={props.onClose}>Done</Button>}
  </>;

  const notices = settings === undefined ? null : <>
    <SettingsDiagnostics
      title={`Settings contain ${settings.diagnostics.length} ${settings.diagnostics.length === 1 ? "issue" : "issues"}. Saving is disabled until ${settings.diagnostics.length === 1 ? "it is" : "they are"} fixed.`}
      diagnostics={settings.diagnostics} />
    {rejected !== undefined && <SettingsDiagnostics title={rejected.title} diagnostics={rejected.diagnostics} />}
    {error !== undefined && <p className="ui-feedback settings-notice settings-error" role="alert">{error}</p>}
    {notice !== undefined && <p className="ui-feedback settings-notice" role="status">{notice}</p>}
  </>;

  const appearanceSection: readonly SettingsSectionDefinition[] = props.activityWidth === undefined
    || props.onActivityWidthChange === undefined ? [] : [{
      value: "appearance",
      label: "Appearance",
      matchCount: matches("appearance theme day night activity width standard wide layout display") ? 1 : 0,
      searchable: true,
      content: <AppearanceSection appearance={{
        activityWidth: props.activityWidth,
        onActivityWidthChange: props.onActivityWidthChange,
        saveError: props.widthSaveError,
      }} />,
      footer: listFooter,
    }];

  const keyboardSection: SettingsSectionDefinition = {
    value: "keyboard", label: "Keyboard",
    matchCount: matches("keyboard shortcuts typing send enter command control newline") ? 1 : 0,
    searchable: true,
    content: <>
      <div className="settings-page-head"><h3 className="settings-page-title">Keyboard</h3></div>
      <SettingsGroup label="Message composer" />
      <SettingsRow title="Send with" description="The Send button is always available.">
        <div className="settings-segmented" role="group" aria-label="Send with">
          <button type="button" aria-pressed={keyboard.mode === "enter"} onClick={() => keyboard.setMode("enter")}>Enter</button>
          <button type="button" aria-pressed={keyboard.mode === "modifier"} onClick={() => keyboard.setMode("modifier")}>{keyboard.modifierLabel}</button>
        </div>
      </SettingsRow>
      <p className="settings-empty-note">{keyboard.mode === "enter" ? "Shift+Enter inserts a new line." : "Enter inserts a new line."}</p>
      {keyboard.saveFailed && <p role="alert" className="settings-row-warning">This preference could not be saved and will reset when you reopen the app.</p>}
    </>,
    footer: listFooter,
  };

  const sections: readonly SettingsSectionDefinition[] = settings === undefined
    ? [
      {
        value: "ai",
        label: "AI",
        matchCount: 1,
        searchable: false,
        content: <p className={`settings-notice${error === undefined ? "" : " settings-error"}`} role={error === undefined ? "status" : "alert"}>
          {error ?? "Loading settings…"}
        </p>,
        footer: listFooter,
      },
      keyboardSection,
      ...appearanceSection,
    ]
    : [
      editor.kind === "list" ? {
        value: "ai",
        label: "AI",
        matchCount: aiMatchCount,
        searchable: true,
        content: <AiSection connections={visibleConnections} presets={visiblePresets} onAdd={startCreate} onEdit={startEdit}
          chatGPTPlan={showChatGPTPlan
            ? <ChatGPTPlanSettings onChange={onChatGPTPlanChange} /> : null} />,
        footer: listFooter,
      } : {
        value: "ai",
        label: "AI",
        matchCount: 1,
        searchable: false,
        content: <>
          {duplicate !== undefined && <div className="ui-feedback settings-notice" role="alert">
            <span>“{duplicate.name}” is already used by {providerProtocolLabel(duplicate.family)}. Choose a different name to keep this draft, or discard it and open the existing connection.</span>
            <Button variant="outline" size="sm" type="button" onClick={() => startEdit(duplicate)}>Discard draft and open existing connection</Button>
          </div>}
          {plan?.kind === "conflicts" && <div className="ui-feedback settings-notice" role="alert">
            <p>Choose which values to keep for the fields below. Your other edits are unaffected.</p>
            <ul>{plan.fields.map(field => <li key={field}>{field}</li>)}</ul>
            <Button variant="outline" size="sm" type="button" onClick={() => setConflictChoice({ version: settings.version.sha256, choice: "latest" })}>Keep latest conflicting values</Button>
            <Button variant="outline" size="sm" type="button" onClick={() => setConflictChoice({ version: settings.version.sha256, choice: "draft" })}>Use my conflicting values</Button>
          </div>}
          <ProviderEditor draft={editor.draft} creating={editor.kind === "create"}
          title={editor.kind === "create" && editor.target.kind === "preset" ? `Add ${editor.target.preset.name}` : "Add custom provider"}
          presetName={editor.kind === "edit" ? editor.preset?.name : undefined}
          protocolLabel={editor.kind === "create"
            ? editor.target.kind === "preset" ? editor.target.preset.protocol.label : editor.target.protocol.label
            : editor.preset?.protocol.label ?? providerProtocolLabel(editor.draft.family)}
          requiresEndpoint={providerFamilyRequiresEndpoint(editor.draft.family)}
          presetEndpoint={editor.kind === "edit" ? editor.preset?.endpoint
            : editor.target.kind === "preset" ? editor.target.preset.endpoint : undefined}
          presetModels={presetModelContent}
          busy={busy || testingProvider} conflict={conflictChoice?.version === settings.version.sha256
            ? conflictChoice.choice === "draft" ? "Your conflicting values will be saved." : "The latest conflicting values will be kept."
            : conflict}
          onChange={draft => {
            providerTestAbort.current?.abort();
            providerTestAbort.current = null;
            setTestingProvider(false);
            setProviderTestResult(undefined);
            setConflictChoice(undefined);
            setEditor({ ...editor, draft });
          }} onCancel={closeEditor} />
        </>,
        footer: <ProviderEditorActions creating={editor.kind === "create"} plan={plan} busy={busy} blocked={blocked}
          canTestConnection={canTestConnection} testConnectionNote={testConnectionNote}
          testingConnection={testingProvider} testConnectionResult={providerTestResult}
          onTestConnection={() => void testProviderConnection()}
          saveLabel={editor.kind === "create" && editor.target.kind === "preset" && props.onFirstConnectionSaved
            && editor.target.preset.id === props.initialPresetId ? "Save and choose folder…" : undefined}
          missing={missing} onSave={() => void saveEditor()} onCancel={closeEditor}
          deleteReferences={original === undefined ? [] : connectionReferences(settings, original)}
          onDelete={editor.kind === "edit" ? () => void deleteConnection() : undefined} />,
      },
      {
        value: "context",
        label: "Context",
        matchCount: matches(contextText) ? 1 : 0,
        searchable: true,
        content: <ContextSection settings={settings} />,
        footer: listFooter,
      },
      {
        value: "execution",
        label: "Execution",
        matchCount: matches(executionText) ? 1 : 0,
        searchable: true,
        content: <ExecutionSection settings={settings} />,
        footer: listFooter,
      },
      keyboardSection,
      ...appearanceSection,
    ];

  const matchingSections = normalizedQuery.length === 0 ? sections : sections.filter(candidate => candidate.matchCount > 0);
  const navSections = matchingSections.length === 0 ? sections : matchingSections;
  const activeSection = matchingSections.find(candidate => candidate.value === section) ?? matchingSections[0];

  return <SettingsLayout
    navSections={navSections}
    activeSection={activeSection}
    onSelectSection={selectSection}
    query={query}
    onQueryChange={setQuery}
    searchable={activeSection?.searchable ?? true}
    before={notices}
  />;
}

function describeError(cause: unknown): string {
  if (cause instanceof BrowserApiError) return settingsErrorText(cause.code);
  return settingsErrorText("settings_unavailable");
}

function providerConnectionTestError(cause: unknown): string {
  if (!(cause instanceof BrowserApiError)) {
    return "Could not reach the provider. Check your network and retry.";
  }
  switch (cause.code) {
    case "provider_connection_not_found": return "This connection no longer exists. Reload settings and try again.";
    case "provider_connection_invalid": return "The saved connection has no usable API key or endpoint.";
    case "model_catalog_authentication": return "Provider authentication failed. Check the saved API key.";
    case "model_catalog_permission": return "The provider denied access to its model catalog.";
    case "model_catalog_protocol": return "The provider returned an invalid model catalog.";
    case "model_catalog_unavailable": return "The provider model catalog is unavailable. Retry when the connection recovers.";
    default: return "Could not test this provider connection. Retry in a moment.";
  }
}
