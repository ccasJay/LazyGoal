import React, { useId, useRef, useState } from "react";
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from "./ui/collapsible";
import { Button } from "./ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "./ui/alert-dialog";
import { Popover, PopoverTrigger, PopoverContent } from "./ui/popover";
import { Check, ChevronDown, Eye, Shield, ShieldCheck, Zap } from "lucide-react";
import type {
  BrowserPermissionExemptionSummary,
  BrowserPermissionProfile,
} from "../../../../packages/web-contracts/src/index";
import {
  PERMISSION_PRESET_OPTIONS,
  permissionAxisLabels,
  permissionExemptionStatusLabel,
  permissionExtraFileLabel,
  permissionNetworkLabel,
  permissionPresetLabel,
  permissionPresetOf,
  type PermissionPresetId,
} from "../permission-profile";

/** 档位单选与展示共用的属性。 */
interface PermissionPresetProps {
  /** 服务端当前生效的档位；尚未读取到时为 `null`。 */
  readonly profile: BrowserPermissionProfile | null;
  /** 是否有档位提交正在等待受理，期间禁用档位按钮。 */
  readonly profileBusy: boolean;
  /** 选择档位时提交完整三轴取值。 */
  readonly onChoosePreset: (profile: BrowserPermissionProfile) => void;
}

/** 权限入口共用的展示属性；按钮与展开面板读取同一份服务端档位。 */
interface PermissionDisplayProps extends PermissionPresetProps {
  /** 档位提交失败或读取失败的说明；无失败时为 `null`。 */
  readonly profileError: string | null;
}

/**
 * 权限档位入口。
 *
 * @remarks
 * 按钮展示当前档位名称；展开后列出需明确激活的档位，并展示服务端真实的三轴取值与
 * 仍在生效的边界豁免。档位值只来自服务端读取结果，提交失败时保留服务端值而不是
 * 假装已切换。
 *
 * @example
 * ```tsx
 * <PermissionControl open={open} profile={profile} profileError={null} profileBusy={false}
 *   onChoosePreset={choose} exemptions={[]} exemptionsLoading={false} exemptionsError={null}
 *   hasGoal revokingExemptionId={null} onRevokeExemption={revoke}
 *   onToggle={toggle} onClose={close} />
 * ```
 */
export function PermissionControl({
  open,
  disabled = false,
  onToggle,
  onClose,
  profile,
  profileError,
  profileBusy,
  onChoosePreset,
  exemptions,
  exemptionsLoading,
  exemptionsError,
  hasGoal,
  revokingExemptionId,
  onRevokeExemption,
}: PermissionDisplayProps & {
  open: boolean;
  /** 为 `true` 时禁用权限触发器并收起弹层，与命令提交过渡期保持一致。 */
  disabled?: boolean;
  onToggle: () => void;
  onClose: () => void;
  exemptions: readonly BrowserPermissionExemptionSummary[];
  exemptionsLoading: boolean;
  exemptionsError: string | null;
  hasGoal: boolean;
  revokingExemptionId: string | null;
  onRevokeExemption: (exemption: BrowserPermissionExemptionSummary) => void;
}) {
  const label = profile === null ? null : permissionPresetLabel(profile);
  const effectiveOpen = disabled ? false : open;
  return (
    <Popover open={effectiveOpen} onOpenChange={next => { if (!disabled && next !== open) next ? onToggle() : onClose(); }}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm"
          type="button"
          className={`permission-trigger${profile?.sandbox === "danger-full-access" ? " wide-open" : ""}`}
          disabled={disabled}
          aria-expanded={effectiveOpen}
          aria-label={label === null ? "Permission" : `Permission: ${label}`}
        >
          <Shield size={13} aria-hidden="true" />
          <span>{label === null ? "Permission" : <><span className="permission-label-prefix">Permission: </span>{label}</>}</span>
          <ChevronDown size={12} aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" side="top" sideOffset={6} collisionPadding={12} onEscapeKeyDown={() => onClose()} className="permission-popover" aria-label="Project permissions">
        <PermissionPanel
          profile={profile}
          profileError={profileError}
          profileBusy={profileBusy}
          onChoosePreset={onChoosePreset}
          exemptions={exemptions}
          exemptionsLoading={exemptionsLoading}
          exemptionsError={exemptionsError}
          hasGoal={hasGoal}
          revokingExemptionId={revokingExemptionId}
          onRevokeExemption={onRevokeExemption}
        />
      </PopoverContent>
    </Popover>
  );
}

/**
 * 权限弹层内容：档位选择、三轴取值与边界豁免。
 *
 * @remarks
 * 拆出以便独立渲染与验收；不读取或保存档位，所有值来自属性。
 *
 * @example
 * ```tsx
 * <PermissionPanel profile={profile} profileError={null} profileBusy={false}
 *   onChoosePreset={choose} exemptions={[]} exemptionsLoading={false}
 *   exemptionsError={null} hasGoal revokingExemptionId={null} onRevokeExemption={revoke} />
 * ```
 */
export function PermissionPanel({
  profile,
  profileError,
  profileBusy,
  onChoosePreset,
  exemptions,
  exemptionsLoading,
  exemptionsError,
  hasGoal,
  revokingExemptionId,
  onRevokeExemption,
}: PermissionDisplayProps & {
  exemptions: readonly BrowserPermissionExemptionSummary[];
  exemptionsLoading: boolean;
  exemptionsError: string | null;
  hasGoal: boolean;
  revokingExemptionId: string | null;
  onRevokeExemption: (exemption: BrowserPermissionExemptionSummary) => void;
}) {
  return (
    <>
      <PermissionPresetOptions profile={profile} profileBusy={profileBusy} onChoosePreset={onChoosePreset} />
      {profile !== null && <PermissionAxisSummary profile={profile} />}
      {profileError && (
        <p className="permission-error" role="alert">
          {profileError}
        </p>
      )}
      <Collapsible className="permission-exemptions" defaultOpen>
        <CollapsibleTrigger>
          Permission exemptions{exemptions.length > 0 ? ` (${exemptions.length})` : ""}
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="permission-exemptions-content">
            {!hasGoal ? (
              <p>Select a Goal to review or revoke its permission exemptions.</p>
            ) : exemptionsLoading ? (
              <p>Loading exemptions…</p>
            ) : exemptionsError ? (
              <p className="permission-error" role="alert">
                {exemptionsError}
              </p>
            ) : exemptions.length === 0 ? (
              <p>No out-of-boundary access is allowed right now.</p>
            ) : (
              <ul>
                {exemptions.map((exemption) => (
                  <li key={exemption.id}>
                    <div className="permission-exemption-copy">
                      <strong>
                        <Shield size={13} aria-hidden="true" />
                        {permissionNetworkLabel(exemption.network)}
                      </strong>
                      <span>
                        {`${exemption.scope === "goal" ? "This Goal" : "This Project"}, ${permissionExemptionStatusLabel(exemption.status)}`}
                      </span>
                      {exemption.extraFiles.map((file) => (
                        <code key={`${file.access}:${file.canonicalPath}`}>{permissionExtraFileLabel(file)}</code>
                      ))}
                    </div>
                    {exemption.status === "active" && (
                      <Button variant="ghost" size="sm"
                        type="button"
                        className="permission-revoke"
                        disabled={revokingExemptionId !== null}
                        aria-label={`Revoke ${exemption.scope === "goal" ? "Goal" : "project"} permission exemption`}
                        onClick={() => onRevokeExemption(exemption)}
                      >
                        {revokingExemptionId === exemption.id ? "Revoking…" : "Revoke"}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </>
  );
}

/** 方向键只移动焦点；明确激活才提交档位，Full access 还需独立确认。 */
export function PermissionPresetOptions({
  profile,
  profileBusy,
  onChoosePreset,
}: PermissionPresetProps) {
  const selected = profile === null ? undefined : permissionPresetOf(profile);
  const [reviewedProfile, setReviewedProfile] = useState<BrowserPermissionProfile | null>(null);
  const approved = useRef(false);
  const groupId = useId();
  const disabled = profileBusy || profile === null;
  return (
    <div className="permission-modes" role="group" aria-label="Permission level" onKeyDown={event => {
      if (event.repeat && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        return;
      }
      const direction = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1
        : event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 0;
      if (direction === 0) return;
      const options = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button.permission-option:enabled")];
      const start = options.indexOf(document.activeElement as HTMLButtonElement);
      if (start === -1) return;
      event.preventDefault();
      options[(start + direction + options.length) % options.length]?.focus();
    }}>
      {PERMISSION_PRESET_OPTIONS.map(option => {
        const active = selected?.id === option.id;
        const activation = (
          <button type="button" className={`permission-option${active ? " selected" : ""}`}
            aria-label={option.label} aria-describedby={`${groupId}-${option.id}`} aria-pressed={active} disabled={disabled}
            onClick={option.id === "full" || active ? undefined : () => onChoosePreset(option.profile)}>
            {presetIcon(option.id)}
            <span><strong>{option.label}</strong><small id={`${groupId}-${option.id}`}>{option.description}</small></span>
            {active && <Check className="permission-selected-icon" size={15} aria-hidden="true" />}
          </button>
        );
        if (option.id !== "full" || active) return <React.Fragment key={option.id}>{activation}</React.Fragment>;
        return <AlertDialog key={option.id} onOpenChange={open => {
          approved.current = false;
          setReviewedProfile(open ? profile : null);
        }}>
          <AlertDialogTrigger asChild>{activation}</AlertDialogTrigger>
          <AlertDialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-lg">
            <AlertDialogHeader>
              <AlertDialogTitle>Enable Full access for this project?</AlertDialogTitle>
              <AlertDialogDescription>
                Goals in this project can access files and the network beyond the workspace without asking for approval.
              </AlertDialogDescription>
              {reviewedProfile !== null && reviewedProfile !== profile && (
                <p role="alert">Project permissions changed. Cancel and review the current settings.</p>
              )}
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction className="destructive-confirm"
                disabled={disabled || reviewedProfile === null || reviewedProfile !== profile}
                onClick={() => {
                  if (disabled || reviewedProfile === null || reviewedProfile !== profile || approved.current) return;
                  approved.current = true;
                  onChoosePreset(option.profile);
                }}>Enable Full access</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>;
      })}
    </div>
  );
}

/**
 * 当前档位的三轴真实取值。
 *
 * @remarks
 * 展示服务端返回的 `sandbox`、`approvals` 与 `reviewer`；非空 `writableRoots` 单独列出，
 * 避免入口只显示档位名称而隐藏实际放行范围。
 *
 * @example
 * ```tsx
 * <PermissionAxisSummary profile={profile} />
 * ```
 */
export function PermissionAxisSummary({ profile }: { profile: BrowserPermissionProfile }) {
  const axes = permissionAxisLabels(profile);
  return (
    <dl className="permission-axes" aria-label="Effective permission values">
      <div><dt>Sandbox</dt><dd>{axes.sandbox}</dd></div>
      <div><dt>Approvals</dt><dd>{axes.approvals}</dd></div>
      <div><dt>Reviewer</dt><dd>{axes.reviewer}</dd></div>
      {profile.writableRoots.length > 0 && (
        <div>
          <dt>Writable roots</dt>
          <dd>{profile.writableRoots.map((root) => <code key={root}>{root}</code>)}</dd>
        </div>
      )}
    </dl>
  );
}

function presetIcon(id: PermissionPresetId) {
  switch (id) {
    case "ask": return <Shield size={16} aria-hidden="true" />;
    case "auto": return <ShieldCheck size={16} aria-hidden="true" />;
    case "full": return <Zap size={16} aria-hidden="true" />;
    case "read-only": return <Eye size={16} aria-hidden="true" />;
  }
}
