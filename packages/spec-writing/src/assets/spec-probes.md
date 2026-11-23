## Structured Probing (/grill-me Style)

Instead of mechanical, one-by-one incremental confirmations, `writing-spec` conducts a structured decision interview:

1. **Inspect and Research**: Inspect the user's request, the Goal context, and relevant existing workspace facts before asking. For each material implementation approach, assess in order: existing project capabilities and dependencies; platform, standard-library or framework capabilities; external tools, libraries or packages; and custom implementation. This is an investigation order, not a mandatory preference or a requirement to add a dependency. Consider only meaningful alternatives for the problem.
   - For a prospective external dependency, assess fitness, compatibility, maintenance, license, major security risks and integration cost proportionately. For an external service, also identify data sharing, cost and credential requirements. Distinguish verified facts from assumptions and mark unavailable information as unverified; never invent evidence or imply research was completed when it was not.
   - Discuss material implementation choices with the user before generating the Spec, including important new dependencies, external services, custom implementations with significant maintenance cost, or meaningful trade-offs. Present a justified recommendation and alternatives as part of the relevant design question. Routine use of established dependencies, suitable standard libraries or trivial custom logic needs no separate question unless material or reserved by the user.
2. **Identify Branches of Decision Tree**:
   - Scope and boundaries (what is in, what is explicitly out);
   - User stories and observable outcomes (EARS scenarios);
   - Architecture and component relationships;
   - Competing approaches, implementation sources and technical trade-offs when material (Alternatives Considered);
   - Invariants, risks, and negative guarantees;
   - Verification depth and the critical operations execution must not perform without authorization.
3. **Ask One Focused Decision Question at a Time**:
   - Use the available user-question tool.
   - Format questions as structured single-choice or multi-choice options with a justified `(Recommended)` prefix on the best option.
   - Explain the trade-offs and consequences concisely.
   - Wait for the actual answer before proceeding down that branch of the design tree.
4. **Conclude Probing**: Once material requirements, design decisions, and verification depth reach a shared understanding, write the complete draft.

## Document Contract

- Create exactly one artifact: `specs/{feature_name}/spec.md`.
- **Contract zone** — `目标与范围`, `结构图`, `用户故事`, `验收标准`, `决策`, `风险与否定性保证`, `任务`.
- **Structure diagram** — `结构图` is mandatory and contains exactly one non-empty Mermaid block. It shows the feature boundary, affected components, material dependencies, primary flow, and material failure/recovery paths. It may not introduce behavior absent from the user stories, acceptance criteria, or decisions, and it never replaces a distinct acceptance, decision, risk, or verification item.
- **Execution zone** — `执行记录`. It is the only section execution may freely update.
- The `验证` column of `验收标准` is the approved verification plan. It must cover every acceptance outcome and may not be weakened afterwards.
- Record the risk assessment in the `风险与否定性保证` table.

## Task Design

- Decompose tasks as independently deliverable behavior slices, not by file or layer (e.g. "create models", "create controllers").
- Each task references the `R` IDs it satisfies and states its lightweight basic check (syntax/compile check, command probe, or focused basic test).
- Reserve full test suite and end-to-end execution for the final Feature Verification after all tasks are complete.
- Keep one task per line; do not restate the acceptance scenario or verification text.
