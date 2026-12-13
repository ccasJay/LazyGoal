"use strict";

const { existsSync, readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");

const STEER_MODEL = "harness-steer-model";
const RECONNECT_MODEL = "harness-reconnect-model";
const MODEL_ENDPOINT = "http://127.0.0.1:9/v1/chat/completions";
const POLL_MS = 25;
const KEEP_ALIVE_MS = 5_000;
const DONE = "data: [DONE]\n\n";

function readEvidence(path) {
  try { return readFileSync(path, "utf8"); }
  catch (error) {
    if (error.code === "ENOENT") return undefined;
    throw error;
  }
}

function writeOnce(path, value) {
  try { writeFileSync(path, value, { flag: "wx", mode: 0o600 }); }
  catch (error) {
    if (error.code === "EEXIST") return false;
    throw error;
  }
  return true;
}

/** Test-only receipts are shared by the Sidecar and Worker; a duplicate cannot claim a step twice. */
function modelScenario(directory, steps) {
  const evidence = (id, kind) => join(directory, `${id}.${kind}`);
  const failurePath = join(directory, "failure");
  const fail = (id, reason) => {
    const diagnostic = `Offline model fixture: ${id}: ${reason}`;
    writeOnce(failurePath, diagnostic);
    return new Response(diagnostic, { status: 500 });
  };
  const assertHealthy = () => {
    const failure = readEvidence(failurePath);
    if (failure !== undefined) throw new Error(failure);
  };
  return {
    respond(request) {
      if (existsSync(failurePath)) return new Response("Offline model fixture has already failed.", { status: 500 });
      const step = steps.find(({ id }) => readEvidence(evidence(id, "outcome")) !== "sent");
      if (!step) return fail("script", "unexpected-call-after-end");
      if (!step.accepts(request.body)) return fail(step.id, "unexpected-request");
      if (!writeOnce(evidence(step.id, "request"), "accepted")) return fail(step.id, "duplicate-in-flight-call");
      const settle = (outcome) => {
        if (!writeOnce(evidence(step.id, "outcome"), outcome)) return;
        if (outcome !== "sent") fail(step.id, outcome);
      };
      if (request.signal?.aborted) {
        settle("aborted");
        return new Response("Offline model fixture request was aborted.", { status: 500 });
      }
      return step.reply(request.signal, settle);
    },
    rejectTransport() { return fail("request", "unexpected-model-endpoint"); },
    accepted(id) { return existsSync(evidence(id, "request")); },
    outcome(id) { return readEvidence(evidence(id, "outcome")); },
    assertHealthy,
    assertComplete() {
      assertHealthy();
      for (const { id } of steps) {
        if (!existsSync(evidence(id, "request")) || readEvidence(evidence(id, "outcome")) !== "sent") {
          throw new Error(`Offline model fixture: ${id}: missing-request-or-completion`);
        }
      }
    },
  };
}

function textChunk(model, delta, finishReason = null) {
  return `data: ${JSON.stringify({
    id: model, object: "chat.completion.chunk", created: 0, model,
    choices: [{ index: 0, delta, finish_reason: finishReason }],
  })}\n\n`;
}

function finalFrames(model, text) {
  return textChunk(model, { content: text }) + textChunk(model, {}, "stop") + DONE;
}

function streamResponse(body) {
  return new Response(body, { headers: { "content-type": "text/event-stream" } });
}

function holdText(model, frames, signal, settle, waitMs) {
  const encoder = new TextEncoder();
  let poll;
  let keepAlive;
  let deadline;
  let onAbort;
  let settled = false;
  const finish = (outcome) => {
    if (settled) return false;
    settled = true;
    clearInterval(poll);
    clearInterval(keepAlive);
    clearTimeout(deadline);
    signal?.removeEventListener("abort", onAbort);
    settle(outcome);
    return true;
  };
  return streamResponse(new ReadableStream({
    start(controller) {
      onAbort = () => {
        if (finish("aborted")) controller.error(new Error("Offline model fixture stream aborted."));
      };
      if (signal?.aborted) { onAbort(); return; }
      signal?.addEventListener("abort", onAbort, { once: true });
      let index = 0;
      poll = setInterval(() => {
        const frame = frames[index];
        if (!existsSync(frame.release)) return;
        index += 1;
        const terminal = index === frames.length;
        controller.enqueue(encoder.encode(terminal
          ? finalFrames(model, frame.text) : textChunk(model, { content: frame.text })));
        if (!terminal) return;
        finish("sent");
        controller.close();
      }, POLL_MS);
      keepAlive = setInterval(() => controller.enqueue(encoder.encode(": waiting for release\n\n")), KEEP_ALIVE_MS);
      deadline = setTimeout(() => {
        if (finish("deadline")) controller.error(new Error("Offline model fixture stream was not released."));
      }, waitMs);
    },
    cancel() { finish("aborted"); },
  }));
}

function currentUser(body, model, expected, latestSteer) {
  if (body?.model !== model || body.stream !== true || !Array.isArray(body.tools) || body.tools.length === 0 || !Array.isArray(body.messages)) return false;
  const last = body.messages.at(-1);
  if (last?.role !== "user" || typeof last.content !== "string") return false;
  // Dynamic-section messages use the user role but are not submitted conversation turns.
  const latest = body.messages.slice(0, -1).findLast(message => message?.role === "user"
    && typeof message.content === "string" && !/^\[Dynamic section(?: update)?: [^\]\n]+\]\n/.test(message.content));
  if (latest?.content !== expected) return false;
  let context;
  try { context = JSON.parse(last.content); }
  catch { return false; }
  return context?.phase === "executing" && context.execution !== null && typeof context.execution === "object" && (
    latestSteer === undefined ? context.latestSteer === undefined : context.latestSteer?.content === latestSteer
  );
}

function titleStep(model, goal) {
  return {
    id: "title",
    accepts: body => body?.model === model && (body.stream === undefined || body.stream === false)
      && (body.tools === undefined || Array.isArray(body.tools) && body.tools.length === 0) && Array.isArray(body.messages)
      && body.messages.at(-1)?.role === "user" && body.messages.at(-1).content === goal.intent,
    reply(_signal, settle) {
      const response = Response.json({
        id: model + "-title", object: "chat.completion", created: 0, model,
        choices: [{ index: 0, message: { role: "assistant", content: goal.title }, finish_reason: "stop" }],
      });
      settle("sent");
      return response;
    },
  };
}

function scopedScenario(model, goal, steps) {
  const scenario = modelScenario(goal.evidenceDirectory, [titleStep(model, goal), ...steps]);
  return {
    ...scenario,
    owns(body) {
      return body?.model === model || (Array.isArray(body?.messages) && body.messages.some(
        message => message?.role === "user" && message.content === goal.intent,
      ));
    },
    respond(url, init, body) {
      if (url !== MODEL_ENDPOINT || init?.method !== "POST") return scenario.rejectTransport();
      return scenario.respond({ body, signal: init.signal });
    },
  };
}

function createSteerModelScenario(goal, { waitMs = 90_000 } = {}) {
  return scopedScenario(STEER_MODEL, goal, [
    {
      id: "initial",
      accepts: body => currentUser(body, STEER_MODEL, goal.intent),
      reply(signal, settle) {
        return holdText(STEER_MODEL, [
          { release: goal.startMarker, text: goal.partial },
          { release: goal.releaseMarker, text: goal.rest },
        ], signal, settle, waitMs);
      },
    },
    {
      id: "continuation",
      accepts: body => currentUser(body, STEER_MODEL, goal.steerText, goal.steerText),
      reply(_signal, settle) {
        const response = streamResponse(finalFrames(STEER_MODEL, goal.steerResponse));
        settle("sent");
        return response;
      },
    },
  ]);
}

function createReconnectModelScenario(goal, { waitMs = 90_000 } = {}) {
  return scopedScenario(RECONNECT_MODEL, goal, [{
    id: "stream",
    accepts: body => currentUser(body, RECONNECT_MODEL, goal.intent),
    reply(signal, settle) { return holdText(RECONNECT_MODEL, goal.frames, signal, settle, waitMs); },
  }]);
}

module.exports = {
  MODEL_ENDPOINT, STEER_ENDPOINT: MODEL_ENDPOINT, STEER_MODEL, RECONNECT_MODEL,
  createSteerModelScenario, createReconnectModelScenario,
};
