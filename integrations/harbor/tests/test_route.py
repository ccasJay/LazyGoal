"""Exercise the actual relay and optional read-only smoke guard without network access."""

import asyncio
import json
import unittest
from unittest.mock import patch

import httpx

from isolated import BASE, LazyGoalEnvironmentError
from model_proxy import Gateway, ModelRouteError, Upstream, relay
from read_only_probe import ReadOnlyProbe

MODEL = "hy4-flash"
TOKEN = "credential-canary"
FAKE_UPSTREAM = Upstream(MODEL, TOKEN, effort="high")
PATH = BASE / "relay.mjs"


def chunk(tool, path, *, role="assistant", tool_id="fixture"):
    call = {"type": "function", "index": 0,
            "function": {"name": tool, "arguments": json.dumps({"path": path})}}
    if tool_id is not None:
        call["id"] = tool_id
    return {"id": "fixture-response", "model": MODEL, "choices": [
        {"index": 0, "delta": {"role": role, "tool_calls": [call]}, "finish_reason": "tool_calls"}]}


def mock_stream(event):
    return httpx.Response(200, headers={"Content-Type": "text/event-stream"},
                          text="data: " + json.dumps(event) + "\n\ndata: [DONE]\n\n")


def request():
    return {"model": MODEL, "stream": True,
            "messages": [{"role": "system", "content": "request-content-canary"}]}


class RouteEvidence(unittest.IsolatedAsyncioTestCase):
    async def round_trip(self, event):
        transport = httpx.MockTransport(lambda _: mock_stream(event))
        client = httpx.AsyncClient
        guard = ReadOnlyProbe()
        gateway = Gateway(MODEL, 2, FAKE_UPSTREAM, guard=guard)
        async with relay(["node", str(PATH)], gateway, 2000) as port:
            with patch("model_proxy.httpx.AsyncClient", side_effect=lambda **kw: client(transport=transport, **kw)):
                async with client(trust_env=False, timeout=2) as local:
                    response = await local.post(f"http://127.0.0.1:{port}/v1/chat/completions", json=request())
        return response, gateway.evidence()

    def test_proxy_allows_only_the_configured_exact_effort(self):
        gateway = Gateway(MODEL, 5, Upstream(MODEL, TOKEN, effort="max", efforts=("high", "max")))
        self.assertEqual(
            gateway.validate(json.dumps(dict(request(), reasoning_effort="max")).encode())["reasoning_effort"], "max")
        for effort in ("high", "low", "medium", "xhigh"):
            with self.subTest(effort=effort), self.assertRaisesRegex(LazyGoalEnvironmentError, "Unauthorized reasoning effort"):
                gateway.validate(json.dumps(dict(request(), reasoning_effort=effort)).encode())

    def test_proxy_rejects_effort_above_the_experiment_limit(self):
        gateway = Gateway(MODEL, 1, FAKE_UPSTREAM)
        with self.assertRaisesRegex(LazyGoalEnvironmentError, "Unauthorized reasoning effort"):
            gateway.validate(json.dumps(dict(request(), reasoning_effort="max")).encode())

    async def test_proxy_preserves_requested_effort_across_length_responses(self):
        sent = []
        call_id = "04a09baa-0d55-4cdb-9ffc-638faf62a15c"
        reasons = iter(["length", "length", "stop", "stop"])

        def respond(req):
            self.assertNotIn("x-client-request-id", req.headers)
            sent.append(json.loads(req.content)["reasoning_effort"])
            return mock_stream({"model": MODEL, "choices": [{
                "index": 0, "finish_reason": next(reasons),
                "delta": {"reasoning_content": "private", "content": "ok",
                          "tool_calls": [{"function": {"arguments": "{}"}}]},
            }], "usage": {"completion_tokens_details": {"reasoning_tokens": 3}}})

        client = httpx.AsyncClient
        gateway = Gateway(MODEL, 4, Upstream(MODEL, TOKEN, effort="max", efforts=("max",)))
        transport = httpx.MockTransport(respond)
        async with relay(["node", str(PATH)], gateway, 5000) as port:
            with patch("model_proxy.httpx.AsyncClient", side_effect=lambda **kw: client(transport=transport, **kw)):
                async with client(trust_env=False, timeout=2) as local:
                    for _ in range(4):
                        body = dict(request(), reasoning_effort="max")
                        response = await local.post(f"http://127.0.0.1:{port}/v1/chat/completions", json=body,
                                                    headers={"X-Client-Request-Id": call_id + ".2"})
                        self.assertEqual(response.status_code, 200)
        row = gateway.evidence()[0]
        self.assertEqual((row["reasoningChars"], row["textChars"], row["argumentChars"], row["reasoningTokens"]),
                         (7, 2, 2, 3))
        self.assertEqual((row["callId"], row["repairAttempt"]), (call_id, 2))
        self.assertLessEqual(0, row["firstOutputMs"])
        self.assertLessEqual(row["firstOutputMs"], row["firstTextMs"])
        self.assertLessEqual(row["firstOutputMs"], row["firstArgumentsMs"])
        self.assertTrue(row["reasoningFieldSeen"])
        self.assertNotIn("private", json.dumps(row))
        self.assertEqual(sent, ["max", "max", "max", "max"])
        self.assertEqual([row["requestedEffort"] for row in gateway.evidence()], sent)

    async def test_transient_status_preserves_remaining_budget_and_retry_delay(self):
        replies = iter([httpx.Response(429, headers={"Retry-After": "3"}), httpx.Response(503),
                        mock_stream(chunk("read_file", "probe.txt"))])
        transport = httpx.MockTransport(lambda _: next(replies))
        client = httpx.AsyncClient
        gateway = Gateway(MODEL, 3, FAKE_UPSTREAM)
        async with relay(["node", str(PATH)], gateway, 5000) as port:
            with patch("model_proxy.httpx.AsyncClient", side_effect=lambda **kw: client(transport=transport, **kw)):
                async with client(trust_env=False, timeout=2) as local:
                    url = f"http://127.0.0.1:{port}/v1/chat/completions"
                    first = await local.post(url, json=request())
                    self.assertEqual(first.status_code, 429)
                    self.assertEqual(first.headers["retry-after"], "3")
                    self.assertEqual((await local.post(url, json=request())).status_code, 503)
                    self.assertEqual((await local.post(url, json=request())).status_code, 200)
        self.assertEqual(gateway.requests, 3)
        self.assertEqual([row["httpStatus"] for row in gateway.evidence()], [429, 503, 200])

    async def test_rejected_compaction_records_the_rule_without_request_text(self):
        request = {"model": MODEL, "messages": [{"role": "user", "content": "private-input"}]}
        for extra, rule in [({}, "summary_shape"), ({"reasoning_effort": "low"}, "effort")]:
            gateway = Gateway(MODEL, 2, FAKE_UPSTREAM)
            with self.assertRaisesRegex(ModelRouteError, "REQUEST_REJECTED"):
                await gateway.respond(json.dumps({**request, **extra}).encode(), None)
            row, = gateway.evidence()
            self.assertEqual(row["rejectionRule"], rule)
            self.assertNotIn("private-input", json.dumps(row))

    async def test_compaction_uses_a_bounded_json_response_without_tools(self):
        payload = {"model": MODEL, "choices": [{"message": {"role": "assistant", "content": "summary"},
                                              "finish_reason": "stop"}]}
        body = {"model": MODEL, "reasoning_effort": "max", "messages": [{"role": "system", "content": "compact"},
                                             {"role": "user", "content": "summarize"}]}
        def summary(req):
            self.assertEqual(json.loads(req.content)["reasoning_effort"], "max")
            return httpx.Response(200, json=payload)

        transport = httpx.MockTransport(summary)
        client = httpx.AsyncClient
        gateway = Gateway(MODEL, 2, Upstream(MODEL, TOKEN, effort="max"))
        async with relay(["node", str(PATH)], gateway, 2000) as port:
            with patch("model_proxy.httpx.AsyncClient", side_effect=lambda **kw: client(transport=transport, **kw)):
                async with client(trust_env=False, timeout=2) as local:
                    response = await local.post(f"http://127.0.0.1:{port}/v1/chat/completions", json=body)
        self.assertEqual(response.json(), payload)
        self.assertEqual(response.headers["Content-Type"], "application/json")
        row, = gateway.evidence()
        self.assertEqual(row["terminals"], ["stop"])
        self.assertFalse(row["stream"])
        self.assertFalse(row["reasoningFieldSeen"])
        self.assertEqual(row["requestedEffort"], "max")
        self.assertIsNone(row["firstArgumentsMs"])
        self.assertEqual(gateway.requests, 1)

    async def test_same_relative_file_passes_and_writer_reports_finished(self):
        response, rows = await self.round_trip(chunk("read_file", "./probe.txt"))
        self.assertEqual(response.status_code, 200)
        self.assertIn("[DONE]", response.text)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["gate"], "allowed")
        self.assertEqual(rows[0]["delivery"], "written")
        self.assertEqual(rows[0]["terminals"], ["tool_calls"])
        self.assertTrue(rows[0]["upstreamComplete"])
        self.assertGreater(rows[0]["pipeFrames"], 1)

    async def test_rejection_is_distinct_and_never_delivers_tool_or_arguments(self):
        for tool, path, code in (("write_file", "request-content-canary", "READ_ONLY_TOOL_DENIED"),
                                 ("read_file", "../probe.txt", "READ_ONLY_PATH_DENIED")):
            response, rows = await self.round_trip(chunk(tool, path))
            self.assertEqual(response.status_code, 422)
            self.assertEqual(response.content, b"")
            row = rows[0]
            self.assertTrue(row["upstreamComplete"])
            self.assertEqual(row["gate"], code)
            self.assertEqual(row["delivery"], "written")
            self.assertEqual(row["pipeFrames"], 1)
            self.assertNotRegex(json.dumps(rows), "canary|probe.txt|write_file")

    async def test_pipe_failure_retains_upstream_evidence_and_masks_error_message(self):
        transport = httpx.MockTransport(lambda _: mock_stream(chunk("read_file", "probe.txt")))
        client = httpx.AsyncClient
        gateway = Gateway(MODEL, 2, FAKE_UPSTREAM, guard=ReadOnlyProbe())
        create_subprocess = asyncio.create_subprocess_exec

        async def broken_process(*args, **kw):
            process = await create_subprocess(*args, **kw)

            def break_write(_):
                raise BrokenPipeError("private-message-canary")

            process.stdin.write = break_write
            return process
        with patch("model_proxy.httpx.AsyncClient", side_effect=lambda **kw: client(transport=transport, **kw)), \
                patch("model_proxy.asyncio.create_subprocess_exec", side_effect=broken_process):
            with self.assertRaisesRegex(ModelRouteError, "^RELAY_PIPE_WRITE_FAILED$"):
                async with relay(["node", str(PATH)], gateway, 2000) as port:
                    async with client(trust_env=False, timeout=2) as local:
                        with self.assertRaises(httpx.RemoteProtocolError):
                            await local.post(f"http://127.0.0.1:{port}/v1/chat/completions", json=request())
        row, = gateway.evidence()
        self.assertTrue(row["upstreamComplete"])
        self.assertEqual(row["gate"], "allowed")
        self.assertEqual(row["delivery"], "RELAY_PIPE_WRITE_FAILED")
        self.assertEqual(row["pipeFrames"], 0)
        self.assertNotIn("canary", json.dumps(row))
