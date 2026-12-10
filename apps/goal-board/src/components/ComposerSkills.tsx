import type { BrowserSkillCatalog } from "../../../../packages/web-contracts/src/index";
import { BookOpen, X } from "lucide-react";
import { skillIdentity, type ComposerSkillControls } from "../composer-skills";
import { Button } from "./ui/button";

type Skill = BrowserSkillCatalog["skills"][number];

export function RuntimeSkillPicker({ id, skills, options, activeId, onPick, idFor, chooseSource }: {
  id: string;
  skills: ComposerSkillControls;
  options: BrowserSkillCatalog["skills"];
  activeId: string | undefined;
  chooseSource: boolean;
  onPick: (skill: Skill) => void;
  idFor: (id: string) => string;
}) {
  const { list } = skills;
  return <div id={id} className="command-candidates composer-skill-picker">
    <div className="composer-skill-heading">Skills <span>{chooseSource ? "Choose the skill source" : "Use a skill for the next Run"}</span></div>
    <div id={`${id}-list`} role="listbox" aria-label="Available skills" className="composer-skill-options">
        {options.map(skill => (
          <div key={skill.id} id={idFor(skill.id)} role="option" aria-selected={activeId === skill.id}
            onMouseDown={event => event.preventDefault()} onClick={() => onPick(skill)}
            className={`command-candidate composer-skill-option${activeId === skill.id ? " active" : ""}`}>
            <span className="command-candidate-name">${skill.name}</span>
            <span className="composer-skill-origin">{skill.scope === "project" ? "Project" : "Global"}</span>
            {skill.description !== "" && <span className="command-candidate-description">{skill.description}</span>}
          </div>
        ))}
    </div>
    {list.status === "loading" && <div className="command-candidate-empty" role="status">Loading skills…</div>}
    {list.status === "unavailable" && <div className="command-candidate-empty composer-skill-unavailable" role="status">
      Skills could not be loaded. Press Esc to send as written.
      <Button type="button" variant="ghost" size="sm" onClick={skills.retry}>Retry</Button>
    </div>}
    {list.status === "ready" && options.length === 0 && (
      <div className="command-candidate-empty" role="status">{list.catalog.skills.length === 0 ? "No skills found in this project or globally." : "No matching skills. Press Esc to send as written."}</div>
    )}
  </div>;
}

export function RuntimeSkillChips({ list, controls, disabled, focusComposer }: {
  list: ComposerSkillControls["list"] | undefined;
  controls: ComposerSkillControls | undefined;
  disabled: boolean;
  focusComposer: () => void;
}) {
  const catalog = list?.status === "ready" ? list.catalog : undefined;
  const active = catalog?.active;
  const activeIdentity = active == null ? undefined : skillIdentity(active.id);
  const activeAvailable = active != null && catalog?.skills.some(item => item.id === active.id && item.version === active.version);
  const selected = controls?.selection;
  const selectedIdentity = selected == null ? undefined : skillIdentity(selected.id);
  const selectedStale = selected != null && catalog !== undefined
    && !catalog.skills.some(item => item.id === selected.id && item.version === selected.version);

  if (activeIdentity === undefined && selected === undefined) return null;
  return <div className="composer-mode-bar composer-skill-chips">
    {activeIdentity !== undefined && active != null && (
      <span className="composer-mode-chip composer-active-skill">
        <BookOpen size={12} aria-hidden="true" />
        <strong>{activeIdentity.name}</strong>
        <span>{activeIdentity.location}</span>
        <span>{activeAvailable ? "Active" : "Unavailable"}</span>
        <span>{active.source === "user" ? "Selected by you" : "Loaded by agent"}</span>
        {controls !== undefined && selected === undefined && (
          <button type="button" className="composer-mode-exit" disabled={disabled}
            aria-label={`Clear active skill ${activeIdentity.name} for the next Run`}
            title="Clear for the next Run" onClick={() => { controls.select(null); focusComposer(); }}>
            <X size={12} aria-hidden="true" />
          </button>
        )}
      </span>
    )}
    {controls !== undefined && selected !== undefined && (
      <span className="composer-mode-chip">
        <BookOpen size={12} aria-hidden="true" />
        <strong>{selected === null ? "No skill for next Run" : selectedIdentity?.name ?? selected.id}</strong>
        {selectedIdentity !== undefined && <span>{selectedIdentity.location}</span>}
        {selected !== null && <span>{selectedStale ? "Choose again" : "For next Run"}</span>}
        <button type="button" className="composer-mode-exit" title="Undo change" aria-label="Undo skill change"
          disabled={disabled} onClick={() => { controls.select(undefined); focusComposer(); }}>
          <X size={12} aria-hidden="true" />
        </button>
      </span>
    )}
  </div>;
}
