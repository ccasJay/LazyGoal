"""Exercise the actual relay and optional read-only smoke guard without network access."""

import asyncio
import json
import unittest
from unittest.mock import patch

import httpx

from isolated import BASE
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
