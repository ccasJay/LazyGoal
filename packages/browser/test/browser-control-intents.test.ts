import assert from "node:assert/strict";
import { test } from "node:test";

import {
    createBrowserGoalRoutes,
    type BrowserGoalApiPort,
} from "../src/index";

function createApi(overrides: Partial<BrowserGoalApiPort> = {}): BrowserGoalApiPort {
    return {
        list: async () => ({ goals: [], unreadableCount: 0 }),
        read: async () => undefined,
        setArchived: async () => ({ ok: true }),
        models: async () => ({ ok: false, error: "model_catalog_unavailable" }),
        setModelPreference: async () => ({ ok: false, error: "model_catalog_unavailable" }),
        selectModel: async () => ({ ok: false, error: "model_selection_failed" }),
        ...overrides,
    };
}

function postControl(api: BrowserGoalApiPort, body: unknown): Promise<Response> {
    const routes = createBrowserGoalRoutes(api);
    return Promise.resolve(routes.request("/api/control", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
    }));
}

test("control intent returns a receipt with the client intent identity", async () => {
    const response = await postControl(createApi(), {
        kind: "goal_archive",
        intentId: "intent-archive-1",
        goalId: "goal-1",
        archived: true,
    });

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
        intentId: "intent-archive-1",
        status: "accepted",
        result: { kind: "goal_archive", result: { ok: true, archived: true } },
    });
});

test("control intent reports an unavailable command as a rejected receipt", async () => {
    const response = await postControl(createApi(), {
        kind: "permission_profile",
        intentId: "intent-permission-1",
        profile: { sandbox: "workspace-write", approvals: "on-request", reviewer: "auto_review", writableRoots: [] },
        expectedRevision: 1,
    });

    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
        intentId: "intent-permission-1",
        status: "rejected",
        error: "permissions_unavailable",
    });
});

test("session input intent must reuse its input identity", async () => {
    const response = await postControl(createApi(), {
        kind: "session_input",
        intentId: "intent-input-1",
        goalId: "goal-1",
        input: { kind: "message", inputId: "input-1", content: "continue", runId: "run-1" },
    });

    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), {
        intentId: "intent-input-1",
        status: "rejected",
        error: "intent_id_mismatch",
    });
});

test("invalid control intent is rejected before dispatch", async () => {
    const response = await postControl(createApi(), {
        kind: "not_a_control_intent",
        intentId: "intent-invalid-1",
    });

    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), {
        intentId: "intent-invalid-1",
        status: "rejected",
        error: "invalid_control_command",
    });
});

test("session_input rejections map wire error codes to their HTTP status codes", async () => {
    const cases = [
        ["CONTEXT_COMPACTION_UNAVAILABLE", 409],
        ["RUN_NOT_RUNNING", 409],
        ["STEER_CONFLICT", 409],
        ["BUSY", 409],
        ["INVALID_INPUT", 400],
        ["GOAL_NOT_FOUND", 404],
        ["TEXT_TOO_LARGE", 413],
        ["session_unavailable", 503],
    ] as const;

    for (const [errorCode, expectedStatus] of cases) {
        const api = createApi({
            session: {
                create: async () => ({ ok: false, error: "create_failed" }),
                submit: async () => ({ ok: false, error: errorCode }),
                readInput: async () => ({ ok: true, found: false }),
                readState: async () => undefined,
                openEvents: async () => ({ ok: false, error: "goal_not_found" }),
                listMessages: async () => ({ ok: false, error: "goal_not_found" }),
                readMessage: async () => ({ ok: false, error: "goal_not_found" }),
            },
        });
        const response = await postControl(api, {
            kind: "session_input",
            intentId: `intent-${errorCode}`,
            goalId: "goal-1",
            input: { kind: "compact", inputId: `intent-${errorCode}`, runId: "run-1" },
        });
        assert.equal(response.status, expectedStatus, `expected HTTP ${expectedStatus} for ${errorCode}`);
        assert.deepEqual(await response.json(), {
            intentId: `intent-${errorCode}`,
            status: "rejected",
            error: errorCode,
        });
    }
});
