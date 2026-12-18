# Repository Guidelines

## Project Purpose

LazyGoal is a goal-driven, resumable agent runtime. It turns user intent into a recoverable Goal with a unified executing lifecycle, task proposal/approval and a controlled Action/Observation loop. Each Goal is persisted as a recoverable session so long-running work can pause, resume, and recover safely.

## Repository Layout

Module inventory is owned by the root `README.md`, and `npm run check:docs` discovers modules from the filesystem. Record here only what the tree cannot show:

- `~/.lazygoal/` holds runtime data outside the repository: `settings.json` is the sole authority for provider, model, and selection configuration and holds API-key credentials, while `config.toml` and `profiles/*.toml` are legacy files that are no longer read; a ChatGPT-plan provider keeps its credentials in `chatgpt-plan/credential.json` instead. `projects.json` is the project registry. Goal Snapshots, trajectories, traces, benchmark runs, and GEPA runs are scoped to the project under `projects/<projectId>/`; `workspaces/<workspace-hash>/` holds CLI workspace data such as `metrics refresh` output.
- `build/`, `dist/`, `lib/` are build outputs; they never participate in module resolution or dependency checks.
- `.worktrees/` holds disposable Git worktrees; never treat one as a source of truth.
- `contracts/` owns the build-time contract Catalog only; execution contracts, runtime state, and persisted data stay with the owning module's source and docs.

## Core Rules

* Avoid praise, superlatives, and unnecessary agreement. Evaluate proposals critically and state technical problems directly.
* Trust TypeScript at typed same-process boundaries. Do not add runtime validation, fallback behavior, or hostile-input tests solely for values the static interface requires; validate at parser/config, queued, model/tool JSON, durable/file, worker, process, and wire boundaries
* Never implement a feature unless it is explicitly requested by the user or defined by a clear specification.
* Do not silently expand the requested scope. If adjacent work is required for correctness, keep it minimal and explain why it is necessary.
* Prefer the smallest implementation that satisfies the current requirement and preserves existing architectural boundaries.
* **UI Components:** Use shadcn/ui as the default component library. Before implementing custom components, check whether suitable shadcn/ui or existing reusable UI components are available; reuse or customize them whenever possible. Follow the existing project styling conventions. Create custom components only when those options cannot meet the requirement.
* Do not introduce abstractions, compatibility layers, fallback paths, or configuration options without a demonstrated current requirement.
* Do not leave agent workflow artifacts in code. Code comments, test titles, and diagnostics must describe the current contract, observable behavior, or durable rationale; do not reference a Spec, plan, task or requirement number (for example `TODO 3.1`, `需求 5.2`, `Item 1`), migration phase, review round, worktree, or other process state. Track unfinished work in the owning Spec or issue tracker instead of in code.
* Product language: text the running product produces is written in English — Desktop UI copy, CLI output, diagnostics, logs, and model prompt text. This governs the product under development, not how the assistant talks to the user.
* Repository Markdown documentation — root and module `README.md`, `notes/`, `specs/`, and `project-memory/` — is written in Chinese. Benchmark task fixtures and design-reference material under a module's `prototypes/` directory keep their existing language.
* Write GitHub pull request titles and descriptions in Chinese by default unless the user explicitly requests another language. Keep code identifiers, commands, and paths unchanged.
* Commit messages must be concise and written in Chinese. Use the format:
  `feat(scope): 精确的功能描述`  , DO NOT use this `功能 ：精确的功能描述`
  Use the appropriate conventional commit type when `feat` is not suitable.
* Above all, be thorough in producing high-quality, correct code that completely fulfills the user's task. Keep the code easy to read and verify that the user-requested outcome works as they intend. Follow these instructions when coding:

(a) Reuse existing logic in the user's repo when you can. You should reuse existing classes, methods, representations, and APIs in the codebase as long as they preserve correctness. Before consolidating or removing code, preserve the behavior its callers rely on unless the task requires changing it.
(b) Skip new tests unless requested, required by the repo, or needed to catch a specific regression existing tests would miss.
(c) Make sure that code is human readable. Do not use fewer lines, shorter variable names, minified formatting, or dense one-liners as substitutes for simplicity. Ensure that comments and variable names are readable and understandable to a human. Code-golfed expressions count as overly complex when they encode many branches, conditions, or hidden assumptions.
(d) Avoid unnecessary indirection and abstraction. Helper functions, utility functions, and class abstractions can add cognitive complexity even when they do not add branches.


### Development-Phase Compatibility Policy

Before LazyGoal reaches a stable release, backward compatibility for previously persisted Goal Snapshots, protocol versions, and other development-time persisted data is not guaranteed.

Unless migration or compatibility support is explicitly required:

* Support only the current Goal, Snapshot, protocol, and Runtime schema versions.
* Treat old development and test Goals as disposable data that may be deleted or recreated.
* Do not add compatibility branches, legacy adapters, fallback parsing, migration code, or duplicated old implementations solely to preserve development-time test data.
* When a schema or protocol changes, prefer updating the current version in place over creating a new version.
* Do not increment a schema or protocol version merely because its implementation changed during development.
* Introduce a new version only when multiple versions must intentionally coexist or when compatibility requirements make versioning necessary.
* Unsupported historical data should fail fast with a clear unsupported-version error when it cannot be safely read.
* Do not treat prior local `.lazygoal/` data as a product compatibility requirement.

Prefer deleting obsolete test data and keeping one coherent current implementation over accumulating development-only `v1`, `v2`, `v3`, and legacy compatibility paths.

### Task Completion Summary

Upon completing a task, structure the final summary so that every change item is paired directly with its clickable source location.

Example:

* Added Goal protocol validation before Runtime execution.

  * [packages/runtime/src/domain.ts:12-30](packages/runtime/src/domain.ts#L12-L30)

Do not provide an unlinked list of changes when concrete source locations are available.

### Repository Skills

When performing a task, load and follow the matching skill under `.agents/skills/` for that task type:

* Documentation work, including writing, moving, reviewing, and auditing → [lg-doc-standards](.agents/skills/lg-doc-standards/SKILL.md)
* Prose work, including Markdown, TSDoc, code comments, test comments, prompts, diagnostics, and Desktop/CLI copy → [lg-prose-standard](.agents/skills/lg-prose-standard/SKILL.md)
* Desktop UI design, implementation, and review → [lg-ui](.agents/skills/lg-ui/SKILL.md)
* Desktop UI development, WebdriverIO acceptance, and window observation → [lg-ui-develop](.agents/skills/lg-ui-develop/SKILL.md)
* HTML, CSS, or client-side JavaScript in the Desktop WebView → the globally installed `modern-web-guidance` skill (`~/.agents/skills/modern-web-guidance`); consult its guidance before choosing platform APIs, then follow `lg-ui` and `lg-ui-develop` for design and window acceptance
* Domain concepts, state transitions, invariants, and cross-context contracts → `lg-domain-development`
* Contract placement, including whether a new component, module, event, command, persisted structure, or UI state needs a contract → [lg-contracts](.agents/skills/lg-contracts/SKILL.md)
* SDK 提炼、可嵌入运行时契约与共享装配 → [lg-sdk-extraction](.agents/skills/lg-sdk-extraction/SKILL.md)
* Simplification audits, including dead code, duplicate state or lifecycle logic, over-design, and dependency replacement → `lg-find-simplifications`
* 指定 GitHub PR 的代码评审与证据化问题报告 → `lg-code-review`
* 在独立 worktree 执行已批准的 LazySpec `spec.md` → [lg-spec-worktree-execution](.agents/skills/lg-spec-worktree-execution/SKILL.md)
* 本地功能分支合入就绪检查或按请求合入 → `lg-feature-integration`
* 同仓库 GitHub 堆叠 PR 的合并就绪审查与按请求落地 → `lg-merging-stacked-prs`
* 推送前变更范围审查、靶向验证、安全推送与 PR CI 跟踪 → `lg-pre-push-checks`
* 运行、续跑或分析 Harbor Benchmark（Terminal-Bench、SWE-bench Verified），通过 Viewer 管理实验 → [lg-harbor-benchmark](.agents/skills/lg-harbor-benchmark/SKILL.md)
* 启动单个 GEPA 优化运行、管理与汇报 → `lg-gepa-optimization`
* 在独立 worktree 执行多轮 GEPA 变异循环与自纠错 → `lg-gepa-loop`
* 在独立 worktree 执行 Harness2 双轨变异优化与框架自愈落地 → `lg-harness2-optimization`

When multiple skills apply, follow all relevant skills unless their instructions conflict with a higher-priority repository rule.

## TypeScript Interface Documentation

* Every newly added or extended public TypeScript interface and its public methods must include Chinese contract-level TSDoc in the same change.
* Document responsibilities and behavioral contracts rather than restating TypeScript types.
* Include lifecycle or state semantics, parameter and return meaning, errors, side effects, persistence behavior, ownership boundaries, and limitations when applicable.
* Use standard TSDoc tags such as `@remarks`, `@param`, `@returns`, `@throws`, and `@deprecated` only when they add useful contract information.
* Every new public interface must include at least one minimal `@example` demonstrating intended usage or implementation.
* Keep implementation details out of public contract documentation unless callers need them to use the API correctly.
* Update TSDoc in the same change whenever an existing public contract changes.

````ts
/**
 * Goal 最新快照的持久化边界。
 *
 * @remarks
 * 每个 goalId 只保留最新完整快照，不提供历史查询。
 *
 * @example
 * ```ts
 * const goal = await store.restore("goal-1");
 * ```
 */
export interface GoalStore {
    /**
     * @param goalId - Goal 的稳定标识。
     * @returns 最新快照；不存在时返回 `undefined`。
     * @throws 快照损坏或底层存储读取失败时抛出异常。
     */
    restore(goalId: string): Promise<Goal | undefined>;
}
````

## Architecture Documentation

* The root `README.md` is the project navigation. Every package, app, benchmark unit, and prompt-evaluation module (GEPA and Harness2) keeps its own short `README.md`, `notes/overview.md`, and `notes/semantics.md`. Longer module-specific tutorials live in that module's `notes/` and are linked from its overview.
* The owning module's overview describes current responsibilities, state and persistence ownership, data flow, lifecycle, recovery, supported protocols, and limitations. Its semantic table uses the columns `概念 | 简明含义 | 归属模块 | 权威说明`, linking the owning module README and its authoritative overview or source contract. Cross-module readers link the owner rather than copy its detailed contract.
* Update the relevant owning module's overview and semantic table in the same change whenever these responsibilities or meanings change; update affected readers' links and descriptions. Run `npm run check:docs` to check coverage and links, and verify claims against current source and tests.
* Keep public API contracts in source TSDoc. `specs/` records proposed designs and historical changes; `project-memory/` records durable summaries. Do not present their older claims as current behavior when they disagree with the implementation.
