import type {
  BrowserModelCatalog,
  BrowserPermissionProfileResult,
  BrowserProviderSettings,
  BrowserWorkspaceContext,
} from "../../../../../packages/web-contracts/src/index";
import type { FixtureScenario } from "../fixture-types";

const settingsProviders: BrowserProviderSettings = {
  activeProfileId: "prof-custom",
  profiles: [
    {
      id: "prof-opencode",
      label: "opencodecode",
      kind: "opencode-go",
      defaultModel: "longcat-2.5-preview-free",
      hasApiKey: true,
      apiKeyMask: "sk-...5678",
    },
    {
      id: "prof-google",
      label: "CPA",
      kind: "google",
      defaultModel: "gemini-3.5-flash-lite",
      hasApiKey: true,
      apiKeyMask: "AIza...1234",
    },
    {
      id: "prof-custom",
      label: "openai-compatible",
      kind: "openai-compatible",
      defaultModel: "deepseek-v4-1-flash-1017",
      hasApiKey: true,
      apiKeyMask: "sk-...9012",
    },
  ],
  fallback: {
    source: "config",
    provider: "openai-compatible",
    model: "deepseek-v4.1-flash-1017",
  },
};

const settingsModels: BrowserModelCatalog = {
  provider: "openai-compatible",
  currentModelId: "deepseek-v4-1-flash-1017",
  models: [
    {
      id: "deepseek-v4-1-flash-1017",
      displayName: "DeepSeek V4.1 Flash",
      availabilitySource: "configured",
      metadataSource: "configured",
      selectable: true,
    },
    {
      id: "longcat-2.5-preview-free",
      displayName: "LongCat 2.5 Preview Free",
      availabilitySource: "configured",
      metadataSource: "configured",
      selectable: true,
    },
    {
      id: "gemini-3.5-flash-lite",
      displayName: "Gemini 3.5 Flash Lite",
      availabilitySource: "configured",
      metadataSource: "configured",
      selectable: true,
    },
  ],
};

const settingsPermissionProfile: BrowserPermissionProfileResult = {
  ok: true,
  profile: {
    sandbox: "workspace-write",
    approvals: "on-request",
    reviewer: "user",
    writableRoots: [],
  },
  revision: 1,
};

/** 具有配置 Providers 与模型的 Settings 场景。 */
export const settingsScenario: FixtureScenario = {
  id: "settings-default",
  description: "Settings view with an active custom provider and a configuration fallback",
  workspace: {
    data: {
      workspaceRoot: "/Users/dev/project/lazygoal",
      worktreeRoot: null,
      branch: "main",
    },
  },
  permissionProfile: {
    data: settingsPermissionProfile,
  },
  providerSettings: {
    data: settingsProviders,
  },
  models: {
    data: settingsModels,
  },
};
