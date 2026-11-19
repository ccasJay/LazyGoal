import type {
  BrowserModelCatalog,
  BrowserPermissionProfileResult,
  BrowserSettings,
} from "../../../../../packages/web-contracts/src/index";
import type { FixtureScenario } from "../fixture-types";

const settingsModels: BrowserModelCatalog = {
  provider: "openai",
  currentModelId: "gpt-4o",
  models: [
    {
      id: "gpt-4o",
      displayName: "OpenAI GPT-4o (Production)",
      availabilitySource: "configured",
      metadataSource: "configured",
      selectable: true,
    },
    {
      id: "gpt-4o-mini",
      displayName: "OpenAI GPT-4o Mini",
      availabilitySource: "configured",
      metadataSource: "configured",
      selectable: true,
    },
    {
      id: "gemini-2.5-pro",
      displayName: "Google Gemini 2.5 Pro",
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

const settingsFile: BrowserSettings = {
  version: { mtimeMs: 1_760_000_000_000, sha256: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef" },
  providers: [
    {
      family: "openai",
      name: "mistral",
      baseURL: "https://api.mistral.ai/v1",
      hasApiKey: true,
      apiKeyMask: "sk-...9f2c",
      models: [
        {
          id: "mistral-large-latest",
          displayName: "Mistral Large",
          contextWindowTokens: 131_072,
          maxOutputTokens: 8_192,
          reasoning: false,
          tools: true,
        },
        {
          id: "mistral-small-latest",
          displayName: "mistral-small-latest",
          contextWindowTokens: 32_768,
          tools: true,
        },
      ],
    },
    {
      family: "openai",
      name: "gateway",
      baseURL: "https://gateway.internal/v1",
      hasApiKey: false,
      apiKeyMask: "",
      models: [
        {
          id: "qwen3-coder",
          displayName: "qwen3-coder",
          contextWindowTokens: 262_144,
          maxOutputTokens: 32_768,
          tools: true,
        },
      ],
    },
    {
      family: "anthropic",
      name: "work",
      hasApiKey: true,
      apiKeyMask: "sk-ant...41ab",
      models: [
        {
          id: "claude-sonnet-4",
          displayName: "Claude Sonnet 4",
          contextWindowTokens: 200_000,
          maxOutputTokens: 64_000,
          reasoning: true,
          vision: true,
          tools: true,
          nativeStructuredOutput: true,
        },
      ],
    },
  ],
  selection: { family: "openai", name: "mistral", model: "mistral-large-latest" },
  gepa: { reflection: { family: "anthropic", name: "work", model: "claude-sonnet-4" } },
  context: { epochLimitTokens: 96_000, compactThresholdPercent: 80 },
  executionMode: "plan",
  workspaceRoot: "/Users/dev/project/lazygoal",
  diagnostics: [],
};

/** 具有 AI 供应商预设、已声明连接与模型的 Settings 场景。 */
export const settingsScenario: FixtureScenario = {
  id: "settings-default",
  description: "Settings view with declared provider connections, model selection, and read-only sections",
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
  settings: {
    data: settingsFile,
  },
  models: {
    data: settingsModels,
  },
  providerModels: {
    data: {
      ok: true,
      models: [
        {
          id: "mistral-medium-latest",
          name: "Mistral Medium",
          contextWindowTokens: 262_144,
          isTextGeneration: true,
          supportsTools: true,
        },
        {
          id: "mistral-large-latest",
          name: "Mistral Large",
          contextWindowTokens: 131_072,
          maxOutputTokens: 8_192,
          isTextGeneration: true,
          supportsTools: true,
        },
        {
          id: "mistral-embed",
          name: "Mistral Embed",
          isTextGeneration: false,
          supportsTools: false,
        },
      ],
    },
  },
};

/** 未配置 Mistral AI 预设、仅保留其他连接的 Settings 场景。 */
export const settingsPresetUnconfiguredScenario: FixtureScenario = {
  ...settingsScenario,
  id: "settings-preset-unconfigured",
  description: "Settings view with the Mistral AI preset unconfigured",
  settings: {
    data: {
      ...settingsFile,
      providers: settingsFile.providers.filter(connection => connection.baseURL !== "https://api.mistral.ai/v1"),
      selection: { family: "anthropic", name: "work", model: "claude-sonnet-4" },
    },
  },
};
