---
name: lg-spec-worktree-execution
description: 在 LazyGoal 中执行、恢复或验证已批准的单文件 LazySpec。在隔离 worktree 中按 spec.md 的任务逐条验证、勾选并提交，完成后提交验收证据供用户审核。
---

# LazyGoal Spec worktree 执行

读取根 `AGENTS.md` 与用户指定的 `specs/<feature>/spec.md`。通过 `using-lazyspec` 的执行路由加载 `executing-plan`。worktree 建立、恢复、任务执行、Feature Verification 和审核交接遵循该流程。

## 项目约束

- 执行前核对批准状态、源提交、目标基线及已有 worktree。独立任务以 `dev` 为默认基线，用户或编排明确指定父分支时以指定分支为准。已有 worktree 时从当前任务进度恢复。
- 实现前将已批准的 `spec.md` 作为分支的基线提交。每个任务通过基本检查后，只修改对应复选框，逐字保留 `//TODO` 及其后文本。勾选与任务实现放在同一个提交。提交信息遵循 `AGENTS.md` 的中文 Conventional Commits 格式，使用 `task-done --message` 指定任务提交信息。
- 按 `spec.md` 的验收项运行 Feature Verification。用 `evidence` 写入测试提交、结果和未决事项，再单独提交该 Spec 的执行记录。全量回归以根 `package.json` 当前入口为准。涉及桌面窗口时按 [lg-ui-develop](../lg-ui-develop/SKILL.md) 执行约定的 Desktop 验收。
- 准备工作树路径、分支和提交、验证结果及未决事项，交给用户审核。合入和清理按 `executing-plan` 的授权与交付步骤执行。用户指定本地其他合入目标时，使用 [lg-feature-integration](../lg-feature-integration/SKILL.md) 校验候选。
