var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// BrowserGoalEvent-validator.cjs
var require_BrowserGoalEvent_validator = __commonJS({
  "BrowserGoalEvent-validator.cjs"(exports, module) {
    module.exports = validate10;
    module.exports.default = validate10;
    var schema12 = { "anyOf": [{ "type": "object", "properties": { "type": { "type": "string", "const": "state_sync" }, "goalId": { "type": "string", "pattern": "\\S" }, "state": { "$ref": "#/definitions/BrowserSessionState" }, "snapshot": { "$ref": "#/definitions/BrowserControlSnapshot", "description": "\u540C\u4E00\u63D0\u4EA4\u8FB9\u754C\u7684\u5B8C\u6574\u63A7\u5236\u5FEB\u7167\uFF1B\u65E0\u6CD5\u4E0E Runtime \u72B6\u6001\u5BF9\u9F50\u65F6\u7701\u7565\u3002" } }, "required": ["type", "goalId", "state"], "additionalProperties": false }, { "type": "object", "properties": { "type": { "type": "string", "const": "input_result" }, "goalId": { "type": "string", "pattern": "\\S" }, "outcome": { "$ref": "#/definitions/BrowserSessionInputOutcome" } }, "required": ["type", "goalId", "outcome"], "additionalProperties": false }, { "type": "object", "properties": { "type": { "type": "string", "const": "activity" }, "goalId": { "type": "string", "pattern": "\\S" }, "runId": { "type": "string", "pattern": "\\S" }, "activity": { "$ref": "#/definitions/BrowserGoalActivityEvent" } }, "required": ["type", "goalId", "runId", "activity"], "additionalProperties": false }, { "type": "object", "properties": { "type": { "type": "string", "const": "message_committed" }, "goalId": { "type": "string", "pattern": "\\S" }, "runId": { "type": "string", "pattern": "\\S" }, "message": { "$ref": "#/definitions/BrowserCommittedMessageEvent" } }, "required": ["type", "goalId", "runId", "message"], "additionalProperties": false }, { "type": "object", "properties": { "type": { "type": "string", "const": "state_committed" }, "goalId": { "type": "string", "pattern": "\\S" }, "runId": { "type": "string", "pattern": "\\S" }, "commitRevision": { "type": "integer", "maximum": 9007199254740991, "minimum": 0 }, "changed": { "type": "array", "items": { "$ref": "#/definitions/BrowserControlScope" }, "minItems": 1 } }, "required": ["type", "goalId", "commitRevision", "changed"], "additionalProperties": false }, { "type": "object", "properties": { "type": { "type": "string", "const": "run_status_changed" }, "goalId": { "type": "string", "pattern": "\\S" }, "runId": { "type": "string", "pattern": "\\S" }, "status": { "$ref": "#/definitions/BrowserRunStatus" }, "commitRevision": { "type": "integer", "maximum": 9007199254740991, "minimum": 0 } }, "required": ["type", "goalId", "runId", "status"], "additionalProperties": false }, { "type": "object", "properties": { "type": { "type": "string", "const": "run_result" }, "goalId": { "type": "string", "pattern": "\\S" }, "runId": { "type": "string", "pattern": "\\S" }, "result": { "type": "string", "enum": ["completed", "failed", "cancelled"] }, "commitRevision": { "type": "integer", "maximum": 9007199254740991, "minimum": 0 } }, "required": ["type", "goalId", "runId", "result"], "additionalProperties": false }, { "type": "object", "properties": { "type": { "type": "string", "const": "interaction_opened" }, "goalId": { "type": "string", "pattern": "\\S" }, "runId": { "type": "string", "pattern": "\\S" }, "interactionId": { "type": "string", "pattern": "\\S" }, "kind": { "$ref": "#/definitions/BrowserInteractionKind" } }, "required": ["type", "goalId", "runId", "interactionId", "kind"], "additionalProperties": false }, { "type": "object", "properties": { "type": { "type": "string", "const": "interaction_settled" }, "goalId": { "type": "string", "pattern": "\\S" }, "runId": { "type": "string", "pattern": "\\S" }, "interactionId": { "type": "string", "pattern": "\\S" }, "kind": { "$ref": "#/definitions/BrowserInteractionKind" } }, "required": ["type", "goalId", "runId", "interactionId", "kind"], "additionalProperties": false }, { "type": "object", "properties": { "type": { "type": "string", "const": "tool_activity" }, "goalId": { "type": "string", "pattern": "\\S" }, "runId": { "type": "string", "pattern": "\\S" }, "activity": { "$ref": "#/definitions/BrowserToolActivity" } }, "required": ["type", "goalId", "runId", "activity"], "additionalProperties": false }, { "type": "object", "properties": { "type": { "type": "string", "const": "stream_fault" }, "goalId": { "type": "string", "pattern": "\\S" }, "code": { "type": "string", "enum": ["gap", "read_failed", "backpressure", "publisher_closed"] }, "resync": { "type": "array", "items": { "$ref": "#/definitions/BrowserControlScope" }, "minItems": 1 } }, "required": ["type", "goalId", "code", "resync"], "additionalProperties": false }, { "type": "object", "properties": { "type": { "type": "string", "const": "closed" }, "goalId": { "type": "string", "pattern": "\\S" }, "reason": { "type": "string", "enum": ["backpressure", "closed", "publisher_closed"] } }, "required": ["type", "goalId", "reason"], "additionalProperties": false }], "description": "\u6D4F\u89C8\u5668\u7AEF\u6D88\u8D39\u7684 Goal \u8303\u56F4\u5B9E\u65F6\u63A8\u9001\u4E8B\u4EF6\u3002" };
    var schema51 = { "anyOf": [{ "type": "object", "properties": { "kind": { "type": "string", "const": "assistant_text_delta" }, "text": { "type": "string" }, "truncated": { "type": "boolean" }, "sourceEventId": { "type": "string", "pattern": "\\S" }, "sourceCursor": { "type": "integer", "maximum": 9007199254740991, "minimum": 1 }, "sourceKey": { "type": "string", "description": "Runtime \u6B63\u6587\u6765\u6E90\u952E\uFF1B\u540C\u4E00\u516C\u5F00\u6B63\u6587\u5757\u7684\u6240\u6709\u589E\u91CF\u5171\u4EAB\u540C\u4E00\u4E2A\u952E\u3002", "pattern": "\\S" }, "startOffset": { "type": "integer", "description": "\u672C\u6B21\u6B63\u6587\u5728\u672A\u622A\u65AD\u5757\u6B63\u6587\u4E2D\u7684\u8D77\u59CB\u4F4D\u7F6E\uFF08UTF-16 code unit\uFF09\u3002", "maximum": 9007199254740991, "minimum": 0 } }, "required": ["kind", "text", "truncated", "sourceEventId", "sourceCursor", "sourceKey", "startOffset"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "assistant_reasoning_delta", "description": "\u516C\u5F00\u539F\u751F\u601D\u8003\u6D41\u589E\u91CF\uFF1B\u53EA\u7528\u4E8E\u8FD0\u884C\u671F\u5C55\u793A\uFF0C\u4E0D\u8F6C\u4E3A\u6B63\u5F0F\u6D88\u606F\u3002" }, "text": { "type": "string" }, "truncated": { "type": "boolean" }, "sourceEventId": { "type": "string", "pattern": "\\S" }, "sourceCursor": { "type": "integer", "maximum": 9007199254740991, "minimum": 1 }, "sourceKey": { "type": "string", "description": "Runtime \u63A8\u7406\u6765\u6E90\u952E\uFF1B\u540C\u4E00\u516C\u5F00\u63A8\u7406\u5757\u7684\u6240\u6709\u589E\u91CF\u5171\u4EAB\u540C\u4E00\u4E2A\u952E\u3002", "pattern": "\\S" }, "startOffset": { "type": "integer", "description": "\u672C\u6B21\u601D\u8003\u5728\u672A\u622A\u65AD\u63A8\u7406\u5757\u4E2D\u7684\u8D77\u59CB\u4F4D\u7F6E\uFF08UTF-16 code unit\uFF09\u3002", "maximum": 9007199254740991, "minimum": 0 }, "executionUnitId": { "type": "string", "description": "\u8BE5\u63A8\u7406\u6240\u5C5E\u7684\u771F\u5B9E\u6267\u884C\u5355\u5143\uFF1B\u7528\u4E8E\u6309\u4E8B\u4EF6\u6D41\u987A\u5E8F\u4E0E\u540C\u5355\u5143\u6D3B\u52A8\u5BF9\u9F50\u3002", "pattern": "\\S" } }, "required": ["kind", "text", "truncated", "sourceEventId", "sourceCursor", "sourceKey", "startOffset"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "assistant_text_invalidated", "description": "Runtime \u5DF2\u786E\u8BA4\u8BE5\u6B63\u6587\u6765\u6E90\u4E0D\u4F1A\u63D0\u4EA4\u3002" }, "sourceEventId": { "type": "string", "pattern": "\\S" }, "sourceCursor": { "type": "integer", "maximum": 9007199254740991, "minimum": 1 }, "sourceKey": { "type": "string", "pattern": "\\S" }, "reason": { "type": "string", "enum": ["cancelled", "failed", "discarded"] } }, "required": ["kind", "sourceEventId", "sourceCursor", "sourceKey", "reason"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "model_started" }, "stage": { "type": "string", "enum": ["think", "decide", "completion_review"] }, "modelCallId": { "type": "string", "pattern": "\\S" }, "executionUnitId": { "type": "string", "pattern": "\\S" }, "occurredAt": { "type": "string" } }, "required": ["kind"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "model_completed" } }, "required": ["kind"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "step_started" } }, "required": ["kind"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "tool_started" }, "sourceEventId": { "type": "string", "pattern": "\\S" }, "sourceCursor": { "type": "integer", "maximum": 9007199254740991, "minimum": 1 }, "actionId": { "type": "string", "pattern": "\\S" }, "executionUnitId": { "type": "string", "pattern": "\\S" }, "toolId": { "type": "string", "pattern": "\\S" }, "inputSummary": { "type": "string" } }, "required": ["kind", "sourceEventId", "sourceCursor", "actionId", "executionUnitId", "toolId"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "tool_finished" }, "sourceEventId": { "type": "string", "pattern": "\\S" }, "sourceCursor": { "type": "integer", "maximum": 9007199254740991, "minimum": 1 }, "actionId": { "type": "string", "pattern": "\\S" }, "toolId": { "type": "string", "pattern": "\\S" }, "outcome": { "type": "string", "enum": ["success", "failure"] }, "summary": { "type": "string" } }, "required": ["kind", "sourceEventId", "sourceCursor", "actionId", "toolId", "outcome"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "tool_attempt_started" }, "sourceEventId": { "type": "string", "pattern": "\\S" }, "sourceCursor": { "type": "integer", "maximum": 9007199254740991, "minimum": 1 }, "actionId": { "type": "string", "pattern": "\\S" }, "attempt": { "type": "integer", "maximum": 9007199254740991, "minimum": 1 } }, "required": ["kind", "sourceEventId", "sourceCursor", "actionId", "attempt"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "tool_attempt_failed" }, "sourceEventId": { "type": "string", "pattern": "\\S" }, "sourceCursor": { "type": "integer", "maximum": 9007199254740991, "minimum": 1 }, "actionId": { "type": "string", "pattern": "\\S" }, "attempt": { "type": "integer", "maximum": 9007199254740991, "minimum": 1 }, "reason": { "type": "string" } }, "required": ["kind", "sourceEventId", "sourceCursor", "actionId", "attempt", "reason"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "activity_boundary" }, "sourceEventId": { "type": "string", "pattern": "\\S" }, "sourceCursor": { "type": "integer", "maximum": 9007199254740991, "minimum": 1 }, "reason": { "type": "string", "enum": ["assistant_reply", "user_wait", "stage_change", "terminal", "failure", "unknown"] } }, "required": ["kind", "sourceEventId", "sourceCursor", "reason"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "candidate_preview" }, "sourceEventId": { "type": "string", "pattern": "\\S" }, "sourceCursor": { "type": "integer", "maximum": 9007199254740991, "minimum": 1 }, "candidateId": { "type": "string", "pattern": "\\S" }, "text": { "type": "string" }, "startOffset": { "type": "integer", "maximum": 9007199254740991, "minimum": 0 }, "truncated": { "type": "boolean" }, "complete": { "type": "boolean" } }, "required": ["kind", "sourceEventId", "sourceCursor", "candidateId", "text", "startOffset", "truncated", "complete"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "candidate_invalidated" }, "sourceEventId": { "type": "string", "pattern": "\\S" }, "sourceCursor": { "type": "integer", "maximum": 9007199254740991, "minimum": 1 }, "candidateId": { "type": "string", "pattern": "\\S" }, "reason": { "type": "string", "enum": ["rejected", "cancelled", "failed", "replaced", "ambiguous"] } }, "required": ["kind", "sourceEventId", "sourceCursor", "candidateId", "reason"], "additionalProperties": false }], "description": "\u5B9E\u65F6\u6267\u884C\u6D3B\u52A8\u4E8B\u4EF6\u7684\u7A33\u5B9A\u8054\u5408\u3002" };
    var schema54 = { "type": "string", "enum": ["session", "activity", "trajectory", "metrics", "goals", "grants", "permission", "model"], "description": "Browser \u63A7\u5236\u6295\u5F71\u7684\u53EF\u5931\u6548\u4F5C\u7528\u57DF\u3002" };
    var schema14 = { "type": "string", "enum": ["created", "running", "waiting", "completed", "failed", "cancelled"], "description": "Run \u751F\u547D\u5468\u671F\u72B6\u6001\u3002" };
    var schema16 = { "type": "string", "enum": ["question", "action_approval", "action_recovery"], "description": "\u5F53\u524D\u4EA4\u4E92\u89C6\u56FE\u7684\u79CD\u7C7B\u3002" };
    var schema58 = { "type": "object", "properties": { "actionId": { "type": "string", "pattern": "\\S" }, "executionUnitId": { "type": "string", "pattern": "\\S" }, "toolId": { "type": "string", "pattern": "\\S" }, "attempt": { "type": "integer", "maximum": 9007199254740991, "minimum": 1 }, "phase": { "type": "string", "enum": ["started", "attempting", "retrying", "result_pending", "observed_committed", "unknown"] }, "outcome": { "type": "string", "enum": ["success", "failure"] }, "summary": { "type": "string" }, "reason": { "type": "string" } }, "required": ["actionId", "phase"], "additionalProperties": false, "description": "\u5355\u4E2A\u5DE5\u5177\u6D3B\u52A8\u7684\u516C\u5F00\u63A7\u5236\u72B6\u6001\u3002" };
    var pattern0 = new RegExp("\\S", "u");
    var schema13 = { "type": "object", "properties": { "goalId": { "type": "string", "pattern": "\\S" }, "runId": { "type": "string", "pattern": "\\S" }, "runStatus": { "$ref": "#/definitions/BrowserRunStatus" }, "commitRevision": { "type": "integer", "maximum": 9007199254740991, "minimum": 0 }, "queueRevision": { "type": "integer", "maximum": 9007199254740991, "minimum": 0 }, "queuePaused": { "type": "boolean" }, "queuePauseReason": { "type": "string", "enum": ["run_failed", "user_interrupt"] }, "pendingMessageCount": { "type": "integer", "maximum": 9007199254740991, "minimum": 0 }, "pendingSteerCount": { "type": "integer", "maximum": 9007199254740991, "minimum": 0 }, "waitingFor": { "type": "string", "enum": ["ask_user", "action_approval", "action_recovery", "blocked"] }, "interaction": { "$ref": "#/definitions/BrowserSessionStateInteraction" }, "messages": { "type": "object", "properties": { "count": { "type": "integer", "maximum": 9007199254740991, "minimum": 0 }, "throughMessageId": { "type": "string", "pattern": "\\S" }, "recent": { "type": "array", "items": { "$ref": "#/definitions/BrowserSessionStateMessage" } } }, "required": ["count", "recent"], "additionalProperties": false }, "needsRecovery": { "type": "boolean" }, "interruption": { "$ref": "#/definitions/BrowserSessionStateInterruption" }, "executionOwner": { "type": "boolean" } }, "required": ["goalId", "runId", "runStatus", "commitRevision", "queueRevision", "queuePaused", "pendingMessageCount", "pendingSteerCount", "messages", "needsRecovery", "executionOwner"], "additionalProperties": false, "description": "\u5B89\u5168\u4F1A\u8BDD\u72B6\u6001\u6295\u5F71\u3002" };
    var schema19 = { "type": "object", "properties": { "requestId": { "type": "string", "pattern": "\\S" }, "status": { "type": "string", "enum": ["requested", "finished"] }, "outcomeUnknown": { "type": "boolean" } }, "required": ["requestId", "status", "outcomeUnknown"], "additionalProperties": false, "description": "\u5F53\u524D Run \u7684\u7528\u6237\u4E2D\u65AD\u72B6\u6001\u3002" };
    var func2 = Object.prototype.hasOwnProperty;
    function validate13(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.interactionId === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "interactionId" }, message: "must have required property 'interactionId'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.kind === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.runId === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "interactionId" || key0 === "kind" || key0 === "runId" || key0 === "requestId" || key0 === "actionId")) {
            const err3 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
        }
        if (data.interactionId !== void 0) {
          let data0 = data.interactionId;
          if (typeof data0 === "string") {
            if (!pattern0.test(data0)) {
              const err4 = { instancePath: instancePath + "/interactionId", schemaPath: "#/properties/interactionId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err4];
              } else {
                vErrors.push(err4);
              }
              errors++;
            }
          } else {
            const err5 = { instancePath: instancePath + "/interactionId", schemaPath: "#/properties/interactionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
        if (data.kind !== void 0) {
          let data1 = data.kind;
          if (typeof data1 !== "string") {
            const err6 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/BrowserInteractionKind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
          if (!(data1 === "question" || data1 === "action_approval" || data1 === "action_recovery")) {
            const err7 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/BrowserInteractionKind/enum", keyword: "enum", params: { allowedValues: schema16.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
        }
        if (data.runId !== void 0) {
          let data2 = data.runId;
          if (typeof data2 === "string") {
            if (!pattern0.test(data2)) {
              const err8 = { instancePath: instancePath + "/runId", schemaPath: "#/properties/runId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err8];
              } else {
                vErrors.push(err8);
              }
              errors++;
            }
          } else {
            const err9 = { instancePath: instancePath + "/runId", schemaPath: "#/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err9];
            } else {
              vErrors.push(err9);
            }
            errors++;
          }
        }
        if (data.requestId !== void 0) {
          let data3 = data.requestId;
          if (typeof data3 === "string") {
            if (!pattern0.test(data3)) {
              const err10 = { instancePath: instancePath + "/requestId", schemaPath: "#/properties/requestId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err10];
              } else {
                vErrors.push(err10);
              }
              errors++;
            }
          } else {
            const err11 = { instancePath: instancePath + "/requestId", schemaPath: "#/properties/requestId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err11];
            } else {
              vErrors.push(err11);
            }
            errors++;
          }
        }
        if (data.actionId !== void 0) {
          let data4 = data.actionId;
          if (typeof data4 === "string") {
            if (!pattern0.test(data4)) {
              const err12 = { instancePath: instancePath + "/actionId", schemaPath: "#/properties/actionId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err12];
              } else {
                vErrors.push(err12);
              }
              errors++;
            }
          } else {
            const err13 = { instancePath: instancePath + "/actionId", schemaPath: "#/properties/actionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err13];
            } else {
              vErrors.push(err13);
            }
            errors++;
          }
        }
      } else {
        const err14 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err14];
        } else {
          vErrors.push(err14);
        }
        errors++;
      }
      validate13.errors = vErrors;
      return errors === 0;
    }
    var schema17 = { "type": "object", "properties": { "messageId": { "type": "string", "pattern": "\\S" }, "role": { "type": "string", "enum": ["user", "assistant"] }, "runId": { "type": "string", "pattern": "\\S" }, "position": { "$ref": "#/definitions/BrowserMessagePosition" }, "purpose": { "type": "string", "enum": ["process", "answer", "notice"] }, "sourceKind": { "type": "string", "pattern": "\\S" }, "sourceId": { "type": "string", "pattern": "\\S" } }, "required": ["messageId", "role", "runId", "position", "sourceKind", "sourceId"], "additionalProperties": false, "description": "\u4F1A\u8BDD\u72B6\u6001\u4E2D\u6709\u754C\u6D88\u606F\u8303\u56F4\u7684\u4E00\u6761\u6458\u8981\u3002" };
    function validate15(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.messageId === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "messageId" }, message: "must have required property 'messageId'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.role === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.runId === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.position === void 0) {
          const err3 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "position" }, message: "must have required property 'position'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        if (data.sourceKind === void 0) {
          const err4 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "sourceKind" }, message: "must have required property 'sourceKind'" };
          if (vErrors === null) {
            vErrors = [err4];
          } else {
            vErrors.push(err4);
          }
          errors++;
        }
        if (data.sourceId === void 0) {
          const err5 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "sourceId" }, message: "must have required property 'sourceId'" };
          if (vErrors === null) {
            vErrors = [err5];
          } else {
            vErrors.push(err5);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "messageId" || key0 === "role" || key0 === "runId" || key0 === "position" || key0 === "purpose" || key0 === "sourceKind" || key0 === "sourceId")) {
            const err6 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
        }
        if (data.messageId !== void 0) {
          let data0 = data.messageId;
          if (typeof data0 === "string") {
            if (!pattern0.test(data0)) {
              const err7 = { instancePath: instancePath + "/messageId", schemaPath: "#/properties/messageId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err7];
              } else {
                vErrors.push(err7);
              }
              errors++;
            }
          } else {
            const err8 = { instancePath: instancePath + "/messageId", schemaPath: "#/properties/messageId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
        }
        if (data.role !== void 0) {
          let data1 = data.role;
          if (typeof data1 !== "string") {
            const err9 = { instancePath: instancePath + "/role", schemaPath: "#/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err9];
            } else {
              vErrors.push(err9);
            }
            errors++;
          }
          if (!(data1 === "user" || data1 === "assistant")) {
            const err10 = { instancePath: instancePath + "/role", schemaPath: "#/properties/role/enum", keyword: "enum", params: { allowedValues: schema17.properties.role.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err10];
            } else {
              vErrors.push(err10);
            }
            errors++;
          }
        }
        if (data.runId !== void 0) {
          let data2 = data.runId;
          if (typeof data2 === "string") {
            if (!pattern0.test(data2)) {
              const err11 = { instancePath: instancePath + "/runId", schemaPath: "#/properties/runId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err11];
              } else {
                vErrors.push(err11);
              }
              errors++;
            }
          } else {
            const err12 = { instancePath: instancePath + "/runId", schemaPath: "#/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err12];
            } else {
              vErrors.push(err12);
            }
            errors++;
          }
        }
        if (data.position !== void 0) {
          let data3 = data.position;
          if (data3 && typeof data3 == "object" && !Array.isArray(data3)) {
            if (data3.afterSequence === void 0) {
              const err13 = { instancePath: instancePath + "/position", schemaPath: "#/definitions/BrowserMessagePosition/required", keyword: "required", params: { missingProperty: "afterSequence" }, message: "must have required property 'afterSequence'" };
              if (vErrors === null) {
                vErrors = [err13];
              } else {
                vErrors.push(err13);
              }
              errors++;
            }
            if (data3.order === void 0) {
              const err14 = { instancePath: instancePath + "/position", schemaPath: "#/definitions/BrowserMessagePosition/required", keyword: "required", params: { missingProperty: "order" }, message: "must have required property 'order'" };
              if (vErrors === null) {
                vErrors = [err14];
              } else {
                vErrors.push(err14);
              }
              errors++;
            }
            for (const key1 in data3) {
              if (!(key1 === "afterSequence" || key1 === "order")) {
                const err15 = { instancePath: instancePath + "/position", schemaPath: "#/definitions/BrowserMessagePosition/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err15];
                } else {
                  vErrors.push(err15);
                }
                errors++;
              }
            }
            if (data3.afterSequence !== void 0) {
              let data4 = data3.afterSequence;
              if (!(typeof data4 == "number" && (!(data4 % 1) && !isNaN(data4)) && isFinite(data4))) {
                const err16 = { instancePath: instancePath + "/position/afterSequence", schemaPath: "#/definitions/BrowserMessagePosition/properties/afterSequence/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                if (vErrors === null) {
                  vErrors = [err16];
                } else {
                  vErrors.push(err16);
                }
                errors++;
              }
              if (typeof data4 == "number" && isFinite(data4)) {
                if (data4 > 9007199254740991 || isNaN(data4)) {
                  const err17 = { instancePath: instancePath + "/position/afterSequence", schemaPath: "#/definitions/BrowserMessagePosition/properties/afterSequence/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                  if (vErrors === null) {
                    vErrors = [err17];
                  } else {
                    vErrors.push(err17);
                  }
                  errors++;
                }
                if (data4 < 0 || isNaN(data4)) {
                  const err18 = { instancePath: instancePath + "/position/afterSequence", schemaPath: "#/definitions/BrowserMessagePosition/properties/afterSequence/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
                  if (vErrors === null) {
                    vErrors = [err18];
                  } else {
                    vErrors.push(err18);
                  }
                  errors++;
                }
              }
            }
            if (data3.order !== void 0) {
              let data5 = data3.order;
              if (!(typeof data5 == "number" && (!(data5 % 1) && !isNaN(data5)) && isFinite(data5))) {
                const err19 = { instancePath: instancePath + "/position/order", schemaPath: "#/definitions/BrowserMessagePosition/properties/order/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                if (vErrors === null) {
                  vErrors = [err19];
                } else {
                  vErrors.push(err19);
                }
                errors++;
              }
              if (typeof data5 == "number" && isFinite(data5)) {
                if (data5 > 9007199254740991 || isNaN(data5)) {
                  const err20 = { instancePath: instancePath + "/position/order", schemaPath: "#/definitions/BrowserMessagePosition/properties/order/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                  if (vErrors === null) {
                    vErrors = [err20];
                  } else {
                    vErrors.push(err20);
                  }
                  errors++;
                }
                if (data5 < 0 || isNaN(data5)) {
                  const err21 = { instancePath: instancePath + "/position/order", schemaPath: "#/definitions/BrowserMessagePosition/properties/order/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
                  if (vErrors === null) {
                    vErrors = [err21];
                  } else {
                    vErrors.push(err21);
                  }
                  errors++;
                }
              }
            }
          } else {
            const err22 = { instancePath: instancePath + "/position", schemaPath: "#/definitions/BrowserMessagePosition/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err22];
            } else {
              vErrors.push(err22);
            }
            errors++;
          }
        }
        if (data.purpose !== void 0) {
          let data6 = data.purpose;
          if (typeof data6 !== "string") {
            const err23 = { instancePath: instancePath + "/purpose", schemaPath: "#/properties/purpose/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err23];
            } else {
              vErrors.push(err23);
            }
            errors++;
          }
          if (!(data6 === "process" || data6 === "answer" || data6 === "notice")) {
            const err24 = { instancePath: instancePath + "/purpose", schemaPath: "#/properties/purpose/enum", keyword: "enum", params: { allowedValues: schema17.properties.purpose.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err24];
            } else {
              vErrors.push(err24);
            }
            errors++;
          }
        }
        if (data.sourceKind !== void 0) {
          let data7 = data.sourceKind;
          if (typeof data7 === "string") {
            if (!pattern0.test(data7)) {
              const err25 = { instancePath: instancePath + "/sourceKind", schemaPath: "#/properties/sourceKind/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err25];
              } else {
                vErrors.push(err25);
              }
              errors++;
            }
          } else {
            const err26 = { instancePath: instancePath + "/sourceKind", schemaPath: "#/properties/sourceKind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err26];
            } else {
              vErrors.push(err26);
            }
            errors++;
          }
        }
        if (data.sourceId !== void 0) {
          let data8 = data.sourceId;
          if (typeof data8 === "string") {
            if (!pattern0.test(data8)) {
              const err27 = { instancePath: instancePath + "/sourceId", schemaPath: "#/properties/sourceId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err27];
              } else {
                vErrors.push(err27);
              }
              errors++;
            }
          } else {
            const err28 = { instancePath: instancePath + "/sourceId", schemaPath: "#/properties/sourceId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err28];
            } else {
              vErrors.push(err28);
            }
            errors++;
          }
        }
      } else {
        const err29 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err29];
        } else {
          vErrors.push(err29);
        }
        errors++;
      }
      validate15.errors = vErrors;
      return errors === 0;
    }
    function validate12(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.goalId === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.runId === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.runStatus === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "runStatus" }, message: "must have required property 'runStatus'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.commitRevision === void 0) {
          const err3 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "commitRevision" }, message: "must have required property 'commitRevision'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        if (data.queueRevision === void 0) {
          const err4 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "queueRevision" }, message: "must have required property 'queueRevision'" };
          if (vErrors === null) {
            vErrors = [err4];
          } else {
            vErrors.push(err4);
          }
          errors++;
        }
        if (data.queuePaused === void 0) {
          const err5 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "queuePaused" }, message: "must have required property 'queuePaused'" };
          if (vErrors === null) {
            vErrors = [err5];
          } else {
            vErrors.push(err5);
          }
          errors++;
        }
        if (data.pendingMessageCount === void 0) {
          const err6 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "pendingMessageCount" }, message: "must have required property 'pendingMessageCount'" };
          if (vErrors === null) {
            vErrors = [err6];
          } else {
            vErrors.push(err6);
          }
          errors++;
        }
        if (data.pendingSteerCount === void 0) {
          const err7 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "pendingSteerCount" }, message: "must have required property 'pendingSteerCount'" };
          if (vErrors === null) {
            vErrors = [err7];
          } else {
            vErrors.push(err7);
          }
          errors++;
        }
        if (data.messages === void 0) {
          const err8 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "messages" }, message: "must have required property 'messages'" };
          if (vErrors === null) {
            vErrors = [err8];
          } else {
            vErrors.push(err8);
          }
          errors++;
        }
        if (data.needsRecovery === void 0) {
          const err9 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "needsRecovery" }, message: "must have required property 'needsRecovery'" };
          if (vErrors === null) {
            vErrors = [err9];
          } else {
            vErrors.push(err9);
          }
          errors++;
        }
        if (data.executionOwner === void 0) {
          const err10 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "executionOwner" }, message: "must have required property 'executionOwner'" };
          if (vErrors === null) {
            vErrors = [err10];
          } else {
            vErrors.push(err10);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!func2.call(schema13.properties, key0)) {
            const err11 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err11];
            } else {
              vErrors.push(err11);
            }
            errors++;
          }
        }
        if (data.goalId !== void 0) {
          let data0 = data.goalId;
          if (typeof data0 === "string") {
            if (!pattern0.test(data0)) {
              const err12 = { instancePath: instancePath + "/goalId", schemaPath: "#/properties/goalId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err12];
              } else {
                vErrors.push(err12);
              }
              errors++;
            }
          } else {
            const err13 = { instancePath: instancePath + "/goalId", schemaPath: "#/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err13];
            } else {
              vErrors.push(err13);
            }
            errors++;
          }
        }
        if (data.runId !== void 0) {
          let data1 = data.runId;
          if (typeof data1 === "string") {
            if (!pattern0.test(data1)) {
              const err14 = { instancePath: instancePath + "/runId", schemaPath: "#/properties/runId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err14];
              } else {
                vErrors.push(err14);
              }
              errors++;
            }
          } else {
            const err15 = { instancePath: instancePath + "/runId", schemaPath: "#/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err15];
            } else {
              vErrors.push(err15);
            }
            errors++;
          }
        }
        if (data.runStatus !== void 0) {
          let data2 = data.runStatus;
          if (typeof data2 !== "string") {
            const err16 = { instancePath: instancePath + "/runStatus", schemaPath: "#/definitions/BrowserRunStatus/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err16];
            } else {
              vErrors.push(err16);
            }
            errors++;
          }
          if (!(data2 === "created" || data2 === "running" || data2 === "waiting" || data2 === "completed" || data2 === "failed" || data2 === "cancelled")) {
            const err17 = { instancePath: instancePath + "/runStatus", schemaPath: "#/definitions/BrowserRunStatus/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err17];
            } else {
              vErrors.push(err17);
            }
            errors++;
          }
        }
        if (data.commitRevision !== void 0) {
          let data3 = data.commitRevision;
          if (!(typeof data3 == "number" && (!(data3 % 1) && !isNaN(data3)) && isFinite(data3))) {
            const err18 = { instancePath: instancePath + "/commitRevision", schemaPath: "#/properties/commitRevision/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err18];
            } else {
              vErrors.push(err18);
            }
            errors++;
          }
          if (typeof data3 == "number" && isFinite(data3)) {
            if (data3 > 9007199254740991 || isNaN(data3)) {
              const err19 = { instancePath: instancePath + "/commitRevision", schemaPath: "#/properties/commitRevision/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err19];
              } else {
                vErrors.push(err19);
              }
              errors++;
            }
            if (data3 < 0 || isNaN(data3)) {
              const err20 = { instancePath: instancePath + "/commitRevision", schemaPath: "#/properties/commitRevision/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err20];
              } else {
                vErrors.push(err20);
              }
              errors++;
            }
          }
        }
        if (data.queueRevision !== void 0) {
          let data4 = data.queueRevision;
          if (!(typeof data4 == "number" && (!(data4 % 1) && !isNaN(data4)) && isFinite(data4))) {
            const err21 = { instancePath: instancePath + "/queueRevision", schemaPath: "#/properties/queueRevision/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err21];
            } else {
              vErrors.push(err21);
            }
            errors++;
          }
          if (typeof data4 == "number" && isFinite(data4)) {
            if (data4 > 9007199254740991 || isNaN(data4)) {
              const err22 = { instancePath: instancePath + "/queueRevision", schemaPath: "#/properties/queueRevision/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err22];
              } else {
                vErrors.push(err22);
              }
              errors++;
            }
            if (data4 < 0 || isNaN(data4)) {
              const err23 = { instancePath: instancePath + "/queueRevision", schemaPath: "#/properties/queueRevision/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err23];
              } else {
                vErrors.push(err23);
              }
              errors++;
            }
          }
        }
        if (data.queuePaused !== void 0) {
          if (typeof data.queuePaused !== "boolean") {
            const err24 = { instancePath: instancePath + "/queuePaused", schemaPath: "#/properties/queuePaused/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
            if (vErrors === null) {
              vErrors = [err24];
            } else {
              vErrors.push(err24);
            }
            errors++;
          }
        }
        if (data.queuePauseReason !== void 0) {
          let data6 = data.queuePauseReason;
          if (typeof data6 !== "string") {
            const err25 = { instancePath: instancePath + "/queuePauseReason", schemaPath: "#/properties/queuePauseReason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err25];
            } else {
              vErrors.push(err25);
            }
            errors++;
          }
          if (!(data6 === "run_failed" || data6 === "user_interrupt")) {
            const err26 = { instancePath: instancePath + "/queuePauseReason", schemaPath: "#/properties/queuePauseReason/enum", keyword: "enum", params: { allowedValues: schema13.properties.queuePauseReason.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err26];
            } else {
              vErrors.push(err26);
            }
            errors++;
          }
        }
        if (data.pendingMessageCount !== void 0) {
          let data7 = data.pendingMessageCount;
          if (!(typeof data7 == "number" && (!(data7 % 1) && !isNaN(data7)) && isFinite(data7))) {
            const err27 = { instancePath: instancePath + "/pendingMessageCount", schemaPath: "#/properties/pendingMessageCount/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err27];
            } else {
              vErrors.push(err27);
            }
            errors++;
          }
          if (typeof data7 == "number" && isFinite(data7)) {
            if (data7 > 9007199254740991 || isNaN(data7)) {
              const err28 = { instancePath: instancePath + "/pendingMessageCount", schemaPath: "#/properties/pendingMessageCount/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err28];
              } else {
                vErrors.push(err28);
              }
              errors++;
            }
            if (data7 < 0 || isNaN(data7)) {
              const err29 = { instancePath: instancePath + "/pendingMessageCount", schemaPath: "#/properties/pendingMessageCount/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err29];
              } else {
                vErrors.push(err29);
              }
              errors++;
            }
          }
        }
        if (data.pendingSteerCount !== void 0) {
          let data8 = data.pendingSteerCount;
          if (!(typeof data8 == "number" && (!(data8 % 1) && !isNaN(data8)) && isFinite(data8))) {
            const err30 = { instancePath: instancePath + "/pendingSteerCount", schemaPath: "#/properties/pendingSteerCount/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err30];
            } else {
              vErrors.push(err30);
            }
            errors++;
          }
          if (typeof data8 == "number" && isFinite(data8)) {
            if (data8 > 9007199254740991 || isNaN(data8)) {
              const err31 = { instancePath: instancePath + "/pendingSteerCount", schemaPath: "#/properties/pendingSteerCount/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err31];
              } else {
                vErrors.push(err31);
              }
              errors++;
            }
            if (data8 < 0 || isNaN(data8)) {
              const err32 = { instancePath: instancePath + "/pendingSteerCount", schemaPath: "#/properties/pendingSteerCount/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err32];
              } else {
                vErrors.push(err32);
              }
              errors++;
            }
          }
        }
        if (data.waitingFor !== void 0) {
          let data9 = data.waitingFor;
          if (typeof data9 !== "string") {
            const err33 = { instancePath: instancePath + "/waitingFor", schemaPath: "#/properties/waitingFor/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err33];
            } else {
              vErrors.push(err33);
            }
            errors++;
          }
          if (!(data9 === "ask_user" || data9 === "action_approval" || data9 === "action_recovery" || data9 === "blocked")) {
            const err34 = { instancePath: instancePath + "/waitingFor", schemaPath: "#/properties/waitingFor/enum", keyword: "enum", params: { allowedValues: schema13.properties.waitingFor.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err34];
            } else {
              vErrors.push(err34);
            }
            errors++;
          }
        }
        if (data.interaction !== void 0) {
          if (!validate13(data.interaction, { instancePath: instancePath + "/interaction", parentData: data, parentDataProperty: "interaction", rootData })) {
            vErrors = vErrors === null ? validate13.errors : vErrors.concat(validate13.errors);
            errors = vErrors.length;
          }
        }
        if (data.messages !== void 0) {
          let data11 = data.messages;
          if (data11 && typeof data11 == "object" && !Array.isArray(data11)) {
            if (data11.count === void 0) {
              const err35 = { instancePath: instancePath + "/messages", schemaPath: "#/properties/messages/required", keyword: "required", params: { missingProperty: "count" }, message: "must have required property 'count'" };
              if (vErrors === null) {
                vErrors = [err35];
              } else {
                vErrors.push(err35);
              }
              errors++;
            }
            if (data11.recent === void 0) {
              const err36 = { instancePath: instancePath + "/messages", schemaPath: "#/properties/messages/required", keyword: "required", params: { missingProperty: "recent" }, message: "must have required property 'recent'" };
              if (vErrors === null) {
                vErrors = [err36];
              } else {
                vErrors.push(err36);
              }
              errors++;
            }
            for (const key1 in data11) {
              if (!(key1 === "count" || key1 === "throughMessageId" || key1 === "recent")) {
                const err37 = { instancePath: instancePath + "/messages", schemaPath: "#/properties/messages/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err37];
                } else {
                  vErrors.push(err37);
                }
                errors++;
              }
            }
            if (data11.count !== void 0) {
              let data12 = data11.count;
              if (!(typeof data12 == "number" && (!(data12 % 1) && !isNaN(data12)) && isFinite(data12))) {
                const err38 = { instancePath: instancePath + "/messages/count", schemaPath: "#/properties/messages/properties/count/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                if (vErrors === null) {
                  vErrors = [err38];
                } else {
                  vErrors.push(err38);
                }
                errors++;
              }
              if (typeof data12 == "number" && isFinite(data12)) {
                if (data12 > 9007199254740991 || isNaN(data12)) {
                  const err39 = { instancePath: instancePath + "/messages/count", schemaPath: "#/properties/messages/properties/count/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                  if (vErrors === null) {
                    vErrors = [err39];
                  } else {
                    vErrors.push(err39);
                  }
                  errors++;
                }
                if (data12 < 0 || isNaN(data12)) {
                  const err40 = { instancePath: instancePath + "/messages/count", schemaPath: "#/properties/messages/properties/count/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
                  if (vErrors === null) {
                    vErrors = [err40];
                  } else {
                    vErrors.push(err40);
                  }
                  errors++;
                }
              }
            }
            if (data11.throughMessageId !== void 0) {
              let data13 = data11.throughMessageId;
              if (typeof data13 === "string") {
                if (!pattern0.test(data13)) {
                  const err41 = { instancePath: instancePath + "/messages/throughMessageId", schemaPath: "#/properties/messages/properties/throughMessageId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                  if (vErrors === null) {
                    vErrors = [err41];
                  } else {
                    vErrors.push(err41);
                  }
                  errors++;
                }
              } else {
                const err42 = { instancePath: instancePath + "/messages/throughMessageId", schemaPath: "#/properties/messages/properties/throughMessageId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err42];
                } else {
                  vErrors.push(err42);
                }
                errors++;
              }
            }
            if (data11.recent !== void 0) {
              let data14 = data11.recent;
              if (Array.isArray(data14)) {
                const len0 = data14.length;
                for (let i0 = 0; i0 < len0; i0++) {
                  if (!validate15(data14[i0], { instancePath: instancePath + "/messages/recent/" + i0, parentData: data14, parentDataProperty: i0, rootData })) {
                    vErrors = vErrors === null ? validate15.errors : vErrors.concat(validate15.errors);
                    errors = vErrors.length;
                  }
                }
              } else {
                const err43 = { instancePath: instancePath + "/messages/recent", schemaPath: "#/properties/messages/properties/recent/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                if (vErrors === null) {
                  vErrors = [err43];
                } else {
                  vErrors.push(err43);
                }
                errors++;
              }
            }
          } else {
            const err44 = { instancePath: instancePath + "/messages", schemaPath: "#/properties/messages/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err44];
            } else {
              vErrors.push(err44);
            }
            errors++;
          }
        }
        if (data.needsRecovery !== void 0) {
          if (typeof data.needsRecovery !== "boolean") {
            const err45 = { instancePath: instancePath + "/needsRecovery", schemaPath: "#/properties/needsRecovery/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
            if (vErrors === null) {
              vErrors = [err45];
            } else {
              vErrors.push(err45);
            }
            errors++;
          }
        }
        if (data.interruption !== void 0) {
          let data17 = data.interruption;
          if (data17 && typeof data17 == "object" && !Array.isArray(data17)) {
            if (data17.requestId === void 0) {
              const err46 = { instancePath: instancePath + "/interruption", schemaPath: "#/definitions/BrowserSessionStateInterruption/required", keyword: "required", params: { missingProperty: "requestId" }, message: "must have required property 'requestId'" };
              if (vErrors === null) {
                vErrors = [err46];
              } else {
                vErrors.push(err46);
              }
              errors++;
            }
            if (data17.status === void 0) {
              const err47 = { instancePath: instancePath + "/interruption", schemaPath: "#/definitions/BrowserSessionStateInterruption/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
              if (vErrors === null) {
                vErrors = [err47];
              } else {
                vErrors.push(err47);
              }
              errors++;
            }
            if (data17.outcomeUnknown === void 0) {
              const err48 = { instancePath: instancePath + "/interruption", schemaPath: "#/definitions/BrowserSessionStateInterruption/required", keyword: "required", params: { missingProperty: "outcomeUnknown" }, message: "must have required property 'outcomeUnknown'" };
              if (vErrors === null) {
                vErrors = [err48];
              } else {
                vErrors.push(err48);
              }
              errors++;
            }
            for (const key2 in data17) {
              if (!(key2 === "requestId" || key2 === "status" || key2 === "outcomeUnknown")) {
                const err49 = { instancePath: instancePath + "/interruption", schemaPath: "#/definitions/BrowserSessionStateInterruption/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err49];
                } else {
                  vErrors.push(err49);
                }
                errors++;
              }
            }
            if (data17.requestId !== void 0) {
              let data18 = data17.requestId;
              if (typeof data18 === "string") {
                if (!pattern0.test(data18)) {
                  const err50 = { instancePath: instancePath + "/interruption/requestId", schemaPath: "#/definitions/BrowserSessionStateInterruption/properties/requestId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                  if (vErrors === null) {
                    vErrors = [err50];
                  } else {
                    vErrors.push(err50);
                  }
                  errors++;
                }
              } else {
                const err51 = { instancePath: instancePath + "/interruption/requestId", schemaPath: "#/definitions/BrowserSessionStateInterruption/properties/requestId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err51];
                } else {
                  vErrors.push(err51);
                }
                errors++;
              }
            }
            if (data17.status !== void 0) {
              let data19 = data17.status;
              if (typeof data19 !== "string") {
                const err52 = { instancePath: instancePath + "/interruption/status", schemaPath: "#/definitions/BrowserSessionStateInterruption/properties/status/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err52];
                } else {
                  vErrors.push(err52);
                }
                errors++;
              }
              if (!(data19 === "requested" || data19 === "finished")) {
                const err53 = { instancePath: instancePath + "/interruption/status", schemaPath: "#/definitions/BrowserSessionStateInterruption/properties/status/enum", keyword: "enum", params: { allowedValues: schema19.properties.status.enum }, message: "must be equal to one of the allowed values" };
                if (vErrors === null) {
                  vErrors = [err53];
                } else {
                  vErrors.push(err53);
                }
                errors++;
              }
            }
            if (data17.outcomeUnknown !== void 0) {
              if (typeof data17.outcomeUnknown !== "boolean") {
                const err54 = { instancePath: instancePath + "/interruption/outcomeUnknown", schemaPath: "#/definitions/BrowserSessionStateInterruption/properties/outcomeUnknown/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                if (vErrors === null) {
                  vErrors = [err54];
                } else {
                  vErrors.push(err54);
                }
                errors++;
              }
            }
          } else {
            const err55 = { instancePath: instancePath + "/interruption", schemaPath: "#/definitions/BrowserSessionStateInterruption/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err55];
            } else {
              vErrors.push(err55);
            }
            errors++;
          }
        }
        if (data.executionOwner !== void 0) {
          if (typeof data.executionOwner !== "boolean") {
            const err56 = { instancePath: instancePath + "/executionOwner", schemaPath: "#/properties/executionOwner/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
            if (vErrors === null) {
              vErrors = [err56];
            } else {
              vErrors.push(err56);
            }
            errors++;
          }
        }
      } else {
        const err57 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err57];
        } else {
          vErrors.push(err57);
        }
        errors++;
      }
      validate12.errors = vErrors;
      return errors === 0;
    }
    var schema21 = { "type": "object", "properties": { "goalId": { "type": "string", "pattern": "\\S" }, "title": { "type": "string" }, "intent": { "type": "string" }, "currentRunId": { "type": "string", "pattern": "\\S" }, "runStatus": { "$ref": "#/definitions/BrowserRunStatus" }, "currentModelId": { "type": "string", "description": "\u5F53\u524D Goal \u5DF2\u63D0\u4EA4\u7684\u6A21\u578B\u6807\u8BC6\uFF0C\u968F Run \u72B6\u6001\u8BFB\u53D6\uFF1B\u7528\u4E8E\u5728\u6A21\u578B\u76EE\u5F55\u5C1A\u672A\u5C31\u7EEA\u65F6\u663E\u793A\u7ED1\u5B9A\u3002", "pattern": "\\S" }, "supervisor": { "type": "boolean", "description": "\u5F53\u524D Goal \u662F\u5426\u6301\u6709 workspace \u7684 supervisor \u8EAB\u4EFD\u3002" }, "currentRunStepCount": { "type": "integer", "maximum": 9007199254740991, "minimum": 0 }, "currentRunTerminalDetail": { "$ref": "#/definitions/BrowserSessionRunTerminalDetail" }, "execution": { "$ref": "#/definitions/BrowserGoalExecution" }, "continuation": { "$ref": "#/definitions/BrowserGoalContinuation" }, "pendingSteers": { "type": "array", "items": { "$ref": "#/definitions/BrowserPendingSteer" } }, "pendingMessages": { "type": "array", "items": { "$ref": "#/definitions/BrowserPendingMessage" } }, "queue": { "$ref": "#/definitions/BrowserQueueState" }, "interruption": { "$ref": "#/definitions/BrowserInterruption" }, "goalPlan": { "$ref": "#/definitions/BrowserGoalPlan" }, "interaction": { "$ref": "#/definitions/BrowserInteractionView" }, "pendingAction": { "$ref": "#/definitions/BrowserPendingAction" }, "specDrafts": { "type": "array", "items": { "$ref": "#/definitions/BrowserRunSpecDraft" }, "description": "\u5F53\u524D\u4E0E\u5DF2\u5F52\u6863 Run \u5DF2\u63D0\u4EA4\u7684 Spec Mode \u8349\u6848\u6458\u8981\uFF1B\u6309 Run \u987A\u5E8F\u6392\u5217\u3002" }, "history": { "type": "object", "properties": { "messages": { "$ref": "#/definitions/BrowserActivityHistoryMarker" }, "steps": { "$ref": "#/definitions/BrowserActivityHistoryMarker" }, "stages": { "$ref": "#/definitions/BrowserActivityHistoryMarker" } }, "required": ["messages", "steps", "stages"], "additionalProperties": false } }, "required": ["goalId", "intent", "currentRunId", "runStatus", "currentRunStepCount", "history"], "additionalProperties": false, "description": "\u521D\u59CB\u8BFB\u53D6\u548C\u5206\u9875\u4F7F\u7528\u7684\u7A84 Goal \u72B6\u6001\u3002" };
    var schema27 = { "type": "object", "properties": { "available": { "type": "boolean" }, "reason": { "type": "string", "enum": ["not_web_created", "run_not_terminal", "run_settling", "queue_pending"] } }, "required": ["available"], "additionalProperties": false, "description": "Goal \u666E\u901A\u6D88\u606F\u7EED\u63A5\u7684\u53EF\u7528\u6027\u6295\u5F71\u3002" };
    var schema30 = { "type": "object", "properties": { "revision": { "type": "integer", "maximum": 9007199254740991, "minimum": 0 }, "paused": { "type": "boolean" }, "pauseReason": { "type": "string", "enum": ["run_failed", "user_interrupt"] } }, "required": ["revision", "paused"], "additionalProperties": false, "description": "\u6D88\u606F\u961F\u5217\u4FEE\u8BA2\u4E0E\u6682\u505C\u4E8B\u5B9E\u3002" };
    var schema31 = { "type": "object", "properties": { "requestId": { "type": "string", "pattern": "\\S" }, "status": { "type": "string", "enum": ["requested", "finished"] }, "outcomeUnknown": { "type": "boolean" } }, "required": ["requestId", "status"], "additionalProperties": false, "description": "\u5DF2\u53D7\u7406\u7684\u7528\u6237\u7EC8\u6B62\u53CA\u53D6\u6D88\u7ED3\u7B97\u72B6\u6001\u3002" };
    var schema25 = { "type": "string", "enum": ["active", "recoverable", "inactive"], "description": "Run \u8FDB\u7A0B\u6D3B\u52A8\u72B6\u6001\u3002" };
    var schema26 = { "type": "object", "properties": { "mode": { "type": "string", "enum": ["shared", "worktree"], "description": "\u6267\u884C\u4F4D\u7F6E\u7B56\u7565\uFF1A\u672C\u5730\u76EE\u5F55\u6216\u72EC\u7ACB worktree\u3002" }, "root": { "type": "string", "description": "\u8BE5 Goal \u5B9E\u9645\u6267\u884C\u76EE\u5F55\u7684\u7EDD\u5BF9\u8DEF\u5F84\u3002" }, "projectRoot": { "type": "string", "description": "\u521B\u5EFA\u65F6\u6388\u6743\u7684\u9879\u76EE\u76EE\u5F55\u7EDD\u5BF9\u8DEF\u5F84\u3002" } }, "required": ["mode", "root", "projectRoot"], "additionalProperties": false, "description": "\u4E00\u4E2A Goal \u7684\u5B9E\u9645\u6267\u884C\u4F4D\u7F6E\u3002" };
    function validate20(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.state === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "state" }, message: "must have required property 'state'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.committedThroughSequence === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "committedThroughSequence" }, message: "must have required property 'committedThroughSequence'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "state" || key0 === "committedThroughSequence" || key0 === "workspace")) {
            const err2 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
        }
        if (data.state !== void 0) {
          let data0 = data.state;
          if (typeof data0 !== "string") {
            const err3 = { instancePath: instancePath + "/state", schemaPath: "#/definitions/BrowserExecutionState/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
          if (!(data0 === "active" || data0 === "recoverable" || data0 === "inactive")) {
            const err4 = { instancePath: instancePath + "/state", schemaPath: "#/definitions/BrowserExecutionState/enum", keyword: "enum", params: { allowedValues: schema25.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
        }
        if (data.committedThroughSequence !== void 0) {
          let data1 = data.committedThroughSequence;
          if (!(typeof data1 == "number" && isFinite(data1))) {
            const err5 = { instancePath: instancePath + "/committedThroughSequence", schemaPath: "#/properties/committedThroughSequence/type", keyword: "type", params: { type: "number" }, message: "must be number" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
        if (data.workspace !== void 0) {
          let data2 = data.workspace;
          if (data2 && typeof data2 == "object" && !Array.isArray(data2)) {
            if (data2.mode === void 0) {
              const err6 = { instancePath: instancePath + "/workspace", schemaPath: "#/definitions/BrowserGoalWorkspace/required", keyword: "required", params: { missingProperty: "mode" }, message: "must have required property 'mode'" };
              if (vErrors === null) {
                vErrors = [err6];
              } else {
                vErrors.push(err6);
              }
              errors++;
            }
            if (data2.root === void 0) {
              const err7 = { instancePath: instancePath + "/workspace", schemaPath: "#/definitions/BrowserGoalWorkspace/required", keyword: "required", params: { missingProperty: "root" }, message: "must have required property 'root'" };
              if (vErrors === null) {
                vErrors = [err7];
              } else {
                vErrors.push(err7);
              }
              errors++;
            }
            if (data2.projectRoot === void 0) {
              const err8 = { instancePath: instancePath + "/workspace", schemaPath: "#/definitions/BrowserGoalWorkspace/required", keyword: "required", params: { missingProperty: "projectRoot" }, message: "must have required property 'projectRoot'" };
              if (vErrors === null) {
                vErrors = [err8];
              } else {
                vErrors.push(err8);
              }
              errors++;
            }
            for (const key1 in data2) {
              if (!(key1 === "mode" || key1 === "root" || key1 === "projectRoot")) {
                const err9 = { instancePath: instancePath + "/workspace", schemaPath: "#/definitions/BrowserGoalWorkspace/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err9];
                } else {
                  vErrors.push(err9);
                }
                errors++;
              }
            }
            if (data2.mode !== void 0) {
              let data3 = data2.mode;
              if (typeof data3 !== "string") {
                const err10 = { instancePath: instancePath + "/workspace/mode", schemaPath: "#/definitions/BrowserGoalWorkspace/properties/mode/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err10];
                } else {
                  vErrors.push(err10);
                }
                errors++;
              }
              if (!(data3 === "shared" || data3 === "worktree")) {
                const err11 = { instancePath: instancePath + "/workspace/mode", schemaPath: "#/definitions/BrowserGoalWorkspace/properties/mode/enum", keyword: "enum", params: { allowedValues: schema26.properties.mode.enum }, message: "must be equal to one of the allowed values" };
                if (vErrors === null) {
                  vErrors = [err11];
                } else {
                  vErrors.push(err11);
                }
                errors++;
              }
            }
            if (data2.root !== void 0) {
              if (typeof data2.root !== "string") {
                const err12 = { instancePath: instancePath + "/workspace/root", schemaPath: "#/definitions/BrowserGoalWorkspace/properties/root/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err12];
                } else {
                  vErrors.push(err12);
                }
                errors++;
              }
            }
            if (data2.projectRoot !== void 0) {
              if (typeof data2.projectRoot !== "string") {
                const err13 = { instancePath: instancePath + "/workspace/projectRoot", schemaPath: "#/definitions/BrowserGoalWorkspace/properties/projectRoot/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err13];
                } else {
                  vErrors.push(err13);
                }
                errors++;
              }
            }
          } else {
            const err14 = { instancePath: instancePath + "/workspace", schemaPath: "#/definitions/BrowserGoalWorkspace/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err14];
            } else {
              vErrors.push(err14);
            }
            errors++;
          }
        }
      } else {
        const err15 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err15];
        } else {
          vErrors.push(err15);
        }
        errors++;
      }
      validate20.errors = vErrors;
      return errors === 0;
    }
    var schema33 = { "type": "object", "properties": { "id": { "type": "string", "pattern": "\\S" }, "content": { "type": "string" }, "position": { "type": "integer", "maximum": 9007199254740991 }, "status": { "type": "string", "enum": ["pending", "in_progress", "completed", "cancelled"] } }, "required": ["id", "content", "position", "status"], "additionalProperties": false, "description": "\u76EE\u6807\u62C6\u89E3\u8BA1\u5212\u4E2D\u7684\u6761\u76EE\u3002" };
    function validate22(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.revision === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.items === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "items" }, message: "must have required property 'items'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "revision" || key0 === "items")) {
            const err2 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
        }
        if (data.revision !== void 0) {
          let data0 = data.revision;
          if (!(typeof data0 == "number" && (!(data0 % 1) && !isNaN(data0)) && isFinite(data0))) {
            const err3 = { instancePath: instancePath + "/revision", schemaPath: "#/properties/revision/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
          if (typeof data0 == "number" && isFinite(data0)) {
            if (data0 > 9007199254740991 || isNaN(data0)) {
              const err4 = { instancePath: instancePath + "/revision", schemaPath: "#/properties/revision/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err4];
              } else {
                vErrors.push(err4);
              }
              errors++;
            }
          }
        }
        if (data.items !== void 0) {
          let data1 = data.items;
          if (Array.isArray(data1)) {
            const len0 = data1.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data2 = data1[i0];
              if (data2 && typeof data2 == "object" && !Array.isArray(data2)) {
                if (data2.id === void 0) {
                  const err5 = { instancePath: instancePath + "/items/" + i0, schemaPath: "#/definitions/BrowserGoalPlanItem/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                  if (vErrors === null) {
                    vErrors = [err5];
                  } else {
                    vErrors.push(err5);
                  }
                  errors++;
                }
                if (data2.content === void 0) {
                  const err6 = { instancePath: instancePath + "/items/" + i0, schemaPath: "#/definitions/BrowserGoalPlanItem/required", keyword: "required", params: { missingProperty: "content" }, message: "must have required property 'content'" };
                  if (vErrors === null) {
                    vErrors = [err6];
                  } else {
                    vErrors.push(err6);
                  }
                  errors++;
                }
                if (data2.position === void 0) {
                  const err7 = { instancePath: instancePath + "/items/" + i0, schemaPath: "#/definitions/BrowserGoalPlanItem/required", keyword: "required", params: { missingProperty: "position" }, message: "must have required property 'position'" };
                  if (vErrors === null) {
                    vErrors = [err7];
                  } else {
                    vErrors.push(err7);
                  }
                  errors++;
                }
                if (data2.status === void 0) {
                  const err8 = { instancePath: instancePath + "/items/" + i0, schemaPath: "#/definitions/BrowserGoalPlanItem/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
                  if (vErrors === null) {
                    vErrors = [err8];
                  } else {
                    vErrors.push(err8);
                  }
                  errors++;
                }
                for (const key1 in data2) {
                  if (!(key1 === "id" || key1 === "content" || key1 === "position" || key1 === "status")) {
                    const err9 = { instancePath: instancePath + "/items/" + i0, schemaPath: "#/definitions/BrowserGoalPlanItem/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err9];
                    } else {
                      vErrors.push(err9);
                    }
                    errors++;
                  }
                }
                if (data2.id !== void 0) {
                  let data3 = data2.id;
                  if (typeof data3 === "string") {
                    if (!pattern0.test(data3)) {
                      const err10 = { instancePath: instancePath + "/items/" + i0 + "/id", schemaPath: "#/definitions/BrowserGoalPlanItem/properties/id/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err10];
                      } else {
                        vErrors.push(err10);
                      }
                      errors++;
                    }
                  } else {
                    const err11 = { instancePath: instancePath + "/items/" + i0 + "/id", schemaPath: "#/definitions/BrowserGoalPlanItem/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err11];
                    } else {
                      vErrors.push(err11);
                    }
                    errors++;
                  }
                }
                if (data2.content !== void 0) {
                  if (typeof data2.content !== "string") {
                    const err12 = { instancePath: instancePath + "/items/" + i0 + "/content", schemaPath: "#/definitions/BrowserGoalPlanItem/properties/content/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err12];
                    } else {
                      vErrors.push(err12);
                    }
                    errors++;
                  }
                }
                if (data2.position !== void 0) {
                  let data5 = data2.position;
                  if (!(typeof data5 == "number" && (!(data5 % 1) && !isNaN(data5)) && isFinite(data5))) {
                    const err13 = { instancePath: instancePath + "/items/" + i0 + "/position", schemaPath: "#/definitions/BrowserGoalPlanItem/properties/position/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                    if (vErrors === null) {
                      vErrors = [err13];
                    } else {
                      vErrors.push(err13);
                    }
                    errors++;
                  }
                  if (typeof data5 == "number" && isFinite(data5)) {
                    if (data5 > 9007199254740991 || isNaN(data5)) {
                      const err14 = { instancePath: instancePath + "/items/" + i0 + "/position", schemaPath: "#/definitions/BrowserGoalPlanItem/properties/position/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                      if (vErrors === null) {
                        vErrors = [err14];
                      } else {
                        vErrors.push(err14);
                      }
                      errors++;
                    }
                  }
                }
                if (data2.status !== void 0) {
                  let data6 = data2.status;
                  if (typeof data6 !== "string") {
                    const err15 = { instancePath: instancePath + "/items/" + i0 + "/status", schemaPath: "#/definitions/BrowserGoalPlanItem/properties/status/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err15];
                    } else {
                      vErrors.push(err15);
                    }
                    errors++;
                  }
                  if (!(data6 === "pending" || data6 === "in_progress" || data6 === "completed" || data6 === "cancelled")) {
                    const err16 = { instancePath: instancePath + "/items/" + i0 + "/status", schemaPath: "#/definitions/BrowserGoalPlanItem/properties/status/enum", keyword: "enum", params: { allowedValues: schema33.properties.status.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err16];
                    } else {
                      vErrors.push(err16);
                    }
                    errors++;
                  }
                }
              } else {
                const err17 = { instancePath: instancePath + "/items/" + i0, schemaPath: "#/definitions/BrowserGoalPlanItem/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err17];
                } else {
                  vErrors.push(err17);
                }
                errors++;
              }
            }
          } else {
            const err18 = { instancePath: instancePath + "/items", schemaPath: "#/properties/items/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err18];
            } else {
              vErrors.push(err18);
            }
            errors++;
          }
        }
      } else {
        const err19 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err19];
        } else {
          vErrors.push(err19);
        }
        errors++;
      }
      validate22.errors = vErrors;
      return errors === 0;
    }
    var schema34 = { "type": "object", "properties": { "goalId": { "type": "string", "pattern": "\\S" }, "runId": { "type": "string", "pattern": "\\S" }, "kind": { "$ref": "#/definitions/BrowserInteractionKind" }, "interactionId": { "type": "string", "pattern": "\\S" }, "requestId": { "type": "string", "pattern": "\\S" }, "actionId": { "type": "string", "pattern": "\\S" }, "recoveryRef": { "type": "string", "pattern": "\\S" }, "decisions": { "type": "array", "items": { "$ref": "#/definitions/BrowserInteractionDecision" }, "minItems": 1 }, "truncated": { "type": "boolean" } }, "required": ["goalId", "runId", "kind", "interactionId", "decisions", "truncated"], "additionalProperties": false, "description": "\u5F53\u524D\u5DF2\u63D0\u4EA4\u7B49\u5F85\u7684\u7C7B\u578B\u5316\u4EA4\u4E92\u89C6\u56FE\u6458\u8981\u3002" };
    var schema36 = { "type": "string", "enum": ["answer_questions", "reply_to_question", "skip_question", "approve_action", "approve_action_revision", "reject_action", "retry_unknown_action", "decline_unknown_action_retry"], "description": "\u5F53\u524D\u4EA4\u4E92\u5141\u8BB8\u7684\u51B3\u5B9A\u3002" };
    function validate24(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.goalId === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.runId === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.kind === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.interactionId === void 0) {
          const err3 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "interactionId" }, message: "must have required property 'interactionId'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        if (data.decisions === void 0) {
          const err4 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "decisions" }, message: "must have required property 'decisions'" };
          if (vErrors === null) {
            vErrors = [err4];
          } else {
            vErrors.push(err4);
          }
          errors++;
        }
        if (data.truncated === void 0) {
          const err5 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "truncated" }, message: "must have required property 'truncated'" };
          if (vErrors === null) {
            vErrors = [err5];
          } else {
            vErrors.push(err5);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!func2.call(schema34.properties, key0)) {
            const err6 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
        }
        if (data.goalId !== void 0) {
          let data0 = data.goalId;
          if (typeof data0 === "string") {
            if (!pattern0.test(data0)) {
              const err7 = { instancePath: instancePath + "/goalId", schemaPath: "#/properties/goalId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err7];
              } else {
                vErrors.push(err7);
              }
              errors++;
            }
          } else {
            const err8 = { instancePath: instancePath + "/goalId", schemaPath: "#/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
        }
        if (data.runId !== void 0) {
          let data1 = data.runId;
          if (typeof data1 === "string") {
            if (!pattern0.test(data1)) {
              const err9 = { instancePath: instancePath + "/runId", schemaPath: "#/properties/runId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err9];
              } else {
                vErrors.push(err9);
              }
              errors++;
            }
          } else {
            const err10 = { instancePath: instancePath + "/runId", schemaPath: "#/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err10];
            } else {
              vErrors.push(err10);
            }
            errors++;
          }
        }
        if (data.kind !== void 0) {
          let data2 = data.kind;
          if (typeof data2 !== "string") {
            const err11 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/BrowserInteractionKind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err11];
            } else {
              vErrors.push(err11);
            }
            errors++;
          }
          if (!(data2 === "question" || data2 === "action_approval" || data2 === "action_recovery")) {
            const err12 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/BrowserInteractionKind/enum", keyword: "enum", params: { allowedValues: schema16.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err12];
            } else {
              vErrors.push(err12);
            }
            errors++;
          }
        }
        if (data.interactionId !== void 0) {
          let data3 = data.interactionId;
          if (typeof data3 === "string") {
            if (!pattern0.test(data3)) {
              const err13 = { instancePath: instancePath + "/interactionId", schemaPath: "#/properties/interactionId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err13];
              } else {
                vErrors.push(err13);
              }
              errors++;
            }
          } else {
            const err14 = { instancePath: instancePath + "/interactionId", schemaPath: "#/properties/interactionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err14];
            } else {
              vErrors.push(err14);
            }
            errors++;
          }
        }
        if (data.requestId !== void 0) {
          let data4 = data.requestId;
          if (typeof data4 === "string") {
            if (!pattern0.test(data4)) {
              const err15 = { instancePath: instancePath + "/requestId", schemaPath: "#/properties/requestId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err15];
              } else {
                vErrors.push(err15);
              }
              errors++;
            }
          } else {
            const err16 = { instancePath: instancePath + "/requestId", schemaPath: "#/properties/requestId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err16];
            } else {
              vErrors.push(err16);
            }
            errors++;
          }
        }
        if (data.actionId !== void 0) {
          let data5 = data.actionId;
          if (typeof data5 === "string") {
            if (!pattern0.test(data5)) {
              const err17 = { instancePath: instancePath + "/actionId", schemaPath: "#/properties/actionId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err17];
              } else {
                vErrors.push(err17);
              }
              errors++;
            }
          } else {
            const err18 = { instancePath: instancePath + "/actionId", schemaPath: "#/properties/actionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err18];
            } else {
              vErrors.push(err18);
            }
            errors++;
          }
        }
        if (data.recoveryRef !== void 0) {
          let data6 = data.recoveryRef;
          if (typeof data6 === "string") {
            if (!pattern0.test(data6)) {
              const err19 = { instancePath: instancePath + "/recoveryRef", schemaPath: "#/properties/recoveryRef/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err19];
              } else {
                vErrors.push(err19);
              }
              errors++;
            }
          } else {
            const err20 = { instancePath: instancePath + "/recoveryRef", schemaPath: "#/properties/recoveryRef/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err20];
            } else {
              vErrors.push(err20);
            }
            errors++;
          }
        }
        if (data.decisions !== void 0) {
          let data7 = data.decisions;
          if (Array.isArray(data7)) {
            if (data7.length < 1) {
              const err21 = { instancePath: instancePath + "/decisions", schemaPath: "#/properties/decisions/minItems", keyword: "minItems", params: { limit: 1 }, message: "must NOT have fewer than 1 items" };
              if (vErrors === null) {
                vErrors = [err21];
              } else {
                vErrors.push(err21);
              }
              errors++;
            }
            const len0 = data7.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data8 = data7[i0];
              if (typeof data8 !== "string") {
                const err22 = { instancePath: instancePath + "/decisions/" + i0, schemaPath: "#/definitions/BrowserInteractionDecision/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err22];
                } else {
                  vErrors.push(err22);
                }
                errors++;
              }
              if (!(data8 === "answer_questions" || data8 === "reply_to_question" || data8 === "skip_question" || data8 === "approve_action" || data8 === "approve_action_revision" || data8 === "reject_action" || data8 === "retry_unknown_action" || data8 === "decline_unknown_action_retry")) {
                const err23 = { instancePath: instancePath + "/decisions/" + i0, schemaPath: "#/definitions/BrowserInteractionDecision/enum", keyword: "enum", params: { allowedValues: schema36.enum }, message: "must be equal to one of the allowed values" };
                if (vErrors === null) {
                  vErrors = [err23];
                } else {
                  vErrors.push(err23);
                }
                errors++;
              }
            }
          } else {
            const err24 = { instancePath: instancePath + "/decisions", schemaPath: "#/properties/decisions/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err24];
            } else {
              vErrors.push(err24);
            }
            errors++;
          }
        }
        if (data.truncated !== void 0) {
          if (typeof data.truncated !== "boolean") {
            const err25 = { instancePath: instancePath + "/truncated", schemaPath: "#/properties/truncated/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
            if (vErrors === null) {
              vErrors = [err25];
            } else {
              vErrors.push(err25);
            }
            errors++;
          }
        }
      } else {
        const err26 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err26];
        } else {
          vErrors.push(err26);
        }
        errors++;
      }
      validate24.errors = vErrors;
      return errors === 0;
    }
    var schema37 = { "type": "object", "properties": { "actionId": { "type": "string", "pattern": "\\S" }, "toolId": { "type": "string", "pattern": "\\S" }, "status": { "type": "string", "enum": ["approved", "awaiting_approval", "outcome_unknown"] }, "inputSummary": { "type": "string" }, "inputPreview": { "type": "string" }, "inputPreviewTruncated": { "type": "boolean" }, "targetPath": { "type": "string" }, "approvalKind": { "type": "string", "enum": ["tool", "sandbox"] }, "sandboxReview": { "$ref": "#/definitions/BrowserSandboxReview" }, "parentProgram": { "$ref": "#/definitions/BrowserParentProgram" } }, "required": ["actionId", "toolId", "status", "inputPreview", "inputPreviewTruncated"], "additionalProperties": false, "description": "\u5F85\u7528\u6237\u5BA1\u6279\u7684\u5DE5\u5177\u6216\u6C99\u7BB1 Action \u89C6\u56FE\u3002" };
    var schema38 = { "type": "object", "properties": { "extraFiles": { "type": "array", "items": { "$ref": "#/definitions/BrowserPermissionExtraFile" } }, "network": { "type": "string", "enum": ["none", "all_outbound"] }, "networkNotice": { "type": "string" } }, "required": ["extraFiles", "network"], "additionalProperties": false, "description": "\u6C99\u7BB1\u6743\u9650\u5BA1\u9605\u6458\u8981\u3002" };
    var schema39 = { "type": "object", "properties": { "canonicalPath": { "type": "string", "pattern": "\\S" }, "access": { "type": "string", "enum": ["read", "write"] }, "kind": { "type": "string", "enum": ["file", "directory_tree"] } }, "required": ["canonicalPath", "access", "kind"], "additionalProperties": false, "description": "\u6743\u9650\u8FB9\u754C\u4E2D\u7684\u5355\u4E2A\u5916\u90E8\u6587\u4EF6/\u76EE\u5F55\u6761\u76EE\u3002" };
    function validate27(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.extraFiles === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "extraFiles" }, message: "must have required property 'extraFiles'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.network === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "network" }, message: "must have required property 'network'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "extraFiles" || key0 === "network" || key0 === "networkNotice")) {
            const err2 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
        }
        if (data.extraFiles !== void 0) {
          let data0 = data.extraFiles;
          if (Array.isArray(data0)) {
            const len0 = data0.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data1 = data0[i0];
              if (data1 && typeof data1 == "object" && !Array.isArray(data1)) {
                if (data1.canonicalPath === void 0) {
                  const err3 = { instancePath: instancePath + "/extraFiles/" + i0, schemaPath: "#/definitions/BrowserPermissionExtraFile/required", keyword: "required", params: { missingProperty: "canonicalPath" }, message: "must have required property 'canonicalPath'" };
                  if (vErrors === null) {
                    vErrors = [err3];
                  } else {
                    vErrors.push(err3);
                  }
                  errors++;
                }
                if (data1.access === void 0) {
                  const err4 = { instancePath: instancePath + "/extraFiles/" + i0, schemaPath: "#/definitions/BrowserPermissionExtraFile/required", keyword: "required", params: { missingProperty: "access" }, message: "must have required property 'access'" };
                  if (vErrors === null) {
                    vErrors = [err4];
                  } else {
                    vErrors.push(err4);
                  }
                  errors++;
                }
                if (data1.kind === void 0) {
                  const err5 = { instancePath: instancePath + "/extraFiles/" + i0, schemaPath: "#/definitions/BrowserPermissionExtraFile/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                  if (vErrors === null) {
                    vErrors = [err5];
                  } else {
                    vErrors.push(err5);
                  }
                  errors++;
                }
                for (const key1 in data1) {
                  if (!(key1 === "canonicalPath" || key1 === "access" || key1 === "kind")) {
                    const err6 = { instancePath: instancePath + "/extraFiles/" + i0, schemaPath: "#/definitions/BrowserPermissionExtraFile/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err6];
                    } else {
                      vErrors.push(err6);
                    }
                    errors++;
                  }
                }
                if (data1.canonicalPath !== void 0) {
                  let data2 = data1.canonicalPath;
                  if (typeof data2 === "string") {
                    if (!pattern0.test(data2)) {
                      const err7 = { instancePath: instancePath + "/extraFiles/" + i0 + "/canonicalPath", schemaPath: "#/definitions/BrowserPermissionExtraFile/properties/canonicalPath/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err7];
                      } else {
                        vErrors.push(err7);
                      }
                      errors++;
                    }
                  } else {
                    const err8 = { instancePath: instancePath + "/extraFiles/" + i0 + "/canonicalPath", schemaPath: "#/definitions/BrowserPermissionExtraFile/properties/canonicalPath/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err8];
                    } else {
                      vErrors.push(err8);
                    }
                    errors++;
                  }
                }
                if (data1.access !== void 0) {
                  let data3 = data1.access;
                  if (typeof data3 !== "string") {
                    const err9 = { instancePath: instancePath + "/extraFiles/" + i0 + "/access", schemaPath: "#/definitions/BrowserPermissionExtraFile/properties/access/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err9];
                    } else {
                      vErrors.push(err9);
                    }
                    errors++;
                  }
                  if (!(data3 === "read" || data3 === "write")) {
                    const err10 = { instancePath: instancePath + "/extraFiles/" + i0 + "/access", schemaPath: "#/definitions/BrowserPermissionExtraFile/properties/access/enum", keyword: "enum", params: { allowedValues: schema39.properties.access.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err10];
                    } else {
                      vErrors.push(err10);
                    }
                    errors++;
                  }
                }
                if (data1.kind !== void 0) {
                  let data4 = data1.kind;
                  if (typeof data4 !== "string") {
                    const err11 = { instancePath: instancePath + "/extraFiles/" + i0 + "/kind", schemaPath: "#/definitions/BrowserPermissionExtraFile/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err11];
                    } else {
                      vErrors.push(err11);
                    }
                    errors++;
                  }
                  if (!(data4 === "file" || data4 === "directory_tree")) {
                    const err12 = { instancePath: instancePath + "/extraFiles/" + i0 + "/kind", schemaPath: "#/definitions/BrowserPermissionExtraFile/properties/kind/enum", keyword: "enum", params: { allowedValues: schema39.properties.kind.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err12];
                    } else {
                      vErrors.push(err12);
                    }
                    errors++;
                  }
                }
              } else {
                const err13 = { instancePath: instancePath + "/extraFiles/" + i0, schemaPath: "#/definitions/BrowserPermissionExtraFile/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err13];
                } else {
                  vErrors.push(err13);
                }
                errors++;
              }
            }
          } else {
            const err14 = { instancePath: instancePath + "/extraFiles", schemaPath: "#/properties/extraFiles/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err14];
            } else {
              vErrors.push(err14);
            }
            errors++;
          }
        }
        if (data.network !== void 0) {
          let data5 = data.network;
          if (typeof data5 !== "string") {
            const err15 = { instancePath: instancePath + "/network", schemaPath: "#/properties/network/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err15];
            } else {
              vErrors.push(err15);
            }
            errors++;
          }
          if (!(data5 === "none" || data5 === "all_outbound")) {
            const err16 = { instancePath: instancePath + "/network", schemaPath: "#/properties/network/enum", keyword: "enum", params: { allowedValues: schema38.properties.network.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err16];
            } else {
              vErrors.push(err16);
            }
            errors++;
          }
        }
        if (data.networkNotice !== void 0) {
          if (typeof data.networkNotice !== "string") {
            const err17 = { instancePath: instancePath + "/networkNotice", schemaPath: "#/properties/networkNotice/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err17];
            } else {
              vErrors.push(err17);
            }
            errors++;
          }
        }
      } else {
        const err18 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err18];
        } else {
          vErrors.push(err18);
        }
        errors++;
      }
      validate27.errors = vErrors;
      return errors === 0;
    }
    function validate26(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.actionId === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "actionId" }, message: "must have required property 'actionId'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.toolId === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "toolId" }, message: "must have required property 'toolId'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.status === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.inputPreview === void 0) {
          const err3 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "inputPreview" }, message: "must have required property 'inputPreview'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        if (data.inputPreviewTruncated === void 0) {
          const err4 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "inputPreviewTruncated" }, message: "must have required property 'inputPreviewTruncated'" };
          if (vErrors === null) {
            vErrors = [err4];
          } else {
            vErrors.push(err4);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!func2.call(schema37.properties, key0)) {
            const err5 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
        if (data.actionId !== void 0) {
          let data0 = data.actionId;
          if (typeof data0 === "string") {
            if (!pattern0.test(data0)) {
              const err6 = { instancePath: instancePath + "/actionId", schemaPath: "#/properties/actionId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err6];
              } else {
                vErrors.push(err6);
              }
              errors++;
            }
          } else {
            const err7 = { instancePath: instancePath + "/actionId", schemaPath: "#/properties/actionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
        }
        if (data.toolId !== void 0) {
          let data1 = data.toolId;
          if (typeof data1 === "string") {
            if (!pattern0.test(data1)) {
              const err8 = { instancePath: instancePath + "/toolId", schemaPath: "#/properties/toolId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err8];
              } else {
                vErrors.push(err8);
              }
              errors++;
            }
          } else {
            const err9 = { instancePath: instancePath + "/toolId", schemaPath: "#/properties/toolId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err9];
            } else {
              vErrors.push(err9);
            }
            errors++;
          }
        }
        if (data.status !== void 0) {
          let data2 = data.status;
          if (typeof data2 !== "string") {
            const err10 = { instancePath: instancePath + "/status", schemaPath: "#/properties/status/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err10];
            } else {
              vErrors.push(err10);
            }
            errors++;
          }
          if (!(data2 === "approved" || data2 === "awaiting_approval" || data2 === "outcome_unknown")) {
            const err11 = { instancePath: instancePath + "/status", schemaPath: "#/properties/status/enum", keyword: "enum", params: { allowedValues: schema37.properties.status.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err11];
            } else {
              vErrors.push(err11);
            }
            errors++;
          }
        }
        if (data.inputSummary !== void 0) {
          if (typeof data.inputSummary !== "string") {
            const err12 = { instancePath: instancePath + "/inputSummary", schemaPath: "#/properties/inputSummary/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err12];
            } else {
              vErrors.push(err12);
            }
            errors++;
          }
        }
        if (data.inputPreview !== void 0) {
          if (typeof data.inputPreview !== "string") {
            const err13 = { instancePath: instancePath + "/inputPreview", schemaPath: "#/properties/inputPreview/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err13];
            } else {
              vErrors.push(err13);
            }
            errors++;
          }
        }
        if (data.inputPreviewTruncated !== void 0) {
          if (typeof data.inputPreviewTruncated !== "boolean") {
            const err14 = { instancePath: instancePath + "/inputPreviewTruncated", schemaPath: "#/properties/inputPreviewTruncated/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
            if (vErrors === null) {
              vErrors = [err14];
            } else {
              vErrors.push(err14);
            }
            errors++;
          }
        }
        if (data.targetPath !== void 0) {
          if (typeof data.targetPath !== "string") {
            const err15 = { instancePath: instancePath + "/targetPath", schemaPath: "#/properties/targetPath/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err15];
            } else {
              vErrors.push(err15);
            }
            errors++;
          }
        }
        if (data.approvalKind !== void 0) {
          let data7 = data.approvalKind;
          if (typeof data7 !== "string") {
            const err16 = { instancePath: instancePath + "/approvalKind", schemaPath: "#/properties/approvalKind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err16];
            } else {
              vErrors.push(err16);
            }
            errors++;
          }
          if (!(data7 === "tool" || data7 === "sandbox")) {
            const err17 = { instancePath: instancePath + "/approvalKind", schemaPath: "#/properties/approvalKind/enum", keyword: "enum", params: { allowedValues: schema37.properties.approvalKind.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err17];
            } else {
              vErrors.push(err17);
            }
            errors++;
          }
        }
        if (data.sandboxReview !== void 0) {
          if (!validate27(data.sandboxReview, { instancePath: instancePath + "/sandboxReview", parentData: data, parentDataProperty: "sandboxReview", rootData })) {
            vErrors = vErrors === null ? validate27.errors : vErrors.concat(validate27.errors);
            errors = vErrors.length;
          }
        }
        if (data.parentProgram !== void 0) {
          let data9 = data.parentProgram;
          if (data9 && typeof data9 == "object" && !Array.isArray(data9)) {
            if (data9.actionId === void 0) {
              const err18 = { instancePath: instancePath + "/parentProgram", schemaPath: "#/definitions/BrowserParentProgram/required", keyword: "required", params: { missingProperty: "actionId" }, message: "must have required property 'actionId'" };
              if (vErrors === null) {
                vErrors = [err18];
              } else {
                vErrors.push(err18);
              }
              errors++;
            }
            if (data9.callNumber === void 0) {
              const err19 = { instancePath: instancePath + "/parentProgram", schemaPath: "#/definitions/BrowserParentProgram/required", keyword: "required", params: { missingProperty: "callNumber" }, message: "must have required property 'callNumber'" };
              if (vErrors === null) {
                vErrors = [err19];
              } else {
                vErrors.push(err19);
              }
              errors++;
            }
            for (const key1 in data9) {
              if (!(key1 === "actionId" || key1 === "callNumber")) {
                const err20 = { instancePath: instancePath + "/parentProgram", schemaPath: "#/definitions/BrowserParentProgram/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err20];
                } else {
                  vErrors.push(err20);
                }
                errors++;
              }
            }
            if (data9.actionId !== void 0) {
              let data10 = data9.actionId;
              if (typeof data10 === "string") {
                if (!pattern0.test(data10)) {
                  const err21 = { instancePath: instancePath + "/parentProgram/actionId", schemaPath: "#/definitions/BrowserParentProgram/properties/actionId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                  if (vErrors === null) {
                    vErrors = [err21];
                  } else {
                    vErrors.push(err21);
                  }
                  errors++;
                }
              } else {
                const err22 = { instancePath: instancePath + "/parentProgram/actionId", schemaPath: "#/definitions/BrowserParentProgram/properties/actionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err22];
                } else {
                  vErrors.push(err22);
                }
                errors++;
              }
            }
            if (data9.callNumber !== void 0) {
              let data11 = data9.callNumber;
              if (!(typeof data11 == "number" && (!(data11 % 1) && !isNaN(data11)) && isFinite(data11))) {
                const err23 = { instancePath: instancePath + "/parentProgram/callNumber", schemaPath: "#/definitions/BrowserParentProgram/properties/callNumber/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                if (vErrors === null) {
                  vErrors = [err23];
                } else {
                  vErrors.push(err23);
                }
                errors++;
              }
              if (typeof data11 == "number" && isFinite(data11)) {
                if (data11 > 9007199254740991 || isNaN(data11)) {
                  const err24 = { instancePath: instancePath + "/parentProgram/callNumber", schemaPath: "#/definitions/BrowserParentProgram/properties/callNumber/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                  if (vErrors === null) {
                    vErrors = [err24];
                  } else {
                    vErrors.push(err24);
                  }
                  errors++;
                }
                if (data11 < 1 || isNaN(data11)) {
                  const err25 = { instancePath: instancePath + "/parentProgram/callNumber", schemaPath: "#/definitions/BrowserParentProgram/properties/callNumber/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
                  if (vErrors === null) {
                    vErrors = [err25];
                  } else {
                    vErrors.push(err25);
                  }
                  errors++;
                }
              }
            }
          } else {
            const err26 = { instancePath: instancePath + "/parentProgram", schemaPath: "#/definitions/BrowserParentProgram/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err26];
            } else {
              vErrors.push(err26);
            }
            errors++;
          }
        }
      } else {
        const err27 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err27];
        } else {
          vErrors.push(err27);
        }
        errors++;
      }
      validate26.errors = vErrors;
      return errors === 0;
    }
    function validate19(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.goalId === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.intent === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "intent" }, message: "must have required property 'intent'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.currentRunId === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "currentRunId" }, message: "must have required property 'currentRunId'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.runStatus === void 0) {
          const err3 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "runStatus" }, message: "must have required property 'runStatus'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        if (data.currentRunStepCount === void 0) {
          const err4 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "currentRunStepCount" }, message: "must have required property 'currentRunStepCount'" };
          if (vErrors === null) {
            vErrors = [err4];
          } else {
            vErrors.push(err4);
          }
          errors++;
        }
        if (data.history === void 0) {
          const err5 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "history" }, message: "must have required property 'history'" };
          if (vErrors === null) {
            vErrors = [err5];
          } else {
            vErrors.push(err5);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!func2.call(schema21.properties, key0)) {
            const err6 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
        }
        if (data.goalId !== void 0) {
          let data0 = data.goalId;
          if (typeof data0 === "string") {
            if (!pattern0.test(data0)) {
              const err7 = { instancePath: instancePath + "/goalId", schemaPath: "#/properties/goalId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err7];
              } else {
                vErrors.push(err7);
              }
              errors++;
            }
          } else {
            const err8 = { instancePath: instancePath + "/goalId", schemaPath: "#/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
        }
        if (data.title !== void 0) {
          if (typeof data.title !== "string") {
            const err9 = { instancePath: instancePath + "/title", schemaPath: "#/properties/title/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err9];
            } else {
              vErrors.push(err9);
            }
            errors++;
          }
        }
        if (data.intent !== void 0) {
          if (typeof data.intent !== "string") {
            const err10 = { instancePath: instancePath + "/intent", schemaPath: "#/properties/intent/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err10];
            } else {
              vErrors.push(err10);
            }
            errors++;
          }
        }
        if (data.currentRunId !== void 0) {
          let data3 = data.currentRunId;
          if (typeof data3 === "string") {
            if (!pattern0.test(data3)) {
              const err11 = { instancePath: instancePath + "/currentRunId", schemaPath: "#/properties/currentRunId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err11];
              } else {
                vErrors.push(err11);
              }
              errors++;
            }
          } else {
            const err12 = { instancePath: instancePath + "/currentRunId", schemaPath: "#/properties/currentRunId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err12];
            } else {
              vErrors.push(err12);
            }
            errors++;
          }
        }
        if (data.runStatus !== void 0) {
          let data4 = data.runStatus;
          if (typeof data4 !== "string") {
            const err13 = { instancePath: instancePath + "/runStatus", schemaPath: "#/definitions/BrowserRunStatus/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err13];
            } else {
              vErrors.push(err13);
            }
            errors++;
          }
          if (!(data4 === "created" || data4 === "running" || data4 === "waiting" || data4 === "completed" || data4 === "failed" || data4 === "cancelled")) {
            const err14 = { instancePath: instancePath + "/runStatus", schemaPath: "#/definitions/BrowserRunStatus/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err14];
            } else {
              vErrors.push(err14);
            }
            errors++;
          }
        }
        if (data.currentModelId !== void 0) {
          let data5 = data.currentModelId;
          if (typeof data5 === "string") {
            if (!pattern0.test(data5)) {
              const err15 = { instancePath: instancePath + "/currentModelId", schemaPath: "#/properties/currentModelId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err15];
              } else {
                vErrors.push(err15);
              }
              errors++;
            }
          } else {
            const err16 = { instancePath: instancePath + "/currentModelId", schemaPath: "#/properties/currentModelId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err16];
            } else {
              vErrors.push(err16);
            }
            errors++;
          }
        }
        if (data.supervisor !== void 0) {
          if (typeof data.supervisor !== "boolean") {
            const err17 = { instancePath: instancePath + "/supervisor", schemaPath: "#/properties/supervisor/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
            if (vErrors === null) {
              vErrors = [err17];
            } else {
              vErrors.push(err17);
            }
            errors++;
          }
        }
        if (data.currentRunStepCount !== void 0) {
          let data7 = data.currentRunStepCount;
          if (!(typeof data7 == "number" && (!(data7 % 1) && !isNaN(data7)) && isFinite(data7))) {
            const err18 = { instancePath: instancePath + "/currentRunStepCount", schemaPath: "#/properties/currentRunStepCount/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err18];
            } else {
              vErrors.push(err18);
            }
            errors++;
          }
          if (typeof data7 == "number" && isFinite(data7)) {
            if (data7 > 9007199254740991 || isNaN(data7)) {
              const err19 = { instancePath: instancePath + "/currentRunStepCount", schemaPath: "#/properties/currentRunStepCount/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err19];
              } else {
                vErrors.push(err19);
              }
              errors++;
            }
            if (data7 < 0 || isNaN(data7)) {
              const err20 = { instancePath: instancePath + "/currentRunStepCount", schemaPath: "#/properties/currentRunStepCount/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err20];
              } else {
                vErrors.push(err20);
              }
              errors++;
            }
          }
        }
        if (data.currentRunTerminalDetail !== void 0) {
          let data8 = data.currentRunTerminalDetail;
          if (data8 && typeof data8 == "object" && !Array.isArray(data8)) {
            if (data8.message === void 0) {
              const err21 = { instancePath: instancePath + "/currentRunTerminalDetail", schemaPath: "#/definitions/BrowserSessionRunTerminalDetail/required", keyword: "required", params: { missingProperty: "message" }, message: "must have required property 'message'" };
              if (vErrors === null) {
                vErrors = [err21];
              } else {
                vErrors.push(err21);
              }
              errors++;
            }
            for (const key1 in data8) {
              if (!(key1 === "code" || key1 === "message")) {
                const err22 = { instancePath: instancePath + "/currentRunTerminalDetail", schemaPath: "#/definitions/BrowserSessionRunTerminalDetail/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err22];
                } else {
                  vErrors.push(err22);
                }
                errors++;
              }
            }
            if (data8.code !== void 0) {
              if (typeof data8.code !== "string") {
                const err23 = { instancePath: instancePath + "/currentRunTerminalDetail/code", schemaPath: "#/definitions/BrowserSessionRunTerminalDetail/properties/code/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err23];
                } else {
                  vErrors.push(err23);
                }
                errors++;
              }
            }
            if (data8.message !== void 0) {
              if (typeof data8.message !== "string") {
                const err24 = { instancePath: instancePath + "/currentRunTerminalDetail/message", schemaPath: "#/definitions/BrowserSessionRunTerminalDetail/properties/message/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err24];
                } else {
                  vErrors.push(err24);
                }
                errors++;
              }
            }
          } else {
            const err25 = { instancePath: instancePath + "/currentRunTerminalDetail", schemaPath: "#/definitions/BrowserSessionRunTerminalDetail/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err25];
            } else {
              vErrors.push(err25);
            }
            errors++;
          }
        }
        if (data.execution !== void 0) {
          if (!validate20(data.execution, { instancePath: instancePath + "/execution", parentData: data, parentDataProperty: "execution", rootData })) {
            vErrors = vErrors === null ? validate20.errors : vErrors.concat(validate20.errors);
            errors = vErrors.length;
          }
        }
        if (data.continuation !== void 0) {
          let data12 = data.continuation;
          if (data12 && typeof data12 == "object" && !Array.isArray(data12)) {
            if (data12.available === void 0) {
              const err26 = { instancePath: instancePath + "/continuation", schemaPath: "#/definitions/BrowserGoalContinuation/required", keyword: "required", params: { missingProperty: "available" }, message: "must have required property 'available'" };
              if (vErrors === null) {
                vErrors = [err26];
              } else {
                vErrors.push(err26);
              }
              errors++;
            }
            for (const key2 in data12) {
              if (!(key2 === "available" || key2 === "reason")) {
                const err27 = { instancePath: instancePath + "/continuation", schemaPath: "#/definitions/BrowserGoalContinuation/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err27];
                } else {
                  vErrors.push(err27);
                }
                errors++;
              }
            }
            if (data12.available !== void 0) {
              if (typeof data12.available !== "boolean") {
                const err28 = { instancePath: instancePath + "/continuation/available", schemaPath: "#/definitions/BrowserGoalContinuation/properties/available/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                if (vErrors === null) {
                  vErrors = [err28];
                } else {
                  vErrors.push(err28);
                }
                errors++;
              }
            }
            if (data12.reason !== void 0) {
              let data14 = data12.reason;
              if (typeof data14 !== "string") {
                const err29 = { instancePath: instancePath + "/continuation/reason", schemaPath: "#/definitions/BrowserGoalContinuation/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err29];
                } else {
                  vErrors.push(err29);
                }
                errors++;
              }
              if (!(data14 === "not_web_created" || data14 === "run_not_terminal" || data14 === "run_settling" || data14 === "queue_pending")) {
                const err30 = { instancePath: instancePath + "/continuation/reason", schemaPath: "#/definitions/BrowserGoalContinuation/properties/reason/enum", keyword: "enum", params: { allowedValues: schema27.properties.reason.enum }, message: "must be equal to one of the allowed values" };
                if (vErrors === null) {
                  vErrors = [err30];
                } else {
                  vErrors.push(err30);
                }
                errors++;
              }
            }
          } else {
            const err31 = { instancePath: instancePath + "/continuation", schemaPath: "#/definitions/BrowserGoalContinuation/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err31];
            } else {
              vErrors.push(err31);
            }
            errors++;
          }
        }
        if (data.pendingSteers !== void 0) {
          let data15 = data.pendingSteers;
          if (Array.isArray(data15)) {
            const len0 = data15.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data16 = data15[i0];
              if (data16 && typeof data16 == "object" && !Array.isArray(data16)) {
                if (data16.messageId === void 0) {
                  const err32 = { instancePath: instancePath + "/pendingSteers/" + i0, schemaPath: "#/definitions/BrowserPendingSteer/required", keyword: "required", params: { missingProperty: "messageId" }, message: "must have required property 'messageId'" };
                  if (vErrors === null) {
                    vErrors = [err32];
                  } else {
                    vErrors.push(err32);
                  }
                  errors++;
                }
                if (data16.content === void 0) {
                  const err33 = { instancePath: instancePath + "/pendingSteers/" + i0, schemaPath: "#/definitions/BrowserPendingSteer/required", keyword: "required", params: { missingProperty: "content" }, message: "must have required property 'content'" };
                  if (vErrors === null) {
                    vErrors = [err33];
                  } else {
                    vErrors.push(err33);
                  }
                  errors++;
                }
                for (const key3 in data16) {
                  if (!(key3 === "messageId" || key3 === "content")) {
                    const err34 = { instancePath: instancePath + "/pendingSteers/" + i0, schemaPath: "#/definitions/BrowserPendingSteer/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err34];
                    } else {
                      vErrors.push(err34);
                    }
                    errors++;
                  }
                }
                if (data16.messageId !== void 0) {
                  let data17 = data16.messageId;
                  if (typeof data17 === "string") {
                    if (!pattern0.test(data17)) {
                      const err35 = { instancePath: instancePath + "/pendingSteers/" + i0 + "/messageId", schemaPath: "#/definitions/BrowserPendingSteer/properties/messageId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err35];
                      } else {
                        vErrors.push(err35);
                      }
                      errors++;
                    }
                  } else {
                    const err36 = { instancePath: instancePath + "/pendingSteers/" + i0 + "/messageId", schemaPath: "#/definitions/BrowserPendingSteer/properties/messageId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err36];
                    } else {
                      vErrors.push(err36);
                    }
                    errors++;
                  }
                }
                if (data16.content !== void 0) {
                  if (typeof data16.content !== "string") {
                    const err37 = { instancePath: instancePath + "/pendingSteers/" + i0 + "/content", schemaPath: "#/definitions/BrowserPendingSteer/properties/content/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err37];
                    } else {
                      vErrors.push(err37);
                    }
                    errors++;
                  }
                }
              } else {
                const err38 = { instancePath: instancePath + "/pendingSteers/" + i0, schemaPath: "#/definitions/BrowserPendingSteer/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err38];
                } else {
                  vErrors.push(err38);
                }
                errors++;
              }
            }
          } else {
            const err39 = { instancePath: instancePath + "/pendingSteers", schemaPath: "#/properties/pendingSteers/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err39];
            } else {
              vErrors.push(err39);
            }
            errors++;
          }
        }
        if (data.pendingMessages !== void 0) {
          let data19 = data.pendingMessages;
          if (Array.isArray(data19)) {
            const len1 = data19.length;
            for (let i1 = 0; i1 < len1; i1++) {
              let data20 = data19[i1];
              if (data20 && typeof data20 == "object" && !Array.isArray(data20)) {
                if (data20.inputId === void 0) {
                  const err40 = { instancePath: instancePath + "/pendingMessages/" + i1, schemaPath: "#/definitions/BrowserPendingMessage/required", keyword: "required", params: { missingProperty: "inputId" }, message: "must have required property 'inputId'" };
                  if (vErrors === null) {
                    vErrors = [err40];
                  } else {
                    vErrors.push(err40);
                  }
                  errors++;
                }
                if (data20.content === void 0) {
                  const err41 = { instancePath: instancePath + "/pendingMessages/" + i1, schemaPath: "#/definitions/BrowserPendingMessage/required", keyword: "required", params: { missingProperty: "content" }, message: "must have required property 'content'" };
                  if (vErrors === null) {
                    vErrors = [err41];
                  } else {
                    vErrors.push(err41);
                  }
                  errors++;
                }
                for (const key4 in data20) {
                  if (!(key4 === "inputId" || key4 === "content")) {
                    const err42 = { instancePath: instancePath + "/pendingMessages/" + i1, schemaPath: "#/definitions/BrowserPendingMessage/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key4 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err42];
                    } else {
                      vErrors.push(err42);
                    }
                    errors++;
                  }
                }
                if (data20.inputId !== void 0) {
                  let data21 = data20.inputId;
                  if (typeof data21 === "string") {
                    if (!pattern0.test(data21)) {
                      const err43 = { instancePath: instancePath + "/pendingMessages/" + i1 + "/inputId", schemaPath: "#/definitions/BrowserPendingMessage/properties/inputId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err43];
                      } else {
                        vErrors.push(err43);
                      }
                      errors++;
                    }
                  } else {
                    const err44 = { instancePath: instancePath + "/pendingMessages/" + i1 + "/inputId", schemaPath: "#/definitions/BrowserPendingMessage/properties/inputId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err44];
                    } else {
                      vErrors.push(err44);
                    }
                    errors++;
                  }
                }
                if (data20.content !== void 0) {
                  if (typeof data20.content !== "string") {
                    const err45 = { instancePath: instancePath + "/pendingMessages/" + i1 + "/content", schemaPath: "#/definitions/BrowserPendingMessage/properties/content/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err45];
                    } else {
                      vErrors.push(err45);
                    }
                    errors++;
                  }
                }
              } else {
                const err46 = { instancePath: instancePath + "/pendingMessages/" + i1, schemaPath: "#/definitions/BrowserPendingMessage/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err46];
                } else {
                  vErrors.push(err46);
                }
                errors++;
              }
            }
          } else {
            const err47 = { instancePath: instancePath + "/pendingMessages", schemaPath: "#/properties/pendingMessages/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err47];
            } else {
              vErrors.push(err47);
            }
            errors++;
          }
        }
        if (data.queue !== void 0) {
          let data23 = data.queue;
          if (data23 && typeof data23 == "object" && !Array.isArray(data23)) {
            if (data23.revision === void 0) {
              const err48 = { instancePath: instancePath + "/queue", schemaPath: "#/definitions/BrowserQueueState/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
              if (vErrors === null) {
                vErrors = [err48];
              } else {
                vErrors.push(err48);
              }
              errors++;
            }
            if (data23.paused === void 0) {
              const err49 = { instancePath: instancePath + "/queue", schemaPath: "#/definitions/BrowserQueueState/required", keyword: "required", params: { missingProperty: "paused" }, message: "must have required property 'paused'" };
              if (vErrors === null) {
                vErrors = [err49];
              } else {
                vErrors.push(err49);
              }
              errors++;
            }
            for (const key5 in data23) {
              if (!(key5 === "revision" || key5 === "paused" || key5 === "pauseReason")) {
                const err50 = { instancePath: instancePath + "/queue", schemaPath: "#/definitions/BrowserQueueState/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key5 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err50];
                } else {
                  vErrors.push(err50);
                }
                errors++;
              }
            }
            if (data23.revision !== void 0) {
              let data24 = data23.revision;
              if (!(typeof data24 == "number" && (!(data24 % 1) && !isNaN(data24)) && isFinite(data24))) {
                const err51 = { instancePath: instancePath + "/queue/revision", schemaPath: "#/definitions/BrowserQueueState/properties/revision/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                if (vErrors === null) {
                  vErrors = [err51];
                } else {
                  vErrors.push(err51);
                }
                errors++;
              }
              if (typeof data24 == "number" && isFinite(data24)) {
                if (data24 > 9007199254740991 || isNaN(data24)) {
                  const err52 = { instancePath: instancePath + "/queue/revision", schemaPath: "#/definitions/BrowserQueueState/properties/revision/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                  if (vErrors === null) {
                    vErrors = [err52];
                  } else {
                    vErrors.push(err52);
                  }
                  errors++;
                }
                if (data24 < 0 || isNaN(data24)) {
                  const err53 = { instancePath: instancePath + "/queue/revision", schemaPath: "#/definitions/BrowserQueueState/properties/revision/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
                  if (vErrors === null) {
                    vErrors = [err53];
                  } else {
                    vErrors.push(err53);
                  }
                  errors++;
                }
              }
            }
            if (data23.paused !== void 0) {
              if (typeof data23.paused !== "boolean") {
                const err54 = { instancePath: instancePath + "/queue/paused", schemaPath: "#/definitions/BrowserQueueState/properties/paused/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                if (vErrors === null) {
                  vErrors = [err54];
                } else {
                  vErrors.push(err54);
                }
                errors++;
              }
            }
            if (data23.pauseReason !== void 0) {
              let data26 = data23.pauseReason;
              if (typeof data26 !== "string") {
                const err55 = { instancePath: instancePath + "/queue/pauseReason", schemaPath: "#/definitions/BrowserQueueState/properties/pauseReason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err55];
                } else {
                  vErrors.push(err55);
                }
                errors++;
              }
              if (!(data26 === "run_failed" || data26 === "user_interrupt")) {
                const err56 = { instancePath: instancePath + "/queue/pauseReason", schemaPath: "#/definitions/BrowserQueueState/properties/pauseReason/enum", keyword: "enum", params: { allowedValues: schema30.properties.pauseReason.enum }, message: "must be equal to one of the allowed values" };
                if (vErrors === null) {
                  vErrors = [err56];
                } else {
                  vErrors.push(err56);
                }
                errors++;
              }
            }
          } else {
            const err57 = { instancePath: instancePath + "/queue", schemaPath: "#/definitions/BrowserQueueState/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err57];
            } else {
              vErrors.push(err57);
            }
            errors++;
          }
        }
        if (data.interruption !== void 0) {
          let data27 = data.interruption;
          if (data27 && typeof data27 == "object" && !Array.isArray(data27)) {
            if (data27.requestId === void 0) {
              const err58 = { instancePath: instancePath + "/interruption", schemaPath: "#/definitions/BrowserInterruption/required", keyword: "required", params: { missingProperty: "requestId" }, message: "must have required property 'requestId'" };
              if (vErrors === null) {
                vErrors = [err58];
              } else {
                vErrors.push(err58);
              }
              errors++;
            }
            if (data27.status === void 0) {
              const err59 = { instancePath: instancePath + "/interruption", schemaPath: "#/definitions/BrowserInterruption/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
              if (vErrors === null) {
                vErrors = [err59];
              } else {
                vErrors.push(err59);
              }
              errors++;
            }
            for (const key6 in data27) {
              if (!(key6 === "requestId" || key6 === "status" || key6 === "outcomeUnknown")) {
                const err60 = { instancePath: instancePath + "/interruption", schemaPath: "#/definitions/BrowserInterruption/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key6 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err60];
                } else {
                  vErrors.push(err60);
                }
                errors++;
              }
            }
            if (data27.requestId !== void 0) {
              let data28 = data27.requestId;
              if (typeof data28 === "string") {
                if (!pattern0.test(data28)) {
                  const err61 = { instancePath: instancePath + "/interruption/requestId", schemaPath: "#/definitions/BrowserInterruption/properties/requestId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                  if (vErrors === null) {
                    vErrors = [err61];
                  } else {
                    vErrors.push(err61);
                  }
                  errors++;
                }
              } else {
                const err62 = { instancePath: instancePath + "/interruption/requestId", schemaPath: "#/definitions/BrowserInterruption/properties/requestId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err62];
                } else {
                  vErrors.push(err62);
                }
                errors++;
              }
            }
            if (data27.status !== void 0) {
              let data29 = data27.status;
              if (typeof data29 !== "string") {
                const err63 = { instancePath: instancePath + "/interruption/status", schemaPath: "#/definitions/BrowserInterruption/properties/status/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err63];
                } else {
                  vErrors.push(err63);
                }
                errors++;
              }
              if (!(data29 === "requested" || data29 === "finished")) {
                const err64 = { instancePath: instancePath + "/interruption/status", schemaPath: "#/definitions/BrowserInterruption/properties/status/enum", keyword: "enum", params: { allowedValues: schema31.properties.status.enum }, message: "must be equal to one of the allowed values" };
                if (vErrors === null) {
                  vErrors = [err64];
                } else {
                  vErrors.push(err64);
                }
                errors++;
              }
            }
            if (data27.outcomeUnknown !== void 0) {
              if (typeof data27.outcomeUnknown !== "boolean") {
                const err65 = { instancePath: instancePath + "/interruption/outcomeUnknown", schemaPath: "#/definitions/BrowserInterruption/properties/outcomeUnknown/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                if (vErrors === null) {
                  vErrors = [err65];
                } else {
                  vErrors.push(err65);
                }
                errors++;
              }
            }
          } else {
            const err66 = { instancePath: instancePath + "/interruption", schemaPath: "#/definitions/BrowserInterruption/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err66];
            } else {
              vErrors.push(err66);
            }
            errors++;
          }
        }
        if (data.goalPlan !== void 0) {
          if (!validate22(data.goalPlan, { instancePath: instancePath + "/goalPlan", parentData: data, parentDataProperty: "goalPlan", rootData })) {
            vErrors = vErrors === null ? validate22.errors : vErrors.concat(validate22.errors);
            errors = vErrors.length;
          }
        }
        if (data.interaction !== void 0) {
          if (!validate24(data.interaction, { instancePath: instancePath + "/interaction", parentData: data, parentDataProperty: "interaction", rootData })) {
            vErrors = vErrors === null ? validate24.errors : vErrors.concat(validate24.errors);
            errors = vErrors.length;
          }
        }
        if (data.pendingAction !== void 0) {
          if (!validate26(data.pendingAction, { instancePath: instancePath + "/pendingAction", parentData: data, parentDataProperty: "pendingAction", rootData })) {
            vErrors = vErrors === null ? validate26.errors : vErrors.concat(validate26.errors);
            errors = vErrors.length;
          }
        }
        if (data.specDrafts !== void 0) {
          let data34 = data.specDrafts;
          if (Array.isArray(data34)) {
            const len2 = data34.length;
            for (let i2 = 0; i2 < len2; i2++) {
              let data35 = data34[i2];
              if (data35 && typeof data35 == "object" && !Array.isArray(data35)) {
                if (data35.runId === void 0) {
                  const err67 = { instancePath: instancePath + "/specDrafts/" + i2, schemaPath: "#/definitions/BrowserRunSpecDraft/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                  if (vErrors === null) {
                    vErrors = [err67];
                  } else {
                    vErrors.push(err67);
                  }
                  errors++;
                }
                if (data35.feature === void 0) {
                  const err68 = { instancePath: instancePath + "/specDrafts/" + i2, schemaPath: "#/definitions/BrowserRunSpecDraft/required", keyword: "required", params: { missingProperty: "feature" }, message: "must have required property 'feature'" };
                  if (vErrors === null) {
                    vErrors = [err68];
                  } else {
                    vErrors.push(err68);
                  }
                  errors++;
                }
                if (data35.bytes === void 0) {
                  const err69 = { instancePath: instancePath + "/specDrafts/" + i2, schemaPath: "#/definitions/BrowserRunSpecDraft/required", keyword: "required", params: { missingProperty: "bytes" }, message: "must have required property 'bytes'" };
                  if (vErrors === null) {
                    vErrors = [err69];
                  } else {
                    vErrors.push(err69);
                  }
                  errors++;
                }
                for (const key7 in data35) {
                  if (!(key7 === "runId" || key7 === "feature" || key7 === "bytes")) {
                    const err70 = { instancePath: instancePath + "/specDrafts/" + i2, schemaPath: "#/definitions/BrowserRunSpecDraft/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key7 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err70];
                    } else {
                      vErrors.push(err70);
                    }
                    errors++;
                  }
                }
                if (data35.runId !== void 0) {
                  let data36 = data35.runId;
                  if (typeof data36 === "string") {
                    if (!pattern0.test(data36)) {
                      const err71 = { instancePath: instancePath + "/specDrafts/" + i2 + "/runId", schemaPath: "#/definitions/BrowserRunSpecDraft/properties/runId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err71];
                      } else {
                        vErrors.push(err71);
                      }
                      errors++;
                    }
                  } else {
                    const err72 = { instancePath: instancePath + "/specDrafts/" + i2 + "/runId", schemaPath: "#/definitions/BrowserRunSpecDraft/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err72];
                    } else {
                      vErrors.push(err72);
                    }
                    errors++;
                  }
                }
                if (data35.feature !== void 0) {
                  let data37 = data35.feature;
                  if (typeof data37 === "string") {
                    if (!pattern0.test(data37)) {
                      const err73 = { instancePath: instancePath + "/specDrafts/" + i2 + "/feature", schemaPath: "#/definitions/BrowserRunSpecDraft/properties/feature/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err73];
                      } else {
                        vErrors.push(err73);
                      }
                      errors++;
                    }
                  } else {
                    const err74 = { instancePath: instancePath + "/specDrafts/" + i2 + "/feature", schemaPath: "#/definitions/BrowserRunSpecDraft/properties/feature/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err74];
                    } else {
                      vErrors.push(err74);
                    }
                    errors++;
                  }
                }
                if (data35.bytes !== void 0) {
                  let data38 = data35.bytes;
                  if (!(typeof data38 == "number" && (!(data38 % 1) && !isNaN(data38)) && isFinite(data38))) {
                    const err75 = { instancePath: instancePath + "/specDrafts/" + i2 + "/bytes", schemaPath: "#/definitions/BrowserRunSpecDraft/properties/bytes/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                    if (vErrors === null) {
                      vErrors = [err75];
                    } else {
                      vErrors.push(err75);
                    }
                    errors++;
                  }
                  if (typeof data38 == "number" && isFinite(data38)) {
                    if (data38 > 9007199254740991 || isNaN(data38)) {
                      const err76 = { instancePath: instancePath + "/specDrafts/" + i2 + "/bytes", schemaPath: "#/definitions/BrowserRunSpecDraft/properties/bytes/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                      if (vErrors === null) {
                        vErrors = [err76];
                      } else {
                        vErrors.push(err76);
                      }
                      errors++;
                    }
                    if (data38 < 0 || isNaN(data38)) {
                      const err77 = { instancePath: instancePath + "/specDrafts/" + i2 + "/bytes", schemaPath: "#/definitions/BrowserRunSpecDraft/properties/bytes/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
                      if (vErrors === null) {
                        vErrors = [err77];
                      } else {
                        vErrors.push(err77);
                      }
                      errors++;
                    }
                  }
                }
              } else {
                const err78 = { instancePath: instancePath + "/specDrafts/" + i2, schemaPath: "#/definitions/BrowserRunSpecDraft/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err78];
                } else {
                  vErrors.push(err78);
                }
                errors++;
              }
            }
          } else {
            const err79 = { instancePath: instancePath + "/specDrafts", schemaPath: "#/properties/specDrafts/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err79];
            } else {
              vErrors.push(err79);
            }
            errors++;
          }
        }
        if (data.history !== void 0) {
          let data39 = data.history;
          if (data39 && typeof data39 == "object" && !Array.isArray(data39)) {
            if (data39.messages === void 0) {
              const err80 = { instancePath: instancePath + "/history", schemaPath: "#/properties/history/required", keyword: "required", params: { missingProperty: "messages" }, message: "must have required property 'messages'" };
              if (vErrors === null) {
                vErrors = [err80];
              } else {
                vErrors.push(err80);
              }
              errors++;
            }
            if (data39.steps === void 0) {
              const err81 = { instancePath: instancePath + "/history", schemaPath: "#/properties/history/required", keyword: "required", params: { missingProperty: "steps" }, message: "must have required property 'steps'" };
              if (vErrors === null) {
                vErrors = [err81];
              } else {
                vErrors.push(err81);
              }
              errors++;
            }
            if (data39.stages === void 0) {
              const err82 = { instancePath: instancePath + "/history", schemaPath: "#/properties/history/required", keyword: "required", params: { missingProperty: "stages" }, message: "must have required property 'stages'" };
              if (vErrors === null) {
                vErrors = [err82];
              } else {
                vErrors.push(err82);
              }
              errors++;
            }
            for (const key8 in data39) {
              if (!(key8 === "messages" || key8 === "steps" || key8 === "stages")) {
                const err83 = { instancePath: instancePath + "/history", schemaPath: "#/properties/history/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key8 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err83];
                } else {
                  vErrors.push(err83);
                }
                errors++;
              }
            }
            if (data39.messages !== void 0) {
              let data40 = data39.messages;
              if (data40 && typeof data40 == "object" && !Array.isArray(data40)) {
                if (data40.included === void 0) {
                  const err84 = { instancePath: instancePath + "/history/messages", schemaPath: "#/definitions/BrowserActivityHistoryMarker/required", keyword: "required", params: { missingProperty: "included" }, message: "must have required property 'included'" };
                  if (vErrors === null) {
                    vErrors = [err84];
                  } else {
                    vErrors.push(err84);
                  }
                  errors++;
                }
                if (data40.source === void 0) {
                  const err85 = { instancePath: instancePath + "/history/messages", schemaPath: "#/definitions/BrowserActivityHistoryMarker/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
                  if (vErrors === null) {
                    vErrors = [err85];
                  } else {
                    vErrors.push(err85);
                  }
                  errors++;
                }
                for (const key9 in data40) {
                  if (!(key9 === "included" || key9 === "source")) {
                    const err86 = { instancePath: instancePath + "/history/messages", schemaPath: "#/definitions/BrowserActivityHistoryMarker/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key9 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err86];
                    } else {
                      vErrors.push(err86);
                    }
                    errors++;
                  }
                }
                if (data40.included !== void 0) {
                  let data41 = data40.included;
                  if (typeof data41 !== "boolean") {
                    const err87 = { instancePath: instancePath + "/history/messages/included", schemaPath: "#/definitions/BrowserActivityHistoryMarker/properties/included/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                    if (vErrors === null) {
                      vErrors = [err87];
                    } else {
                      vErrors.push(err87);
                    }
                    errors++;
                  }
                  if (false !== data41) {
                    const err88 = { instancePath: instancePath + "/history/messages/included", schemaPath: "#/definitions/BrowserActivityHistoryMarker/properties/included/const", keyword: "const", params: { allowedValue: false }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err88];
                    } else {
                      vErrors.push(err88);
                    }
                    errors++;
                  }
                }
                if (data40.source !== void 0) {
                  let data42 = data40.source;
                  if (typeof data42 !== "string") {
                    const err89 = { instancePath: instancePath + "/history/messages/source", schemaPath: "#/definitions/BrowserActivityHistoryMarker/properties/source/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err89];
                    } else {
                      vErrors.push(err89);
                    }
                    errors++;
                  }
                  if ("activity" !== data42) {
                    const err90 = { instancePath: instancePath + "/history/messages/source", schemaPath: "#/definitions/BrowserActivityHistoryMarker/properties/source/const", keyword: "const", params: { allowedValue: "activity" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err90];
                    } else {
                      vErrors.push(err90);
                    }
                    errors++;
                  }
                }
              } else {
                const err91 = { instancePath: instancePath + "/history/messages", schemaPath: "#/definitions/BrowserActivityHistoryMarker/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err91];
                } else {
                  vErrors.push(err91);
                }
                errors++;
              }
            }
            if (data39.steps !== void 0) {
              let data43 = data39.steps;
              if (data43 && typeof data43 == "object" && !Array.isArray(data43)) {
                if (data43.included === void 0) {
                  const err92 = { instancePath: instancePath + "/history/steps", schemaPath: "#/definitions/BrowserActivityHistoryMarker/required", keyword: "required", params: { missingProperty: "included" }, message: "must have required property 'included'" };
                  if (vErrors === null) {
                    vErrors = [err92];
                  } else {
                    vErrors.push(err92);
                  }
                  errors++;
                }
                if (data43.source === void 0) {
                  const err93 = { instancePath: instancePath + "/history/steps", schemaPath: "#/definitions/BrowserActivityHistoryMarker/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
                  if (vErrors === null) {
                    vErrors = [err93];
                  } else {
                    vErrors.push(err93);
                  }
                  errors++;
                }
                for (const key10 in data43) {
                  if (!(key10 === "included" || key10 === "source")) {
                    const err94 = { instancePath: instancePath + "/history/steps", schemaPath: "#/definitions/BrowserActivityHistoryMarker/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key10 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err94];
                    } else {
                      vErrors.push(err94);
                    }
                    errors++;
                  }
                }
                if (data43.included !== void 0) {
                  let data44 = data43.included;
                  if (typeof data44 !== "boolean") {
                    const err95 = { instancePath: instancePath + "/history/steps/included", schemaPath: "#/definitions/BrowserActivityHistoryMarker/properties/included/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                    if (vErrors === null) {
                      vErrors = [err95];
                    } else {
                      vErrors.push(err95);
                    }
                    errors++;
                  }
                  if (false !== data44) {
                    const err96 = { instancePath: instancePath + "/history/steps/included", schemaPath: "#/definitions/BrowserActivityHistoryMarker/properties/included/const", keyword: "const", params: { allowedValue: false }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err96];
                    } else {
                      vErrors.push(err96);
                    }
                    errors++;
                  }
                }
                if (data43.source !== void 0) {
                  let data45 = data43.source;
                  if (typeof data45 !== "string") {
                    const err97 = { instancePath: instancePath + "/history/steps/source", schemaPath: "#/definitions/BrowserActivityHistoryMarker/properties/source/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err97];
                    } else {
                      vErrors.push(err97);
                    }
                    errors++;
                  }
                  if ("activity" !== data45) {
                    const err98 = { instancePath: instancePath + "/history/steps/source", schemaPath: "#/definitions/BrowserActivityHistoryMarker/properties/source/const", keyword: "const", params: { allowedValue: "activity" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err98];
                    } else {
                      vErrors.push(err98);
                    }
                    errors++;
                  }
                }
              } else {
                const err99 = { instancePath: instancePath + "/history/steps", schemaPath: "#/definitions/BrowserActivityHistoryMarker/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err99];
                } else {
                  vErrors.push(err99);
                }
                errors++;
              }
            }
            if (data39.stages !== void 0) {
              let data46 = data39.stages;
              if (data46 && typeof data46 == "object" && !Array.isArray(data46)) {
                if (data46.included === void 0) {
                  const err100 = { instancePath: instancePath + "/history/stages", schemaPath: "#/definitions/BrowserActivityHistoryMarker/required", keyword: "required", params: { missingProperty: "included" }, message: "must have required property 'included'" };
                  if (vErrors === null) {
                    vErrors = [err100];
                  } else {
                    vErrors.push(err100);
                  }
                  errors++;
                }
                if (data46.source === void 0) {
                  const err101 = { instancePath: instancePath + "/history/stages", schemaPath: "#/definitions/BrowserActivityHistoryMarker/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
                  if (vErrors === null) {
                    vErrors = [err101];
                  } else {
                    vErrors.push(err101);
                  }
                  errors++;
                }
                for (const key11 in data46) {
                  if (!(key11 === "included" || key11 === "source")) {
                    const err102 = { instancePath: instancePath + "/history/stages", schemaPath: "#/definitions/BrowserActivityHistoryMarker/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key11 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err102];
                    } else {
                      vErrors.push(err102);
                    }
                    errors++;
                  }
                }
                if (data46.included !== void 0) {
                  let data47 = data46.included;
                  if (typeof data47 !== "boolean") {
                    const err103 = { instancePath: instancePath + "/history/stages/included", schemaPath: "#/definitions/BrowserActivityHistoryMarker/properties/included/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                    if (vErrors === null) {
                      vErrors = [err103];
                    } else {
                      vErrors.push(err103);
                    }
                    errors++;
                  }
                  if (false !== data47) {
                    const err104 = { instancePath: instancePath + "/history/stages/included", schemaPath: "#/definitions/BrowserActivityHistoryMarker/properties/included/const", keyword: "const", params: { allowedValue: false }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err104];
                    } else {
                      vErrors.push(err104);
                    }
                    errors++;
                  }
                }
                if (data46.source !== void 0) {
                  let data48 = data46.source;
                  if (typeof data48 !== "string") {
                    const err105 = { instancePath: instancePath + "/history/stages/source", schemaPath: "#/definitions/BrowserActivityHistoryMarker/properties/source/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err105];
                    } else {
                      vErrors.push(err105);
                    }
                    errors++;
                  }
                  if ("activity" !== data48) {
                    const err106 = { instancePath: instancePath + "/history/stages/source", schemaPath: "#/definitions/BrowserActivityHistoryMarker/properties/source/const", keyword: "const", params: { allowedValue: "activity" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err106];
                    } else {
                      vErrors.push(err106);
                    }
                    errors++;
                  }
                }
              } else {
                const err107 = { instancePath: instancePath + "/history/stages", schemaPath: "#/definitions/BrowserActivityHistoryMarker/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err107];
                } else {
                  vErrors.push(err107);
                }
                errors++;
              }
            }
          } else {
            const err108 = { instancePath: instancePath + "/history", schemaPath: "#/properties/history/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err108];
            } else {
              vErrors.push(err108);
            }
            errors++;
          }
        }
      } else {
        const err109 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err109];
        } else {
          vErrors.push(err109);
        }
        errors++;
      }
      validate19.errors = vErrors;
      return errors === 0;
    }
    function validate18(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.goal === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "goal" }, message: "must have required property 'goal'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.session === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "session" }, message: "must have required property 'session'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "goal" || key0 === "session")) {
            const err2 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
        }
        if (data.goal !== void 0) {
          if (!validate19(data.goal, { instancePath: instancePath + "/goal", parentData: data, parentDataProperty: "goal", rootData })) {
            vErrors = vErrors === null ? validate19.errors : vErrors.concat(validate19.errors);
            errors = vErrors.length;
          }
        }
        if (data.session !== void 0) {
          if (!validate12(data.session, { instancePath: instancePath + "/session", parentData: data, parentDataProperty: "session", rootData })) {
            vErrors = vErrors === null ? validate12.errors : vErrors.concat(validate12.errors);
            errors = vErrors.length;
          }
        }
      } else {
        const err3 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err3];
        } else {
          vErrors.push(err3);
        }
        errors++;
      }
      validate18.errors = vErrors;
      return errors === 0;
    }
    var schema46 = { "type": "string", "enum": ["message", "spec", "steer", "interrupt", "respond", "resume", "retry", "queue_control", "compact"], "description": "\u4F1A\u8BDD\u8F93\u5165\u79CD\u7C7B\u3002" };
    var schema50 = { "type": "string", "enum": ["INVALID_INPUT", "SPEC_UNAVAILABLE", "SPEC_CHECKER_UNAVAILABLE", "model_selection_required", "reasoning_effort_unsupported", "INPUT_CONFLICT", "INPUT_NOT_FOUND", "GOAL_NOT_FOUND", "BUSY", "STEER_CONFLICT", "INTERRUPT_CONFLICT", "STALE_REVISION", "INTERACTION_MISMATCH", "INTERACTION_REQUIRED", "QUEUE_PAUSED", "RUN_NOT_RESUMABLE", "QUEUE_FULL", "QUEUE_TEXT_TOO_LARGE", "TEXT_TOO_LARGE", "QUEUE_NOT_PAUSED", "QUEUE_REVISION_MISMATCH", "QUEUED_MESSAGE_NOT_FOUND", "RUN_NOT_FOUND", "RUN_NOT_RUNNING", "CONTINUATION_UNAVAILABLE", "RUN_CONTROL_UNAVAILABLE", "CONTEXT_COMPACTION_UNAVAILABLE", "input_admission_failed", "session_unavailable"], "description": "\u8F93\u5165\u53D7\u7406\u4E0E\u67E5\u8BE2\u7684\u7A33\u5B9A wire \u62D2\u7EDD\u4EE3\u7801\u3002" };
    var schema47 = { "type": "object", "properties": { "goalId": { "type": "string", "pattern": "\\S" }, "inputId": { "type": "string", "pattern": "\\S" }, "kind": { "$ref": "#/definitions/BrowserSessionInputKind" }, "sequence": { "type": "integer", "maximum": 9007199254740991, "minimum": 1 }, "status": { "$ref": "#/definitions/BrowserSessionInputStatus" }, "admittedAtRevision": { "type": "integer", "maximum": 9007199254740991, "minimum": 0 }, "targetRunId": { "type": "string", "pattern": "\\S" }, "appliedRunId": { "type": "string", "pattern": "\\S" }, "messageIndex": { "type": "integer", "maximum": 9007199254740991, "minimum": 0 } }, "required": ["goalId", "inputId", "kind", "sequence", "status", "admittedAtRevision"], "additionalProperties": false, "description": "\u4E00\u6761\u5DF2\u6301\u4E45\u5316\u8F93\u5165\u7684\u53D7\u7406\u6536\u636E\u6295\u5F71\u3002" };
    var schema49 = { "type": "string", "enum": ["pending", "applied", "cleared"], "description": "\u8F93\u5165\u8D26\u672C\u4E2D\u7684\u53D7\u7406\u72B6\u6001\u3002" };
    function validate34(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.goalId === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.inputId === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "inputId" }, message: "must have required property 'inputId'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.kind === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.sequence === void 0) {
          const err3 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "sequence" }, message: "must have required property 'sequence'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        if (data.status === void 0) {
          const err4 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
          if (vErrors === null) {
            vErrors = [err4];
          } else {
            vErrors.push(err4);
          }
          errors++;
        }
        if (data.admittedAtRevision === void 0) {
          const err5 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "admittedAtRevision" }, message: "must have required property 'admittedAtRevision'" };
          if (vErrors === null) {
            vErrors = [err5];
          } else {
            vErrors.push(err5);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!func2.call(schema47.properties, key0)) {
            const err6 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
        }
        if (data.goalId !== void 0) {
          let data0 = data.goalId;
          if (typeof data0 === "string") {
            if (!pattern0.test(data0)) {
              const err7 = { instancePath: instancePath + "/goalId", schemaPath: "#/properties/goalId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err7];
              } else {
                vErrors.push(err7);
              }
              errors++;
            }
          } else {
            const err8 = { instancePath: instancePath + "/goalId", schemaPath: "#/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
        }
        if (data.inputId !== void 0) {
          let data1 = data.inputId;
          if (typeof data1 === "string") {
            if (!pattern0.test(data1)) {
              const err9 = { instancePath: instancePath + "/inputId", schemaPath: "#/properties/inputId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err9];
              } else {
                vErrors.push(err9);
              }
              errors++;
            }
          } else {
            const err10 = { instancePath: instancePath + "/inputId", schemaPath: "#/properties/inputId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err10];
            } else {
              vErrors.push(err10);
            }
            errors++;
          }
        }
        if (data.kind !== void 0) {
          let data2 = data.kind;
          if (typeof data2 !== "string") {
            const err11 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/BrowserSessionInputKind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err11];
            } else {
              vErrors.push(err11);
            }
            errors++;
          }
          if (!(data2 === "message" || data2 === "spec" || data2 === "steer" || data2 === "interrupt" || data2 === "respond" || data2 === "resume" || data2 === "retry" || data2 === "queue_control" || data2 === "compact")) {
            const err12 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/BrowserSessionInputKind/enum", keyword: "enum", params: { allowedValues: schema46.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err12];
            } else {
              vErrors.push(err12);
            }
            errors++;
          }
        }
        if (data.sequence !== void 0) {
          let data3 = data.sequence;
          if (!(typeof data3 == "number" && (!(data3 % 1) && !isNaN(data3)) && isFinite(data3))) {
            const err13 = { instancePath: instancePath + "/sequence", schemaPath: "#/properties/sequence/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err13];
            } else {
              vErrors.push(err13);
            }
            errors++;
          }
          if (typeof data3 == "number" && isFinite(data3)) {
            if (data3 > 9007199254740991 || isNaN(data3)) {
              const err14 = { instancePath: instancePath + "/sequence", schemaPath: "#/properties/sequence/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err14];
              } else {
                vErrors.push(err14);
              }
              errors++;
            }
            if (data3 < 1 || isNaN(data3)) {
              const err15 = { instancePath: instancePath + "/sequence", schemaPath: "#/properties/sequence/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
              if (vErrors === null) {
                vErrors = [err15];
              } else {
                vErrors.push(err15);
              }
              errors++;
            }
          }
        }
        if (data.status !== void 0) {
          let data4 = data.status;
          if (typeof data4 !== "string") {
            const err16 = { instancePath: instancePath + "/status", schemaPath: "#/definitions/BrowserSessionInputStatus/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err16];
            } else {
              vErrors.push(err16);
            }
            errors++;
          }
          if (!(data4 === "pending" || data4 === "applied" || data4 === "cleared")) {
            const err17 = { instancePath: instancePath + "/status", schemaPath: "#/definitions/BrowserSessionInputStatus/enum", keyword: "enum", params: { allowedValues: schema49.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err17];
            } else {
              vErrors.push(err17);
            }
            errors++;
          }
        }
        if (data.admittedAtRevision !== void 0) {
          let data5 = data.admittedAtRevision;
          if (!(typeof data5 == "number" && (!(data5 % 1) && !isNaN(data5)) && isFinite(data5))) {
            const err18 = { instancePath: instancePath + "/admittedAtRevision", schemaPath: "#/properties/admittedAtRevision/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err18];
            } else {
              vErrors.push(err18);
            }
            errors++;
          }
          if (typeof data5 == "number" && isFinite(data5)) {
            if (data5 > 9007199254740991 || isNaN(data5)) {
              const err19 = { instancePath: instancePath + "/admittedAtRevision", schemaPath: "#/properties/admittedAtRevision/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err19];
              } else {
                vErrors.push(err19);
              }
              errors++;
            }
            if (data5 < 0 || isNaN(data5)) {
              const err20 = { instancePath: instancePath + "/admittedAtRevision", schemaPath: "#/properties/admittedAtRevision/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err20];
              } else {
                vErrors.push(err20);
              }
              errors++;
            }
          }
        }
        if (data.targetRunId !== void 0) {
          let data6 = data.targetRunId;
          if (typeof data6 === "string") {
            if (!pattern0.test(data6)) {
              const err21 = { instancePath: instancePath + "/targetRunId", schemaPath: "#/properties/targetRunId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err21];
              } else {
                vErrors.push(err21);
              }
              errors++;
            }
          } else {
            const err22 = { instancePath: instancePath + "/targetRunId", schemaPath: "#/properties/targetRunId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err22];
            } else {
              vErrors.push(err22);
            }
            errors++;
          }
        }
        if (data.appliedRunId !== void 0) {
          let data7 = data.appliedRunId;
          if (typeof data7 === "string") {
            if (!pattern0.test(data7)) {
              const err23 = { instancePath: instancePath + "/appliedRunId", schemaPath: "#/properties/appliedRunId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err23];
              } else {
                vErrors.push(err23);
              }
              errors++;
            }
          } else {
            const err24 = { instancePath: instancePath + "/appliedRunId", schemaPath: "#/properties/appliedRunId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err24];
            } else {
              vErrors.push(err24);
            }
            errors++;
          }
        }
        if (data.messageIndex !== void 0) {
          let data8 = data.messageIndex;
          if (!(typeof data8 == "number" && (!(data8 % 1) && !isNaN(data8)) && isFinite(data8))) {
            const err25 = { instancePath: instancePath + "/messageIndex", schemaPath: "#/properties/messageIndex/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err25];
            } else {
              vErrors.push(err25);
            }
            errors++;
          }
          if (typeof data8 == "number" && isFinite(data8)) {
            if (data8 > 9007199254740991 || isNaN(data8)) {
              const err26 = { instancePath: instancePath + "/messageIndex", schemaPath: "#/properties/messageIndex/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err26];
              } else {
                vErrors.push(err26);
              }
              errors++;
            }
            if (data8 < 0 || isNaN(data8)) {
              const err27 = { instancePath: instancePath + "/messageIndex", schemaPath: "#/properties/messageIndex/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err27];
              } else {
                vErrors.push(err27);
              }
              errors++;
            }
          }
        }
      } else {
        const err28 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err28];
        } else {
          vErrors.push(err28);
        }
        errors++;
      }
      validate34.errors = vErrors;
      return errors === 0;
    }
    function validate33(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.goalId === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.inputId === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "inputId" }, message: "must have required property 'inputId'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.kind === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.ok === void 0) {
          const err3 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "ok" }, message: "must have required property 'ok'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "goalId" || key0 === "inputId" || key0 === "kind" || key0 === "ok" || key0 === "existing" || key0 === "receipt" || key0 === "code")) {
            const err4 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
        }
        if (data.goalId !== void 0) {
          let data0 = data.goalId;
          if (typeof data0 === "string") {
            if (!pattern0.test(data0)) {
              const err5 = { instancePath: instancePath + "/goalId", schemaPath: "#/properties/goalId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err5];
              } else {
                vErrors.push(err5);
              }
              errors++;
            }
          } else {
            const err6 = { instancePath: instancePath + "/goalId", schemaPath: "#/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
        }
        if (data.inputId !== void 0) {
          let data1 = data.inputId;
          if (typeof data1 === "string") {
            if (!pattern0.test(data1)) {
              const err7 = { instancePath: instancePath + "/inputId", schemaPath: "#/properties/inputId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err7];
              } else {
                vErrors.push(err7);
              }
              errors++;
            }
          } else {
            const err8 = { instancePath: instancePath + "/inputId", schemaPath: "#/properties/inputId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
        }
        if (data.kind !== void 0) {
          let data2 = data.kind;
          if (typeof data2 !== "string") {
            const err9 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/BrowserSessionInputKind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err9];
            } else {
              vErrors.push(err9);
            }
            errors++;
          }
          if (!(data2 === "message" || data2 === "spec" || data2 === "steer" || data2 === "interrupt" || data2 === "respond" || data2 === "resume" || data2 === "retry" || data2 === "queue_control" || data2 === "compact")) {
            const err10 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/BrowserSessionInputKind/enum", keyword: "enum", params: { allowedValues: schema46.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err10];
            } else {
              vErrors.push(err10);
            }
            errors++;
          }
        }
        if (data.ok !== void 0) {
          if (typeof data.ok !== "boolean") {
            const err11 = { instancePath: instancePath + "/ok", schemaPath: "#/properties/ok/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
            if (vErrors === null) {
              vErrors = [err11];
            } else {
              vErrors.push(err11);
            }
            errors++;
          }
        }
        if (data.existing !== void 0) {
          if (typeof data.existing !== "boolean") {
            const err12 = { instancePath: instancePath + "/existing", schemaPath: "#/properties/existing/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
            if (vErrors === null) {
              vErrors = [err12];
            } else {
              vErrors.push(err12);
            }
            errors++;
          }
        }
        if (data.receipt !== void 0) {
          if (!validate34(data.receipt, { instancePath: instancePath + "/receipt", parentData: data, parentDataProperty: "receipt", rootData })) {
            vErrors = vErrors === null ? validate34.errors : vErrors.concat(validate34.errors);
            errors = vErrors.length;
          }
        }
        if (data.code !== void 0) {
          let data6 = data.code;
          if (typeof data6 !== "string") {
            const err13 = { instancePath: instancePath + "/code", schemaPath: "#/definitions/BrowserSessionInputErrorCode/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err13];
            } else {
              vErrors.push(err13);
            }
            errors++;
          }
          if (!(data6 === "INVALID_INPUT" || data6 === "SPEC_UNAVAILABLE" || data6 === "SPEC_CHECKER_UNAVAILABLE" || data6 === "model_selection_required" || data6 === "reasoning_effort_unsupported" || data6 === "INPUT_CONFLICT" || data6 === "INPUT_NOT_FOUND" || data6 === "GOAL_NOT_FOUND" || data6 === "BUSY" || data6 === "STEER_CONFLICT" || data6 === "INTERRUPT_CONFLICT" || data6 === "STALE_REVISION" || data6 === "INTERACTION_MISMATCH" || data6 === "INTERACTION_REQUIRED" || data6 === "QUEUE_PAUSED" || data6 === "RUN_NOT_RESUMABLE" || data6 === "QUEUE_FULL" || data6 === "QUEUE_TEXT_TOO_LARGE" || data6 === "TEXT_TOO_LARGE" || data6 === "QUEUE_NOT_PAUSED" || data6 === "QUEUE_REVISION_MISMATCH" || data6 === "QUEUED_MESSAGE_NOT_FOUND" || data6 === "RUN_NOT_FOUND" || data6 === "RUN_NOT_RUNNING" || data6 === "CONTINUATION_UNAVAILABLE" || data6 === "RUN_CONTROL_UNAVAILABLE" || data6 === "CONTEXT_COMPACTION_UNAVAILABLE" || data6 === "input_admission_failed" || data6 === "session_unavailable")) {
            const err14 = { instancePath: instancePath + "/code", schemaPath: "#/definitions/BrowserSessionInputErrorCode/enum", keyword: "enum", params: { allowedValues: schema50.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err14];
            } else {
              vErrors.push(err14);
            }
            errors++;
          }
        }
      } else {
        const err15 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err15];
        } else {
          vErrors.push(err15);
        }
        errors++;
      }
      validate33.errors = vErrors;
      return errors === 0;
    }
    var schema52 = { "type": "object", "properties": { "messageId": { "type": "string", "pattern": "\\S" }, "role": { "type": "string", "enum": ["user", "assistant"] }, "runId": { "type": "string", "pattern": "\\S" }, "position": { "$ref": "#/definitions/BrowserMessagePosition" }, "purpose": { "type": "string", "enum": ["process", "answer", "notice"] }, "commitRevision": { "type": "integer", "maximum": 9007199254740991 }, "previewId": { "type": "string", "pattern": "\\S" }, "content": { "type": "string", "description": "\u5DF2\u4FDD\u5B58\u6B63\u6587\u7684\u6709\u754C\u6295\u5F71\u3002" }, "contentLength": { "type": "number", "description": "\u5DF2\u4FDD\u5B58\u6B63\u6587\u7684\u5B8C\u6574 UTF-16 \u957F\u5EA6\uFF1B`content` \u7701\u7565\u65F6\u4E00\u5E76\u7701\u7565\u3002`@asType integer", "maximum": 9007199254740991, "minimum": 0 }, "truncated": { "type": "boolean", "description": "`content` \u662F\u5426\u88AB\u63A8\u9001\u4E0A\u9650\u622A\u65AD\uFF1B`content` \u7701\u7565\u65F6\u4E00\u5E76\u7701\u7565\u3002" } }, "required": ["messageId", "role", "runId", "position", "commitRevision"], "additionalProperties": false, "description": "\u5DF2\u63D0\u4EA4\u6D88\u606F\u7684\u5B9E\u65F6\u63A8\u9001\u6458\u8981\u3002" };
    function validate37(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.messageId === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "messageId" }, message: "must have required property 'messageId'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.role === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.runId === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.position === void 0) {
          const err3 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "position" }, message: "must have required property 'position'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        if (data.commitRevision === void 0) {
          const err4 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "commitRevision" }, message: "must have required property 'commitRevision'" };
          if (vErrors === null) {
            vErrors = [err4];
          } else {
            vErrors.push(err4);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!func2.call(schema52.properties, key0)) {
            const err5 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
        if (data.messageId !== void 0) {
          let data0 = data.messageId;
          if (typeof data0 === "string") {
            if (!pattern0.test(data0)) {
              const err6 = { instancePath: instancePath + "/messageId", schemaPath: "#/properties/messageId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err6];
              } else {
                vErrors.push(err6);
              }
              errors++;
            }
          } else {
            const err7 = { instancePath: instancePath + "/messageId", schemaPath: "#/properties/messageId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
        }
        if (data.role !== void 0) {
          let data1 = data.role;
          if (typeof data1 !== "string") {
            const err8 = { instancePath: instancePath + "/role", schemaPath: "#/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
          if (!(data1 === "user" || data1 === "assistant")) {
            const err9 = { instancePath: instancePath + "/role", schemaPath: "#/properties/role/enum", keyword: "enum", params: { allowedValues: schema52.properties.role.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err9];
            } else {
              vErrors.push(err9);
            }
            errors++;
          }
        }
        if (data.runId !== void 0) {
          let data2 = data.runId;
          if (typeof data2 === "string") {
            if (!pattern0.test(data2)) {
              const err10 = { instancePath: instancePath + "/runId", schemaPath: "#/properties/runId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err10];
              } else {
                vErrors.push(err10);
              }
              errors++;
            }
          } else {
            const err11 = { instancePath: instancePath + "/runId", schemaPath: "#/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err11];
            } else {
              vErrors.push(err11);
            }
            errors++;
          }
        }
        if (data.position !== void 0) {
          let data3 = data.position;
          if (data3 && typeof data3 == "object" && !Array.isArray(data3)) {
            if (data3.afterSequence === void 0) {
              const err12 = { instancePath: instancePath + "/position", schemaPath: "#/definitions/BrowserMessagePosition/required", keyword: "required", params: { missingProperty: "afterSequence" }, message: "must have required property 'afterSequence'" };
              if (vErrors === null) {
                vErrors = [err12];
              } else {
                vErrors.push(err12);
              }
              errors++;
            }
            if (data3.order === void 0) {
              const err13 = { instancePath: instancePath + "/position", schemaPath: "#/definitions/BrowserMessagePosition/required", keyword: "required", params: { missingProperty: "order" }, message: "must have required property 'order'" };
              if (vErrors === null) {
                vErrors = [err13];
              } else {
                vErrors.push(err13);
              }
              errors++;
            }
            for (const key1 in data3) {
              if (!(key1 === "afterSequence" || key1 === "order")) {
                const err14 = { instancePath: instancePath + "/position", schemaPath: "#/definitions/BrowserMessagePosition/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err14];
                } else {
                  vErrors.push(err14);
                }
                errors++;
              }
            }
            if (data3.afterSequence !== void 0) {
              let data4 = data3.afterSequence;
              if (!(typeof data4 == "number" && (!(data4 % 1) && !isNaN(data4)) && isFinite(data4))) {
                const err15 = { instancePath: instancePath + "/position/afterSequence", schemaPath: "#/definitions/BrowserMessagePosition/properties/afterSequence/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                if (vErrors === null) {
                  vErrors = [err15];
                } else {
                  vErrors.push(err15);
                }
                errors++;
              }
              if (typeof data4 == "number" && isFinite(data4)) {
                if (data4 > 9007199254740991 || isNaN(data4)) {
                  const err16 = { instancePath: instancePath + "/position/afterSequence", schemaPath: "#/definitions/BrowserMessagePosition/properties/afterSequence/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                  if (vErrors === null) {
                    vErrors = [err16];
                  } else {
                    vErrors.push(err16);
                  }
                  errors++;
                }
                if (data4 < 0 || isNaN(data4)) {
                  const err17 = { instancePath: instancePath + "/position/afterSequence", schemaPath: "#/definitions/BrowserMessagePosition/properties/afterSequence/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
                  if (vErrors === null) {
                    vErrors = [err17];
                  } else {
                    vErrors.push(err17);
                  }
                  errors++;
                }
              }
            }
            if (data3.order !== void 0) {
              let data5 = data3.order;
              if (!(typeof data5 == "number" && (!(data5 % 1) && !isNaN(data5)) && isFinite(data5))) {
                const err18 = { instancePath: instancePath + "/position/order", schemaPath: "#/definitions/BrowserMessagePosition/properties/order/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                if (vErrors === null) {
                  vErrors = [err18];
                } else {
                  vErrors.push(err18);
                }
                errors++;
              }
              if (typeof data5 == "number" && isFinite(data5)) {
                if (data5 > 9007199254740991 || isNaN(data5)) {
                  const err19 = { instancePath: instancePath + "/position/order", schemaPath: "#/definitions/BrowserMessagePosition/properties/order/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                  if (vErrors === null) {
                    vErrors = [err19];
                  } else {
                    vErrors.push(err19);
                  }
                  errors++;
                }
                if (data5 < 0 || isNaN(data5)) {
                  const err20 = { instancePath: instancePath + "/position/order", schemaPath: "#/definitions/BrowserMessagePosition/properties/order/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
                  if (vErrors === null) {
                    vErrors = [err20];
                  } else {
                    vErrors.push(err20);
                  }
                  errors++;
                }
              }
            }
          } else {
            const err21 = { instancePath: instancePath + "/position", schemaPath: "#/definitions/BrowserMessagePosition/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err21];
            } else {
              vErrors.push(err21);
            }
            errors++;
          }
        }
        if (data.purpose !== void 0) {
          let data6 = data.purpose;
          if (typeof data6 !== "string") {
            const err22 = { instancePath: instancePath + "/purpose", schemaPath: "#/properties/purpose/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err22];
            } else {
              vErrors.push(err22);
            }
            errors++;
          }
          if (!(data6 === "process" || data6 === "answer" || data6 === "notice")) {
            const err23 = { instancePath: instancePath + "/purpose", schemaPath: "#/properties/purpose/enum", keyword: "enum", params: { allowedValues: schema52.properties.purpose.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err23];
            } else {
              vErrors.push(err23);
            }
            errors++;
          }
        }
        if (data.commitRevision !== void 0) {
          let data7 = data.commitRevision;
          if (!(typeof data7 == "number" && (!(data7 % 1) && !isNaN(data7)) && isFinite(data7))) {
            const err24 = { instancePath: instancePath + "/commitRevision", schemaPath: "#/properties/commitRevision/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err24];
            } else {
              vErrors.push(err24);
            }
            errors++;
          }
          if (typeof data7 == "number" && isFinite(data7)) {
            if (data7 > 9007199254740991 || isNaN(data7)) {
              const err25 = { instancePath: instancePath + "/commitRevision", schemaPath: "#/properties/commitRevision/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err25];
              } else {
                vErrors.push(err25);
              }
              errors++;
            }
          }
        }
        if (data.previewId !== void 0) {
          let data8 = data.previewId;
          if (typeof data8 === "string") {
            if (!pattern0.test(data8)) {
              const err26 = { instancePath: instancePath + "/previewId", schemaPath: "#/properties/previewId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err26];
              } else {
                vErrors.push(err26);
              }
              errors++;
            }
          } else {
            const err27 = { instancePath: instancePath + "/previewId", schemaPath: "#/properties/previewId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err27];
            } else {
              vErrors.push(err27);
            }
            errors++;
          }
        }
        if (data.content !== void 0) {
          if (typeof data.content !== "string") {
            const err28 = { instancePath: instancePath + "/content", schemaPath: "#/properties/content/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err28];
            } else {
              vErrors.push(err28);
            }
            errors++;
          }
        }
        if (data.contentLength !== void 0) {
          let data10 = data.contentLength;
          if (typeof data10 == "number" && isFinite(data10)) {
            if (data10 > 9007199254740991 || isNaN(data10)) {
              const err29 = { instancePath: instancePath + "/contentLength", schemaPath: "#/properties/contentLength/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err29];
              } else {
                vErrors.push(err29);
              }
              errors++;
            }
            if (data10 < 0 || isNaN(data10)) {
              const err30 = { instancePath: instancePath + "/contentLength", schemaPath: "#/properties/contentLength/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err30];
              } else {
                vErrors.push(err30);
              }
              errors++;
            }
          } else {
            const err31 = { instancePath: instancePath + "/contentLength", schemaPath: "#/properties/contentLength/type", keyword: "type", params: { type: "number" }, message: "must be number" };
            if (vErrors === null) {
              vErrors = [err31];
            } else {
              vErrors.push(err31);
            }
            errors++;
          }
        }
        if (data.truncated !== void 0) {
          if (typeof data.truncated !== "boolean") {
            const err32 = { instancePath: instancePath + "/truncated", schemaPath: "#/properties/truncated/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
            if (vErrors === null) {
              vErrors = [err32];
            } else {
              vErrors.push(err32);
            }
            errors++;
          }
        }
      } else {
        const err33 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err33];
        } else {
          vErrors.push(err33);
        }
        errors++;
      }
      validate37.errors = vErrors;
      return errors === 0;
    }
    function validate11(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      const _errs0 = errors;
      let valid0 = false;
      const _errs1 = errors;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.type === void 0) {
          const err0 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.goalId === void 0) {
          const err1 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.state === void 0) {
          const err2 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "state" }, message: "must have required property 'state'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "type" || key0 === "goalId" || key0 === "state" || key0 === "snapshot")) {
            const err3 = { instancePath, schemaPath: "#/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
        }
        if (data.type !== void 0) {
          let data0 = data.type;
          if (typeof data0 !== "string") {
            const err4 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/0/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
          if ("state_sync" !== data0) {
            const err5 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/0/properties/type/const", keyword: "const", params: { allowedValue: "state_sync" }, message: "must be equal to constant" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
        if (data.goalId !== void 0) {
          let data1 = data.goalId;
          if (typeof data1 === "string") {
            if (!pattern0.test(data1)) {
              const err6 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/0/properties/goalId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err6];
              } else {
                vErrors.push(err6);
              }
              errors++;
            }
          } else {
            const err7 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/0/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
        }
        if (data.state !== void 0) {
          if (!validate12(data.state, { instancePath: instancePath + "/state", parentData: data, parentDataProperty: "state", rootData })) {
            vErrors = vErrors === null ? validate12.errors : vErrors.concat(validate12.errors);
            errors = vErrors.length;
          }
        }
        if (data.snapshot !== void 0) {
          if (!validate18(data.snapshot, { instancePath: instancePath + "/snapshot", parentData: data, parentDataProperty: "snapshot", rootData })) {
            vErrors = vErrors === null ? validate18.errors : vErrors.concat(validate18.errors);
            errors = vErrors.length;
          }
        }
      } else {
        const err8 = { instancePath, schemaPath: "#/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err8];
        } else {
          vErrors.push(err8);
        }
        errors++;
      }
      var _valid0 = _errs1 === errors;
      valid0 = valid0 || _valid0;
      if (!valid0) {
        const _errs10 = errors;
        if (data && typeof data == "object" && !Array.isArray(data)) {
          if (data.type === void 0) {
            const err9 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
            if (vErrors === null) {
              vErrors = [err9];
            } else {
              vErrors.push(err9);
            }
            errors++;
          }
          if (data.goalId === void 0) {
            const err10 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
            if (vErrors === null) {
              vErrors = [err10];
            } else {
              vErrors.push(err10);
            }
            errors++;
          }
          if (data.outcome === void 0) {
            const err11 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "outcome" }, message: "must have required property 'outcome'" };
            if (vErrors === null) {
              vErrors = [err11];
            } else {
              vErrors.push(err11);
            }
            errors++;
          }
          for (const key1 in data) {
            if (!(key1 === "type" || key1 === "goalId" || key1 === "outcome")) {
              const err12 = { instancePath, schemaPath: "#/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
              if (vErrors === null) {
                vErrors = [err12];
              } else {
                vErrors.push(err12);
              }
              errors++;
            }
          }
          if (data.type !== void 0) {
            let data4 = data.type;
            if (typeof data4 !== "string") {
              const err13 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/1/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err13];
              } else {
                vErrors.push(err13);
              }
              errors++;
            }
            if ("input_result" !== data4) {
              const err14 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/1/properties/type/const", keyword: "const", params: { allowedValue: "input_result" }, message: "must be equal to constant" };
              if (vErrors === null) {
                vErrors = [err14];
              } else {
                vErrors.push(err14);
              }
              errors++;
            }
          }
          if (data.goalId !== void 0) {
            let data5 = data.goalId;
            if (typeof data5 === "string") {
              if (!pattern0.test(data5)) {
                const err15 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/1/properties/goalId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                if (vErrors === null) {
                  vErrors = [err15];
                } else {
                  vErrors.push(err15);
                }
                errors++;
              }
            } else {
              const err16 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/1/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err16];
              } else {
                vErrors.push(err16);
              }
              errors++;
            }
          }
          if (data.outcome !== void 0) {
            if (!validate33(data.outcome, { instancePath: instancePath + "/outcome", parentData: data, parentDataProperty: "outcome", rootData })) {
              vErrors = vErrors === null ? validate33.errors : vErrors.concat(validate33.errors);
              errors = vErrors.length;
            }
          }
        } else {
          const err17 = { instancePath, schemaPath: "#/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err17];
          } else {
            vErrors.push(err17);
          }
          errors++;
        }
        var _valid0 = _errs10 === errors;
        valid0 = valid0 || _valid0;
        if (!valid0) {
          const _errs18 = errors;
          if (data && typeof data == "object" && !Array.isArray(data)) {
            if (data.type === void 0) {
              const err18 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
              if (vErrors === null) {
                vErrors = [err18];
              } else {
                vErrors.push(err18);
              }
              errors++;
            }
            if (data.goalId === void 0) {
              const err19 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
              if (vErrors === null) {
                vErrors = [err19];
              } else {
                vErrors.push(err19);
              }
              errors++;
            }
            if (data.runId === void 0) {
              const err20 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
              if (vErrors === null) {
                vErrors = [err20];
              } else {
                vErrors.push(err20);
              }
              errors++;
            }
            if (data.activity === void 0) {
              const err21 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "activity" }, message: "must have required property 'activity'" };
              if (vErrors === null) {
                vErrors = [err21];
              } else {
                vErrors.push(err21);
              }
              errors++;
            }
            for (const key2 in data) {
              if (!(key2 === "type" || key2 === "goalId" || key2 === "runId" || key2 === "activity")) {
                const err22 = { instancePath, schemaPath: "#/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err22];
                } else {
                  vErrors.push(err22);
                }
                errors++;
              }
            }
            if (data.type !== void 0) {
              let data7 = data.type;
              if (typeof data7 !== "string") {
                const err23 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/2/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err23];
                } else {
                  vErrors.push(err23);
                }
                errors++;
              }
              if ("activity" !== data7) {
                const err24 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/2/properties/type/const", keyword: "const", params: { allowedValue: "activity" }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err24];
                } else {
                  vErrors.push(err24);
                }
                errors++;
              }
            }
            if (data.goalId !== void 0) {
              let data8 = data.goalId;
              if (typeof data8 === "string") {
                if (!pattern0.test(data8)) {
                  const err25 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/2/properties/goalId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                  if (vErrors === null) {
                    vErrors = [err25];
                  } else {
                    vErrors.push(err25);
                  }
                  errors++;
                }
              } else {
                const err26 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/2/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err26];
                } else {
                  vErrors.push(err26);
                }
                errors++;
              }
            }
            if (data.runId !== void 0) {
              let data9 = data.runId;
              if (typeof data9 === "string") {
                if (!pattern0.test(data9)) {
                  const err27 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/2/properties/runId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                  if (vErrors === null) {
                    vErrors = [err27];
                  } else {
                    vErrors.push(err27);
                  }
                  errors++;
                }
              } else {
                const err28 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/2/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err28];
                } else {
                  vErrors.push(err28);
                }
                errors++;
              }
            }
            if (data.activity !== void 0) {
              let data10 = data.activity;
              const _errs29 = errors;
              let valid5 = false;
              const _errs30 = errors;
              if (data10 && typeof data10 == "object" && !Array.isArray(data10)) {
                if (data10.kind === void 0) {
                  const err29 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/0/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                  if (vErrors === null) {
                    vErrors = [err29];
                  } else {
                    vErrors.push(err29);
                  }
                  errors++;
                }
                if (data10.text === void 0) {
                  const err30 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/0/required", keyword: "required", params: { missingProperty: "text" }, message: "must have required property 'text'" };
                  if (vErrors === null) {
                    vErrors = [err30];
                  } else {
                    vErrors.push(err30);
                  }
                  errors++;
                }
                if (data10.truncated === void 0) {
                  const err31 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/0/required", keyword: "required", params: { missingProperty: "truncated" }, message: "must have required property 'truncated'" };
                  if (vErrors === null) {
                    vErrors = [err31];
                  } else {
                    vErrors.push(err31);
                  }
                  errors++;
                }
                if (data10.sourceEventId === void 0) {
                  const err32 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/0/required", keyword: "required", params: { missingProperty: "sourceEventId" }, message: "must have required property 'sourceEventId'" };
                  if (vErrors === null) {
                    vErrors = [err32];
                  } else {
                    vErrors.push(err32);
                  }
                  errors++;
                }
                if (data10.sourceCursor === void 0) {
                  const err33 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/0/required", keyword: "required", params: { missingProperty: "sourceCursor" }, message: "must have required property 'sourceCursor'" };
                  if (vErrors === null) {
                    vErrors = [err33];
                  } else {
                    vErrors.push(err33);
                  }
                  errors++;
                }
                if (data10.sourceKey === void 0) {
                  const err34 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/0/required", keyword: "required", params: { missingProperty: "sourceKey" }, message: "must have required property 'sourceKey'" };
                  if (vErrors === null) {
                    vErrors = [err34];
                  } else {
                    vErrors.push(err34);
                  }
                  errors++;
                }
                if (data10.startOffset === void 0) {
                  const err35 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/0/required", keyword: "required", params: { missingProperty: "startOffset" }, message: "must have required property 'startOffset'" };
                  if (vErrors === null) {
                    vErrors = [err35];
                  } else {
                    vErrors.push(err35);
                  }
                  errors++;
                }
                for (const key3 in data10) {
                  if (!(key3 === "kind" || key3 === "text" || key3 === "truncated" || key3 === "sourceEventId" || key3 === "sourceCursor" || key3 === "sourceKey" || key3 === "startOffset")) {
                    const err36 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err36];
                    } else {
                      vErrors.push(err36);
                    }
                    errors++;
                  }
                }
                if (data10.kind !== void 0) {
                  let data11 = data10.kind;
                  if (typeof data11 !== "string") {
                    const err37 = { instancePath: instancePath + "/activity/kind", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/0/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err37];
                    } else {
                      vErrors.push(err37);
                    }
                    errors++;
                  }
                  if ("assistant_text_delta" !== data11) {
                    const err38 = { instancePath: instancePath + "/activity/kind", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/0/properties/kind/const", keyword: "const", params: { allowedValue: "assistant_text_delta" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err38];
                    } else {
                      vErrors.push(err38);
                    }
                    errors++;
                  }
                }
                if (data10.text !== void 0) {
                  if (typeof data10.text !== "string") {
                    const err39 = { instancePath: instancePath + "/activity/text", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/0/properties/text/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err39];
                    } else {
                      vErrors.push(err39);
                    }
                    errors++;
                  }
                }
                if (data10.truncated !== void 0) {
                  if (typeof data10.truncated !== "boolean") {
                    const err40 = { instancePath: instancePath + "/activity/truncated", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/0/properties/truncated/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                    if (vErrors === null) {
                      vErrors = [err40];
                    } else {
                      vErrors.push(err40);
                    }
                    errors++;
                  }
                }
                if (data10.sourceEventId !== void 0) {
                  let data14 = data10.sourceEventId;
                  if (typeof data14 === "string") {
                    if (!pattern0.test(data14)) {
                      const err41 = { instancePath: instancePath + "/activity/sourceEventId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/0/properties/sourceEventId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err41];
                      } else {
                        vErrors.push(err41);
                      }
                      errors++;
                    }
                  } else {
                    const err42 = { instancePath: instancePath + "/activity/sourceEventId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/0/properties/sourceEventId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err42];
                    } else {
                      vErrors.push(err42);
                    }
                    errors++;
                  }
                }
                if (data10.sourceCursor !== void 0) {
                  let data15 = data10.sourceCursor;
                  if (!(typeof data15 == "number" && (!(data15 % 1) && !isNaN(data15)) && isFinite(data15))) {
                    const err43 = { instancePath: instancePath + "/activity/sourceCursor", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/0/properties/sourceCursor/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                    if (vErrors === null) {
                      vErrors = [err43];
                    } else {
                      vErrors.push(err43);
                    }
                    errors++;
                  }
                  if (typeof data15 == "number" && isFinite(data15)) {
                    if (data15 > 9007199254740991 || isNaN(data15)) {
                      const err44 = { instancePath: instancePath + "/activity/sourceCursor", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/0/properties/sourceCursor/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                      if (vErrors === null) {
                        vErrors = [err44];
                      } else {
                        vErrors.push(err44);
                      }
                      errors++;
                    }
                    if (data15 < 1 || isNaN(data15)) {
                      const err45 = { instancePath: instancePath + "/activity/sourceCursor", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/0/properties/sourceCursor/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
                      if (vErrors === null) {
                        vErrors = [err45];
                      } else {
                        vErrors.push(err45);
                      }
                      errors++;
                    }
                  }
                }
                if (data10.sourceKey !== void 0) {
                  let data16 = data10.sourceKey;
                  if (typeof data16 === "string") {
                    if (!pattern0.test(data16)) {
                      const err46 = { instancePath: instancePath + "/activity/sourceKey", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/0/properties/sourceKey/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err46];
                      } else {
                        vErrors.push(err46);
                      }
                      errors++;
                    }
                  } else {
                    const err47 = { instancePath: instancePath + "/activity/sourceKey", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/0/properties/sourceKey/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err47];
                    } else {
                      vErrors.push(err47);
                    }
                    errors++;
                  }
                }
                if (data10.startOffset !== void 0) {
                  let data17 = data10.startOffset;
                  if (!(typeof data17 == "number" && (!(data17 % 1) && !isNaN(data17)) && isFinite(data17))) {
                    const err48 = { instancePath: instancePath + "/activity/startOffset", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/0/properties/startOffset/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                    if (vErrors === null) {
                      vErrors = [err48];
                    } else {
                      vErrors.push(err48);
                    }
                    errors++;
                  }
                  if (typeof data17 == "number" && isFinite(data17)) {
                    if (data17 > 9007199254740991 || isNaN(data17)) {
                      const err49 = { instancePath: instancePath + "/activity/startOffset", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/0/properties/startOffset/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                      if (vErrors === null) {
                        vErrors = [err49];
                      } else {
                        vErrors.push(err49);
                      }
                      errors++;
                    }
                    if (data17 < 0 || isNaN(data17)) {
                      const err50 = { instancePath: instancePath + "/activity/startOffset", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/0/properties/startOffset/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
                      if (vErrors === null) {
                        vErrors = [err50];
                      } else {
                        vErrors.push(err50);
                      }
                      errors++;
                    }
                  }
                }
              } else {
                const err51 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err51];
                } else {
                  vErrors.push(err51);
                }
                errors++;
              }
              var _valid1 = _errs30 === errors;
              valid5 = valid5 || _valid1;
              if (!valid5) {
                const _errs47 = errors;
                if (data10 && typeof data10 == "object" && !Array.isArray(data10)) {
                  if (data10.kind === void 0) {
                    const err52 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/1/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                    if (vErrors === null) {
                      vErrors = [err52];
                    } else {
                      vErrors.push(err52);
                    }
                    errors++;
                  }
                  if (data10.text === void 0) {
                    const err53 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/1/required", keyword: "required", params: { missingProperty: "text" }, message: "must have required property 'text'" };
                    if (vErrors === null) {
                      vErrors = [err53];
                    } else {
                      vErrors.push(err53);
                    }
                    errors++;
                  }
                  if (data10.truncated === void 0) {
                    const err54 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/1/required", keyword: "required", params: { missingProperty: "truncated" }, message: "must have required property 'truncated'" };
                    if (vErrors === null) {
                      vErrors = [err54];
                    } else {
                      vErrors.push(err54);
                    }
                    errors++;
                  }
                  if (data10.sourceEventId === void 0) {
                    const err55 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/1/required", keyword: "required", params: { missingProperty: "sourceEventId" }, message: "must have required property 'sourceEventId'" };
                    if (vErrors === null) {
                      vErrors = [err55];
                    } else {
                      vErrors.push(err55);
                    }
                    errors++;
                  }
                  if (data10.sourceCursor === void 0) {
                    const err56 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/1/required", keyword: "required", params: { missingProperty: "sourceCursor" }, message: "must have required property 'sourceCursor'" };
                    if (vErrors === null) {
                      vErrors = [err56];
                    } else {
                      vErrors.push(err56);
                    }
                    errors++;
                  }
                  if (data10.sourceKey === void 0) {
                    const err57 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/1/required", keyword: "required", params: { missingProperty: "sourceKey" }, message: "must have required property 'sourceKey'" };
                    if (vErrors === null) {
                      vErrors = [err57];
                    } else {
                      vErrors.push(err57);
                    }
                    errors++;
                  }
                  if (data10.startOffset === void 0) {
                    const err58 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/1/required", keyword: "required", params: { missingProperty: "startOffset" }, message: "must have required property 'startOffset'" };
                    if (vErrors === null) {
                      vErrors = [err58];
                    } else {
                      vErrors.push(err58);
                    }
                    errors++;
                  }
                  for (const key4 in data10) {
                    if (!(key4 === "kind" || key4 === "text" || key4 === "truncated" || key4 === "sourceEventId" || key4 === "sourceCursor" || key4 === "sourceKey" || key4 === "startOffset" || key4 === "executionUnitId")) {
                      const err59 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key4 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err59];
                      } else {
                        vErrors.push(err59);
                      }
                      errors++;
                    }
                  }
                  if (data10.kind !== void 0) {
                    let data18 = data10.kind;
                    if (typeof data18 !== "string") {
                      const err60 = { instancePath: instancePath + "/activity/kind", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/1/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err60];
                      } else {
                        vErrors.push(err60);
                      }
                      errors++;
                    }
                    if ("assistant_reasoning_delta" !== data18) {
                      const err61 = { instancePath: instancePath + "/activity/kind", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/1/properties/kind/const", keyword: "const", params: { allowedValue: "assistant_reasoning_delta" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err61];
                      } else {
                        vErrors.push(err61);
                      }
                      errors++;
                    }
                  }
                  if (data10.text !== void 0) {
                    if (typeof data10.text !== "string") {
                      const err62 = { instancePath: instancePath + "/activity/text", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/1/properties/text/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err62];
                      } else {
                        vErrors.push(err62);
                      }
                      errors++;
                    }
                  }
                  if (data10.truncated !== void 0) {
                    if (typeof data10.truncated !== "boolean") {
                      const err63 = { instancePath: instancePath + "/activity/truncated", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/1/properties/truncated/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                      if (vErrors === null) {
                        vErrors = [err63];
                      } else {
                        vErrors.push(err63);
                      }
                      errors++;
                    }
                  }
                  if (data10.sourceEventId !== void 0) {
                    let data21 = data10.sourceEventId;
                    if (typeof data21 === "string") {
                      if (!pattern0.test(data21)) {
                        const err64 = { instancePath: instancePath + "/activity/sourceEventId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/1/properties/sourceEventId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                        if (vErrors === null) {
                          vErrors = [err64];
                        } else {
                          vErrors.push(err64);
                        }
                        errors++;
                      }
                    } else {
                      const err65 = { instancePath: instancePath + "/activity/sourceEventId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/1/properties/sourceEventId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err65];
                      } else {
                        vErrors.push(err65);
                      }
                      errors++;
                    }
                  }
                  if (data10.sourceCursor !== void 0) {
                    let data22 = data10.sourceCursor;
                    if (!(typeof data22 == "number" && (!(data22 % 1) && !isNaN(data22)) && isFinite(data22))) {
                      const err66 = { instancePath: instancePath + "/activity/sourceCursor", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/1/properties/sourceCursor/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                      if (vErrors === null) {
                        vErrors = [err66];
                      } else {
                        vErrors.push(err66);
                      }
                      errors++;
                    }
                    if (typeof data22 == "number" && isFinite(data22)) {
                      if (data22 > 9007199254740991 || isNaN(data22)) {
                        const err67 = { instancePath: instancePath + "/activity/sourceCursor", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/1/properties/sourceCursor/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                        if (vErrors === null) {
                          vErrors = [err67];
                        } else {
                          vErrors.push(err67);
                        }
                        errors++;
                      }
                      if (data22 < 1 || isNaN(data22)) {
                        const err68 = { instancePath: instancePath + "/activity/sourceCursor", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/1/properties/sourceCursor/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
                        if (vErrors === null) {
                          vErrors = [err68];
                        } else {
                          vErrors.push(err68);
                        }
                        errors++;
                      }
                    }
                  }
                  if (data10.sourceKey !== void 0) {
                    let data23 = data10.sourceKey;
                    if (typeof data23 === "string") {
                      if (!pattern0.test(data23)) {
                        const err69 = { instancePath: instancePath + "/activity/sourceKey", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/1/properties/sourceKey/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                        if (vErrors === null) {
                          vErrors = [err69];
                        } else {
                          vErrors.push(err69);
                        }
                        errors++;
                      }
                    } else {
                      const err70 = { instancePath: instancePath + "/activity/sourceKey", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/1/properties/sourceKey/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err70];
                      } else {
                        vErrors.push(err70);
                      }
                      errors++;
                    }
                  }
                  if (data10.startOffset !== void 0) {
                    let data24 = data10.startOffset;
                    if (!(typeof data24 == "number" && (!(data24 % 1) && !isNaN(data24)) && isFinite(data24))) {
                      const err71 = { instancePath: instancePath + "/activity/startOffset", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/1/properties/startOffset/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                      if (vErrors === null) {
                        vErrors = [err71];
                      } else {
                        vErrors.push(err71);
                      }
                      errors++;
                    }
                    if (typeof data24 == "number" && isFinite(data24)) {
                      if (data24 > 9007199254740991 || isNaN(data24)) {
                        const err72 = { instancePath: instancePath + "/activity/startOffset", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/1/properties/startOffset/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                        if (vErrors === null) {
                          vErrors = [err72];
                        } else {
                          vErrors.push(err72);
                        }
                        errors++;
                      }
                      if (data24 < 0 || isNaN(data24)) {
                        const err73 = { instancePath: instancePath + "/activity/startOffset", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/1/properties/startOffset/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
                        if (vErrors === null) {
                          vErrors = [err73];
                        } else {
                          vErrors.push(err73);
                        }
                        errors++;
                      }
                    }
                  }
                  if (data10.executionUnitId !== void 0) {
                    let data25 = data10.executionUnitId;
                    if (typeof data25 === "string") {
                      if (!pattern0.test(data25)) {
                        const err74 = { instancePath: instancePath + "/activity/executionUnitId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/1/properties/executionUnitId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                        if (vErrors === null) {
                          vErrors = [err74];
                        } else {
                          vErrors.push(err74);
                        }
                        errors++;
                      }
                    } else {
                      const err75 = { instancePath: instancePath + "/activity/executionUnitId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/1/properties/executionUnitId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err75];
                      } else {
                        vErrors.push(err75);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err76 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err76];
                  } else {
                    vErrors.push(err76);
                  }
                  errors++;
                }
                var _valid1 = _errs47 === errors;
                valid5 = valid5 || _valid1;
                if (!valid5) {
                  const _errs66 = errors;
                  if (data10 && typeof data10 == "object" && !Array.isArray(data10)) {
                    if (data10.kind === void 0) {
                      const err77 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/2/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                      if (vErrors === null) {
                        vErrors = [err77];
                      } else {
                        vErrors.push(err77);
                      }
                      errors++;
                    }
                    if (data10.sourceEventId === void 0) {
                      const err78 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/2/required", keyword: "required", params: { missingProperty: "sourceEventId" }, message: "must have required property 'sourceEventId'" };
                      if (vErrors === null) {
                        vErrors = [err78];
                      } else {
                        vErrors.push(err78);
                      }
                      errors++;
                    }
                    if (data10.sourceCursor === void 0) {
                      const err79 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/2/required", keyword: "required", params: { missingProperty: "sourceCursor" }, message: "must have required property 'sourceCursor'" };
                      if (vErrors === null) {
                        vErrors = [err79];
                      } else {
                        vErrors.push(err79);
                      }
                      errors++;
                    }
                    if (data10.sourceKey === void 0) {
                      const err80 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/2/required", keyword: "required", params: { missingProperty: "sourceKey" }, message: "must have required property 'sourceKey'" };
                      if (vErrors === null) {
                        vErrors = [err80];
                      } else {
                        vErrors.push(err80);
                      }
                      errors++;
                    }
                    if (data10.reason === void 0) {
                      const err81 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/2/required", keyword: "required", params: { missingProperty: "reason" }, message: "must have required property 'reason'" };
                      if (vErrors === null) {
                        vErrors = [err81];
                      } else {
                        vErrors.push(err81);
                      }
                      errors++;
                    }
                    for (const key5 in data10) {
                      if (!(key5 === "kind" || key5 === "sourceEventId" || key5 === "sourceCursor" || key5 === "sourceKey" || key5 === "reason")) {
                        const err82 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key5 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err82];
                        } else {
                          vErrors.push(err82);
                        }
                        errors++;
                      }
                    }
                    if (data10.kind !== void 0) {
                      let data26 = data10.kind;
                      if (typeof data26 !== "string") {
                        const err83 = { instancePath: instancePath + "/activity/kind", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/2/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err83];
                        } else {
                          vErrors.push(err83);
                        }
                        errors++;
                      }
                      if ("assistant_text_invalidated" !== data26) {
                        const err84 = { instancePath: instancePath + "/activity/kind", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/2/properties/kind/const", keyword: "const", params: { allowedValue: "assistant_text_invalidated" }, message: "must be equal to constant" };
                        if (vErrors === null) {
                          vErrors = [err84];
                        } else {
                          vErrors.push(err84);
                        }
                        errors++;
                      }
                    }
                    if (data10.sourceEventId !== void 0) {
                      let data27 = data10.sourceEventId;
                      if (typeof data27 === "string") {
                        if (!pattern0.test(data27)) {
                          const err85 = { instancePath: instancePath + "/activity/sourceEventId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/2/properties/sourceEventId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                          if (vErrors === null) {
                            vErrors = [err85];
                          } else {
                            vErrors.push(err85);
                          }
                          errors++;
                        }
                      } else {
                        const err86 = { instancePath: instancePath + "/activity/sourceEventId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/2/properties/sourceEventId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err86];
                        } else {
                          vErrors.push(err86);
                        }
                        errors++;
                      }
                    }
                    if (data10.sourceCursor !== void 0) {
                      let data28 = data10.sourceCursor;
                      if (!(typeof data28 == "number" && (!(data28 % 1) && !isNaN(data28)) && isFinite(data28))) {
                        const err87 = { instancePath: instancePath + "/activity/sourceCursor", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/2/properties/sourceCursor/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                        if (vErrors === null) {
                          vErrors = [err87];
                        } else {
                          vErrors.push(err87);
                        }
                        errors++;
                      }
                      if (typeof data28 == "number" && isFinite(data28)) {
                        if (data28 > 9007199254740991 || isNaN(data28)) {
                          const err88 = { instancePath: instancePath + "/activity/sourceCursor", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/2/properties/sourceCursor/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                          if (vErrors === null) {
                            vErrors = [err88];
                          } else {
                            vErrors.push(err88);
                          }
                          errors++;
                        }
                        if (data28 < 1 || isNaN(data28)) {
                          const err89 = { instancePath: instancePath + "/activity/sourceCursor", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/2/properties/sourceCursor/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
                          if (vErrors === null) {
                            vErrors = [err89];
                          } else {
                            vErrors.push(err89);
                          }
                          errors++;
                        }
                      }
                    }
                    if (data10.sourceKey !== void 0) {
                      let data29 = data10.sourceKey;
                      if (typeof data29 === "string") {
                        if (!pattern0.test(data29)) {
                          const err90 = { instancePath: instancePath + "/activity/sourceKey", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/2/properties/sourceKey/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                          if (vErrors === null) {
                            vErrors = [err90];
                          } else {
                            vErrors.push(err90);
                          }
                          errors++;
                        }
                      } else {
                        const err91 = { instancePath: instancePath + "/activity/sourceKey", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/2/properties/sourceKey/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err91];
                        } else {
                          vErrors.push(err91);
                        }
                        errors++;
                      }
                    }
                    if (data10.reason !== void 0) {
                      let data30 = data10.reason;
                      if (typeof data30 !== "string") {
                        const err92 = { instancePath: instancePath + "/activity/reason", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/2/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err92];
                        } else {
                          vErrors.push(err92);
                        }
                        errors++;
                      }
                      if (!(data30 === "cancelled" || data30 === "failed" || data30 === "discarded")) {
                        const err93 = { instancePath: instancePath + "/activity/reason", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/2/properties/reason/enum", keyword: "enum", params: { allowedValues: schema51.anyOf[2].properties.reason.enum }, message: "must be equal to one of the allowed values" };
                        if (vErrors === null) {
                          vErrors = [err93];
                        } else {
                          vErrors.push(err93);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err94 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err94];
                    } else {
                      vErrors.push(err94);
                    }
                    errors++;
                  }
                  var _valid1 = _errs66 === errors;
                  valid5 = valid5 || _valid1;
                  if (!valid5) {
                    const _errs79 = errors;
                    if (data10 && typeof data10 == "object" && !Array.isArray(data10)) {
                      if (data10.kind === void 0) {
                        const err95 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/3/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                        if (vErrors === null) {
                          vErrors = [err95];
                        } else {
                          vErrors.push(err95);
                        }
                        errors++;
                      }
                      for (const key6 in data10) {
                        if (!(key6 === "kind" || key6 === "stage" || key6 === "modelCallId" || key6 === "executionUnitId" || key6 === "occurredAt")) {
                          const err96 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/3/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key6 }, message: "must NOT have additional properties" };
                          if (vErrors === null) {
                            vErrors = [err96];
                          } else {
                            vErrors.push(err96);
                          }
                          errors++;
                        }
                      }
                      if (data10.kind !== void 0) {
                        let data31 = data10.kind;
                        if (typeof data31 !== "string") {
                          const err97 = { instancePath: instancePath + "/activity/kind", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/3/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err97];
                          } else {
                            vErrors.push(err97);
                          }
                          errors++;
                        }
                        if ("model_started" !== data31) {
                          const err98 = { instancePath: instancePath + "/activity/kind", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/3/properties/kind/const", keyword: "const", params: { allowedValue: "model_started" }, message: "must be equal to constant" };
                          if (vErrors === null) {
                            vErrors = [err98];
                          } else {
                            vErrors.push(err98);
                          }
                          errors++;
                        }
                      }
                      if (data10.stage !== void 0) {
                        let data32 = data10.stage;
                        if (typeof data32 !== "string") {
                          const err99 = { instancePath: instancePath + "/activity/stage", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/3/properties/stage/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err99];
                          } else {
                            vErrors.push(err99);
                          }
                          errors++;
                        }
                        if (!(data32 === "think" || data32 === "decide" || data32 === "completion_review")) {
                          const err100 = { instancePath: instancePath + "/activity/stage", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/3/properties/stage/enum", keyword: "enum", params: { allowedValues: schema51.anyOf[3].properties.stage.enum }, message: "must be equal to one of the allowed values" };
                          if (vErrors === null) {
                            vErrors = [err100];
                          } else {
                            vErrors.push(err100);
                          }
                          errors++;
                        }
                      }
                      if (data10.modelCallId !== void 0) {
                        let data33 = data10.modelCallId;
                        if (typeof data33 === "string") {
                          if (!pattern0.test(data33)) {
                            const err101 = { instancePath: instancePath + "/activity/modelCallId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/3/properties/modelCallId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                            if (vErrors === null) {
                              vErrors = [err101];
                            } else {
                              vErrors.push(err101);
                            }
                            errors++;
                          }
                        } else {
                          const err102 = { instancePath: instancePath + "/activity/modelCallId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/3/properties/modelCallId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err102];
                          } else {
                            vErrors.push(err102);
                          }
                          errors++;
                        }
                      }
                      if (data10.executionUnitId !== void 0) {
                        let data34 = data10.executionUnitId;
                        if (typeof data34 === "string") {
                          if (!pattern0.test(data34)) {
                            const err103 = { instancePath: instancePath + "/activity/executionUnitId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/3/properties/executionUnitId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                            if (vErrors === null) {
                              vErrors = [err103];
                            } else {
                              vErrors.push(err103);
                            }
                            errors++;
                          }
                        } else {
                          const err104 = { instancePath: instancePath + "/activity/executionUnitId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/3/properties/executionUnitId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err104];
                          } else {
                            vErrors.push(err104);
                          }
                          errors++;
                        }
                      }
                      if (data10.occurredAt !== void 0) {
                        if (typeof data10.occurredAt !== "string") {
                          const err105 = { instancePath: instancePath + "/activity/occurredAt", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/3/properties/occurredAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err105];
                          } else {
                            vErrors.push(err105);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err106 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/3/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                      if (vErrors === null) {
                        vErrors = [err106];
                      } else {
                        vErrors.push(err106);
                      }
                      errors++;
                    }
                    var _valid1 = _errs79 === errors;
                    valid5 = valid5 || _valid1;
                    if (!valid5) {
                      const _errs92 = errors;
                      if (data10 && typeof data10 == "object" && !Array.isArray(data10)) {
                        if (data10.kind === void 0) {
                          const err107 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/4/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                          if (vErrors === null) {
                            vErrors = [err107];
                          } else {
                            vErrors.push(err107);
                          }
                          errors++;
                        }
                        for (const key7 in data10) {
                          if (!(key7 === "kind")) {
                            const err108 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/4/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key7 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err108];
                            } else {
                              vErrors.push(err108);
                            }
                            errors++;
                          }
                        }
                        if (data10.kind !== void 0) {
                          let data36 = data10.kind;
                          if (typeof data36 !== "string") {
                            const err109 = { instancePath: instancePath + "/activity/kind", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/4/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err109];
                            } else {
                              vErrors.push(err109);
                            }
                            errors++;
                          }
                          if ("model_completed" !== data36) {
                            const err110 = { instancePath: instancePath + "/activity/kind", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/4/properties/kind/const", keyword: "const", params: { allowedValue: "model_completed" }, message: "must be equal to constant" };
                            if (vErrors === null) {
                              vErrors = [err110];
                            } else {
                              vErrors.push(err110);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err111 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/4/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err111];
                        } else {
                          vErrors.push(err111);
                        }
                        errors++;
                      }
                      var _valid1 = _errs92 === errors;
                      valid5 = valid5 || _valid1;
                      if (!valid5) {
                        const _errs97 = errors;
                        if (data10 && typeof data10 == "object" && !Array.isArray(data10)) {
                          if (data10.kind === void 0) {
                            const err112 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/5/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                            if (vErrors === null) {
                              vErrors = [err112];
                            } else {
                              vErrors.push(err112);
                            }
                            errors++;
                          }
                          for (const key8 in data10) {
                            if (!(key8 === "kind")) {
                              const err113 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/5/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key8 }, message: "must NOT have additional properties" };
                              if (vErrors === null) {
                                vErrors = [err113];
                              } else {
                                vErrors.push(err113);
                              }
                              errors++;
                            }
                          }
                          if (data10.kind !== void 0) {
                            let data37 = data10.kind;
                            if (typeof data37 !== "string") {
                              const err114 = { instancePath: instancePath + "/activity/kind", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/5/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err114];
                              } else {
                                vErrors.push(err114);
                              }
                              errors++;
                            }
                            if ("step_started" !== data37) {
                              const err115 = { instancePath: instancePath + "/activity/kind", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/5/properties/kind/const", keyword: "const", params: { allowedValue: "step_started" }, message: "must be equal to constant" };
                              if (vErrors === null) {
                                vErrors = [err115];
                              } else {
                                vErrors.push(err115);
                              }
                              errors++;
                            }
                          }
                        } else {
                          const err116 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/5/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                          if (vErrors === null) {
                            vErrors = [err116];
                          } else {
                            vErrors.push(err116);
                          }
                          errors++;
                        }
                        var _valid1 = _errs97 === errors;
                        valid5 = valid5 || _valid1;
                        if (!valid5) {
                          const _errs102 = errors;
                          if (data10 && typeof data10 == "object" && !Array.isArray(data10)) {
                            if (data10.kind === void 0) {
                              const err117 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/6/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                              if (vErrors === null) {
                                vErrors = [err117];
                              } else {
                                vErrors.push(err117);
                              }
                              errors++;
                            }
                            if (data10.sourceEventId === void 0) {
                              const err118 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/6/required", keyword: "required", params: { missingProperty: "sourceEventId" }, message: "must have required property 'sourceEventId'" };
                              if (vErrors === null) {
                                vErrors = [err118];
                              } else {
                                vErrors.push(err118);
                              }
                              errors++;
                            }
                            if (data10.sourceCursor === void 0) {
                              const err119 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/6/required", keyword: "required", params: { missingProperty: "sourceCursor" }, message: "must have required property 'sourceCursor'" };
                              if (vErrors === null) {
                                vErrors = [err119];
                              } else {
                                vErrors.push(err119);
                              }
                              errors++;
                            }
                            if (data10.actionId === void 0) {
                              const err120 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/6/required", keyword: "required", params: { missingProperty: "actionId" }, message: "must have required property 'actionId'" };
                              if (vErrors === null) {
                                vErrors = [err120];
                              } else {
                                vErrors.push(err120);
                              }
                              errors++;
                            }
                            if (data10.executionUnitId === void 0) {
                              const err121 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/6/required", keyword: "required", params: { missingProperty: "executionUnitId" }, message: "must have required property 'executionUnitId'" };
                              if (vErrors === null) {
                                vErrors = [err121];
                              } else {
                                vErrors.push(err121);
                              }
                              errors++;
                            }
                            if (data10.toolId === void 0) {
                              const err122 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/6/required", keyword: "required", params: { missingProperty: "toolId" }, message: "must have required property 'toolId'" };
                              if (vErrors === null) {
                                vErrors = [err122];
                              } else {
                                vErrors.push(err122);
                              }
                              errors++;
                            }
                            for (const key9 in data10) {
                              if (!(key9 === "kind" || key9 === "sourceEventId" || key9 === "sourceCursor" || key9 === "actionId" || key9 === "executionUnitId" || key9 === "toolId" || key9 === "inputSummary")) {
                                const err123 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/6/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key9 }, message: "must NOT have additional properties" };
                                if (vErrors === null) {
                                  vErrors = [err123];
                                } else {
                                  vErrors.push(err123);
                                }
                                errors++;
                              }
                            }
                            if (data10.kind !== void 0) {
                              let data38 = data10.kind;
                              if (typeof data38 !== "string") {
                                const err124 = { instancePath: instancePath + "/activity/kind", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/6/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err124];
                                } else {
                                  vErrors.push(err124);
                                }
                                errors++;
                              }
                              if ("tool_started" !== data38) {
                                const err125 = { instancePath: instancePath + "/activity/kind", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/6/properties/kind/const", keyword: "const", params: { allowedValue: "tool_started" }, message: "must be equal to constant" };
                                if (vErrors === null) {
                                  vErrors = [err125];
                                } else {
                                  vErrors.push(err125);
                                }
                                errors++;
                              }
                            }
                            if (data10.sourceEventId !== void 0) {
                              let data39 = data10.sourceEventId;
                              if (typeof data39 === "string") {
                                if (!pattern0.test(data39)) {
                                  const err126 = { instancePath: instancePath + "/activity/sourceEventId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/6/properties/sourceEventId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                                  if (vErrors === null) {
                                    vErrors = [err126];
                                  } else {
                                    vErrors.push(err126);
                                  }
                                  errors++;
                                }
                              } else {
                                const err127 = { instancePath: instancePath + "/activity/sourceEventId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/6/properties/sourceEventId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err127];
                                } else {
                                  vErrors.push(err127);
                                }
                                errors++;
                              }
                            }
                            if (data10.sourceCursor !== void 0) {
                              let data40 = data10.sourceCursor;
                              if (!(typeof data40 == "number" && (!(data40 % 1) && !isNaN(data40)) && isFinite(data40))) {
                                const err128 = { instancePath: instancePath + "/activity/sourceCursor", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/6/properties/sourceCursor/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                                if (vErrors === null) {
                                  vErrors = [err128];
                                } else {
                                  vErrors.push(err128);
                                }
                                errors++;
                              }
                              if (typeof data40 == "number" && isFinite(data40)) {
                                if (data40 > 9007199254740991 || isNaN(data40)) {
                                  const err129 = { instancePath: instancePath + "/activity/sourceCursor", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/6/properties/sourceCursor/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                                  if (vErrors === null) {
                                    vErrors = [err129];
                                  } else {
                                    vErrors.push(err129);
                                  }
                                  errors++;
                                }
                                if (data40 < 1 || isNaN(data40)) {
                                  const err130 = { instancePath: instancePath + "/activity/sourceCursor", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/6/properties/sourceCursor/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
                                  if (vErrors === null) {
                                    vErrors = [err130];
                                  } else {
                                    vErrors.push(err130);
                                  }
                                  errors++;
                                }
                              }
                            }
                            if (data10.actionId !== void 0) {
                              let data41 = data10.actionId;
                              if (typeof data41 === "string") {
                                if (!pattern0.test(data41)) {
                                  const err131 = { instancePath: instancePath + "/activity/actionId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/6/properties/actionId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                                  if (vErrors === null) {
                                    vErrors = [err131];
                                  } else {
                                    vErrors.push(err131);
                                  }
                                  errors++;
                                }
                              } else {
                                const err132 = { instancePath: instancePath + "/activity/actionId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/6/properties/actionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err132];
                                } else {
                                  vErrors.push(err132);
                                }
                                errors++;
                              }
                            }
                            if (data10.executionUnitId !== void 0) {
                              let data42 = data10.executionUnitId;
                              if (typeof data42 === "string") {
                                if (!pattern0.test(data42)) {
                                  const err133 = { instancePath: instancePath + "/activity/executionUnitId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/6/properties/executionUnitId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                                  if (vErrors === null) {
                                    vErrors = [err133];
                                  } else {
                                    vErrors.push(err133);
                                  }
                                  errors++;
                                }
                              } else {
                                const err134 = { instancePath: instancePath + "/activity/executionUnitId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/6/properties/executionUnitId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err134];
                                } else {
                                  vErrors.push(err134);
                                }
                                errors++;
                              }
                            }
                            if (data10.toolId !== void 0) {
                              let data43 = data10.toolId;
                              if (typeof data43 === "string") {
                                if (!pattern0.test(data43)) {
                                  const err135 = { instancePath: instancePath + "/activity/toolId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/6/properties/toolId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                                  if (vErrors === null) {
                                    vErrors = [err135];
                                  } else {
                                    vErrors.push(err135);
                                  }
                                  errors++;
                                }
                              } else {
                                const err136 = { instancePath: instancePath + "/activity/toolId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/6/properties/toolId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err136];
                                } else {
                                  vErrors.push(err136);
                                }
                                errors++;
                              }
                            }
                            if (data10.inputSummary !== void 0) {
                              if (typeof data10.inputSummary !== "string") {
                                const err137 = { instancePath: instancePath + "/activity/inputSummary", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/6/properties/inputSummary/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err137];
                                } else {
                                  vErrors.push(err137);
                                }
                                errors++;
                              }
                            }
                          } else {
                            const err138 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/6/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                            if (vErrors === null) {
                              vErrors = [err138];
                            } else {
                              vErrors.push(err138);
                            }
                            errors++;
                          }
                          var _valid1 = _errs102 === errors;
                          valid5 = valid5 || _valid1;
                          if (!valid5) {
                            const _errs119 = errors;
                            if (data10 && typeof data10 == "object" && !Array.isArray(data10)) {
                              if (data10.kind === void 0) {
                                const err139 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/7/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                                if (vErrors === null) {
                                  vErrors = [err139];
                                } else {
                                  vErrors.push(err139);
                                }
                                errors++;
                              }
                              if (data10.sourceEventId === void 0) {
                                const err140 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/7/required", keyword: "required", params: { missingProperty: "sourceEventId" }, message: "must have required property 'sourceEventId'" };
                                if (vErrors === null) {
                                  vErrors = [err140];
                                } else {
                                  vErrors.push(err140);
                                }
                                errors++;
                              }
                              if (data10.sourceCursor === void 0) {
                                const err141 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/7/required", keyword: "required", params: { missingProperty: "sourceCursor" }, message: "must have required property 'sourceCursor'" };
                                if (vErrors === null) {
                                  vErrors = [err141];
                                } else {
                                  vErrors.push(err141);
                                }
                                errors++;
                              }
                              if (data10.actionId === void 0) {
                                const err142 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/7/required", keyword: "required", params: { missingProperty: "actionId" }, message: "must have required property 'actionId'" };
                                if (vErrors === null) {
                                  vErrors = [err142];
                                } else {
                                  vErrors.push(err142);
                                }
                                errors++;
                              }
                              if (data10.toolId === void 0) {
                                const err143 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/7/required", keyword: "required", params: { missingProperty: "toolId" }, message: "must have required property 'toolId'" };
                                if (vErrors === null) {
                                  vErrors = [err143];
                                } else {
                                  vErrors.push(err143);
                                }
                                errors++;
                              }
                              if (data10.outcome === void 0) {
                                const err144 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/7/required", keyword: "required", params: { missingProperty: "outcome" }, message: "must have required property 'outcome'" };
                                if (vErrors === null) {
                                  vErrors = [err144];
                                } else {
                                  vErrors.push(err144);
                                }
                                errors++;
                              }
                              for (const key10 in data10) {
                                if (!(key10 === "kind" || key10 === "sourceEventId" || key10 === "sourceCursor" || key10 === "actionId" || key10 === "toolId" || key10 === "outcome" || key10 === "summary")) {
                                  const err145 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/7/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key10 }, message: "must NOT have additional properties" };
                                  if (vErrors === null) {
                                    vErrors = [err145];
                                  } else {
                                    vErrors.push(err145);
                                  }
                                  errors++;
                                }
                              }
                              if (data10.kind !== void 0) {
                                let data45 = data10.kind;
                                if (typeof data45 !== "string") {
                                  const err146 = { instancePath: instancePath + "/activity/kind", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/7/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err146];
                                  } else {
                                    vErrors.push(err146);
                                  }
                                  errors++;
                                }
                                if ("tool_finished" !== data45) {
                                  const err147 = { instancePath: instancePath + "/activity/kind", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/7/properties/kind/const", keyword: "const", params: { allowedValue: "tool_finished" }, message: "must be equal to constant" };
                                  if (vErrors === null) {
                                    vErrors = [err147];
                                  } else {
                                    vErrors.push(err147);
                                  }
                                  errors++;
                                }
                              }
                              if (data10.sourceEventId !== void 0) {
                                let data46 = data10.sourceEventId;
                                if (typeof data46 === "string") {
                                  if (!pattern0.test(data46)) {
                                    const err148 = { instancePath: instancePath + "/activity/sourceEventId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/7/properties/sourceEventId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                                    if (vErrors === null) {
                                      vErrors = [err148];
                                    } else {
                                      vErrors.push(err148);
                                    }
                                    errors++;
                                  }
                                } else {
                                  const err149 = { instancePath: instancePath + "/activity/sourceEventId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/7/properties/sourceEventId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err149];
                                  } else {
                                    vErrors.push(err149);
                                  }
                                  errors++;
                                }
                              }
                              if (data10.sourceCursor !== void 0) {
                                let data47 = data10.sourceCursor;
                                if (!(typeof data47 == "number" && (!(data47 % 1) && !isNaN(data47)) && isFinite(data47))) {
                                  const err150 = { instancePath: instancePath + "/activity/sourceCursor", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/7/properties/sourceCursor/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                                  if (vErrors === null) {
                                    vErrors = [err150];
                                  } else {
                                    vErrors.push(err150);
                                  }
                                  errors++;
                                }
                                if (typeof data47 == "number" && isFinite(data47)) {
                                  if (data47 > 9007199254740991 || isNaN(data47)) {
                                    const err151 = { instancePath: instancePath + "/activity/sourceCursor", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/7/properties/sourceCursor/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                                    if (vErrors === null) {
                                      vErrors = [err151];
                                    } else {
                                      vErrors.push(err151);
                                    }
                                    errors++;
                                  }
                                  if (data47 < 1 || isNaN(data47)) {
                                    const err152 = { instancePath: instancePath + "/activity/sourceCursor", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/7/properties/sourceCursor/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
                                    if (vErrors === null) {
                                      vErrors = [err152];
                                    } else {
                                      vErrors.push(err152);
                                    }
                                    errors++;
                                  }
                                }
                              }
                              if (data10.actionId !== void 0) {
                                let data48 = data10.actionId;
                                if (typeof data48 === "string") {
                                  if (!pattern0.test(data48)) {
                                    const err153 = { instancePath: instancePath + "/activity/actionId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/7/properties/actionId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                                    if (vErrors === null) {
                                      vErrors = [err153];
                                    } else {
                                      vErrors.push(err153);
                                    }
                                    errors++;
                                  }
                                } else {
                                  const err154 = { instancePath: instancePath + "/activity/actionId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/7/properties/actionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err154];
                                  } else {
                                    vErrors.push(err154);
                                  }
                                  errors++;
                                }
                              }
                              if (data10.toolId !== void 0) {
                                let data49 = data10.toolId;
                                if (typeof data49 === "string") {
                                  if (!pattern0.test(data49)) {
                                    const err155 = { instancePath: instancePath + "/activity/toolId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/7/properties/toolId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                                    if (vErrors === null) {
                                      vErrors = [err155];
                                    } else {
                                      vErrors.push(err155);
                                    }
                                    errors++;
                                  }
                                } else {
                                  const err156 = { instancePath: instancePath + "/activity/toolId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/7/properties/toolId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err156];
                                  } else {
                                    vErrors.push(err156);
                                  }
                                  errors++;
                                }
                              }
                              if (data10.outcome !== void 0) {
                                let data50 = data10.outcome;
                                if (typeof data50 !== "string") {
                                  const err157 = { instancePath: instancePath + "/activity/outcome", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/7/properties/outcome/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err157];
                                  } else {
                                    vErrors.push(err157);
                                  }
                                  errors++;
                                }
                                if (!(data50 === "success" || data50 === "failure")) {
                                  const err158 = { instancePath: instancePath + "/activity/outcome", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/7/properties/outcome/enum", keyword: "enum", params: { allowedValues: schema51.anyOf[7].properties.outcome.enum }, message: "must be equal to one of the allowed values" };
                                  if (vErrors === null) {
                                    vErrors = [err158];
                                  } else {
                                    vErrors.push(err158);
                                  }
                                  errors++;
                                }
                              }
                              if (data10.summary !== void 0) {
                                if (typeof data10.summary !== "string") {
                                  const err159 = { instancePath: instancePath + "/activity/summary", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/7/properties/summary/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err159];
                                  } else {
                                    vErrors.push(err159);
                                  }
                                  errors++;
                                }
                              }
                            } else {
                              const err160 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/7/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                              if (vErrors === null) {
                                vErrors = [err160];
                              } else {
                                vErrors.push(err160);
                              }
                              errors++;
                            }
                            var _valid1 = _errs119 === errors;
                            valid5 = valid5 || _valid1;
                            if (!valid5) {
                              const _errs136 = errors;
                              if (data10 && typeof data10 == "object" && !Array.isArray(data10)) {
                                if (data10.kind === void 0) {
                                  const err161 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/8/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                                  if (vErrors === null) {
                                    vErrors = [err161];
                                  } else {
                                    vErrors.push(err161);
                                  }
                                  errors++;
                                }
                                if (data10.sourceEventId === void 0) {
                                  const err162 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/8/required", keyword: "required", params: { missingProperty: "sourceEventId" }, message: "must have required property 'sourceEventId'" };
                                  if (vErrors === null) {
                                    vErrors = [err162];
                                  } else {
                                    vErrors.push(err162);
                                  }
                                  errors++;
                                }
                                if (data10.sourceCursor === void 0) {
                                  const err163 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/8/required", keyword: "required", params: { missingProperty: "sourceCursor" }, message: "must have required property 'sourceCursor'" };
                                  if (vErrors === null) {
                                    vErrors = [err163];
                                  } else {
                                    vErrors.push(err163);
                                  }
                                  errors++;
                                }
                                if (data10.actionId === void 0) {
                                  const err164 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/8/required", keyword: "required", params: { missingProperty: "actionId" }, message: "must have required property 'actionId'" };
                                  if (vErrors === null) {
                                    vErrors = [err164];
                                  } else {
                                    vErrors.push(err164);
                                  }
                                  errors++;
                                }
                                if (data10.attempt === void 0) {
                                  const err165 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/8/required", keyword: "required", params: { missingProperty: "attempt" }, message: "must have required property 'attempt'" };
                                  if (vErrors === null) {
                                    vErrors = [err165];
                                  } else {
                                    vErrors.push(err165);
                                  }
                                  errors++;
                                }
                                for (const key11 in data10) {
                                  if (!(key11 === "kind" || key11 === "sourceEventId" || key11 === "sourceCursor" || key11 === "actionId" || key11 === "attempt")) {
                                    const err166 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/8/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key11 }, message: "must NOT have additional properties" };
                                    if (vErrors === null) {
                                      vErrors = [err166];
                                    } else {
                                      vErrors.push(err166);
                                    }
                                    errors++;
                                  }
                                }
                                if (data10.kind !== void 0) {
                                  let data52 = data10.kind;
                                  if (typeof data52 !== "string") {
                                    const err167 = { instancePath: instancePath + "/activity/kind", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/8/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err167];
                                    } else {
                                      vErrors.push(err167);
                                    }
                                    errors++;
                                  }
                                  if ("tool_attempt_started" !== data52) {
                                    const err168 = { instancePath: instancePath + "/activity/kind", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/8/properties/kind/const", keyword: "const", params: { allowedValue: "tool_attempt_started" }, message: "must be equal to constant" };
                                    if (vErrors === null) {
                                      vErrors = [err168];
                                    } else {
                                      vErrors.push(err168);
                                    }
                                    errors++;
                                  }
                                }
                                if (data10.sourceEventId !== void 0) {
                                  let data53 = data10.sourceEventId;
                                  if (typeof data53 === "string") {
                                    if (!pattern0.test(data53)) {
                                      const err169 = { instancePath: instancePath + "/activity/sourceEventId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/8/properties/sourceEventId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                                      if (vErrors === null) {
                                        vErrors = [err169];
                                      } else {
                                        vErrors.push(err169);
                                      }
                                      errors++;
                                    }
                                  } else {
                                    const err170 = { instancePath: instancePath + "/activity/sourceEventId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/8/properties/sourceEventId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err170];
                                    } else {
                                      vErrors.push(err170);
                                    }
                                    errors++;
                                  }
                                }
                                if (data10.sourceCursor !== void 0) {
                                  let data54 = data10.sourceCursor;
                                  if (!(typeof data54 == "number" && (!(data54 % 1) && !isNaN(data54)) && isFinite(data54))) {
                                    const err171 = { instancePath: instancePath + "/activity/sourceCursor", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/8/properties/sourceCursor/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                                    if (vErrors === null) {
                                      vErrors = [err171];
                                    } else {
                                      vErrors.push(err171);
                                    }
                                    errors++;
                                  }
                                  if (typeof data54 == "number" && isFinite(data54)) {
                                    if (data54 > 9007199254740991 || isNaN(data54)) {
                                      const err172 = { instancePath: instancePath + "/activity/sourceCursor", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/8/properties/sourceCursor/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                                      if (vErrors === null) {
                                        vErrors = [err172];
                                      } else {
                                        vErrors.push(err172);
                                      }
                                      errors++;
                                    }
                                    if (data54 < 1 || isNaN(data54)) {
                                      const err173 = { instancePath: instancePath + "/activity/sourceCursor", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/8/properties/sourceCursor/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
                                      if (vErrors === null) {
                                        vErrors = [err173];
                                      } else {
                                        vErrors.push(err173);
                                      }
                                      errors++;
                                    }
                                  }
                                }
                                if (data10.actionId !== void 0) {
                                  let data55 = data10.actionId;
                                  if (typeof data55 === "string") {
                                    if (!pattern0.test(data55)) {
                                      const err174 = { instancePath: instancePath + "/activity/actionId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/8/properties/actionId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                                      if (vErrors === null) {
                                        vErrors = [err174];
                                      } else {
                                        vErrors.push(err174);
                                      }
                                      errors++;
                                    }
                                  } else {
                                    const err175 = { instancePath: instancePath + "/activity/actionId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/8/properties/actionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err175];
                                    } else {
                                      vErrors.push(err175);
                                    }
                                    errors++;
                                  }
                                }
                                if (data10.attempt !== void 0) {
                                  let data56 = data10.attempt;
                                  if (!(typeof data56 == "number" && (!(data56 % 1) && !isNaN(data56)) && isFinite(data56))) {
                                    const err176 = { instancePath: instancePath + "/activity/attempt", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/8/properties/attempt/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                                    if (vErrors === null) {
                                      vErrors = [err176];
                                    } else {
                                      vErrors.push(err176);
                                    }
                                    errors++;
                                  }
                                  if (typeof data56 == "number" && isFinite(data56)) {
                                    if (data56 > 9007199254740991 || isNaN(data56)) {
                                      const err177 = { instancePath: instancePath + "/activity/attempt", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/8/properties/attempt/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                                      if (vErrors === null) {
                                        vErrors = [err177];
                                      } else {
                                        vErrors.push(err177);
                                      }
                                      errors++;
                                    }
                                    if (data56 < 1 || isNaN(data56)) {
                                      const err178 = { instancePath: instancePath + "/activity/attempt", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/8/properties/attempt/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
                                      if (vErrors === null) {
                                        vErrors = [err178];
                                      } else {
                                        vErrors.push(err178);
                                      }
                                      errors++;
                                    }
                                  }
                                }
                              } else {
                                const err179 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/8/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                if (vErrors === null) {
                                  vErrors = [err179];
                                } else {
                                  vErrors.push(err179);
                                }
                                errors++;
                              }
                              var _valid1 = _errs136 === errors;
                              valid5 = valid5 || _valid1;
                              if (!valid5) {
                                const _errs149 = errors;
                                if (data10 && typeof data10 == "object" && !Array.isArray(data10)) {
                                  if (data10.kind === void 0) {
                                    const err180 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/9/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                                    if (vErrors === null) {
                                      vErrors = [err180];
                                    } else {
                                      vErrors.push(err180);
                                    }
                                    errors++;
                                  }
                                  if (data10.sourceEventId === void 0) {
                                    const err181 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/9/required", keyword: "required", params: { missingProperty: "sourceEventId" }, message: "must have required property 'sourceEventId'" };
                                    if (vErrors === null) {
                                      vErrors = [err181];
                                    } else {
                                      vErrors.push(err181);
                                    }
                                    errors++;
                                  }
                                  if (data10.sourceCursor === void 0) {
                                    const err182 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/9/required", keyword: "required", params: { missingProperty: "sourceCursor" }, message: "must have required property 'sourceCursor'" };
                                    if (vErrors === null) {
                                      vErrors = [err182];
                                    } else {
                                      vErrors.push(err182);
                                    }
                                    errors++;
                                  }
                                  if (data10.actionId === void 0) {
                                    const err183 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/9/required", keyword: "required", params: { missingProperty: "actionId" }, message: "must have required property 'actionId'" };
                                    if (vErrors === null) {
                                      vErrors = [err183];
                                    } else {
                                      vErrors.push(err183);
                                    }
                                    errors++;
                                  }
                                  if (data10.attempt === void 0) {
                                    const err184 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/9/required", keyword: "required", params: { missingProperty: "attempt" }, message: "must have required property 'attempt'" };
                                    if (vErrors === null) {
                                      vErrors = [err184];
                                    } else {
                                      vErrors.push(err184);
                                    }
                                    errors++;
                                  }
                                  if (data10.reason === void 0) {
                                    const err185 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/9/required", keyword: "required", params: { missingProperty: "reason" }, message: "must have required property 'reason'" };
                                    if (vErrors === null) {
                                      vErrors = [err185];
                                    } else {
                                      vErrors.push(err185);
                                    }
                                    errors++;
                                  }
                                  for (const key12 in data10) {
                                    if (!(key12 === "kind" || key12 === "sourceEventId" || key12 === "sourceCursor" || key12 === "actionId" || key12 === "attempt" || key12 === "reason")) {
                                      const err186 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/9/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key12 }, message: "must NOT have additional properties" };
                                      if (vErrors === null) {
                                        vErrors = [err186];
                                      } else {
                                        vErrors.push(err186);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data10.kind !== void 0) {
                                    let data57 = data10.kind;
                                    if (typeof data57 !== "string") {
                                      const err187 = { instancePath: instancePath + "/activity/kind", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/9/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err187];
                                      } else {
                                        vErrors.push(err187);
                                      }
                                      errors++;
                                    }
                                    if ("tool_attempt_failed" !== data57) {
                                      const err188 = { instancePath: instancePath + "/activity/kind", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/9/properties/kind/const", keyword: "const", params: { allowedValue: "tool_attempt_failed" }, message: "must be equal to constant" };
                                      if (vErrors === null) {
                                        vErrors = [err188];
                                      } else {
                                        vErrors.push(err188);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data10.sourceEventId !== void 0) {
                                    let data58 = data10.sourceEventId;
                                    if (typeof data58 === "string") {
                                      if (!pattern0.test(data58)) {
                                        const err189 = { instancePath: instancePath + "/activity/sourceEventId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/9/properties/sourceEventId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                                        if (vErrors === null) {
                                          vErrors = [err189];
                                        } else {
                                          vErrors.push(err189);
                                        }
                                        errors++;
                                      }
                                    } else {
                                      const err190 = { instancePath: instancePath + "/activity/sourceEventId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/9/properties/sourceEventId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err190];
                                      } else {
                                        vErrors.push(err190);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data10.sourceCursor !== void 0) {
                                    let data59 = data10.sourceCursor;
                                    if (!(typeof data59 == "number" && (!(data59 % 1) && !isNaN(data59)) && isFinite(data59))) {
                                      const err191 = { instancePath: instancePath + "/activity/sourceCursor", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/9/properties/sourceCursor/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                                      if (vErrors === null) {
                                        vErrors = [err191];
                                      } else {
                                        vErrors.push(err191);
                                      }
                                      errors++;
                                    }
                                    if (typeof data59 == "number" && isFinite(data59)) {
                                      if (data59 > 9007199254740991 || isNaN(data59)) {
                                        const err192 = { instancePath: instancePath + "/activity/sourceCursor", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/9/properties/sourceCursor/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                                        if (vErrors === null) {
                                          vErrors = [err192];
                                        } else {
                                          vErrors.push(err192);
                                        }
                                        errors++;
                                      }
                                      if (data59 < 1 || isNaN(data59)) {
                                        const err193 = { instancePath: instancePath + "/activity/sourceCursor", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/9/properties/sourceCursor/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
                                        if (vErrors === null) {
                                          vErrors = [err193];
                                        } else {
                                          vErrors.push(err193);
                                        }
                                        errors++;
                                      }
                                    }
                                  }
                                  if (data10.actionId !== void 0) {
                                    let data60 = data10.actionId;
                                    if (typeof data60 === "string") {
                                      if (!pattern0.test(data60)) {
                                        const err194 = { instancePath: instancePath + "/activity/actionId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/9/properties/actionId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                                        if (vErrors === null) {
                                          vErrors = [err194];
                                        } else {
                                          vErrors.push(err194);
                                        }
                                        errors++;
                                      }
                                    } else {
                                      const err195 = { instancePath: instancePath + "/activity/actionId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/9/properties/actionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err195];
                                      } else {
                                        vErrors.push(err195);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data10.attempt !== void 0) {
                                    let data61 = data10.attempt;
                                    if (!(typeof data61 == "number" && (!(data61 % 1) && !isNaN(data61)) && isFinite(data61))) {
                                      const err196 = { instancePath: instancePath + "/activity/attempt", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/9/properties/attempt/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                                      if (vErrors === null) {
                                        vErrors = [err196];
                                      } else {
                                        vErrors.push(err196);
                                      }
                                      errors++;
                                    }
                                    if (typeof data61 == "number" && isFinite(data61)) {
                                      if (data61 > 9007199254740991 || isNaN(data61)) {
                                        const err197 = { instancePath: instancePath + "/activity/attempt", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/9/properties/attempt/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                                        if (vErrors === null) {
                                          vErrors = [err197];
                                        } else {
                                          vErrors.push(err197);
                                        }
                                        errors++;
                                      }
                                      if (data61 < 1 || isNaN(data61)) {
                                        const err198 = { instancePath: instancePath + "/activity/attempt", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/9/properties/attempt/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
                                        if (vErrors === null) {
                                          vErrors = [err198];
                                        } else {
                                          vErrors.push(err198);
                                        }
                                        errors++;
                                      }
                                    }
                                  }
                                  if (data10.reason !== void 0) {
                                    if (typeof data10.reason !== "string") {
                                      const err199 = { instancePath: instancePath + "/activity/reason", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/9/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err199];
                                      } else {
                                        vErrors.push(err199);
                                      }
                                      errors++;
                                    }
                                  }
                                } else {
                                  const err200 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/9/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                  if (vErrors === null) {
                                    vErrors = [err200];
                                  } else {
                                    vErrors.push(err200);
                                  }
                                  errors++;
                                }
                                var _valid1 = _errs149 === errors;
                                valid5 = valid5 || _valid1;
                                if (!valid5) {
                                  const _errs164 = errors;
                                  if (data10 && typeof data10 == "object" && !Array.isArray(data10)) {
                                    if (data10.kind === void 0) {
                                      const err201 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/10/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                                      if (vErrors === null) {
                                        vErrors = [err201];
                                      } else {
                                        vErrors.push(err201);
                                      }
                                      errors++;
                                    }
                                    if (data10.sourceEventId === void 0) {
                                      const err202 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/10/required", keyword: "required", params: { missingProperty: "sourceEventId" }, message: "must have required property 'sourceEventId'" };
                                      if (vErrors === null) {
                                        vErrors = [err202];
                                      } else {
                                        vErrors.push(err202);
                                      }
                                      errors++;
                                    }
                                    if (data10.sourceCursor === void 0) {
                                      const err203 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/10/required", keyword: "required", params: { missingProperty: "sourceCursor" }, message: "must have required property 'sourceCursor'" };
                                      if (vErrors === null) {
                                        vErrors = [err203];
                                      } else {
                                        vErrors.push(err203);
                                      }
                                      errors++;
                                    }
                                    if (data10.reason === void 0) {
                                      const err204 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/10/required", keyword: "required", params: { missingProperty: "reason" }, message: "must have required property 'reason'" };
                                      if (vErrors === null) {
                                        vErrors = [err204];
                                      } else {
                                        vErrors.push(err204);
                                      }
                                      errors++;
                                    }
                                    for (const key13 in data10) {
                                      if (!(key13 === "kind" || key13 === "sourceEventId" || key13 === "sourceCursor" || key13 === "reason")) {
                                        const err205 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/10/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key13 }, message: "must NOT have additional properties" };
                                        if (vErrors === null) {
                                          vErrors = [err205];
                                        } else {
                                          vErrors.push(err205);
                                        }
                                        errors++;
                                      }
                                    }
                                    if (data10.kind !== void 0) {
                                      let data63 = data10.kind;
                                      if (typeof data63 !== "string") {
                                        const err206 = { instancePath: instancePath + "/activity/kind", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/10/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                        if (vErrors === null) {
                                          vErrors = [err206];
                                        } else {
                                          vErrors.push(err206);
                                        }
                                        errors++;
                                      }
                                      if ("activity_boundary" !== data63) {
                                        const err207 = { instancePath: instancePath + "/activity/kind", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/10/properties/kind/const", keyword: "const", params: { allowedValue: "activity_boundary" }, message: "must be equal to constant" };
                                        if (vErrors === null) {
                                          vErrors = [err207];
                                        } else {
                                          vErrors.push(err207);
                                        }
                                        errors++;
                                      }
                                    }
                                    if (data10.sourceEventId !== void 0) {
                                      let data64 = data10.sourceEventId;
                                      if (typeof data64 === "string") {
                                        if (!pattern0.test(data64)) {
                                          const err208 = { instancePath: instancePath + "/activity/sourceEventId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/10/properties/sourceEventId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                                          if (vErrors === null) {
                                            vErrors = [err208];
                                          } else {
                                            vErrors.push(err208);
                                          }
                                          errors++;
                                        }
                                      } else {
                                        const err209 = { instancePath: instancePath + "/activity/sourceEventId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/10/properties/sourceEventId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                        if (vErrors === null) {
                                          vErrors = [err209];
                                        } else {
                                          vErrors.push(err209);
                                        }
                                        errors++;
                                      }
                                    }
                                    if (data10.sourceCursor !== void 0) {
                                      let data65 = data10.sourceCursor;
                                      if (!(typeof data65 == "number" && (!(data65 % 1) && !isNaN(data65)) && isFinite(data65))) {
                                        const err210 = { instancePath: instancePath + "/activity/sourceCursor", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/10/properties/sourceCursor/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                                        if (vErrors === null) {
                                          vErrors = [err210];
                                        } else {
                                          vErrors.push(err210);
                                        }
                                        errors++;
                                      }
                                      if (typeof data65 == "number" && isFinite(data65)) {
                                        if (data65 > 9007199254740991 || isNaN(data65)) {
                                          const err211 = { instancePath: instancePath + "/activity/sourceCursor", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/10/properties/sourceCursor/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                                          if (vErrors === null) {
                                            vErrors = [err211];
                                          } else {
                                            vErrors.push(err211);
                                          }
                                          errors++;
                                        }
                                        if (data65 < 1 || isNaN(data65)) {
                                          const err212 = { instancePath: instancePath + "/activity/sourceCursor", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/10/properties/sourceCursor/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
                                          if (vErrors === null) {
                                            vErrors = [err212];
                                          } else {
                                            vErrors.push(err212);
                                          }
                                          errors++;
                                        }
                                      }
                                    }
                                    if (data10.reason !== void 0) {
                                      let data66 = data10.reason;
                                      if (typeof data66 !== "string") {
                                        const err213 = { instancePath: instancePath + "/activity/reason", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/10/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                        if (vErrors === null) {
                                          vErrors = [err213];
                                        } else {
                                          vErrors.push(err213);
                                        }
                                        errors++;
                                      }
                                      if (!(data66 === "assistant_reply" || data66 === "user_wait" || data66 === "stage_change" || data66 === "terminal" || data66 === "failure" || data66 === "unknown")) {
                                        const err214 = { instancePath: instancePath + "/activity/reason", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/10/properties/reason/enum", keyword: "enum", params: { allowedValues: schema51.anyOf[10].properties.reason.enum }, message: "must be equal to one of the allowed values" };
                                        if (vErrors === null) {
                                          vErrors = [err214];
                                        } else {
                                          vErrors.push(err214);
                                        }
                                        errors++;
                                      }
                                    }
                                  } else {
                                    const err215 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/10/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                    if (vErrors === null) {
                                      vErrors = [err215];
                                    } else {
                                      vErrors.push(err215);
                                    }
                                    errors++;
                                  }
                                  var _valid1 = _errs164 === errors;
                                  valid5 = valid5 || _valid1;
                                  if (!valid5) {
                                    const _errs175 = errors;
                                    if (data10 && typeof data10 == "object" && !Array.isArray(data10)) {
                                      if (data10.kind === void 0) {
                                        const err216 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/11/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                                        if (vErrors === null) {
                                          vErrors = [err216];
                                        } else {
                                          vErrors.push(err216);
                                        }
                                        errors++;
                                      }
                                      if (data10.sourceEventId === void 0) {
                                        const err217 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/11/required", keyword: "required", params: { missingProperty: "sourceEventId" }, message: "must have required property 'sourceEventId'" };
                                        if (vErrors === null) {
                                          vErrors = [err217];
                                        } else {
                                          vErrors.push(err217);
                                        }
                                        errors++;
                                      }
                                      if (data10.sourceCursor === void 0) {
                                        const err218 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/11/required", keyword: "required", params: { missingProperty: "sourceCursor" }, message: "must have required property 'sourceCursor'" };
                                        if (vErrors === null) {
                                          vErrors = [err218];
                                        } else {
                                          vErrors.push(err218);
                                        }
                                        errors++;
                                      }
                                      if (data10.candidateId === void 0) {
                                        const err219 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/11/required", keyword: "required", params: { missingProperty: "candidateId" }, message: "must have required property 'candidateId'" };
                                        if (vErrors === null) {
                                          vErrors = [err219];
                                        } else {
                                          vErrors.push(err219);
                                        }
                                        errors++;
                                      }
                                      if (data10.text === void 0) {
                                        const err220 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/11/required", keyword: "required", params: { missingProperty: "text" }, message: "must have required property 'text'" };
                                        if (vErrors === null) {
                                          vErrors = [err220];
                                        } else {
                                          vErrors.push(err220);
                                        }
                                        errors++;
                                      }
                                      if (data10.startOffset === void 0) {
                                        const err221 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/11/required", keyword: "required", params: { missingProperty: "startOffset" }, message: "must have required property 'startOffset'" };
                                        if (vErrors === null) {
                                          vErrors = [err221];
                                        } else {
                                          vErrors.push(err221);
                                        }
                                        errors++;
                                      }
                                      if (data10.truncated === void 0) {
                                        const err222 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/11/required", keyword: "required", params: { missingProperty: "truncated" }, message: "must have required property 'truncated'" };
                                        if (vErrors === null) {
                                          vErrors = [err222];
                                        } else {
                                          vErrors.push(err222);
                                        }
                                        errors++;
                                      }
                                      if (data10.complete === void 0) {
                                        const err223 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/11/required", keyword: "required", params: { missingProperty: "complete" }, message: "must have required property 'complete'" };
                                        if (vErrors === null) {
                                          vErrors = [err223];
                                        } else {
                                          vErrors.push(err223);
                                        }
                                        errors++;
                                      }
                                      for (const key14 in data10) {
                                        if (!(key14 === "kind" || key14 === "sourceEventId" || key14 === "sourceCursor" || key14 === "candidateId" || key14 === "text" || key14 === "startOffset" || key14 === "truncated" || key14 === "complete")) {
                                          const err224 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/11/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key14 }, message: "must NOT have additional properties" };
                                          if (vErrors === null) {
                                            vErrors = [err224];
                                          } else {
                                            vErrors.push(err224);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data10.kind !== void 0) {
                                        let data67 = data10.kind;
                                        if (typeof data67 !== "string") {
                                          const err225 = { instancePath: instancePath + "/activity/kind", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/11/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err225];
                                          } else {
                                            vErrors.push(err225);
                                          }
                                          errors++;
                                        }
                                        if ("candidate_preview" !== data67) {
                                          const err226 = { instancePath: instancePath + "/activity/kind", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/11/properties/kind/const", keyword: "const", params: { allowedValue: "candidate_preview" }, message: "must be equal to constant" };
                                          if (vErrors === null) {
                                            vErrors = [err226];
                                          } else {
                                            vErrors.push(err226);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data10.sourceEventId !== void 0) {
                                        let data68 = data10.sourceEventId;
                                        if (typeof data68 === "string") {
                                          if (!pattern0.test(data68)) {
                                            const err227 = { instancePath: instancePath + "/activity/sourceEventId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/11/properties/sourceEventId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                                            if (vErrors === null) {
                                              vErrors = [err227];
                                            } else {
                                              vErrors.push(err227);
                                            }
                                            errors++;
                                          }
                                        } else {
                                          const err228 = { instancePath: instancePath + "/activity/sourceEventId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/11/properties/sourceEventId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err228];
                                          } else {
                                            vErrors.push(err228);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data10.sourceCursor !== void 0) {
                                        let data69 = data10.sourceCursor;
                                        if (!(typeof data69 == "number" && (!(data69 % 1) && !isNaN(data69)) && isFinite(data69))) {
                                          const err229 = { instancePath: instancePath + "/activity/sourceCursor", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/11/properties/sourceCursor/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                                          if (vErrors === null) {
                                            vErrors = [err229];
                                          } else {
                                            vErrors.push(err229);
                                          }
                                          errors++;
                                        }
                                        if (typeof data69 == "number" && isFinite(data69)) {
                                          if (data69 > 9007199254740991 || isNaN(data69)) {
                                            const err230 = { instancePath: instancePath + "/activity/sourceCursor", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/11/properties/sourceCursor/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                                            if (vErrors === null) {
                                              vErrors = [err230];
                                            } else {
                                              vErrors.push(err230);
                                            }
                                            errors++;
                                          }
                                          if (data69 < 1 || isNaN(data69)) {
                                            const err231 = { instancePath: instancePath + "/activity/sourceCursor", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/11/properties/sourceCursor/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
                                            if (vErrors === null) {
                                              vErrors = [err231];
                                            } else {
                                              vErrors.push(err231);
                                            }
                                            errors++;
                                          }
                                        }
                                      }
                                      if (data10.candidateId !== void 0) {
                                        let data70 = data10.candidateId;
                                        if (typeof data70 === "string") {
                                          if (!pattern0.test(data70)) {
                                            const err232 = { instancePath: instancePath + "/activity/candidateId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/11/properties/candidateId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                                            if (vErrors === null) {
                                              vErrors = [err232];
                                            } else {
                                              vErrors.push(err232);
                                            }
                                            errors++;
                                          }
                                        } else {
                                          const err233 = { instancePath: instancePath + "/activity/candidateId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/11/properties/candidateId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err233];
                                          } else {
                                            vErrors.push(err233);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data10.text !== void 0) {
                                        if (typeof data10.text !== "string") {
                                          const err234 = { instancePath: instancePath + "/activity/text", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/11/properties/text/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err234];
                                          } else {
                                            vErrors.push(err234);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data10.startOffset !== void 0) {
                                        let data72 = data10.startOffset;
                                        if (!(typeof data72 == "number" && (!(data72 % 1) && !isNaN(data72)) && isFinite(data72))) {
                                          const err235 = { instancePath: instancePath + "/activity/startOffset", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/11/properties/startOffset/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                                          if (vErrors === null) {
                                            vErrors = [err235];
                                          } else {
                                            vErrors.push(err235);
                                          }
                                          errors++;
                                        }
                                        if (typeof data72 == "number" && isFinite(data72)) {
                                          if (data72 > 9007199254740991 || isNaN(data72)) {
                                            const err236 = { instancePath: instancePath + "/activity/startOffset", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/11/properties/startOffset/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                                            if (vErrors === null) {
                                              vErrors = [err236];
                                            } else {
                                              vErrors.push(err236);
                                            }
                                            errors++;
                                          }
                                          if (data72 < 0 || isNaN(data72)) {
                                            const err237 = { instancePath: instancePath + "/activity/startOffset", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/11/properties/startOffset/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
                                            if (vErrors === null) {
                                              vErrors = [err237];
                                            } else {
                                              vErrors.push(err237);
                                            }
                                            errors++;
                                          }
                                        }
                                      }
                                      if (data10.truncated !== void 0) {
                                        if (typeof data10.truncated !== "boolean") {
                                          const err238 = { instancePath: instancePath + "/activity/truncated", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/11/properties/truncated/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                                          if (vErrors === null) {
                                            vErrors = [err238];
                                          } else {
                                            vErrors.push(err238);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data10.complete !== void 0) {
                                        if (typeof data10.complete !== "boolean") {
                                          const err239 = { instancePath: instancePath + "/activity/complete", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/11/properties/complete/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                                          if (vErrors === null) {
                                            vErrors = [err239];
                                          } else {
                                            vErrors.push(err239);
                                          }
                                          errors++;
                                        }
                                      }
                                    } else {
                                      const err240 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/11/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                      if (vErrors === null) {
                                        vErrors = [err240];
                                      } else {
                                        vErrors.push(err240);
                                      }
                                      errors++;
                                    }
                                    var _valid1 = _errs175 === errors;
                                    valid5 = valid5 || _valid1;
                                    if (!valid5) {
                                      const _errs194 = errors;
                                      if (data10 && typeof data10 == "object" && !Array.isArray(data10)) {
                                        if (data10.kind === void 0) {
                                          const err241 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/12/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                                          if (vErrors === null) {
                                            vErrors = [err241];
                                          } else {
                                            vErrors.push(err241);
                                          }
                                          errors++;
                                        }
                                        if (data10.sourceEventId === void 0) {
                                          const err242 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/12/required", keyword: "required", params: { missingProperty: "sourceEventId" }, message: "must have required property 'sourceEventId'" };
                                          if (vErrors === null) {
                                            vErrors = [err242];
                                          } else {
                                            vErrors.push(err242);
                                          }
                                          errors++;
                                        }
                                        if (data10.sourceCursor === void 0) {
                                          const err243 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/12/required", keyword: "required", params: { missingProperty: "sourceCursor" }, message: "must have required property 'sourceCursor'" };
                                          if (vErrors === null) {
                                            vErrors = [err243];
                                          } else {
                                            vErrors.push(err243);
                                          }
                                          errors++;
                                        }
                                        if (data10.candidateId === void 0) {
                                          const err244 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/12/required", keyword: "required", params: { missingProperty: "candidateId" }, message: "must have required property 'candidateId'" };
                                          if (vErrors === null) {
                                            vErrors = [err244];
                                          } else {
                                            vErrors.push(err244);
                                          }
                                          errors++;
                                        }
                                        if (data10.reason === void 0) {
                                          const err245 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/12/required", keyword: "required", params: { missingProperty: "reason" }, message: "must have required property 'reason'" };
                                          if (vErrors === null) {
                                            vErrors = [err245];
                                          } else {
                                            vErrors.push(err245);
                                          }
                                          errors++;
                                        }
                                        for (const key15 in data10) {
                                          if (!(key15 === "kind" || key15 === "sourceEventId" || key15 === "sourceCursor" || key15 === "candidateId" || key15 === "reason")) {
                                            const err246 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/12/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key15 }, message: "must NOT have additional properties" };
                                            if (vErrors === null) {
                                              vErrors = [err246];
                                            } else {
                                              vErrors.push(err246);
                                            }
                                            errors++;
                                          }
                                        }
                                        if (data10.kind !== void 0) {
                                          let data75 = data10.kind;
                                          if (typeof data75 !== "string") {
                                            const err247 = { instancePath: instancePath + "/activity/kind", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/12/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                            if (vErrors === null) {
                                              vErrors = [err247];
                                            } else {
                                              vErrors.push(err247);
                                            }
                                            errors++;
                                          }
                                          if ("candidate_invalidated" !== data75) {
                                            const err248 = { instancePath: instancePath + "/activity/kind", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/12/properties/kind/const", keyword: "const", params: { allowedValue: "candidate_invalidated" }, message: "must be equal to constant" };
                                            if (vErrors === null) {
                                              vErrors = [err248];
                                            } else {
                                              vErrors.push(err248);
                                            }
                                            errors++;
                                          }
                                        }
                                        if (data10.sourceEventId !== void 0) {
                                          let data76 = data10.sourceEventId;
                                          if (typeof data76 === "string") {
                                            if (!pattern0.test(data76)) {
                                              const err249 = { instancePath: instancePath + "/activity/sourceEventId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/12/properties/sourceEventId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                                              if (vErrors === null) {
                                                vErrors = [err249];
                                              } else {
                                                vErrors.push(err249);
                                              }
                                              errors++;
                                            }
                                          } else {
                                            const err250 = { instancePath: instancePath + "/activity/sourceEventId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/12/properties/sourceEventId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                            if (vErrors === null) {
                                              vErrors = [err250];
                                            } else {
                                              vErrors.push(err250);
                                            }
                                            errors++;
                                          }
                                        }
                                        if (data10.sourceCursor !== void 0) {
                                          let data77 = data10.sourceCursor;
                                          if (!(typeof data77 == "number" && (!(data77 % 1) && !isNaN(data77)) && isFinite(data77))) {
                                            const err251 = { instancePath: instancePath + "/activity/sourceCursor", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/12/properties/sourceCursor/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                                            if (vErrors === null) {
                                              vErrors = [err251];
                                            } else {
                                              vErrors.push(err251);
                                            }
                                            errors++;
                                          }
                                          if (typeof data77 == "number" && isFinite(data77)) {
                                            if (data77 > 9007199254740991 || isNaN(data77)) {
                                              const err252 = { instancePath: instancePath + "/activity/sourceCursor", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/12/properties/sourceCursor/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                                              if (vErrors === null) {
                                                vErrors = [err252];
                                              } else {
                                                vErrors.push(err252);
                                              }
                                              errors++;
                                            }
                                            if (data77 < 1 || isNaN(data77)) {
                                              const err253 = { instancePath: instancePath + "/activity/sourceCursor", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/12/properties/sourceCursor/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
                                              if (vErrors === null) {
                                                vErrors = [err253];
                                              } else {
                                                vErrors.push(err253);
                                              }
                                              errors++;
                                            }
                                          }
                                        }
                                        if (data10.candidateId !== void 0) {
                                          let data78 = data10.candidateId;
                                          if (typeof data78 === "string") {
                                            if (!pattern0.test(data78)) {
                                              const err254 = { instancePath: instancePath + "/activity/candidateId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/12/properties/candidateId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                                              if (vErrors === null) {
                                                vErrors = [err254];
                                              } else {
                                                vErrors.push(err254);
                                              }
                                              errors++;
                                            }
                                          } else {
                                            const err255 = { instancePath: instancePath + "/activity/candidateId", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/12/properties/candidateId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                            if (vErrors === null) {
                                              vErrors = [err255];
                                            } else {
                                              vErrors.push(err255);
                                            }
                                            errors++;
                                          }
                                        }
                                        if (data10.reason !== void 0) {
                                          let data79 = data10.reason;
                                          if (typeof data79 !== "string") {
                                            const err256 = { instancePath: instancePath + "/activity/reason", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/12/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                            if (vErrors === null) {
                                              vErrors = [err256];
                                            } else {
                                              vErrors.push(err256);
                                            }
                                            errors++;
                                          }
                                          if (!(data79 === "rejected" || data79 === "cancelled" || data79 === "failed" || data79 === "replaced" || data79 === "ambiguous")) {
                                            const err257 = { instancePath: instancePath + "/activity/reason", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/12/properties/reason/enum", keyword: "enum", params: { allowedValues: schema51.anyOf[12].properties.reason.enum }, message: "must be equal to one of the allowed values" };
                                            if (vErrors === null) {
                                              vErrors = [err257];
                                            } else {
                                              vErrors.push(err257);
                                            }
                                            errors++;
                                          }
                                        }
                                      } else {
                                        const err258 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf/12/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                        if (vErrors === null) {
                                          vErrors = [err258];
                                        } else {
                                          vErrors.push(err258);
                                        }
                                        errors++;
                                      }
                                      var _valid1 = _errs194 === errors;
                                      valid5 = valid5 || _valid1;
                                    }
                                  }
                                }
                              }
                            }
                          }
                        }
                      }
                    }
                  }
                }
              }
              if (!valid5) {
                const err259 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserGoalActivityEvent/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                if (vErrors === null) {
                  vErrors = [err259];
                } else {
                  vErrors.push(err259);
                }
                errors++;
              } else {
                errors = _errs29;
                if (vErrors !== null) {
                  if (_errs29) {
                    vErrors.length = _errs29;
                  } else {
                    vErrors = null;
                  }
                }
              }
            }
          } else {
            const err260 = { instancePath, schemaPath: "#/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err260];
            } else {
              vErrors.push(err260);
            }
            errors++;
          }
          var _valid0 = _errs18 === errors;
          valid0 = valid0 || _valid0;
          if (!valid0) {
            const _errs207 = errors;
            if (data && typeof data == "object" && !Array.isArray(data)) {
              if (data.type === void 0) {
                const err261 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                if (vErrors === null) {
                  vErrors = [err261];
                } else {
                  vErrors.push(err261);
                }
                errors++;
              }
              if (data.goalId === void 0) {
                const err262 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                if (vErrors === null) {
                  vErrors = [err262];
                } else {
                  vErrors.push(err262);
                }
                errors++;
              }
              if (data.runId === void 0) {
                const err263 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                if (vErrors === null) {
                  vErrors = [err263];
                } else {
                  vErrors.push(err263);
                }
                errors++;
              }
              if (data.message === void 0) {
                const err264 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "message" }, message: "must have required property 'message'" };
                if (vErrors === null) {
                  vErrors = [err264];
                } else {
                  vErrors.push(err264);
                }
                errors++;
              }
              for (const key16 in data) {
                if (!(key16 === "type" || key16 === "goalId" || key16 === "runId" || key16 === "message")) {
                  const err265 = { instancePath, schemaPath: "#/anyOf/3/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key16 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err265];
                  } else {
                    vErrors.push(err265);
                  }
                  errors++;
                }
              }
              if (data.type !== void 0) {
                let data80 = data.type;
                if (typeof data80 !== "string") {
                  const err266 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/3/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err266];
                  } else {
                    vErrors.push(err266);
                  }
                  errors++;
                }
                if ("message_committed" !== data80) {
                  const err267 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/3/properties/type/const", keyword: "const", params: { allowedValue: "message_committed" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err267];
                  } else {
                    vErrors.push(err267);
                  }
                  errors++;
                }
              }
              if (data.goalId !== void 0) {
                let data81 = data.goalId;
                if (typeof data81 === "string") {
                  if (!pattern0.test(data81)) {
                    const err268 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/3/properties/goalId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                    if (vErrors === null) {
                      vErrors = [err268];
                    } else {
                      vErrors.push(err268);
                    }
                    errors++;
                  }
                } else {
                  const err269 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/3/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err269];
                  } else {
                    vErrors.push(err269);
                  }
                  errors++;
                }
              }
              if (data.runId !== void 0) {
                let data82 = data.runId;
                if (typeof data82 === "string") {
                  if (!pattern0.test(data82)) {
                    const err270 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/3/properties/runId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                    if (vErrors === null) {
                      vErrors = [err270];
                    } else {
                      vErrors.push(err270);
                    }
                    errors++;
                  }
                } else {
                  const err271 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/3/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err271];
                  } else {
                    vErrors.push(err271);
                  }
                  errors++;
                }
              }
              if (data.message !== void 0) {
                if (!validate37(data.message, { instancePath: instancePath + "/message", parentData: data, parentDataProperty: "message", rootData })) {
                  vErrors = vErrors === null ? validate37.errors : vErrors.concat(validate37.errors);
                  errors = vErrors.length;
                }
              }
            } else {
              const err272 = { instancePath, schemaPath: "#/anyOf/3/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err272];
              } else {
                vErrors.push(err272);
              }
              errors++;
            }
            var _valid0 = _errs207 === errors;
            valid0 = valid0 || _valid0;
            if (!valid0) {
              const _errs217 = errors;
              if (data && typeof data == "object" && !Array.isArray(data)) {
                if (data.type === void 0) {
                  const err273 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                  if (vErrors === null) {
                    vErrors = [err273];
                  } else {
                    vErrors.push(err273);
                  }
                  errors++;
                }
                if (data.goalId === void 0) {
                  const err274 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                  if (vErrors === null) {
                    vErrors = [err274];
                  } else {
                    vErrors.push(err274);
                  }
                  errors++;
                }
                if (data.commitRevision === void 0) {
                  const err275 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "commitRevision" }, message: "must have required property 'commitRevision'" };
                  if (vErrors === null) {
                    vErrors = [err275];
                  } else {
                    vErrors.push(err275);
                  }
                  errors++;
                }
                if (data.changed === void 0) {
                  const err276 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "changed" }, message: "must have required property 'changed'" };
                  if (vErrors === null) {
                    vErrors = [err276];
                  } else {
                    vErrors.push(err276);
                  }
                  errors++;
                }
                for (const key17 in data) {
                  if (!(key17 === "type" || key17 === "goalId" || key17 === "runId" || key17 === "commitRevision" || key17 === "changed")) {
                    const err277 = { instancePath, schemaPath: "#/anyOf/4/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key17 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err277];
                    } else {
                      vErrors.push(err277);
                    }
                    errors++;
                  }
                }
                if (data.type !== void 0) {
                  let data84 = data.type;
                  if (typeof data84 !== "string") {
                    const err278 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/4/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err278];
                    } else {
                      vErrors.push(err278);
                    }
                    errors++;
                  }
                  if ("state_committed" !== data84) {
                    const err279 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/4/properties/type/const", keyword: "const", params: { allowedValue: "state_committed" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err279];
                    } else {
                      vErrors.push(err279);
                    }
                    errors++;
                  }
                }
                if (data.goalId !== void 0) {
                  let data85 = data.goalId;
                  if (typeof data85 === "string") {
                    if (!pattern0.test(data85)) {
                      const err280 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/4/properties/goalId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err280];
                      } else {
                        vErrors.push(err280);
                      }
                      errors++;
                    }
                  } else {
                    const err281 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/4/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err281];
                    } else {
                      vErrors.push(err281);
                    }
                    errors++;
                  }
                }
                if (data.runId !== void 0) {
                  let data86 = data.runId;
                  if (typeof data86 === "string") {
                    if (!pattern0.test(data86)) {
                      const err282 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/4/properties/runId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err282];
                      } else {
                        vErrors.push(err282);
                      }
                      errors++;
                    }
                  } else {
                    const err283 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/4/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err283];
                    } else {
                      vErrors.push(err283);
                    }
                    errors++;
                  }
                }
                if (data.commitRevision !== void 0) {
                  let data87 = data.commitRevision;
                  if (!(typeof data87 == "number" && (!(data87 % 1) && !isNaN(data87)) && isFinite(data87))) {
                    const err284 = { instancePath: instancePath + "/commitRevision", schemaPath: "#/anyOf/4/properties/commitRevision/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                    if (vErrors === null) {
                      vErrors = [err284];
                    } else {
                      vErrors.push(err284);
                    }
                    errors++;
                  }
                  if (typeof data87 == "number" && isFinite(data87)) {
                    if (data87 > 9007199254740991 || isNaN(data87)) {
                      const err285 = { instancePath: instancePath + "/commitRevision", schemaPath: "#/anyOf/4/properties/commitRevision/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                      if (vErrors === null) {
                        vErrors = [err285];
                      } else {
                        vErrors.push(err285);
                      }
                      errors++;
                    }
                    if (data87 < 0 || isNaN(data87)) {
                      const err286 = { instancePath: instancePath + "/commitRevision", schemaPath: "#/anyOf/4/properties/commitRevision/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
                      if (vErrors === null) {
                        vErrors = [err286];
                      } else {
                        vErrors.push(err286);
                      }
                      errors++;
                    }
                  }
                }
                if (data.changed !== void 0) {
                  let data88 = data.changed;
                  if (Array.isArray(data88)) {
                    if (data88.length < 1) {
                      const err287 = { instancePath: instancePath + "/changed", schemaPath: "#/anyOf/4/properties/changed/minItems", keyword: "minItems", params: { limit: 1 }, message: "must NOT have fewer than 1 items" };
                      if (vErrors === null) {
                        vErrors = [err287];
                      } else {
                        vErrors.push(err287);
                      }
                      errors++;
                    }
                    const len0 = data88.length;
                    for (let i0 = 0; i0 < len0; i0++) {
                      let data89 = data88[i0];
                      if (typeof data89 !== "string") {
                        const err288 = { instancePath: instancePath + "/changed/" + i0, schemaPath: "#/definitions/BrowserControlScope/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err288];
                        } else {
                          vErrors.push(err288);
                        }
                        errors++;
                      }
                      if (!(data89 === "session" || data89 === "activity" || data89 === "trajectory" || data89 === "metrics" || data89 === "goals" || data89 === "grants" || data89 === "permission" || data89 === "model")) {
                        const err289 = { instancePath: instancePath + "/changed/" + i0, schemaPath: "#/definitions/BrowserControlScope/enum", keyword: "enum", params: { allowedValues: schema54.enum }, message: "must be equal to one of the allowed values" };
                        if (vErrors === null) {
                          vErrors = [err289];
                        } else {
                          vErrors.push(err289);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err290 = { instancePath: instancePath + "/changed", schemaPath: "#/anyOf/4/properties/changed/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err290];
                    } else {
                      vErrors.push(err290);
                    }
                    errors++;
                  }
                }
              } else {
                const err291 = { instancePath, schemaPath: "#/anyOf/4/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err291];
                } else {
                  vErrors.push(err291);
                }
                errors++;
              }
              var _valid0 = _errs217 === errors;
              valid0 = valid0 || _valid0;
              if (!valid0) {
                const _errs233 = errors;
                if (data && typeof data == "object" && !Array.isArray(data)) {
                  if (data.type === void 0) {
                    const err292 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                    if (vErrors === null) {
                      vErrors = [err292];
                    } else {
                      vErrors.push(err292);
                    }
                    errors++;
                  }
                  if (data.goalId === void 0) {
                    const err293 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                    if (vErrors === null) {
                      vErrors = [err293];
                    } else {
                      vErrors.push(err293);
                    }
                    errors++;
                  }
                  if (data.runId === void 0) {
                    const err294 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                    if (vErrors === null) {
                      vErrors = [err294];
                    } else {
                      vErrors.push(err294);
                    }
                    errors++;
                  }
                  if (data.status === void 0) {
                    const err295 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
                    if (vErrors === null) {
                      vErrors = [err295];
                    } else {
                      vErrors.push(err295);
                    }
                    errors++;
                  }
                  for (const key18 in data) {
                    if (!(key18 === "type" || key18 === "goalId" || key18 === "runId" || key18 === "status" || key18 === "commitRevision")) {
                      const err296 = { instancePath, schemaPath: "#/anyOf/5/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key18 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err296];
                      } else {
                        vErrors.push(err296);
                      }
                      errors++;
                    }
                  }
                  if (data.type !== void 0) {
                    let data90 = data.type;
                    if (typeof data90 !== "string") {
                      const err297 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/5/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err297];
                      } else {
                        vErrors.push(err297);
                      }
                      errors++;
                    }
                    if ("run_status_changed" !== data90) {
                      const err298 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/5/properties/type/const", keyword: "const", params: { allowedValue: "run_status_changed" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err298];
                      } else {
                        vErrors.push(err298);
                      }
                      errors++;
                    }
                  }
                  if (data.goalId !== void 0) {
                    let data91 = data.goalId;
                    if (typeof data91 === "string") {
                      if (!pattern0.test(data91)) {
                        const err299 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/5/properties/goalId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                        if (vErrors === null) {
                          vErrors = [err299];
                        } else {
                          vErrors.push(err299);
                        }
                        errors++;
                      }
                    } else {
                      const err300 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/5/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err300];
                      } else {
                        vErrors.push(err300);
                      }
                      errors++;
                    }
                  }
                  if (data.runId !== void 0) {
                    let data92 = data.runId;
                    if (typeof data92 === "string") {
                      if (!pattern0.test(data92)) {
                        const err301 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/5/properties/runId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                        if (vErrors === null) {
                          vErrors = [err301];
                        } else {
                          vErrors.push(err301);
                        }
                        errors++;
                      }
                    } else {
                      const err302 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/5/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err302];
                      } else {
                        vErrors.push(err302);
                      }
                      errors++;
                    }
                  }
                  if (data.status !== void 0) {
                    let data93 = data.status;
                    if (typeof data93 !== "string") {
                      const err303 = { instancePath: instancePath + "/status", schemaPath: "#/definitions/BrowserRunStatus/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err303];
                      } else {
                        vErrors.push(err303);
                      }
                      errors++;
                    }
                    if (!(data93 === "created" || data93 === "running" || data93 === "waiting" || data93 === "completed" || data93 === "failed" || data93 === "cancelled")) {
                      const err304 = { instancePath: instancePath + "/status", schemaPath: "#/definitions/BrowserRunStatus/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
                      if (vErrors === null) {
                        vErrors = [err304];
                      } else {
                        vErrors.push(err304);
                      }
                      errors++;
                    }
                  }
                  if (data.commitRevision !== void 0) {
                    let data94 = data.commitRevision;
                    if (!(typeof data94 == "number" && (!(data94 % 1) && !isNaN(data94)) && isFinite(data94))) {
                      const err305 = { instancePath: instancePath + "/commitRevision", schemaPath: "#/anyOf/5/properties/commitRevision/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                      if (vErrors === null) {
                        vErrors = [err305];
                      } else {
                        vErrors.push(err305);
                      }
                      errors++;
                    }
                    if (typeof data94 == "number" && isFinite(data94)) {
                      if (data94 > 9007199254740991 || isNaN(data94)) {
                        const err306 = { instancePath: instancePath + "/commitRevision", schemaPath: "#/anyOf/5/properties/commitRevision/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                        if (vErrors === null) {
                          vErrors = [err306];
                        } else {
                          vErrors.push(err306);
                        }
                        errors++;
                      }
                      if (data94 < 0 || isNaN(data94)) {
                        const err307 = { instancePath: instancePath + "/commitRevision", schemaPath: "#/anyOf/5/properties/commitRevision/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
                        if (vErrors === null) {
                          vErrors = [err307];
                        } else {
                          vErrors.push(err307);
                        }
                        errors++;
                      }
                    }
                  }
                } else {
                  const err308 = { instancePath, schemaPath: "#/anyOf/5/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err308];
                  } else {
                    vErrors.push(err308);
                  }
                  errors++;
                }
                var _valid0 = _errs233 === errors;
                valid0 = valid0 || _valid0;
                if (!valid0) {
                  const _errs247 = errors;
                  if (data && typeof data == "object" && !Array.isArray(data)) {
                    if (data.type === void 0) {
                      const err309 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                      if (vErrors === null) {
                        vErrors = [err309];
                      } else {
                        vErrors.push(err309);
                      }
                      errors++;
                    }
                    if (data.goalId === void 0) {
                      const err310 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                      if (vErrors === null) {
                        vErrors = [err310];
                      } else {
                        vErrors.push(err310);
                      }
                      errors++;
                    }
                    if (data.runId === void 0) {
                      const err311 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                      if (vErrors === null) {
                        vErrors = [err311];
                      } else {
                        vErrors.push(err311);
                      }
                      errors++;
                    }
                    if (data.result === void 0) {
                      const err312 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "result" }, message: "must have required property 'result'" };
                      if (vErrors === null) {
                        vErrors = [err312];
                      } else {
                        vErrors.push(err312);
                      }
                      errors++;
                    }
                    for (const key19 in data) {
                      if (!(key19 === "type" || key19 === "goalId" || key19 === "runId" || key19 === "result" || key19 === "commitRevision")) {
                        const err313 = { instancePath, schemaPath: "#/anyOf/6/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key19 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err313];
                        } else {
                          vErrors.push(err313);
                        }
                        errors++;
                      }
                    }
                    if (data.type !== void 0) {
                      let data95 = data.type;
                      if (typeof data95 !== "string") {
                        const err314 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/6/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err314];
                        } else {
                          vErrors.push(err314);
                        }
                        errors++;
                      }
                      if ("run_result" !== data95) {
                        const err315 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/6/properties/type/const", keyword: "const", params: { allowedValue: "run_result" }, message: "must be equal to constant" };
                        if (vErrors === null) {
                          vErrors = [err315];
                        } else {
                          vErrors.push(err315);
                        }
                        errors++;
                      }
                    }
                    if (data.goalId !== void 0) {
                      let data96 = data.goalId;
                      if (typeof data96 === "string") {
                        if (!pattern0.test(data96)) {
                          const err316 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/6/properties/goalId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                          if (vErrors === null) {
                            vErrors = [err316];
                          } else {
                            vErrors.push(err316);
                          }
                          errors++;
                        }
                      } else {
                        const err317 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/6/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err317];
                        } else {
                          vErrors.push(err317);
                        }
                        errors++;
                      }
                    }
                    if (data.runId !== void 0) {
                      let data97 = data.runId;
                      if (typeof data97 === "string") {
                        if (!pattern0.test(data97)) {
                          const err318 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/6/properties/runId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                          if (vErrors === null) {
                            vErrors = [err318];
                          } else {
                            vErrors.push(err318);
                          }
                          errors++;
                        }
                      } else {
                        const err319 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/6/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err319];
                        } else {
                          vErrors.push(err319);
                        }
                        errors++;
                      }
                    }
                    if (data.result !== void 0) {
                      let data98 = data.result;
                      if (typeof data98 !== "string") {
                        const err320 = { instancePath: instancePath + "/result", schemaPath: "#/anyOf/6/properties/result/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err320];
                        } else {
                          vErrors.push(err320);
                        }
                        errors++;
                      }
                      if (!(data98 === "completed" || data98 === "failed" || data98 === "cancelled")) {
                        const err321 = { instancePath: instancePath + "/result", schemaPath: "#/anyOf/6/properties/result/enum", keyword: "enum", params: { allowedValues: schema12.anyOf[6].properties.result.enum }, message: "must be equal to one of the allowed values" };
                        if (vErrors === null) {
                          vErrors = [err321];
                        } else {
                          vErrors.push(err321);
                        }
                        errors++;
                      }
                    }
                    if (data.commitRevision !== void 0) {
                      let data99 = data.commitRevision;
                      if (!(typeof data99 == "number" && (!(data99 % 1) && !isNaN(data99)) && isFinite(data99))) {
                        const err322 = { instancePath: instancePath + "/commitRevision", schemaPath: "#/anyOf/6/properties/commitRevision/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                        if (vErrors === null) {
                          vErrors = [err322];
                        } else {
                          vErrors.push(err322);
                        }
                        errors++;
                      }
                      if (typeof data99 == "number" && isFinite(data99)) {
                        if (data99 > 9007199254740991 || isNaN(data99)) {
                          const err323 = { instancePath: instancePath + "/commitRevision", schemaPath: "#/anyOf/6/properties/commitRevision/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                          if (vErrors === null) {
                            vErrors = [err323];
                          } else {
                            vErrors.push(err323);
                          }
                          errors++;
                        }
                        if (data99 < 0 || isNaN(data99)) {
                          const err324 = { instancePath: instancePath + "/commitRevision", schemaPath: "#/anyOf/6/properties/commitRevision/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
                          if (vErrors === null) {
                            vErrors = [err324];
                          } else {
                            vErrors.push(err324);
                          }
                          errors++;
                        }
                      }
                    }
                  } else {
                    const err325 = { instancePath, schemaPath: "#/anyOf/6/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err325];
                    } else {
                      vErrors.push(err325);
                    }
                    errors++;
                  }
                  var _valid0 = _errs247 === errors;
                  valid0 = valid0 || _valid0;
                  if (!valid0) {
                    const _errs260 = errors;
                    if (data && typeof data == "object" && !Array.isArray(data)) {
                      if (data.type === void 0) {
                        const err326 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                        if (vErrors === null) {
                          vErrors = [err326];
                        } else {
                          vErrors.push(err326);
                        }
                        errors++;
                      }
                      if (data.goalId === void 0) {
                        const err327 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                        if (vErrors === null) {
                          vErrors = [err327];
                        } else {
                          vErrors.push(err327);
                        }
                        errors++;
                      }
                      if (data.runId === void 0) {
                        const err328 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                        if (vErrors === null) {
                          vErrors = [err328];
                        } else {
                          vErrors.push(err328);
                        }
                        errors++;
                      }
                      if (data.interactionId === void 0) {
                        const err329 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "interactionId" }, message: "must have required property 'interactionId'" };
                        if (vErrors === null) {
                          vErrors = [err329];
                        } else {
                          vErrors.push(err329);
                        }
                        errors++;
                      }
                      if (data.kind === void 0) {
                        const err330 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                        if (vErrors === null) {
                          vErrors = [err330];
                        } else {
                          vErrors.push(err330);
                        }
                        errors++;
                      }
                      for (const key20 in data) {
                        if (!(key20 === "type" || key20 === "goalId" || key20 === "runId" || key20 === "interactionId" || key20 === "kind")) {
                          const err331 = { instancePath, schemaPath: "#/anyOf/7/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key20 }, message: "must NOT have additional properties" };
                          if (vErrors === null) {
                            vErrors = [err331];
                          } else {
                            vErrors.push(err331);
                          }
                          errors++;
                        }
                      }
                      if (data.type !== void 0) {
                        let data100 = data.type;
                        if (typeof data100 !== "string") {
                          const err332 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/7/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err332];
                          } else {
                            vErrors.push(err332);
                          }
                          errors++;
                        }
                        if ("interaction_opened" !== data100) {
                          const err333 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/7/properties/type/const", keyword: "const", params: { allowedValue: "interaction_opened" }, message: "must be equal to constant" };
                          if (vErrors === null) {
                            vErrors = [err333];
                          } else {
                            vErrors.push(err333);
                          }
                          errors++;
                        }
                      }
                      if (data.goalId !== void 0) {
                        let data101 = data.goalId;
                        if (typeof data101 === "string") {
                          if (!pattern0.test(data101)) {
                            const err334 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/7/properties/goalId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                            if (vErrors === null) {
                              vErrors = [err334];
                            } else {
                              vErrors.push(err334);
                            }
                            errors++;
                          }
                        } else {
                          const err335 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/7/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err335];
                          } else {
                            vErrors.push(err335);
                          }
                          errors++;
                        }
                      }
                      if (data.runId !== void 0) {
                        let data102 = data.runId;
                        if (typeof data102 === "string") {
                          if (!pattern0.test(data102)) {
                            const err336 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/7/properties/runId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                            if (vErrors === null) {
                              vErrors = [err336];
                            } else {
                              vErrors.push(err336);
                            }
                            errors++;
                          }
                        } else {
                          const err337 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/7/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err337];
                          } else {
                            vErrors.push(err337);
                          }
                          errors++;
                        }
                      }
                      if (data.interactionId !== void 0) {
                        let data103 = data.interactionId;
                        if (typeof data103 === "string") {
                          if (!pattern0.test(data103)) {
                            const err338 = { instancePath: instancePath + "/interactionId", schemaPath: "#/anyOf/7/properties/interactionId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                            if (vErrors === null) {
                              vErrors = [err338];
                            } else {
                              vErrors.push(err338);
                            }
                            errors++;
                          }
                        } else {
                          const err339 = { instancePath: instancePath + "/interactionId", schemaPath: "#/anyOf/7/properties/interactionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err339];
                          } else {
                            vErrors.push(err339);
                          }
                          errors++;
                        }
                      }
                      if (data.kind !== void 0) {
                        let data104 = data.kind;
                        if (typeof data104 !== "string") {
                          const err340 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/BrowserInteractionKind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err340];
                          } else {
                            vErrors.push(err340);
                          }
                          errors++;
                        }
                        if (!(data104 === "question" || data104 === "action_approval" || data104 === "action_recovery")) {
                          const err341 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/BrowserInteractionKind/enum", keyword: "enum", params: { allowedValues: schema16.enum }, message: "must be equal to one of the allowed values" };
                          if (vErrors === null) {
                            vErrors = [err341];
                          } else {
                            vErrors.push(err341);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err342 = { instancePath, schemaPath: "#/anyOf/7/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                      if (vErrors === null) {
                        vErrors = [err342];
                      } else {
                        vErrors.push(err342);
                      }
                      errors++;
                    }
                    var _valid0 = _errs260 === errors;
                    valid0 = valid0 || _valid0;
                    if (!valid0) {
                      const _errs274 = errors;
                      if (data && typeof data == "object" && !Array.isArray(data)) {
                        if (data.type === void 0) {
                          const err343 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                          if (vErrors === null) {
                            vErrors = [err343];
                          } else {
                            vErrors.push(err343);
                          }
                          errors++;
                        }
                        if (data.goalId === void 0) {
                          const err344 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                          if (vErrors === null) {
                            vErrors = [err344];
                          } else {
                            vErrors.push(err344);
                          }
                          errors++;
                        }
                        if (data.runId === void 0) {
                          const err345 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                          if (vErrors === null) {
                            vErrors = [err345];
                          } else {
                            vErrors.push(err345);
                          }
                          errors++;
                        }
                        if (data.interactionId === void 0) {
                          const err346 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "interactionId" }, message: "must have required property 'interactionId'" };
                          if (vErrors === null) {
                            vErrors = [err346];
                          } else {
                            vErrors.push(err346);
                          }
                          errors++;
                        }
                        if (data.kind === void 0) {
                          const err347 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                          if (vErrors === null) {
                            vErrors = [err347];
                          } else {
                            vErrors.push(err347);
                          }
                          errors++;
                        }
                        for (const key21 in data) {
                          if (!(key21 === "type" || key21 === "goalId" || key21 === "runId" || key21 === "interactionId" || key21 === "kind")) {
                            const err348 = { instancePath, schemaPath: "#/anyOf/8/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key21 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err348];
                            } else {
                              vErrors.push(err348);
                            }
                            errors++;
                          }
                        }
                        if (data.type !== void 0) {
                          let data105 = data.type;
                          if (typeof data105 !== "string") {
                            const err349 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/8/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err349];
                            } else {
                              vErrors.push(err349);
                            }
                            errors++;
                          }
                          if ("interaction_settled" !== data105) {
                            const err350 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/8/properties/type/const", keyword: "const", params: { allowedValue: "interaction_settled" }, message: "must be equal to constant" };
                            if (vErrors === null) {
                              vErrors = [err350];
                            } else {
                              vErrors.push(err350);
                            }
                            errors++;
                          }
                        }
                        if (data.goalId !== void 0) {
                          let data106 = data.goalId;
                          if (typeof data106 === "string") {
                            if (!pattern0.test(data106)) {
                              const err351 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/8/properties/goalId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                              if (vErrors === null) {
                                vErrors = [err351];
                              } else {
                                vErrors.push(err351);
                              }
                              errors++;
                            }
                          } else {
                            const err352 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/8/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err352];
                            } else {
                              vErrors.push(err352);
                            }
                            errors++;
                          }
                        }
                        if (data.runId !== void 0) {
                          let data107 = data.runId;
                          if (typeof data107 === "string") {
                            if (!pattern0.test(data107)) {
                              const err353 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/8/properties/runId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                              if (vErrors === null) {
                                vErrors = [err353];
                              } else {
                                vErrors.push(err353);
                              }
                              errors++;
                            }
                          } else {
                            const err354 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/8/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err354];
                            } else {
                              vErrors.push(err354);
                            }
                            errors++;
                          }
                        }
                        if (data.interactionId !== void 0) {
                          let data108 = data.interactionId;
                          if (typeof data108 === "string") {
                            if (!pattern0.test(data108)) {
                              const err355 = { instancePath: instancePath + "/interactionId", schemaPath: "#/anyOf/8/properties/interactionId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                              if (vErrors === null) {
                                vErrors = [err355];
                              } else {
                                vErrors.push(err355);
                              }
                              errors++;
                            }
                          } else {
                            const err356 = { instancePath: instancePath + "/interactionId", schemaPath: "#/anyOf/8/properties/interactionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err356];
                            } else {
                              vErrors.push(err356);
                            }
                            errors++;
                          }
                        }
                        if (data.kind !== void 0) {
                          let data109 = data.kind;
                          if (typeof data109 !== "string") {
                            const err357 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/BrowserInteractionKind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err357];
                            } else {
                              vErrors.push(err357);
                            }
                            errors++;
                          }
                          if (!(data109 === "question" || data109 === "action_approval" || data109 === "action_recovery")) {
                            const err358 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/BrowserInteractionKind/enum", keyword: "enum", params: { allowedValues: schema16.enum }, message: "must be equal to one of the allowed values" };
                            if (vErrors === null) {
                              vErrors = [err358];
                            } else {
                              vErrors.push(err358);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err359 = { instancePath, schemaPath: "#/anyOf/8/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err359];
                        } else {
                          vErrors.push(err359);
                        }
                        errors++;
                      }
                      var _valid0 = _errs274 === errors;
                      valid0 = valid0 || _valid0;
                      if (!valid0) {
                        const _errs288 = errors;
                        if (data && typeof data == "object" && !Array.isArray(data)) {
                          if (data.type === void 0) {
                            const err360 = { instancePath, schemaPath: "#/anyOf/9/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                            if (vErrors === null) {
                              vErrors = [err360];
                            } else {
                              vErrors.push(err360);
                            }
                            errors++;
                          }
                          if (data.goalId === void 0) {
                            const err361 = { instancePath, schemaPath: "#/anyOf/9/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                            if (vErrors === null) {
                              vErrors = [err361];
                            } else {
                              vErrors.push(err361);
                            }
                            errors++;
                          }
                          if (data.runId === void 0) {
                            const err362 = { instancePath, schemaPath: "#/anyOf/9/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                            if (vErrors === null) {
                              vErrors = [err362];
                            } else {
                              vErrors.push(err362);
                            }
                            errors++;
                          }
                          if (data.activity === void 0) {
                            const err363 = { instancePath, schemaPath: "#/anyOf/9/required", keyword: "required", params: { missingProperty: "activity" }, message: "must have required property 'activity'" };
                            if (vErrors === null) {
                              vErrors = [err363];
                            } else {
                              vErrors.push(err363);
                            }
                            errors++;
                          }
                          for (const key22 in data) {
                            if (!(key22 === "type" || key22 === "goalId" || key22 === "runId" || key22 === "activity")) {
                              const err364 = { instancePath, schemaPath: "#/anyOf/9/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key22 }, message: "must NOT have additional properties" };
                              if (vErrors === null) {
                                vErrors = [err364];
                              } else {
                                vErrors.push(err364);
                              }
                              errors++;
                            }
                          }
                          if (data.type !== void 0) {
                            let data110 = data.type;
                            if (typeof data110 !== "string") {
                              const err365 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/9/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err365];
                              } else {
                                vErrors.push(err365);
                              }
                              errors++;
                            }
                            if ("tool_activity" !== data110) {
                              const err366 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/9/properties/type/const", keyword: "const", params: { allowedValue: "tool_activity" }, message: "must be equal to constant" };
                              if (vErrors === null) {
                                vErrors = [err366];
                              } else {
                                vErrors.push(err366);
                              }
                              errors++;
                            }
                          }
                          if (data.goalId !== void 0) {
                            let data111 = data.goalId;
                            if (typeof data111 === "string") {
                              if (!pattern0.test(data111)) {
                                const err367 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/9/properties/goalId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                                if (vErrors === null) {
                                  vErrors = [err367];
                                } else {
                                  vErrors.push(err367);
                                }
                                errors++;
                              }
                            } else {
                              const err368 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/9/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err368];
                              } else {
                                vErrors.push(err368);
                              }
                              errors++;
                            }
                          }
                          if (data.runId !== void 0) {
                            let data112 = data.runId;
                            if (typeof data112 === "string") {
                              if (!pattern0.test(data112)) {
                                const err369 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/9/properties/runId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                                if (vErrors === null) {
                                  vErrors = [err369];
                                } else {
                                  vErrors.push(err369);
                                }
                                errors++;
                              }
                            } else {
                              const err370 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/9/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err370];
                              } else {
                                vErrors.push(err370);
                              }
                              errors++;
                            }
                          }
                          if (data.activity !== void 0) {
                            let data113 = data.activity;
                            if (data113 && typeof data113 == "object" && !Array.isArray(data113)) {
                              if (data113.actionId === void 0) {
                                const err371 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserToolActivity/required", keyword: "required", params: { missingProperty: "actionId" }, message: "must have required property 'actionId'" };
                                if (vErrors === null) {
                                  vErrors = [err371];
                                } else {
                                  vErrors.push(err371);
                                }
                                errors++;
                              }
                              if (data113.phase === void 0) {
                                const err372 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserToolActivity/required", keyword: "required", params: { missingProperty: "phase" }, message: "must have required property 'phase'" };
                                if (vErrors === null) {
                                  vErrors = [err372];
                                } else {
                                  vErrors.push(err372);
                                }
                                errors++;
                              }
                              for (const key23 in data113) {
                                if (!(key23 === "actionId" || key23 === "executionUnitId" || key23 === "toolId" || key23 === "attempt" || key23 === "phase" || key23 === "outcome" || key23 === "summary" || key23 === "reason")) {
                                  const err373 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserToolActivity/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key23 }, message: "must NOT have additional properties" };
                                  if (vErrors === null) {
                                    vErrors = [err373];
                                  } else {
                                    vErrors.push(err373);
                                  }
                                  errors++;
                                }
                              }
                              if (data113.actionId !== void 0) {
                                let data114 = data113.actionId;
                                if (typeof data114 === "string") {
                                  if (!pattern0.test(data114)) {
                                    const err374 = { instancePath: instancePath + "/activity/actionId", schemaPath: "#/definitions/BrowserToolActivity/properties/actionId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                                    if (vErrors === null) {
                                      vErrors = [err374];
                                    } else {
                                      vErrors.push(err374);
                                    }
                                    errors++;
                                  }
                                } else {
                                  const err375 = { instancePath: instancePath + "/activity/actionId", schemaPath: "#/definitions/BrowserToolActivity/properties/actionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err375];
                                  } else {
                                    vErrors.push(err375);
                                  }
                                  errors++;
                                }
                              }
                              if (data113.executionUnitId !== void 0) {
                                let data115 = data113.executionUnitId;
                                if (typeof data115 === "string") {
                                  if (!pattern0.test(data115)) {
                                    const err376 = { instancePath: instancePath + "/activity/executionUnitId", schemaPath: "#/definitions/BrowserToolActivity/properties/executionUnitId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                                    if (vErrors === null) {
                                      vErrors = [err376];
                                    } else {
                                      vErrors.push(err376);
                                    }
                                    errors++;
                                  }
                                } else {
                                  const err377 = { instancePath: instancePath + "/activity/executionUnitId", schemaPath: "#/definitions/BrowserToolActivity/properties/executionUnitId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err377];
                                  } else {
                                    vErrors.push(err377);
                                  }
                                  errors++;
                                }
                              }
                              if (data113.toolId !== void 0) {
                                let data116 = data113.toolId;
                                if (typeof data116 === "string") {
                                  if (!pattern0.test(data116)) {
                                    const err378 = { instancePath: instancePath + "/activity/toolId", schemaPath: "#/definitions/BrowserToolActivity/properties/toolId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                                    if (vErrors === null) {
                                      vErrors = [err378];
                                    } else {
                                      vErrors.push(err378);
                                    }
                                    errors++;
                                  }
                                } else {
                                  const err379 = { instancePath: instancePath + "/activity/toolId", schemaPath: "#/definitions/BrowserToolActivity/properties/toolId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err379];
                                  } else {
                                    vErrors.push(err379);
                                  }
                                  errors++;
                                }
                              }
                              if (data113.attempt !== void 0) {
                                let data117 = data113.attempt;
                                if (!(typeof data117 == "number" && (!(data117 % 1) && !isNaN(data117)) && isFinite(data117))) {
                                  const err380 = { instancePath: instancePath + "/activity/attempt", schemaPath: "#/definitions/BrowserToolActivity/properties/attempt/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                                  if (vErrors === null) {
                                    vErrors = [err380];
                                  } else {
                                    vErrors.push(err380);
                                  }
                                  errors++;
                                }
                                if (typeof data117 == "number" && isFinite(data117)) {
                                  if (data117 > 9007199254740991 || isNaN(data117)) {
                                    const err381 = { instancePath: instancePath + "/activity/attempt", schemaPath: "#/definitions/BrowserToolActivity/properties/attempt/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                                    if (vErrors === null) {
                                      vErrors = [err381];
                                    } else {
                                      vErrors.push(err381);
                                    }
                                    errors++;
                                  }
                                  if (data117 < 1 || isNaN(data117)) {
                                    const err382 = { instancePath: instancePath + "/activity/attempt", schemaPath: "#/definitions/BrowserToolActivity/properties/attempt/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
                                    if (vErrors === null) {
                                      vErrors = [err382];
                                    } else {
                                      vErrors.push(err382);
                                    }
                                    errors++;
                                  }
                                }
                              }
                              if (data113.phase !== void 0) {
                                let data118 = data113.phase;
                                if (typeof data118 !== "string") {
                                  const err383 = { instancePath: instancePath + "/activity/phase", schemaPath: "#/definitions/BrowserToolActivity/properties/phase/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err383];
                                  } else {
                                    vErrors.push(err383);
                                  }
                                  errors++;
                                }
                                if (!(data118 === "started" || data118 === "attempting" || data118 === "retrying" || data118 === "result_pending" || data118 === "observed_committed" || data118 === "unknown")) {
                                  const err384 = { instancePath: instancePath + "/activity/phase", schemaPath: "#/definitions/BrowserToolActivity/properties/phase/enum", keyword: "enum", params: { allowedValues: schema58.properties.phase.enum }, message: "must be equal to one of the allowed values" };
                                  if (vErrors === null) {
                                    vErrors = [err384];
                                  } else {
                                    vErrors.push(err384);
                                  }
                                  errors++;
                                }
                              }
                              if (data113.outcome !== void 0) {
                                let data119 = data113.outcome;
                                if (typeof data119 !== "string") {
                                  const err385 = { instancePath: instancePath + "/activity/outcome", schemaPath: "#/definitions/BrowserToolActivity/properties/outcome/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err385];
                                  } else {
                                    vErrors.push(err385);
                                  }
                                  errors++;
                                }
                                if (!(data119 === "success" || data119 === "failure")) {
                                  const err386 = { instancePath: instancePath + "/activity/outcome", schemaPath: "#/definitions/BrowserToolActivity/properties/outcome/enum", keyword: "enum", params: { allowedValues: schema58.properties.outcome.enum }, message: "must be equal to one of the allowed values" };
                                  if (vErrors === null) {
                                    vErrors = [err386];
                                  } else {
                                    vErrors.push(err386);
                                  }
                                  errors++;
                                }
                              }
                              if (data113.summary !== void 0) {
                                if (typeof data113.summary !== "string") {
                                  const err387 = { instancePath: instancePath + "/activity/summary", schemaPath: "#/definitions/BrowserToolActivity/properties/summary/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err387];
                                  } else {
                                    vErrors.push(err387);
                                  }
                                  errors++;
                                }
                              }
                              if (data113.reason !== void 0) {
                                if (typeof data113.reason !== "string") {
                                  const err388 = { instancePath: instancePath + "/activity/reason", schemaPath: "#/definitions/BrowserToolActivity/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err388];
                                  } else {
                                    vErrors.push(err388);
                                  }
                                  errors++;
                                }
                              }
                            } else {
                              const err389 = { instancePath: instancePath + "/activity", schemaPath: "#/definitions/BrowserToolActivity/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                              if (vErrors === null) {
                                vErrors = [err389];
                              } else {
                                vErrors.push(err389);
                              }
                              errors++;
                            }
                          }
                        } else {
                          const err390 = { instancePath, schemaPath: "#/anyOf/9/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                          if (vErrors === null) {
                            vErrors = [err390];
                          } else {
                            vErrors.push(err390);
                          }
                          errors++;
                        }
                        var _valid0 = _errs288 === errors;
                        valid0 = valid0 || _valid0;
                        if (!valid0) {
                          const _errs317 = errors;
                          if (data && typeof data == "object" && !Array.isArray(data)) {
                            if (data.type === void 0) {
                              const err391 = { instancePath, schemaPath: "#/anyOf/10/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                              if (vErrors === null) {
                                vErrors = [err391];
                              } else {
                                vErrors.push(err391);
                              }
                              errors++;
                            }
                            if (data.goalId === void 0) {
                              const err392 = { instancePath, schemaPath: "#/anyOf/10/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                              if (vErrors === null) {
                                vErrors = [err392];
                              } else {
                                vErrors.push(err392);
                              }
                              errors++;
                            }
                            if (data.code === void 0) {
                              const err393 = { instancePath, schemaPath: "#/anyOf/10/required", keyword: "required", params: { missingProperty: "code" }, message: "must have required property 'code'" };
                              if (vErrors === null) {
                                vErrors = [err393];
                              } else {
                                vErrors.push(err393);
                              }
                              errors++;
                            }
                            if (data.resync === void 0) {
                              const err394 = { instancePath, schemaPath: "#/anyOf/10/required", keyword: "required", params: { missingProperty: "resync" }, message: "must have required property 'resync'" };
                              if (vErrors === null) {
                                vErrors = [err394];
                              } else {
                                vErrors.push(err394);
                              }
                              errors++;
                            }
                            for (const key24 in data) {
                              if (!(key24 === "type" || key24 === "goalId" || key24 === "code" || key24 === "resync")) {
                                const err395 = { instancePath, schemaPath: "#/anyOf/10/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key24 }, message: "must NOT have additional properties" };
                                if (vErrors === null) {
                                  vErrors = [err395];
                                } else {
                                  vErrors.push(err395);
                                }
                                errors++;
                              }
                            }
                            if (data.type !== void 0) {
                              let data122 = data.type;
                              if (typeof data122 !== "string") {
                                const err396 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/10/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err396];
                                } else {
                                  vErrors.push(err396);
                                }
                                errors++;
                              }
                              if ("stream_fault" !== data122) {
                                const err397 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/10/properties/type/const", keyword: "const", params: { allowedValue: "stream_fault" }, message: "must be equal to constant" };
                                if (vErrors === null) {
                                  vErrors = [err397];
                                } else {
                                  vErrors.push(err397);
                                }
                                errors++;
                              }
                            }
                            if (data.goalId !== void 0) {
                              let data123 = data.goalId;
                              if (typeof data123 === "string") {
                                if (!pattern0.test(data123)) {
                                  const err398 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/10/properties/goalId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                                  if (vErrors === null) {
                                    vErrors = [err398];
                                  } else {
                                    vErrors.push(err398);
                                  }
                                  errors++;
                                }
                              } else {
                                const err399 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/10/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err399];
                                } else {
                                  vErrors.push(err399);
                                }
                                errors++;
                              }
                            }
                            if (data.code !== void 0) {
                              let data124 = data.code;
                              if (typeof data124 !== "string") {
                                const err400 = { instancePath: instancePath + "/code", schemaPath: "#/anyOf/10/properties/code/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err400];
                                } else {
                                  vErrors.push(err400);
                                }
                                errors++;
                              }
                              if (!(data124 === "gap" || data124 === "read_failed" || data124 === "backpressure" || data124 === "publisher_closed")) {
                                const err401 = { instancePath: instancePath + "/code", schemaPath: "#/anyOf/10/properties/code/enum", keyword: "enum", params: { allowedValues: schema12.anyOf[10].properties.code.enum }, message: "must be equal to one of the allowed values" };
                                if (vErrors === null) {
                                  vErrors = [err401];
                                } else {
                                  vErrors.push(err401);
                                }
                                errors++;
                              }
                            }
                            if (data.resync !== void 0) {
                              let data125 = data.resync;
                              if (Array.isArray(data125)) {
                                if (data125.length < 1) {
                                  const err402 = { instancePath: instancePath + "/resync", schemaPath: "#/anyOf/10/properties/resync/minItems", keyword: "minItems", params: { limit: 1 }, message: "must NOT have fewer than 1 items" };
                                  if (vErrors === null) {
                                    vErrors = [err402];
                                  } else {
                                    vErrors.push(err402);
                                  }
                                  errors++;
                                }
                                const len1 = data125.length;
                                for (let i1 = 0; i1 < len1; i1++) {
                                  let data126 = data125[i1];
                                  if (typeof data126 !== "string") {
                                    const err403 = { instancePath: instancePath + "/resync/" + i1, schemaPath: "#/definitions/BrowserControlScope/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err403];
                                    } else {
                                      vErrors.push(err403);
                                    }
                                    errors++;
                                  }
                                  if (!(data126 === "session" || data126 === "activity" || data126 === "trajectory" || data126 === "metrics" || data126 === "goals" || data126 === "grants" || data126 === "permission" || data126 === "model")) {
                                    const err404 = { instancePath: instancePath + "/resync/" + i1, schemaPath: "#/definitions/BrowserControlScope/enum", keyword: "enum", params: { allowedValues: schema54.enum }, message: "must be equal to one of the allowed values" };
                                    if (vErrors === null) {
                                      vErrors = [err404];
                                    } else {
                                      vErrors.push(err404);
                                    }
                                    errors++;
                                  }
                                }
                              } else {
                                const err405 = { instancePath: instancePath + "/resync", schemaPath: "#/anyOf/10/properties/resync/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                                if (vErrors === null) {
                                  vErrors = [err405];
                                } else {
                                  vErrors.push(err405);
                                }
                                errors++;
                              }
                            }
                          } else {
                            const err406 = { instancePath, schemaPath: "#/anyOf/10/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                            if (vErrors === null) {
                              vErrors = [err406];
                            } else {
                              vErrors.push(err406);
                            }
                            errors++;
                          }
                          var _valid0 = _errs317 === errors;
                          valid0 = valid0 || _valid0;
                          if (!valid0) {
                            const _errs331 = errors;
                            if (data && typeof data == "object" && !Array.isArray(data)) {
                              if (data.type === void 0) {
                                const err407 = { instancePath, schemaPath: "#/anyOf/11/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                                if (vErrors === null) {
                                  vErrors = [err407];
                                } else {
                                  vErrors.push(err407);
                                }
                                errors++;
                              }
                              if (data.goalId === void 0) {
                                const err408 = { instancePath, schemaPath: "#/anyOf/11/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                                if (vErrors === null) {
                                  vErrors = [err408];
                                } else {
                                  vErrors.push(err408);
                                }
                                errors++;
                              }
                              if (data.reason === void 0) {
                                const err409 = { instancePath, schemaPath: "#/anyOf/11/required", keyword: "required", params: { missingProperty: "reason" }, message: "must have required property 'reason'" };
                                if (vErrors === null) {
                                  vErrors = [err409];
                                } else {
                                  vErrors.push(err409);
                                }
                                errors++;
                              }
                              for (const key25 in data) {
                                if (!(key25 === "type" || key25 === "goalId" || key25 === "reason")) {
                                  const err410 = { instancePath, schemaPath: "#/anyOf/11/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key25 }, message: "must NOT have additional properties" };
                                  if (vErrors === null) {
                                    vErrors = [err410];
                                  } else {
                                    vErrors.push(err410);
                                  }
                                  errors++;
                                }
                              }
                              if (data.type !== void 0) {
                                let data127 = data.type;
                                if (typeof data127 !== "string") {
                                  const err411 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/11/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err411];
                                  } else {
                                    vErrors.push(err411);
                                  }
                                  errors++;
                                }
                                if ("closed" !== data127) {
                                  const err412 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/11/properties/type/const", keyword: "const", params: { allowedValue: "closed" }, message: "must be equal to constant" };
                                  if (vErrors === null) {
                                    vErrors = [err412];
                                  } else {
                                    vErrors.push(err412);
                                  }
                                  errors++;
                                }
                              }
                              if (data.goalId !== void 0) {
                                let data128 = data.goalId;
                                if (typeof data128 === "string") {
                                  if (!pattern0.test(data128)) {
                                    const err413 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/11/properties/goalId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                                    if (vErrors === null) {
                                      vErrors = [err413];
                                    } else {
                                      vErrors.push(err413);
                                    }
                                    errors++;
                                  }
                                } else {
                                  const err414 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/11/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err414];
                                  } else {
                                    vErrors.push(err414);
                                  }
                                  errors++;
                                }
                              }
                              if (data.reason !== void 0) {
                                let data129 = data.reason;
                                if (typeof data129 !== "string") {
                                  const err415 = { instancePath: instancePath + "/reason", schemaPath: "#/anyOf/11/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err415];
                                  } else {
                                    vErrors.push(err415);
                                  }
                                  errors++;
                                }
                                if (!(data129 === "backpressure" || data129 === "closed" || data129 === "publisher_closed")) {
                                  const err416 = { instancePath: instancePath + "/reason", schemaPath: "#/anyOf/11/properties/reason/enum", keyword: "enum", params: { allowedValues: schema12.anyOf[11].properties.reason.enum }, message: "must be equal to one of the allowed values" };
                                  if (vErrors === null) {
                                    vErrors = [err416];
                                  } else {
                                    vErrors.push(err416);
                                  }
                                  errors++;
                                }
                              }
                            } else {
                              const err417 = { instancePath, schemaPath: "#/anyOf/11/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                              if (vErrors === null) {
                                vErrors = [err417];
                              } else {
                                vErrors.push(err417);
                              }
                              errors++;
                            }
                            var _valid0 = _errs331 === errors;
                            valid0 = valid0 || _valid0;
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
      if (!valid0) {
        const err418 = { instancePath, schemaPath: "#/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
        if (vErrors === null) {
          vErrors = [err418];
        } else {
          vErrors.push(err418);
        }
        errors++;
      } else {
        errors = _errs0;
        if (vErrors !== null) {
          if (_errs0) {
            vErrors.length = _errs0;
          } else {
            vErrors = null;
          }
        }
      }
      validate11.errors = vErrors;
      return errors === 0;
    }
    function validate10(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      ;
      let vErrors = null;
      let errors = 0;
      if (!validate11(data, { instancePath, parentData, parentDataProperty, rootData })) {
        vErrors = vErrors === null ? validate11.errors : vErrors.concat(validate11.errors);
        errors = vErrors.length;
      }
      validate10.errors = vErrors;
      return errors === 0;
    }
  }
});
export default require_BrowserGoalEvent_validator();
