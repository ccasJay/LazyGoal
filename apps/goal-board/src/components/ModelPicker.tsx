import { Command, CommandEmpty, CommandGroup, CommandInput, CommandList, CommandItem } from "./ui/command";
import { Label } from "./ui/label";
import { NativeSelect } from "./ui/native-select";
import { useEffect, useRef, useState } from "react";
import { Check, LoaderCircle } from "lucide-react";
import type {
  BrowserModelCatalog,
  BrowserModelOption,
} from "../../../../packages/web-contracts/src/index";
import { browserApi } from "../api";
import { PopoverContent } from "./ui/popover";
import { type ModelPickerTarget, errorMessage } from "../types";

export function ModelPicker({
  target,
  selectedId,
  initialCatalog,
  onSelect,
  onDone,
}: {
  target: ModelPickerTarget;
  selectedId: string | null;
  /** 已加载的当前目录；命中时打开选择器不再重复请求。 */
  initialCatalog?: BrowserModelCatalog | null;
  onSelect: (model: BrowserModelOption, catalog: BrowserModelCatalog) => Promise<void>;
  onDone: () => void;
}) {
  const [catalog, setCatalog] = useState<BrowserModelCatalog | null>(initialCatalog ?? null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const mounted = useRef(true);
  const skipInitialFetch = useRef(initialCatalog != null);
  const searchInput = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const [sourceName, setSourceName] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    mounted.current = true;
    if (skipInitialFetch.current && sourceName === undefined) {
      skipInitialFetch.current = false;
      return;
    }
    setCatalog(null);
    setError(null);
    const controller = new AbortController();
    const goalTarget = target.kind === "goal" ? { goalId: target.goalId, runId: target.runId } : undefined;
    void browserApi.listModels(
      {
        ...(goalTarget ?? {}),
        ...(sourceName == null ? {} : { name: sourceName }),
      },
      controller.signal,
    ).then((result) => {
      if (controller.signal.aborted || !mounted.current) return;
      setCatalog(result);
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted && mounted.current) setError(errorMessage(failure));
    });
    return () => {
      mounted.current = false;
      controller.abort();
    };
  }, [target.kind, target.kind === "goal" ? target.goalId : undefined, target.kind === "goal" ? target.runId : undefined, sourceName]);

  const normalizedSearch = search.toLowerCase();
  const filteredModels = catalog?.models.filter((model) =>
    `${model.displayName} ${model.id}`.toLowerCase().includes(normalizedSearch)
  ) ?? [];
  const hasMultipleSources = catalog?.sources !== undefined && catalog.sources.length > 1;
  async function pick(model: BrowserModelOption) {
    if (!model.selectable || busyId !== null) return;
    setBusyId(model.id);
    setError(null);
    try {
      if (catalog === null) return;
      await onSelect(model, catalog);
      if (mounted.current) onDone();
    } catch (failure) {
      if (mounted.current) setError(errorMessage(failure));
    } finally {
      if (mounted.current) setBusyId(null);
    }
  }

  return (
    <PopoverContent className="model-picker" aria-label="Choose model"
      side="top" align="end" sideOffset={6} collisionPadding={8}
      onOpenAutoFocus={event => {
        event.preventDefault();
        searchInput.current?.focus();
      }}>
      <Command className="model-picker-command" shouldFilter={false} loop>
        <div className="model-picker-search">
          <CommandInput
            ref={searchInput}
            name="search"
            className="model-search"
            aria-label="Search models"
            placeholder="Search models…"
            value={search}
            onValueChange={setSearch}
          />
        </div>
        {hasMultipleSources && (
          <div className="model-provider-control">
            <Label htmlFor="model-picker-source">Provider</Label>
            <NativeSelect
              id="model-picker-source"
              aria-label="Choose provider"
              className="model-source-select"
              value={sourceName === undefined ? catalog?.name ?? "" : sourceName ?? ""}
              onChange={(event) => setSourceName(event.target.value || null)}
            >
              {catalog?.sources?.map(source => (
                <option key={source.name ?? "boot"} value={source.name ?? ""}>
                  {source.label}{source.label === source.kind ? "" : `, ${source.kind}`}{source.active ? " (active)" : ""}
                </option>
              ))}
            </NativeSelect>
          </div>
        )}
        {error !== null && <p className="model-error" role="alert">{error}</p>}
        {catalog === null ? (
          error === null && (
            <p className="model-loading" role="status"><span className="loading-mark small" /> Loading models…</p>
          )
        ) : (
          <CommandList className="model-list">
            {filteredModels.length > 0 && (
              <CommandGroup className="model-options" heading={hasMultipleSources ? undefined : catalog.provider}>
                {filteredModels.map(model => {
                  const current = (selectedId ?? catalog.currentModelId) === model.id;
                  return (
                    <CommandItem
                      value={model.id}
                      key={model.id}
                      title={model.id}
                      className={`model-option ${current ? "current" : ""}`}
                      disabled={!model.selectable || busyId !== null}
                      onSelect={() => void pick(model)}
                    >
                      <span className="model-option-main">
                        <span>{model.displayName}</span>
                        {!model.selectable && <small className="model-unavailable">{model.unavailableReason ?? "Unavailable"}</small>}
                      </span>
                      {current && <span className="sr-only">Current model</span>}
                      {busyId === model.id ? <LoaderCircle className="model-option-progress" size={14} aria-hidden="true" />
                        : current && <Check size={14} aria-hidden="true" />}
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            )}
            {filteredModels.length === 0 && <CommandEmpty className="model-empty">No models match this search.</CommandEmpty>}
          </CommandList>
        )}
      </Command>
    </PopoverContent>
  );
}
