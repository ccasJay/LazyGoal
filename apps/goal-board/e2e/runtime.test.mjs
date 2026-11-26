import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { openGoalBySearch } from "./open-goal.mjs";

const repositoryRoot = resolve(import.meta.dirname, "../../..");
const serviceEntry = join(repositoryRoot, "apps/goal-board/e2e/test-service.ts");

test("real local service restores and completes one authorized Goal conversation", { timeout: 120_000 }, async () => {
  const temporaryRoot = await mkdtemp(join(tmpdir(), "lazygoal-browser-runtime-e2e-"));
  const workspace = join(temporaryRoot, "workspace");
  const data = join(temporaryRoot, "data");
  const home = join(temporaryRoot, "home");
  const profile = join(temporaryRoot, "chrome-profile");
  const statusPath = join(temporaryRoot, "status.json");
  await Promise.all([mkdir(workspace), mkdir(home)]);

  let service;
  let chrome;
  let socket;
  let failure;

  try {
    service = await startService({ workspace, data, home, statusPath, runOffset: 0, modelOffset: 0, delayModel: true });
    const first = await service.ready;

    const noTokenList = await api(first.origin, "/api/goals");
    assert.equal(noTokenList.response.status, 401);
    assert.deepEqual(noTokenList.body, { error: "unauthorized" });
    const noTokenCreate = await api(first.origin, "/api/goals", {
      method: "POST",
      headers: { "content-type": "application/json", origin: first.origin },
      body: JSON.stringify({ goalId: "unauthorized-goal", inputId: "unauthorized-input", intent: "Must not start" }),
    });
    assert.equal(noTokenCreate.response.status, 401);
    assert.deepEqual(await readStatus(statusPath), { modelCalls: 0, toolCalls: 0 });

    chrome = spawn(findChrome(), [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "about:blank",
    ], { stdio: "ignore" });
    const devtools = await waitForDevtools(profile, chrome);
    const targets = await (await fetch(`http://127.0.0.1:${devtools.port}/json/list`)).json();
    const target = targets.find((item) => item.type === "page");
    assert.ok(target?.webSocketDebuggerUrl, "Chrome exposes a page target");
    socket = await connectCdp(target.webSocketDebuggerUrl);
    await cdp(socket, "Page.enable");
    await cdp(socket, "Runtime.enable");
    // 显式桌面布局视口：headless 默认宽度会触发移动布局并使桌面断言失效。
    await cdp(socket, "Emulation.setDeviceMetricsOverride", {
      width: 1280, height: 900, deviceScaleFactor: 1, mobile: false,
    });

    socket.statusPath = statusPath;
    await navigate(socket, `${first.origin}/`);
    await waitForExpression(socket, "document.querySelector('button[aria-label=\"New goal\"]') !== null");
    assert.equal(await value(socket, "document.querySelector('.primary')?.disabled"), true);
    await waitForExpression(socket, "document.querySelector('.brand-logo img')?.complete && document.querySelector('.brand-logo img').naturalWidth > 0");
    const brandAssets = await value(socket, `[
      document.querySelector('.brand-logo img').currentSrc,
      new URL(document.querySelector('.brand-logo source').srcset, location.href).href,
      document.querySelector('link[rel="icon"]').href,
    ]`);
    for (const assetUrl of brandAssets) {
      assert.equal(new URL(assetUrl).origin, first.origin);
      assert.match(new URL(assetUrl).pathname, /^\/assets\/.*\.svg$/);
      const asset = await fetch(assetUrl);
      assert.equal(asset.status, 200, "brand assets are public on the real static service");
      assert.match(asset.headers.get("content-type"), /image\/svg\+xml/);
      assert.match(await asset.text(), /<svg\b/);
    }
    await navigate(socket, "about:blank");
    await navigate(socket, first.launchUrl);
    await waitForExpression(socket, "document.querySelector('.architecture-canvas') !== null || document.querySelector('.architecture-empty') !== null");
    await cdp(socket, "Runtime.evaluate", {
      expression: "[...document.querySelectorAll('button.primary')].find(button => button.textContent.includes('New goal')).click()",
      returnByValue: true,
    });
    await waitForExpression(socket, "document.querySelector('textarea[aria-label=\"Goal intent\"]') !== null");
    assert.equal(await value(socket, "document.querySelector('button[aria-label=\"Start Goal\"]')?.disabled"), true);
    await waitForExpression(socket, "document.querySelector('.composer-area .current-model-control')?.textContent.includes('Deterministic test model')");
    const draftModel = await api(first.origin, "/api/models", { token: first.token });
    assert.equal(draftModel.body.currentModelId, "default-model");
    let emptyList = await api(first.origin, "/api/goals", { token: first.token });
    assert.deepEqual(emptyList.body.goals, []);
    assert.deepEqual(await readStatus(statusPath), { modelCalls: 0, toolCalls: 0 });
    await setText(socket, "textarea[aria-label=\"Goal intent\"]", "Collect approved notes and store one source record");
    await waitForExpression(socket, "document.querySelector('button[aria-label=\"Start Goal\"]')?.disabled === false", 10_000);
    await cdp(socket, "Runtime.evaluate", {
      expression: "document.querySelector('button[aria-label=\"Start Goal\"]').click()",
      returnByValue: true,
    });

    await waitForExpression(socket, "document.querySelector('.session')?.innerText.includes('Which notes should I include?')", 15_000);
    await waitForStatus(statusPath, (status) => status.modelCalls === 1 && status.toolCalls === 0);
    let session = await waitForSession(first.origin, first.token, (candidate) => candidate.interaction?.kind === "question");
    const goalId = session.goalId;
    const firstRunId = session.currentRunId;
    const createdModel = await api(first.origin, `/api/goals/${goalId}/models?runId=${firstRunId}`, { token: first.token });
    assert.equal(createdModel.body.currentModelId, draftModel.body.currentModelId, "created Goal uses the displayed draft model");
    const firstRequestId = session.interaction.requestId;
    assert.equal(session.intent, "Collect approved notes and store one source record");
    assert.equal(session.runStatus, "waiting");

    const crossOrigin = await api(first.origin, "/api/goals", {
      token: first.token,
      headers: { origin: "https://attacker.invalid" },
    });
    assert.equal(crossOrigin.response.status, 403);
    assert.deepEqual(crossOrigin.body, { error: "cross_origin_denied" });
    assert.equal(await value(socket, "document.querySelector('textarea[aria-label=\"Goal intent\"]') === null"), true,
      "the waiting questionnaire does not expose a free-form follow-up field");
    assert.deepEqual(await readStatus(statusPath), { modelCalls: 1, toolCalls: 0 });

    const savedPreference = await api(first.origin, "/api/project/model-preference", {
      token: first.token,
      method: "POST",
      headers: { "content-type": "application/json", origin: first.origin },
      body: JSON.stringify({ modelId: "model-b" }),
    });
    assert.deepEqual(savedPreference.body, { ok: true, modelId: "model-b" });
    assert.equal((await api(first.origin, `/api/goals/${goalId}/models?runId=${firstRunId}`, { token: first.token })).body.currentModelId, "default-model");

    await waitForExpression(socket, "document.querySelector('.other-answer input') !== null");
    await setText(socket, ".other-answer input", "Saved answer draft");
    await stopService(service);
    await waitForExpression(socket, "!document.querySelector('.stream-state')?.classList.contains('connected')", 10_000);
    assert.ok(await value(socket, "document.querySelector('.structured-form') !== null"), "disconnect preserves the saved answer form");
    await waitForExpression(socket, "document.querySelector('.session [role=alert]') !== null");
    assert.equal(await value(socket, "document.querySelector('.other-answer input').value"), "Saved answer draft");
    assert.equal(await value(socket, "document.querySelector('.ask-user-actions .interaction-skip').disabled"), true, "offline state disables the questionnaire controls");

    service = await startService({ workspace, data, home, statusPath, runOffset: 1, modelOffset: 1, delayModel: true });
    const restarted = await service.ready;
    const restartedModels = await api(restarted.origin, "/api/models", { token: restarted.token });
    assert.equal(restartedModels.body.currentModelId, "model-b", JSON.stringify({ status: restartedModels.response.status, body: restartedModels.body }));
    const expiredToken = await api(restarted.origin, "/api/goals", { token: first.token });
    assert.equal(expiredToken.response.status, 401);
    const restartedCrossOrigin = await api(restarted.origin, "/api/goals", {
      token: restarted.token,
      headers: { origin: "https://attacker.invalid" },
    });
    assert.equal(restartedCrossOrigin.response.status, 403);

    await navigate(socket, "about:blank");
    await navigate(socket, restarted.launchUrl);
    await openGoalBySearch(socket, "Collect approved notes and store one source record");
    await waitForExpression(socket, "document.querySelector('.structured-form')?.innerText.includes('Which notes should I include?')", 10_000);
    session = await waitForSession(restarted.origin, restarted.token, (candidate) => candidate.interaction?.kind === "question");
    assert.equal(session.goalId, goalId);
    assert.equal(session.currentRunId, firstRunId);
    assert.equal(session.interaction.requestId, firstRequestId);

    await cdp(socket, "Runtime.evaluate", {
      expression: "[...document.querySelectorAll('label.answer-option')].find(label => label.innerText.includes('Approved notes')).querySelector('[role=radio], [role=checkbox]').click()",
      returnByValue: true,
    });
    await setText(socket, ".other-answer input", "暂停");
    assert.equal(await value(socket, "document.querySelector('label.answer-option [role=radio][aria-checked=true]') === null"), true, "Other answer clears a single-choice radio selection");
    assert.equal(await value(socket, "document.querySelector('.ask-user-actions .interaction-skip')?.textContent.includes('Skip questionnaire')"), true, "the questionnaire exposes an explicit skip control beside the send button");
    await cdp(socket, "Runtime.evaluate", {
      expression: "[...document.querySelectorAll('.structured-form button')].find(button => button.textContent.includes('Send answer')).click()",
      returnByValue: true,
    });
    await waitForExpression(socket, "document.querySelector('.structured-form')?.innerText.includes('Your approval is needed')", 15_000);
    await waitForStatus(statusPath, (status) => status.modelCalls === 4 && status.toolCalls === 0);
    session = await waitForSession(restarted.origin, restarted.token, (candidate) => candidate.pendingAction?.status === "awaiting_approval");
    const pendingActionId = session.pendingAction.actionId;

    const staleApproval = await api(restarted.origin, `/api/goals/${goalId}/inputs`, {
      token: restarted.token,
      method: "POST",
      headers: { "content-type": "application/json", origin: restarted.origin },
      body: JSON.stringify({
        kind: "respond",
        inputId: "e2e-stale-approval",
        runId: session.currentRunId,
        requestId: session.pendingAction.actionId,
        response: { kind: "approve_action", actionId: "stale-action" },
      }),
    });
    assert.equal(staleApproval.response.status, 409);
    assert.equal(staleApproval.body.error, "INTERACTION_MISMATCH");
    assert.deepEqual(await readStatus(statusPath), { modelCalls: 4, toolCalls: 0 });

    await cdp(socket, "Runtime.evaluate", {
      expression: "[...document.querySelectorAll('.structured-form button')].find(button => button.textContent.includes('Approve once')).click()",
      returnByValue: true,
    });
    await waitForExpression(socket, "document.querySelector('.timeline-run-summary.completed .timeline-run-status')?.textContent === 'Completed'", 15_000);
    await waitForStatus(statusPath, (status) => status.modelCalls === 5 && status.toolCalls === 1);
    session = await waitForSession(restarted.origin, restarted.token, (candidate) => candidate.runStatus === "completed");
    assert.equal(session.pendingAction, undefined);
    assert.ok(session.runs.find((run) => run.current)?.steps.some((step) => step.toolId === "browser_fixture_write" && step.status === "completed"));
    assert.equal(JSON.stringify(session).includes("PRIVATE_CONTROLLED_TOOL_OUTPUT"), false);
    assert.equal(await value(socket, "document.body.innerText.includes('PRIVATE_CONTROLLED_TOOL_OUTPUT')"), false);
    assert.equal(await value(socket, "[...document.querySelectorAll('.session-tab-buttons button')].some(button => button.getAttribute('aria-label') === 'Plan')"), false);
    const actionLines = (await readFile(join(workspace, "controlled-tool-actions.jsonl"), "utf8")).trim().split("\n");
    assert.equal(actionLines.length, 1);
    assert.deepEqual(JSON.parse(actionLines[0]), { actionId: pendingActionId, value: "controlled write" });

    const toolStep = session.runs.find(run => run.current).steps.find(step => step.toolId === "browser_fixture_write");
    const trajectory = await api(restarted.origin, `/api/goals/${goalId}/trajectory?runId=${firstRunId}&executionUnitId=${toolStep.executionUnitId}`, { token: restarted.token });
    assert.equal(trajectory.response.status, 200);
    assert.ok(trajectory.body.locatedSequence > 0);
    assert.ok(trajectory.body.entries.every(event => event.sequence <= trajectory.body.run.committedThroughSequence));
    const toolEvent = trajectory.body.entries.find(event => event.eventType === "tool_started");
    assert.equal(toolEvent.actionId, pendingActionId);
    const executionTrajectory = await api(restarted.origin, `/api/goals/${goalId}/trajectory?runId=${firstRunId}&executionUnitId=${toolEvent.executionUnitId}`, { token: restarted.token });
    assert.equal(executionTrajectory.response.status, 200);
    const fullDetail = await api(restarted.origin, `/api/goals/${goalId}/trajectory/events/${toolEvent.sequence}?runId=${firstRunId}`, { token: restarted.token });
    assert.equal(fullDetail.response.status, 200);
    assert.equal(fullDetail.body.observationConfirmed, true);
    assert.ok(JSON.stringify(fullDetail.body.result).includes("PRIVATE_CONTROLLED_TOOL_OUTPUT"));
    // 已接受阶段与工具组分别展开，再按成员身份打开 Trajectory 详情。
    await waitForExpression(socket, "document.querySelector('.timeline-stage button.timeline-stage-heading') !== null");
    await cdp(socket, "Runtime.evaluate", { expression: "document.querySelectorAll('.timeline-stage-heading[aria-expanded=\"false\"]').forEach(button => button.click())", returnByValue: true });
    await waitForExpression(socket, "document.querySelector('.timeline-activity-heading, .timeline-activity-member-heading, .timeline-activity-member-tool') !== null");
    await cdp(socket, "Runtime.evaluate", { expression: "document.querySelectorAll('.timeline-activity-heading[aria-expanded=\"false\"], .timeline-activity-member-heading[aria-expanded=\"false\"]').forEach(button => button.click())", returnByValue: true });
    await waitForExpression(socket, "[...document.querySelectorAll('.timeline-activity-member-tool')].some(tool => tool.textContent.includes('browser_fixture_write'))");
    await cdp(socket, "Runtime.evaluate", { expression: "[...document.querySelectorAll('.timeline-activity-members > li')].find(member => member.querySelector('.timeline-activity-member-tool')?.textContent.includes('browser_fixture_write')).querySelector('.timeline-activity-trajectory').click()", returnByValue: true });
    await waitForExpression(socket, "document.querySelector('.trajectory-view .ct-record-body[aria-pressed=\"true\"]') !== null");
    await waitForExpression(socket, "document.querySelector('.tr-inspector .tr-detail-title h3') !== null");
    assert.equal(await value(socket, "document.activeElement?.id"), `trajectory-event-${executionTrajectory.body.locatedSequence}`);
    await cdp(socket, "Runtime.evaluate", { expression: "document.querySelector('#trajectory-event-" + toolEvent.sequence + "').click()", returnByValue: true });
    await waitForExpression(socket, "document.querySelector('.tr-detail-title h3')?.textContent === 'browser_fixture_write'");
    await waitForExpression(socket, "[...document.querySelectorAll('.tr-detail-tabs button')].some(button => button.textContent === 'Result') && !document.querySelector('.tr-detail-body')?.innerText.includes('Loading recorded details')");
    await cdp(socket, "Runtime.evaluate", { expression: "[...document.querySelectorAll('.tr-detail-tabs button')].find(button => button.textContent === 'Result').click()", returnByValue: true });
    await waitForExpression(socket, "document.querySelector('.tr-detail-body')?.innerText.includes('PRIVATE_CONTROLLED_TOOL_OUTPUT')");
    const inputs = await api(restarted.origin, `/api/goals/${goalId}/model-inputs?runId=${firstRunId}`, { token: restarted.token });
    assert.equal(inputs.response.status, 200);
    assert.ok(inputs.body.calls.length > 0);
    assert.ok(session.messages.some(message => message.role === "assistant" && message.content === "The controlled action completed."));
    const inputCall = inputs.body.calls.find(call => call.executionUnitId === toolStep.executionUnitId);
    assert.ok(inputCall);
    const completeInput = await api(restarted.origin, `/api/goals/${goalId}/model-inputs?runId=${firstRunId}&callId=${inputCall.callId}`, { token: restarted.token });
    assert.equal(completeInput.response.status, 200);
    assert.ok(completeInput.body.call.messages.some(message => message.role === "system" && message.content.length > 0));
    assert.equal(await value(socket, "(() => { document.querySelector('button[aria-label=\"Close trajectory details\"]').click(); return true; })()"), true);
    const timelineBounds = await value(socket, "(() => { const bounds = document.querySelector('.tr-timeline .tr-plot').getBoundingClientRect(); return { x: bounds.left, y: bounds.top, width: bounds.width, height: bounds.height }; })()");
    const fullLedger = await value(socket, "document.querySelector('.tr-page-count').textContent");
    await cdp(socket, "Input.dispatchMouseEvent", { type: "mouseWheel", x: timelineBounds.x + timelineBounds.width * .6, y: timelineBounds.y + 30, deltaX: 0, deltaY: -180 });
    await waitForExpression(socket, "document.querySelector('.tr-zoom-level').textContent !== '1×'");
    assert.equal(await value(socket, "document.querySelector('.tr-page-count').textContent"), fullLedger, "visual zoom preserves the event query");
    await cdp(socket, "Input.dispatchMouseEvent", { type: "mouseWheel", x: timelineBounds.x + timelineBounds.width * .6, y: timelineBounds.y + 30, deltaX: 160, deltaY: 0 });
    await waitForExpression(socket, "document.querySelector('.tr-timeline .tr-plot').scrollLeft > 0");
    const pannedLeft = await value(socket, "document.querySelector('.tr-timeline .tr-plot').scrollLeft");
    assert.ok(pannedLeft > 0, "horizontal wheel pans the zoomed overview");
    await cdp(socket, "Runtime.evaluate", { expression: "document.querySelector('button[aria-label=\"Reset timeline zoom\"]').click()", returnByValue: true });
    await waitForExpression(socket, "document.querySelector('.tr-zoom-level').textContent === '1×'");
    assert.equal(await value(socket, "document.querySelector('.tr-timeline .tr-plot').scrollLeft"), 0);
    await cdp(socket, "Input.dispatchMouseEvent", { type: "mouseWheel", x: timelineBounds.x + timelineBounds.width * .6, y: timelineBounds.y + 30, deltaX: 0, deltaY: -180 });
    await waitForExpression(socket, "document.querySelector('.tr-zoom-level').textContent !== '1×'");
    const dragBounds = await value(socket, "(() => { const bounds = document.querySelector('.tr-timeline .tr-plot').getBoundingClientRect(); return { x: bounds.left, y: bounds.top, width: bounds.width, height: bounds.height }; })()");
    const beforeDrag = await value(socket, "document.querySelector('.tr-timeline .tr-plot').scrollLeft");
    await cdp(socket, "Input.dispatchMouseEvent", { type: "mousePressed", x: dragBounds.x + dragBounds.width * .6, y: dragBounds.y + dragBounds.height - 7, button: "right", buttons: 2, clickCount: 1 });
    await cdp(socket, "Input.dispatchMouseEvent", { type: "mouseMoved", x: dragBounds.x + dragBounds.width * .35, y: dragBounds.y + dragBounds.height - 7, button: "right", buttons: 2 });
    await cdp(socket, "Input.dispatchMouseEvent", { type: "mouseReleased", x: dragBounds.x + dragBounds.width * .35, y: dragBounds.y + dragBounds.height - 7, button: "right", clickCount: 1 });
    await waitForExpression(socket, `document.querySelector('.tr-timeline .tr-plot').scrollLeft > ${beforeDrag}`);
    assert.equal(await value(socket, "[...document.querySelectorAll('.tr-ledger-foot button')].some(button => button.textContent === 'Clear range')"), false, "pan does not create a range filter");
    await cdp(socket, "Runtime.evaluate", { expression: "document.querySelector('button[aria-label=\"Reset timeline zoom\"]').click()", returnByValue: true });
    await waitForExpression(socket, "document.querySelector('.tr-zoom-level').textContent === '1×'");
    // 工具执行属于审批恢复后的单元；回到 Run 级记录再检查批准前的模型请求。
    if (!await value(socket, `document.querySelector('button[aria-label="Inspect model request ${inputCall.callId}"]') !== null`)) {
      await cdp(socket, "Runtime.evaluate", { expression: "document.querySelector('.tr-latest').click()", returnByValue: true });
    }
    await waitForExpression(socket, `document.querySelector('button[aria-label="Inspect model request ${inputCall.callId}"]') !== null`);
    await cdp(socket, "Runtime.evaluate", { expression: `document.querySelector('button[aria-label="Inspect model request ${inputCall.callId}"]').click()`, returnByValue: true });
    await waitForExpression(socket, "document.querySelector('.mi-inspector')?.innerText.includes('System Prompt')");
    await waitForExpression(socket, "!document.querySelector('.mi-inspector')?.innerText.includes('Loading recorded input')");
    await cdp(socket, "Runtime.evaluate", { expression: "[...document.querySelectorAll('.mi-inspector .tr-detail-tabs button')].find(button => button.textContent === 'System Prompt').click()", returnByValue: true });
    await waitForExpression(socket, "document.querySelector('.mi-inspector .tr-detail-body pre')?.innerText.length > 0");
    assert.equal(await value(socket, "document.querySelector('.mi-inspector .tr-detail-body pre').innerText"), completeInput.body.call.messages.filter(message => message.role === "system").map(message => message.content).join("\n"));
    await cdp(socket, "Runtime.evaluate", { expression: "[...document.querySelectorAll('.session-tab-buttons button')].find(button => button.getAttribute('aria-label') === 'Activity').click()", returnByValue: true });

    assert.equal(await value(socket, "document.querySelector('textarea[aria-label=\"Goal intent\"]') === null"), true,
      "a completed Goal has no continuation composer");
    session = await waitForSession(restarted.origin, restarted.token, (candidate) => candidate.goalId === goalId && candidate.runStatus === "completed");
    assert.equal(session.currentRunId, firstRunId);
    assert.equal(session.runs.length, 1, "completion does not create a continuation Run");
    assert.equal((await readFile(join(workspace, "controlled-tool-actions.jsonl"), "utf8")).trim().split("\n").length, 1);

    await cdp(socket, "Runtime.evaluate", {
      expression: "[...document.querySelectorAll('button.primary')].find(button => button.textContent.includes('New goal')).click()",
      returnByValue: true,
    });
    await waitForExpression(socket, "document.querySelector('.draft-timeline') !== null && document.querySelector('textarea[aria-label=\"Goal intent\"]') !== null", 10_000);
    await waitForExpression(socket, "document.querySelector('.composer-area .current-model-control')?.textContent.includes('Alternate test model')");
    emptyList = await api(restarted.origin, "/api/goals", { token: restarted.token });
    assert.equal(emptyList.body.goals.length, 1, "a draft does not persist a Goal");
    assert.deepEqual(await readStatus(statusPath), { modelCalls: 5, toolCalls: 1 });
    await setText(socket, "textarea[aria-label=\"Goal intent\"]", "Model selection flow: Collect approved notes and store one source record");
    await waitForExpression(socket, "document.querySelector('button[aria-label=\"Start Goal\"]')?.disabled === false", 10_000);
    await cdp(socket, "Runtime.evaluate", {
      expression: "document.querySelector('button[aria-label=\"Start Goal\"]').click()",
      returnByValue: true,
    });
    await waitForExpression(socket, "document.querySelector('.structured-form')?.innerText.includes('Which notes should I include?')", 15_000);
    await waitForStatus(statusPath, (status) => status.modelCalls === 6 && status.toolCalls === 1);
    const selectedModelGoal = await waitForSession(restarted.origin, restarted.token, (candidate) => candidate.intent.startsWith("Model selection flow:") && candidate.interaction?.kind === "question");
    assert.equal((await api(restarted.origin, `/api/goals/${selectedModelGoal.goalId}/models?runId=${selectedModelGoal.currentRunId}`, { token: restarted.token })).body.currentModelId, "model-b");

    await cdp(socket, "Page.reload");
    await openGoalBySearch(socket, "Collect approved notes and store one source record");
    await waitForExpression(socket, "document.querySelector('.timeline-run-summary.completed .timeline-run-status')?.textContent === 'Completed'", 10_000);
    assert.equal(await value(socket, "document.body.innerText.includes('PRIVATE_CONTROLLED_TOOL_OUTPUT')"), false);

    await cdp(socket, "Runtime.evaluate", {
      expression: "[...document.querySelectorAll('button.primary')].find(button => button.textContent.includes('New goal')).click()",
      returnByValue: true,
    });
    await waitForExpression(socket, "document.querySelector('textarea[aria-label=\"Goal intent\"]') !== null");
    await setText(socket, "textarea[aria-label=\"Goal intent\"]", "Cancellation flow: hold for user input");
    await waitForExpression(socket, "document.querySelector('button[aria-label=\"Start Goal\"]')?.disabled === false", 10_000);
    await cdp(socket, "Runtime.evaluate", {
      expression: "document.querySelector('button[aria-label=\"Start Goal\"]').click()",
      returnByValue: true,
    });
    await waitForExpression(socket, "document.querySelector('.structured-form')?.innerText.includes('Should this Run continue?')", 15_000);
    let cancellationSession = await waitForSession(restarted.origin, restarted.token, (candidate) => candidate.intent.includes("Cancellation flow") && candidate.interaction?.kind === "question");
    assert.equal(await value(socket, "document.querySelector('.ask-user-actions .interaction-skip')?.textContent.includes('Skip questionnaire')"), true);
    await cdp(socket, "Runtime.evaluate", {
      expression: "document.querySelector('.interaction-skip').click()",
      returnByValue: true,
    });
    await waitForExpression(socket, "document.querySelector('.skip-confirm') !== null");
    await cdp(socket, "Runtime.evaluate", {
      expression: "document.querySelector('.skip-confirm .approval-cancel').click()",
      returnByValue: true,
    });
    await waitForExpression(socket, "document.querySelector('.timeline-run-summary.completed .timeline-run-status')?.textContent === 'Completed'", 10_000);
    cancellationSession = await waitForSession(restarted.origin, restarted.token, (candidate) => candidate.intent.includes("Cancellation flow") && candidate.runStatus === "completed");
    assert.equal(cancellationSession.interaction, undefined);
    const cancellationTrajectory = await api(restarted.origin, `/api/goals/${cancellationSession.goalId}/trajectory?runId=${cancellationSession.currentRunId}`, { token: restarted.token });
    assert.equal(cancellationTrajectory.response.status, 200);
    assert.ok(cancellationTrajectory.body.entries.some((event) => event.eventType === "ask_user_skipped"));

    await cdp(socket, "Runtime.evaluate", {
      expression: "[...document.querySelectorAll('button.primary')].find(button => button.textContent.includes('New goal')).click()",
      returnByValue: true,
    });
    await waitForExpression(socket, "document.querySelector('textarea[aria-label=\"Goal intent\"]') !== null");
    await setText(socket, "textarea[aria-label=\"Goal intent\"]", "Streaming session flow: hold while the Worker stop control is checked");
    await waitForExpression(socket, "document.querySelector('button[aria-label=\"Start Goal\"]')?.disabled === false", 10_000);
    await cdp(socket, "Runtime.evaluate", {
      expression: "document.querySelector('button[aria-label=\"Start Goal\"]').click()",
      returnByValue: true,
    });
    await waitForExpression(socket, "[...document.querySelectorAll('.composer-area button')].some(button => button.textContent.includes('Stop Run'))", 10_000);
    const activeGoal = await waitForSession(restarted.origin, restarted.token, (candidate) => candidate.intent.includes("Streaming session flow") && candidate.runStatus === "running");
    assert.equal(await value(socket, "document.querySelector('textarea[aria-label=\"Goal intent\"]') === null"), true,
      "a running Worker has no ordinary message composer");
    assert.equal(await value(socket, "document.querySelector('.queued-input-status') === null"), true);
    await cdp(socket, "Runtime.evaluate", { expression: "[...document.querySelectorAll('.composer-area button')].find(button => button.textContent.includes('Stop Run')).click()", returnByValue: true });
    const stoppedGoal = await waitForSession(restarted.origin, restarted.token, (candidate) => candidate.goalId === activeGoal.goalId && candidate.runStatus === "cancelled");
    assert.equal(stoppedGoal.currentRunId, activeGoal.currentRunId, "stopping cancels the active Run in place");
  } catch (error) {
    failure = error;
  } finally {
    socket?.close();
    try {
      if (chrome !== undefined) await stopProcess(chrome, "SIGTERM", 5_000);
      if (service !== undefined) await stopService(service);
    } catch (cleanupError) {
      // 收尾失败不能掩盖主体断言的原始故障；无主体故障时仍然失败。
      if (failure === undefined) failure = cleanupError;
      else console.error(`Cleanup after the primary failure also failed: ${cleanupError}`);
    }
    await rm(temporaryRoot, { recursive: true, force: true });
  }
  if (failure !== undefined) throw failure;
});

function startService({ workspace, data, home, statusPath, runOffset, modelOffset, delayModel = false }) {
  const child = spawn(process.execPath, ["--import", "tsx/esm", serviceEntry], {
    cwd: repositoryRoot,
    env: {
      ...process.env,
      LAZYGOAL_E2E_WORKSPACE: workspace,
      LAZYGOAL_E2E_DATA: data,
      LAZYGOAL_E2E_HOME: home,
      LAZYGOAL_E2E_STATUS: statusPath,
      LAZYGOAL_E2E_RUN_COUNTER: String(runOffset),
      LAZYGOAL_E2E_MODEL_OFFSET: String(modelOffset),
      LAZYGOAL_E2E_DELAY_MODEL: delayModel ? "1" : "0",
      LAZYGOAL_E2E_TOOL_BOUNDARY: "1",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stdout = "";
  let stderr = "";
  let resolveReady;
  let rejectReady;
  const ready = new Promise((resolveReadyPromise, rejectReadyPromise) => {
    resolveReady = resolveReadyPromise;
    rejectReady = rejectReadyPromise;
  });
  child.stdout.setEncoding("utf8");
  child.stderr.setEncoding("utf8");
  child.stdout.on("data", (chunk) => {
    stdout += chunk;
    const match = stdout.match(/LG_TEST_READY:(\{[^\n]+\})/);
    if (match) {
      const result = JSON.parse(match[1]);
      resolveReady({ ...result, token: new URL(result.launchUrl).hash.slice(1) });
    }
  });
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  child.once("error", rejectReady);
  child.once("exit", (code, signal) => {
    if (code !== 0) rejectReady(new Error(`Test service exited (${code ?? signal}): ${stderr || stdout}`));
  });
  return { child, ready, get logs() { return `${stdout}${stderr}`; } };
}

async function stopService(service) {
  // 确定性模型在途时会按 fixture 的人为延迟结算，SIGTERM 必须给它留出收尾窗口。
  await stopProcess(service.child, "SIGTERM", 30_000, service.logs);
}

async function stopProcess(child, signal, timeoutMs, logs = "") {
  if (child.exitCode !== null) return;
  const closed = once(child, "close");
  child.kill(signal);
  try {
    await Promise.race([
      closed,
      delay(timeoutMs).then(() => { throw new Error(`Timed out stopping child process: ${logs}`); }),
    ]);
  } catch (error) {
    child.kill("SIGKILL");
    await closed;
    throw error;
  }
}

async function api(origin, path, { token, method = "GET", headers = {}, body } = {}) {
  const response = await fetch(`${origin}${path}`, {
    method,
    headers: {
      ...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
      ...headers,
    },
    ...(body === undefined ? {} : { body }),
  });
  let parsed;
  try {
    parsed = await response.json();
  } catch {
    parsed = undefined;
  }
  return { response, body: parsed };
}

async function waitForSession(origin, token, predicate) {
  return waitFor(async () => {
    const listing = await api(origin, "/api/goals", { token });
    assert.equal(listing.response.status, 200, JSON.stringify(listing.body));
    for (const item of listing.body.goals) {
      const detail = await api(origin, `/api/goals/${item.goalId}`, { token });
      assert.equal(detail.response.status, 200, JSON.stringify(detail.body));
      if (predicate(detail.body.goal)) return detail.body.goal;
    }
    return undefined;
  }, "saved Goal state");
}

async function waitForStatus(path, predicate) {
  return waitFor(() => readStatus(path).then((status) => predicate(status) ? status : undefined), "deterministic Runtime progress");
}

async function readStatus(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

async function waitFor(callback, description, timeoutMs = 15_000) {
  const startedAt = Date.now();
  let lastError;
  while (Date.now() - startedAt < timeoutMs) {
    try {
      const result = await callback();
      if (result !== undefined && result !== false) return result;
    } catch (error) {
      lastError = error;
    }
    await delay(50);
  }
  throw new Error(`Timed out waiting for ${description}${lastError === undefined ? "" : `: ${lastError}`}`);
}

async function waitForDevtools(profile, chrome) {
  const marker = join(profile, "DevToolsActivePort");
  return waitFor(async () => {
    if (chrome.exitCode !== null) throw new Error(`Chrome exited with status ${chrome.exitCode}`);
    try {
      const [port] = (await readFile(marker, "utf8")).trim().split("\n");
      return port ? { port } : undefined;
    } catch {
      return undefined;
    }
  }, "Chrome DevTools endpoint");
}

function findChrome() {
  const candidates = [
    process.env.CHROME_BIN,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
  ].filter(Boolean);
  const binary = candidates.find((candidate) => existsSync(candidate));
  assert.ok(binary, "Set CHROME_BIN or install Google Chrome/Chromium to run browser acceptance tests");
  return binary;
}

async function connectCdp(url) {
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  socket.requests = new Map();
  socket.pending = new Map();
  socket.nextId = 0;
  socket.addEventListener("message", async (event) => {
    const raw = typeof event.data === "string" ? event.data : await event.data.text();
    const message = JSON.parse(raw);
    if (message.method === "Network.requestWillBeSent") {
      const { requestId, request } = message.params;
      const pathname = new URL(request.url).pathname;
      if (pathname.startsWith("/api/")) {
        socket.requests.set(requestId, { path: pathname, method: request.method });
        if (socket.requests.size > 20) socket.requests.delete(socket.requests.keys().next().value);
      }
    }
    if (message.method === "Network.responseReceived") {
      const entry = socket.requests.get(message.params.requestId);
      if (entry) entry.status = message.params.response.status;
    }
    if (message.id === undefined) return;
    const pending = socket.pending.get(message.id);
    if (pending === undefined) return;
    socket.pending.delete(message.id);
    if (message.error) pending.reject(new Error(message.error.message));
    else pending.resolve(message.result);
  });
  await cdp(socket, "Network.enable");
  return socket;
}

async function cdp(socket, method, params = {}) {
  const expression = params.expression;
  if (method === "Runtime.evaluate" && typeof expression === "string" && expression.endsWith(".click()") && !expression.includes("?.click()")) {
    const operations = expression.split(";").map(operation => operation.trim()).filter(Boolean);
    if (operations.length > 1) {
      let result;
      for (const operation of operations) result = await cdp(socket, method, { ...params, expression: operation });
      return result;
    }
    const target = expression.slice(0, -".click()".length);
    const selector = /^document\.querySelector\((.+)\)$/.exec(target);
    const unique = selector ? `document.querySelectorAll(${selector[1]}).length === 1 && ` : "";
    await waitForExpression(socket, `(() => { try { const target = ${target}; return ${unique}target != null && target.isConnected && target.checkVisibility() && !target.disabled; } catch (error) { if (error instanceof TypeError) return false; throw error; } })()`);
  }
  const id = ++socket.nextId;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      socket.pending.delete(id);
      reject(new Error(`Chrome DevTools command timed out: ${method}`));
    }, 10_000);
    socket.pending.set(id, {
      resolve(result) { clearTimeout(timeout); resolve(result); },
      reject(error) { clearTimeout(timeout); reject(error); },
    });
    socket.send(JSON.stringify({ id, method, params }));
  });
}

async function navigate(socket, url) {
  await cdp(socket, "Page.navigate", { url });
  await waitForExpression(socket, "document.readyState === 'complete'", 10_000);
}

async function value(socket, expression) {
  const result = await cdp(socket, "Runtime.evaluate", { expression, returnByValue: true });
  if (result.exceptionDetails) throw new Error(`${result.exceptionDetails.text}: ${result.exceptionDetails.exception?.description ?? expression}`);
  return result.result.value;
}

async function setText(socket, selector, text) {
  const expression = `(() => { const field = document.querySelector(${JSON.stringify(selector)}); if (!field) return false; const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value').set; setter.call(field, ${JSON.stringify(text)}); field.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`;
  assert.equal(await value(socket, expression), true, `field exists: ${selector}`);
}

async function waitForExpression(socket, expression, timeoutMs = 5_000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    if (await value(socket, expression)) return;
    await delay(50);
  }
  throw new Error(`Timed out waiting for browser expression: ${expression}; diagnostics: ${await browserDiagnostics(socket)}`);
}

async function browserDiagnostics(socket) {
  const page = await value(socket, "({url: location.origin + location.pathname, state: document.querySelector('.task-state')?.textContent, connection: document.querySelector('.stream-state')?.textContent, buttons: [...document.querySelectorAll('.structured-form button, .command-candidate')].map(button => ({text: button.textContent.trim(), disabled: button.disabled}))})");
  let stop;
  try { const recorded = JSON.parse(await readFile(`${socket.statusPath}.run-stop`, "utf8")); stop = {status: recorded.status, code: recorded.stopReason?.code, kind: recorded.stopReason?.kind, message: recorded.stopReason?.message?.replaceAll("PRIVATE_CONTROLLED_TOOL_OUTPUT", "[redacted]")}; } catch {}
  let decisions;
  try { decisions = (await readFile(`${socket.statusPath}.decisions`, "utf8")).trim().split("\n").map(line => JSON.parse(line)); } catch {}
  return JSON.stringify({ ...page, stop, decisions, requests: [...socket.requests.values()] });
}
