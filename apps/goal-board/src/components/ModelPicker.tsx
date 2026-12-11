import { useRef, useState } from "react";
import { Check, LoaderCircle } from "lucide-react";
import type {
  BrowserModelCatalog,
  BrowserModelOption,
} from "../../../../packages/web-contracts/src/index";
import { directoryValue, modelSourceKey, type ModelDirectoryView, type ModelSource } from "../model-directory";
import { PROVIDER_PRESETS, providerFamilyLabel } from "../provider-presets";
import { errorMessage } from "../types";
import { Button } from "./ui/button";
import { Command, CommandGroup, CommandInput, CommandList, CommandItem } from "./ui/command";
import { PopoverContent } from "./ui/popover";

function sourceLabel(source: ModelSource) {
  const preset = PROVIDER_PRESETS.find(candidate =>
    (candidate.family === source.kind || candidate.id === "mistral" && source.kind === "openai")
    && (source.endpointHost === undefined
      ? candidate.id !== "mistral"
      : new URL(candidate.endpoint).hostname === source.endpointHost));
  return preset?.name ?? source.endpointHost ?? providerFamilyLabel(source.kind);
}

export function modelOptionEnabled(
  model: Pick<BrowserModelOption, "selectable">,
  busyId: string | undefined,
  readOnly: boolean,
): boolean {
  return !readOnly && model.selectable && busyId === undefined;
}

export function ModelPicker({ view, busyId, notice, verification, onVerify, readOnly = false, onSelect, onDone, focusComposer, onRefresh, onRetry }: {
  view: ModelDirectoryView;
  busyId?: string | undefined;
  /** 当前宿主对模型切换的限制说明；省略时不显示。 */
  notice?: string | undefined;
  /** 等待从当前 Goal/Run 权威状态确认模型变更结果。 */
  verification?: { readonly checking: boolean } | undefined;
  onVerify?: (() => Promise<boolean | undefined>) | undefined;
  /** 只读展示：保留模型清单与当前选择，禁止提交新的选择。 */
  readOnly?: boolean | undefined;
  onSelect: (key: string, model: BrowserModelOption, catalog: BrowserModelCatalog) => Promise<void | "pending">;
  onDone: () => void;
  focusComposer: () => boolean;
  onRefresh: () => void;
  onRetry: (source: ModelSource) => void;
}) {
  const [selectionError, setSelectionError] = useState<string>();
  const [showUnavailable, setShowUnavailable] = useState(false);
  const [search, setSearch] = useState("");
  const confirmed = useRef(false);
  const searchInput = useRef<HTMLInputElement>(null);

  async function pick(key: string, model: BrowserModelOption, catalog: BrowserModelCatalog) {
    if (!modelOptionEnabled(model, busyId, readOnly)) return;
    setSelectionError(undefined);
    try {
      const selection = await onSelect(key, model, catalog);
      if (selection === "pending") return;
      confirmed.current = true;
      onDone();
    } catch (failure) {
      setSelectionError(errorMessage(failure));
    }
  }

  const sources = directoryValue(view.sources);
  const current = directoryValue(view.current);
  const currentSource = view.currentSource;
  const groups = (sources?.sources ?? []).map(source => ({
    source, key: modelSourceKey(source.kind, source.name), label: sourceLabel(source),
  }));
  const repeatedLabels = new Set(groups.filter((group, index) =>
    groups.some((other, otherIndex) => index !== otherIndex && other.label === group.label)).map(group => group.label));
  groups.sort((first, second) => Number(second.key === currentSource) - Number(first.key === currentSource));

  const labelCounts = new Map<string, number>();
  for (const result of view.groups.values()) {
    const catalog = directoryValue(result);
    if (catalog !== undefined) {
      for (const model of catalog.models) {
        labelCounts.set(model.displayName, (labelCounts.get(model.displayName) ?? 0) + 1);
      }
    }
  }

  const query = search.trim().toLowerCase();
  const hasUnavailable = [...view.groups.values()].some(group => directoryValue(group)?.models.some(model => !model.selectable));
  const visibleGroups = groups.map(({ source, key, label }) => {
    const heading = repeatedLabels.has(label) && source.name !== undefined ? `${label} (${source.name})` : label;
    const result = view.groups.get(key);
    const catalog = directoryValue(result);
    const models = catalog?.models.filter(model =>
      (model.selectable || showUnavailable || query !== "") && `${heading} ${model.displayName} ${model.id}`.toLowerCase().includes(query)) ?? [];
    return { source, key, heading, result, catalog, models };
  }).filter(({ result, models }) => query === "" || models.length > 0 || result?.kind !== "ready");

  return (
    <PopoverContent className="model-picker" aria-label="Choose model"
      side="top" align="end" sideOffset={6} collisionPadding={8}
      onCloseAutoFocus={event => {
        if (confirmed.current && focusComposer()) event.preventDefault();
      }}
      onOpenAutoFocus={event => {
        event.preventDefault();
        searchInput.current?.focus();
      }}>
      <Command className="model-picker-command" shouldFilter={false} loop>
        <div className="model-picker-search">
          <CommandInput ref={searchInput} name="search" className="model-search" aria-label="Search models"
            placeholder="Search models…" value={search} onValueChange={setSearch} />
        </div>
        {notice !== undefined && <p className="model-empty">{notice}</p>}
        {selectionError !== undefined && <p className="model-error" role="alert">{selectionError}</p>}
        <CommandList className="model-list">
          {visibleGroups.map(({ key, heading, result, catalog, models }) =>
            <CommandGroup key={key} className="model-options" heading={heading}>
              {result?.kind !== "failed" && result?.kind !== "ready" && <p className="model-loading" role="status">
                {catalog === undefined ? "Loading models…" : "Refreshing models…"}
              </p>}
              {catalog !== undefined && (models.length === 0 ? <p className="model-empty">No models available.</p>
                : models.map(model => {
                    const id = JSON.stringify([key, model.id]);
                    const selected = key === currentSource && current?.currentModelId === model.id;
                    const duplicate = (labelCounts.get(model.displayName) ?? 0) > 1 && model.displayName !== model.id;
                    const description = [duplicate ? model.id : null, selected ? "Current model." : null,
                      !model.selectable ? model.unavailableReason ?? "Unavailable" : null].filter(Boolean).join(" ");
                    return (
                      <CommandItem value={id} key={model.id} title={model.id}
                        className={`model-option ${selected ? "current" : ""}`}
                        aria-label={model.displayName}
                        aria-description={description || undefined}
                        disabled={!modelOptionEnabled(model, busyId, readOnly) || result?.kind !== "ready" || view.sources.kind !== "ready"}
                        onSelect={() => void pick(id, model, catalog)}>
                        <span className="model-option-main">
                          <span>{model.displayName}</span>
                          {duplicate && <small>{model.id}</small>}
                          {!model.selectable && <small className="model-unavailable">{model.unavailableReason ?? "Unavailable"}</small>}
                        </span>
                        {selected && <span className="sr-only">Current model</span>}
                        {busyId === id ? <LoaderCircle className="model-option-progress" size={14} aria-hidden="true" />
                          : selected && <Check size={14} aria-hidden="true" />}
                      </CommandItem>
                    );
                  }))}
            </CommandGroup>
          )}
          {sources !== undefined && visibleGroups.length === 0 && <p className="model-empty" role="status">
            {groups.length === 0 ? "No model providers configured." : "No models match this search."}
          </p>}
        </CommandList>
      </Command>
      {verification !== undefined && (
        <div className="model-load-feedback">
          <p className="model-loading" role="status">
            Checking whether the model change was saved. Your recovery draft is unchanged.
          </p>
          {!verification.checking && onVerify !== undefined && (
            <Button variant="ghost" size="sm" type="button" onClick={async () => {
              if (!await onVerify()) return;
              confirmed.current = true;
              onDone();
            }}>
              Check again
            </Button>
          )}
        </div>
      )}
      <div className="model-load-feedback">
        {view.sources.kind === "failed"
          ? <p className="model-error" role="alert">{view.sources.error}</p>
          : view.sources.kind === "loading" || view.sources.kind === "idle"
            ? <p className="model-loading" role="status">{sources === undefined ? "Loading providers…" : "Refreshing providers…"}</p>
            : null}
        {visibleGroups.map(({ key, source, heading, result }) => result?.kind === "failed" && <div key={key}>
          <p className="model-error" role="alert">{result.error}</p>
          <Button variant="ghost" size="sm" type="button" onClick={() => { onRetry(source); searchInput.current?.focus(); }}>
            Retry {heading}
          </Button>
        </div>)}
        {hasUnavailable && !query && <Button variant="ghost" size="sm" type="button" aria-pressed={showUnavailable}
          onClick={() => setShowUnavailable(value => !value)}>{showUnavailable ? "Hide unavailable" : "Show unavailable"}</Button>}
        <Button variant="ghost" size="sm" type="button" disabled={view.sources.kind === "loading"}
          onClick={() => { onRefresh(); searchInput.current?.focus(); }}>Refresh models</Button>
      </div>
    </PopoverContent>
  );
}
