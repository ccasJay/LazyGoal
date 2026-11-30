import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";

import { Hono } from "hono";
import { createHttpService, HttpServiceLifecycleError } from "../src/index";

test("HttpService mounts independent Hono routes on IPv4 loopback and closes the listener", async () => {
    const service = createHttpService();
    const healthRoutes = new Hono().get("/ping", (context) => context.json({ ok: true }));
    service.mount("/health", healthRoutes);

    const address = await service.start(0);
    assert.equal(address.host, "127.0.0.1");
    assert.match(address.origin, /^http:\/\/127\.0\.0\.1:\d+$/);
    const response = await fetch(`${address.origin}/health/ping`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true });
    assert.equal((await fetch(`${address.origin}/goals/example/metrics`)).status, 404);

    await service.close();
    await assert.rejects(fetch(`${address.origin}/health/ping`));
});

test("HttpService middleware runs before mounted routes", async () => {
    const service = createHttpService({
        middleware: async (context, next) => {
            if (context.req.header("authorization") !== "Bearer test") {
                return context.json({ error: "unauthorized" }, 401);
            }
            await next();
        },
    });
    const routes = new Hono();
    routes.get("/private", (context) => context.json({ ok: true }));
    service.mount("/", routes);
    const address = await service.start(0);

    try {
        const denied = await fetch(`${address.origin}/private`);
        assert.equal(denied.status, 401);
        const allowed = await fetch(`${address.origin}/private`, {
            headers: { authorization: "Bearer test" },
        });
        assert.equal(allowed.status, 200);
        assert.deepEqual(await allowed.json(), { ok: true });
    } finally {
        await service.close();
    }
});

test("HttpService middleware arrays run in order around the route", async () => {
    const events: string[] = [];
    const service = createHttpService({
        middleware: [
            async (_context, next) => {
                events.push("outer");
                await next();
            },
            async (_context, next) => {
                events.push("inner");
                await next();
            },
        ],
    });
    const routes = new Hono().get("/order", (context) => {
        events.push("route");
        return context.json({ ok: true });
    });
    service.mount("/", routes);
    const address = await service.start(0);

    try {
        const response = await fetch(`${address.origin}/order`);
        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), { ok: true });
        assert.deepEqual(events, ["outer", "inner", "route"]);
    } finally {
        await service.close();
    }
});

test("HttpService enforces mount and start lifecycle", async () => {
    const service = createHttpService();
    assert.throws(() => service.mount("relative", new Hono()), HttpServiceLifecycleError);
    const address = await service.start(0);
    assert.throws(() => service.mount("/late", new Hono()), HttpServiceLifecycleError);
    await assert.rejects(service.start(0), HttpServiceLifecycleError);
    await service.close();
    await assert.rejects(service.start(0), HttpServiceLifecycleError);
    assert.match(address.origin, /^http:/);
});

test("HttpService reports a port bind failure to its startup caller", async () => {
    const occupied = createServer();
    await new Promise<void>((resolve) => occupied.listen(0, "127.0.0.1", resolve));
    const address = occupied.address();
    assert.ok(address && typeof address !== "string");

    try {
        await assert.rejects(createHttpService().start(address.port), /EADDRINUSE/);
    } finally {
        await new Promise<void>((resolve, reject) => {
            occupied.close((error) => error === undefined ? resolve() : reject(error));
        });
    }
});
