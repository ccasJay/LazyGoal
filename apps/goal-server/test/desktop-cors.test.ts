import test from "node:test";
import assert from "node:assert/strict";

import { createHttpService } from "../../../packages/http/src/index";
import { createGoal, DEFAULT_GOAL_MODEL_SELECTION } from "../../../packages/runtime/src/domain";
import type {
    MetricsStore,
    ModelCallMetricsCoverageStore,
} from "../../../packages/runtime/src/model-call-metrics";
import { createSessionMetricsRoutes, SessionMetricsService } from "../../../packages/session-metrics/src/index";
import {
    createDesktopCorsMiddleware,
    readAllowedOrigins,
} from "../src/desktop-cors";

const ALLOWED_ORIGIN = "tauri://localhost";
const ATTACKER_ORIGIN = "https://attacker.example";
const GOAL_ID = "goal-cors";

function createMetricsService(): SessionMetricsService {
    const goal = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        id: GOAL_ID,
        intent: "CORS route test",
        promptBundleVersion: 1,
        memoryProtocol: { kind: "structured", version: 1 },
        modelContextProtocol: { kind: "trajectory-layered", version: 1 },
        contextRetrievalProtocol: { kind: "bm25-lite", version: 1 },
        profile: {
            id: "cors-profile",
            systemPrompt: "CORS route test.",
            instructions: [],
            toolIds: [],
        },
        runId: "run-cors",
    });
    const goals = {
        async restore(goalId: string) {
            return goalId === GOAL_ID ? goal : undefined;
        },
    };
    const metrics: MetricsStore = {
        async append() {},
        async read() { return []; },
    };
    const coverage: ModelCallMetricsCoverageStore = {
        async initializeGoal() {},
        async recordGap() {},
        async readCoverage() {
            return { goalId: GOAL_ID, historyCovered: true, gaps: [] };
        },
    };
    return new SessionMetricsService(goals, metrics, coverage);
}

async function startServer(allowedOrigins: ReadonlySet<string>) {
    const http = createHttpService({
        middleware: createDesktopCorsMiddleware(allowedOrigins),
    });
    http.mount("/api", createSessionMetricsRoutes(createMetricsService(), {
        allowOrigin: (origin) => allowedOrigins.has(origin),
    }));
    const address = await http.start(0);
    return { http, origin: address.origin };
}

test("allowed origins are parsed and trimmed from the environment", () => {
    assert.deepEqual(
        [...readAllowedOrigins({ LAZYGOAL_ALLOWED_ORIGINS: ` ${ALLOWED_ORIGIN} , http://127.0.0.1:1430 ` })],
        [ALLOWED_ORIGIN, "http://127.0.0.1:1430"],
    );
    assert.equal(readAllowedOrigins({}).size, 0);
});

test("an allowed origin receives CORS headers while requests without Origin stay unchanged", async () => {
    const { http, origin } = await startServer(new Set([ALLOWED_ORIGIN]));
    try {
        const allowed = await fetch(`${origin}/api/goals/${GOAL_ID}/metrics`, {
            headers: { origin: ALLOWED_ORIGIN },
        });
        assert.equal(allowed.status, 200);
        assert.equal(allowed.headers.get("access-control-allow-origin"), ALLOWED_ORIGIN);
        assert.equal(allowed.headers.get("vary"), "Origin");

        const direct = await fetch(`${origin}/api/goals/${GOAL_ID}/metrics`);
        assert.equal(direct.status, 200);
        assert.equal(direct.headers.get("access-control-allow-origin"), null);
    } finally {
        await http.close();
    }
});

test("a disallowed origin is rejected before reaching the route", async () => {
    const { http, origin } = await startServer(new Set([ALLOWED_ORIGIN]));
    try {
        const denied = await fetch(`${origin}/api/goals/${GOAL_ID}/metrics`, {
            headers: { origin: ATTACKER_ORIGIN },
        });
        assert.equal(denied.status, 403);
        assert.deepEqual(await denied.json(), { error: "origin_not_allowed" });
        assert.equal(denied.headers.get("access-control-allow-origin"), null);

        const deniedPreflight = await fetch(`${origin}/api/goals/${GOAL_ID}/metrics`, {
            method: "OPTIONS",
            headers: {
                origin: ATTACKER_ORIGIN,
                "access-control-request-method": "GET",
            },
        });
        assert.equal(deniedPreflight.status, 403);
    } finally {
        await http.close();
    }
});

test("an allowed preflight returns the negotiated CORS headers", async () => {
    const { http, origin } = await startServer(new Set([ALLOWED_ORIGIN]));
    try {
        const preflight = await fetch(`${origin}/api/goals/${GOAL_ID}/metrics`, {
            method: "OPTIONS",
            headers: {
                origin: ALLOWED_ORIGIN,
                "access-control-request-method": "GET",
                "access-control-request-headers": "authorization",
            },
        });
        assert.equal(preflight.status, 204);
        assert.equal(preflight.headers.get("access-control-allow-origin"), ALLOWED_ORIGIN);
        assert.match(preflight.headers.get("access-control-allow-headers") ?? "", /authorization/);
        assert.match(preflight.headers.get("access-control-allow-methods") ?? "", /GET/);
        assert.match(preflight.headers.get("access-control-allow-methods") ?? "", /PUT/);
        assert.equal(preflight.headers.get("vary"), "Origin");
    } finally {
        await http.close();
    }
});

test("a streaming response carries the allowed origin", async () => {
    const { http, origin } = await startServer(new Set([ALLOWED_ORIGIN]));
    try {
        const response = await fetch(`${origin}/api/goals/${GOAL_ID}/metrics/stream`, {
            headers: { origin: ALLOWED_ORIGIN, accept: "text/event-stream" },
        });
        assert.equal(response.status, 200);
        assert.match(response.headers.get("content-type") ?? "", /text\/event-stream/);
        assert.equal(response.headers.get("access-control-allow-origin"), ALLOWED_ORIGIN);
        await response.body?.cancel();
    } finally {
        await http.close();
    }
});
