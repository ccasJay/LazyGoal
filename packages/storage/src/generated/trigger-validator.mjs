var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// node_modules/ajv/dist/runtime/ucs2length.js
var require_ucs2length = __commonJS({
  "node_modules/ajv/dist/runtime/ucs2length.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    function ucs2length(str) {
      const len = str.length;
      let length = 0;
      let pos = 0;
      let value;
      while (pos < len) {
        length++;
        value = str.charCodeAt(pos++);
        if (value >= 55296 && value <= 56319 && pos < len) {
          value = str.charCodeAt(pos);
          if ((value & 64512) === 56320)
            pos++;
        }
      }
      return length;
    }
    exports.default = ucs2length;
    ucs2length.code = 'require("ajv/dist/runtime/ucs2length").default';
  }
});

// Trigger-validator.cjs
var require_Trigger_validator = __commonJS({
  "Trigger-validator.cjs"(exports, module) {
    module.exports = validate10;
    module.exports.default = validate10;
    var schema12 = { "anyOf": [{ "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "type": { "type": "string", "const": "work" }, "source": { "$ref": "#/definitions/TriggerActor" }, "target": { "$ref": "#/definitions/TriggerTarget" }, "payload": { "type": "object", "properties": { "action": { "type": "string", "const": "submitted" }, "material": { "type": "object", "properties": { "kind": { "type": "string", "const": "text" }, "text": { "type": "string" } }, "required": ["kind", "text"], "additionalProperties": false }, "skillSelection": { "anyOf": [{ "$ref": "#/definitions/SkillSelection" }, { "type": "null" }] }, "delegationId": { "type": "string" } }, "required": ["action", "material"], "additionalProperties": false }, "sentAt": { "type": "string" } }, "required": ["id", "name", "type", "source", "target", "payload", "sentAt"], "additionalProperties": false }, { "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "type": { "type": "string", "const": "response" }, "source": { "$ref": "#/definitions/TriggerActor" }, "target": { "$ref": "#/definitions/TriggerTarget" }, "payload": { "type": "object", "properties": { "action": { "type": "string", "const": "goal_created" } }, "required": ["action"], "additionalProperties": false }, "sentAt": { "type": "string" }, "goalId": { "type": "string" }, "replyTo": { "type": "string" } }, "required": ["id", "name", "type", "source", "target", "payload", "sentAt", "goalId", "replyTo"], "additionalProperties": false }, { "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "type": { "type": "string", "const": "response" }, "source": { "$ref": "#/definitions/TriggerActor" }, "target": { "$ref": "#/definitions/TriggerTarget" }, "payload": { "anyOf": [{ "type": "object", "properties": { "action": { "type": "string", "const": "progress" }, "runId": { "type": "string" }, "status": { "type": "string", "const": "running" } }, "required": ["action", "runId", "status"], "additionalProperties": false }, { "type": "object", "properties": { "action": { "type": "string", "const": "progress" }, "runId": { "type": "string" }, "status": { "type": "string", "const": "waiting" }, "waitingFor": { "type": "string", "enum": ["ask_user", "action_approval", "action_recovery", "blocked"] } }, "required": ["action", "runId", "status", "waitingFor"], "additionalProperties": false }] }, "sentAt": { "type": "string" }, "goalId": { "type": "string" }, "replyTo": { "type": "string" } }, "required": ["id", "name", "type", "source", "target", "payload", "sentAt", "goalId", "replyTo"], "additionalProperties": false }, { "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "type": { "type": "string", "const": "response" }, "source": { "$ref": "#/definitions/TriggerActor" }, "target": { "$ref": "#/definitions/TriggerTarget" }, "payload": { "type": "object", "properties": { "action": { "type": "string", "const": "completed" }, "runId": { "type": "string" }, "answer": { "type": "string" } }, "required": ["action", "runId", "answer"], "additionalProperties": false }, "sentAt": { "type": "string" }, "goalId": { "type": "string" }, "replyTo": { "type": "string" } }, "required": ["id", "name", "type", "source", "target", "payload", "sentAt", "goalId", "replyTo"], "additionalProperties": false }, { "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "type": { "type": "string", "const": "response" }, "source": { "$ref": "#/definitions/TriggerActor" }, "target": { "$ref": "#/definitions/TriggerTarget" }, "payload": { "type": "object", "properties": { "action": { "type": "string", "enum": ["failed", "cancelled"] }, "runId": { "type": "string" } }, "required": ["action", "runId"], "additionalProperties": false }, "sentAt": { "type": "string" }, "goalId": { "type": "string" }, "replyTo": { "type": "string" } }, "required": ["id", "name", "type", "source", "target", "payload", "sentAt", "goalId", "replyTo"], "additionalProperties": false }, { "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "type": { "type": "string", "const": "permission" }, "source": { "$ref": "#/definitions/TriggerActor" }, "target": { "$ref": "#/definitions/TriggerTarget" }, "payload": { "type": "object", "properties": { "action": { "type": "string", "const": "requested" }, "runId": { "type": "string" }, "actionId": { "type": "string" }, "interactionId": { "type": "string" }, "commitRevision": { "type": "number" } }, "required": ["action", "runId", "actionId", "interactionId", "commitRevision"], "additionalProperties": false }, "sentAt": { "type": "string" }, "goalId": { "type": "string" } }, "required": ["id", "name", "type", "source", "target", "payload", "sentAt", "goalId"], "additionalProperties": false }, { "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "type": { "type": "string", "const": "permission" }, "source": { "$ref": "#/definitions/TriggerActor" }, "target": { "$ref": "#/definitions/TriggerTarget" }, "payload": { "type": "object", "properties": { "action": { "type": "string", "const": "decided" }, "decision": { "type": "string", "const": "approve" }, "scope": { "type": "string", "const": "action" }, "reason": { "type": "string" } }, "required": ["action", "decision", "scope"], "additionalProperties": false }, "sentAt": { "type": "string" }, "goalId": { "type": "string" }, "replyTo": { "type": "string" } }, "required": ["id", "name", "type", "source", "target", "payload", "sentAt", "goalId", "replyTo"], "additionalProperties": false }, { "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "type": { "type": "string", "const": "permission" }, "source": { "$ref": "#/definitions/TriggerActor" }, "target": { "$ref": "#/definitions/TriggerTarget" }, "payload": { "type": "object", "properties": { "action": { "type": "string", "const": "decided" }, "decision": { "type": "string", "const": "reject" }, "scope": { "type": "string", "const": "action" }, "reason": { "type": "string" } }, "required": ["action", "decision", "scope", "reason"], "additionalProperties": false }, "sentAt": { "type": "string" }, "goalId": { "type": "string" }, "replyTo": { "type": "string" } }, "required": ["id", "name", "type", "source", "target", "payload", "sentAt", "goalId", "replyTo"], "additionalProperties": false }, { "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "type": { "type": "string", "const": "interaction" }, "source": { "$ref": "#/definitions/TriggerActor" }, "target": { "$ref": "#/definitions/TriggerTarget" }, "payload": { "type": "object", "properties": { "action": { "type": "string", "const": "answered" }, "answer": { "$ref": "#/definitions/GoalUserAction" } }, "required": ["action", "answer"], "additionalProperties": false }, "sentAt": { "type": "string" }, "goalId": { "type": "string" }, "replyTo": { "type": "string" } }, "required": ["id", "name", "type", "source", "target", "payload", "sentAt", "goalId", "replyTo"], "additionalProperties": false }, { "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "type": { "type": "string", "const": "instruction" }, "source": { "$ref": "#/definitions/TriggerActor" }, "target": { "$ref": "#/definitions/TriggerTarget" }, "payload": { "type": "object", "properties": { "action": { "type": "string", "const": "cancel" }, "runId": { "type": "string" } }, "required": ["action", "runId"], "additionalProperties": false }, "sentAt": { "type": "string" }, "goalId": { "type": "string" } }, "required": ["id", "name", "type", "source", "target", "payload", "sentAt", "goalId"], "additionalProperties": false }, { "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "type": { "type": "string", "const": "instruction" }, "source": { "$ref": "#/definitions/TriggerActor" }, "target": { "$ref": "#/definitions/TriggerTarget" }, "payload": { "type": "object", "properties": { "action": { "type": "string", "const": "resume" }, "runId": { "type": "string" }, "acknowledgeUnknownEffects": { "type": "boolean" } }, "required": ["action", "runId", "acknowledgeUnknownEffects"], "additionalProperties": false }, "sentAt": { "type": "string" }, "goalId": { "type": "string" }, "replyTo": { "type": "string" } }, "required": ["id", "name", "type", "source", "target", "payload", "sentAt", "goalId", "replyTo"], "additionalProperties": false }, { "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "type": { "type": "string", "const": "instruction" }, "source": { "$ref": "#/definitions/TriggerActor" }, "target": { "$ref": "#/definitions/TriggerTarget" }, "payload": { "type": "object", "properties": { "action": { "type": "string", "const": "continue" }, "textAttachments": { "type": "array", "items": { "$ref": "#/definitions/GoalTextAttachment" }, "description": "\u53D7\u7406\u65F6\u5DF2\u51BB\u7ED3\u7684\u9644\u4EF6\uFF0C\u91CD\u653E\u4E0D\u518D\u8BBF\u95EE\u78C1\u76D8\u539F\u4EF6\u3002", "minItems": 1, "maxItems": 4 }, "textAttachmentsDigest": { "type": "string", "description": "\u7528\u6237\u539F\u59CB\u9009\u62E9\u7684\u6458\u8981\uFF1B\u4EC5\u7528\u4E8E\u91CD\u8BD5\u53BB\u91CD\uFF0C\u4E0D\u8FDB\u5165\u6A21\u578B\u4E0A\u4E0B\u6587\u3002", "pattern": "^[0-9a-f]{64}$" }, "skillSelection": { "anyOf": [{ "$ref": "#/definitions/SkillSelection" }, { "type": "null" }] }, "runId": { "type": "string" }, "content": { "type": "string" }, "reasoningEffort": { "type": "string", "enum": ["none", "low", "medium", "high", "xhigh", "max"] }, "purpose": { "type": "string", "enum": ["spec", "architecture-proposal"], "description": "\u63D0\u4F9B\u65F6\u4E0B\u4E00 Run \u4EE5 Spec Writing \u76EE\u7684\u5F00\u59CB\u3002" } }, "required": ["action", "runId", "content"], "additionalProperties": false }, "sentAt": { "type": "string" }, "goalId": { "type": "string" }, "replyTo": { "type": "string" } }, "required": ["id", "name", "type", "source", "target", "payload", "sentAt", "goalId", "replyTo"], "additionalProperties": false }, { "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "type": { "type": "string", "const": "lifecycle" }, "source": { "$ref": "#/definitions/TriggerActor" }, "target": { "$ref": "#/definitions/TriggerTarget" }, "payload": { "type": "object", "properties": { "action": { "type": "string", "const": "started" } }, "required": ["action"], "additionalProperties": false }, "sentAt": { "type": "string" } }, "required": ["id", "name", "type", "source", "target", "payload", "sentAt"], "additionalProperties": false }, { "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "type": { "type": "string", "const": "lifecycle" }, "source": { "$ref": "#/definitions/TriggerActor" }, "target": { "$ref": "#/definitions/TriggerTarget" }, "payload": { "type": "object", "properties": { "action": { "type": "string", "const": "exited" }, "outcome": { "type": "string", "enum": ["normal", "unexpected"] }, "processExit": { "type": "object", "properties": { "workerId": { "type": "string" }, "generation": { "type": "string" } }, "required": ["workerId", "generation"], "additionalProperties": false, "description": "\u4EC5\u5728\u786E\u8BA4 OS \u8FDB\u7A0B\u9000\u51FA\u65F6\u63D0\u4F9B\uFF1B\u63A7\u5236\u901A\u9053\u65AD\u5F00\u4E0D\u8BC1\u660E\u9000\u51FA\u3002" } }, "required": ["action", "outcome"], "additionalProperties": false }, "sentAt": { "type": "string" } }, "required": ["id", "name", "type", "source", "target", "payload", "sentAt"], "additionalProperties": false }, { "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "type": { "type": "string", "const": "collaboration" }, "source": { "$ref": "#/definitions/TriggerActor" }, "target": { "$ref": "#/definitions/TriggerTarget" }, "payload": { "type": "object", "properties": { "action": { "type": "string", "const": "requested" }, "parentRunId": { "type": "string" }, "childGoalId": { "type": "string" } }, "required": ["action", "parentRunId", "childGoalId"], "additionalProperties": false }, "sentAt": { "type": "string" }, "goalId": { "type": "string" } }, "required": ["id", "name", "type", "source", "target", "payload", "sentAt", "goalId"], "additionalProperties": false }, { "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "type": { "type": "string", "const": "collaboration" }, "source": { "$ref": "#/definitions/TriggerActor" }, "target": { "$ref": "#/definitions/TriggerTarget" }, "payload": { "type": "object", "properties": { "action": { "type": "string", "const": "result" }, "status": { "type": "string", "enum": ["completed", "failed", "cancelled", "dispatch_failed"] }, "childGoalId": { "type": "string" }, "childRunId": { "type": "string" }, "responseId": { "type": "string" }, "answer": { "type": "string", "maxLength": 8e3 } }, "required": ["action", "status"], "additionalProperties": false }, "sentAt": { "type": "string" }, "goalId": { "type": "string" }, "replyTo": { "type": "string" } }, "required": ["id", "name", "type", "source", "target", "payload", "sentAt", "goalId", "replyTo"], "additionalProperties": false }], "description": "Supervisor\u3001Worker \u4E0E\u5916\u90E8\u751F\u4EA7\u8005\u5171\u4EAB\u7684\u4E0D\u53EF\u53D8\u6D88\u606F\u534F\u8BAE\u3002" };
    var schema14 = { "type": "string", "enum": ["supervisor", "worker"], "description": "Trigger \u7684\u903B\u8F91\u6295\u9012\u89D2\u8272\u3002" };
    var pattern0 = new RegExp("^(?:global|project):(?=[a-z0-9-]{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$", "u");
    var pattern1 = new RegExp("^[a-f0-9]{64}$", "u");
    var pattern3 = new RegExp("^[0-9a-f]{64}$", "u");
    var func2 = Object.prototype.hasOwnProperty;
    var func11 = require_ucs2length().default;
    var schema32 = { "anyOf": [{ "type": "object", "properties": { "kind": { "type": "string", "const": "message" }, "content": { "type": "string" }, "inputId": { "type": "string" } }, "required": ["kind", "content"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "answer_ask_user" }, "requestId": { "type": "string" }, "answers": { "type": "array", "items": { "type": "object", "properties": { "questionId": { "type": "string" }, "optionIds": { "type": "array", "items": { "type": "string" } }, "otherText": { "type": "string" } }, "required": ["questionId", "optionIds"], "additionalProperties": false } } }, "required": ["kind", "requestId", "answers"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "reply_to_question" }, "requestId": { "type": "string" }, "content": { "type": "string" } }, "required": ["kind", "requestId", "content"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "skip_question" }, "requestId": { "type": "string" } }, "required": ["kind", "requestId"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "approve_action" }, "actionId": { "type": "string" }, "scope": { "type": "string", "enum": ["action", "goal", "workspace"] }, "approvalInputId": { "type": "string" } }, "required": ["kind", "actionId"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "approve_action_revision" }, "actionId": { "type": "string" }, "input": { "$ref": "#/definitions/GoalActionJsonValue" }, "scope": { "type": "string", "enum": ["action", "goal", "workspace"] }, "reviewRef": { "type": "string" }, "approvalInputId": { "type": "string" } }, "required": ["kind", "actionId", "input", "reviewRef"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "retry_unknown_action" }, "actionId": { "type": "string" }, "recoveryRef": { "type": "string" } }, "required": ["kind", "actionId", "recoveryRef"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "decline_unknown_action_retry" }, "actionId": { "type": "string" }, "recoveryRef": { "type": "string" }, "reason": { "type": "string" } }, "required": ["kind", "actionId", "recoveryRef", "reason"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "reject_action" }, "actionId": { "type": "string" }, "reason": { "type": "string" } }, "required": ["kind", "actionId", "reason"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "approve" }, "requestId": { "type": "string" } }, "required": ["kind", "requestId"], "additionalProperties": false }], "description": "\u7528\u6237\u5BF9 Goal \u5F53\u524D\u4EA4\u4E92\u7B49\u5F85\u70B9\u63D0\u4EA4\u7684\u64CD\u4F5C\u3002" };
    var wrapper0 = { validate: validate13 };
    function validate13(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      const _errs0 = errors;
      let valid0 = false;
      const _errs1 = errors;
      if (typeof data !== "string") {
        const err0 = { instancePath, schemaPath: "#/anyOf/0/type", keyword: "type", params: { type: "string" }, message: "must be string" };
        if (vErrors === null) {
          vErrors = [err0];
        } else {
          vErrors.push(err0);
        }
        errors++;
      }
      var _valid0 = _errs1 === errors;
      valid0 = valid0 || _valid0;
      if (!valid0) {
        const _errs3 = errors;
        if (!(typeof data == "number" && isFinite(data))) {
          const err1 = { instancePath, schemaPath: "#/anyOf/1/type", keyword: "type", params: { type: "number" }, message: "must be number" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        var _valid0 = _errs3 === errors;
        valid0 = valid0 || _valid0;
        if (!valid0) {
          const _errs5 = errors;
          if (typeof data !== "boolean") {
            const err2 = { instancePath, schemaPath: "#/anyOf/2/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
          var _valid0 = _errs5 === errors;
          valid0 = valid0 || _valid0;
          if (!valid0) {
            const _errs7 = errors;
            if (data !== null) {
              const err3 = { instancePath, schemaPath: "#/anyOf/3/type", keyword: "type", params: { type: "null" }, message: "must be null" };
              if (vErrors === null) {
                vErrors = [err3];
              } else {
                vErrors.push(err3);
              }
              errors++;
            }
            var _valid0 = _errs7 === errors;
            valid0 = valid0 || _valid0;
            if (!valid0) {
              const _errs9 = errors;
              if (Array.isArray(data)) {
                const len0 = data.length;
                for (let i0 = 0; i0 < len0; i0++) {
                  if (!wrapper0.validate(data[i0], { instancePath: instancePath + "/" + i0, parentData: data, parentDataProperty: i0, rootData })) {
                    vErrors = vErrors === null ? wrapper0.validate.errors : vErrors.concat(wrapper0.validate.errors);
                    errors = vErrors.length;
                  }
                }
              } else {
                const err4 = { instancePath, schemaPath: "#/anyOf/4/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                if (vErrors === null) {
                  vErrors = [err4];
                } else {
                  vErrors.push(err4);
                }
                errors++;
              }
              var _valid0 = _errs9 === errors;
              valid0 = valid0 || _valid0;
              if (!valid0) {
                const _errs12 = errors;
                if (data && typeof data == "object" && !Array.isArray(data)) {
                  for (const key0 in data) {
                    if (!wrapper0.validate(data[key0], { instancePath: instancePath + "/" + key0.replace(/~/g, "~0").replace(/\//g, "~1"), parentData: data, parentDataProperty: key0, rootData })) {
                      vErrors = vErrors === null ? wrapper0.validate.errors : vErrors.concat(wrapper0.validate.errors);
                      errors = vErrors.length;
                    }
                  }
                } else {
                  const err5 = { instancePath, schemaPath: "#/anyOf/5/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err5];
                  } else {
                    vErrors.push(err5);
                  }
                  errors++;
                }
                var _valid0 = _errs12 === errors;
                valid0 = valid0 || _valid0;
              }
            }
          }
        }
      }
      if (!valid0) {
        const err6 = { instancePath, schemaPath: "#/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
        if (vErrors === null) {
          vErrors = [err6];
        } else {
          vErrors.push(err6);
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
      validate13.errors = vErrors;
      return errors === 0;
    }
    function validate12(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      const _errs0 = errors;
      let valid0 = false;
      const _errs1 = errors;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.kind === void 0) {
          const err0 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.content === void 0) {
          const err1 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "content" }, message: "must have required property 'content'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "kind" || key0 === "content" || key0 === "inputId")) {
            const err2 = { instancePath, schemaPath: "#/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
        }
        if (data.kind !== void 0) {
          let data0 = data.kind;
          if (typeof data0 !== "string") {
            const err3 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/0/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
          if ("message" !== data0) {
            const err4 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/0/properties/kind/const", keyword: "const", params: { allowedValue: "message" }, message: "must be equal to constant" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
        }
        if (data.content !== void 0) {
          if (typeof data.content !== "string") {
            const err5 = { instancePath: instancePath + "/content", schemaPath: "#/anyOf/0/properties/content/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
        if (data.inputId !== void 0) {
          if (typeof data.inputId !== "string") {
            const err6 = { instancePath: instancePath + "/inputId", schemaPath: "#/anyOf/0/properties/inputId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
        }
      } else {
        const err7 = { instancePath, schemaPath: "#/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err7];
        } else {
          vErrors.push(err7);
        }
        errors++;
      }
      var _valid0 = _errs1 === errors;
      valid0 = valid0 || _valid0;
      if (!valid0) {
        const _errs10 = errors;
        if (data && typeof data == "object" && !Array.isArray(data)) {
          if (data.kind === void 0) {
            const err8 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
          if (data.requestId === void 0) {
            const err9 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "requestId" }, message: "must have required property 'requestId'" };
            if (vErrors === null) {
              vErrors = [err9];
            } else {
              vErrors.push(err9);
            }
            errors++;
          }
          if (data.answers === void 0) {
            const err10 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "answers" }, message: "must have required property 'answers'" };
            if (vErrors === null) {
              vErrors = [err10];
            } else {
              vErrors.push(err10);
            }
            errors++;
          }
          for (const key1 in data) {
            if (!(key1 === "kind" || key1 === "requestId" || key1 === "answers")) {
              const err11 = { instancePath, schemaPath: "#/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
              if (vErrors === null) {
                vErrors = [err11];
              } else {
                vErrors.push(err11);
              }
              errors++;
            }
          }
          if (data.kind !== void 0) {
            let data3 = data.kind;
            if (typeof data3 !== "string") {
              const err12 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/1/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err12];
              } else {
                vErrors.push(err12);
              }
              errors++;
            }
            if ("answer_ask_user" !== data3) {
              const err13 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/1/properties/kind/const", keyword: "const", params: { allowedValue: "answer_ask_user" }, message: "must be equal to constant" };
              if (vErrors === null) {
                vErrors = [err13];
              } else {
                vErrors.push(err13);
              }
              errors++;
            }
          }
          if (data.requestId !== void 0) {
            if (typeof data.requestId !== "string") {
              const err14 = { instancePath: instancePath + "/requestId", schemaPath: "#/anyOf/1/properties/requestId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err14];
              } else {
                vErrors.push(err14);
              }
              errors++;
            }
          }
          if (data.answers !== void 0) {
            let data5 = data.answers;
            if (Array.isArray(data5)) {
              const len0 = data5.length;
              for (let i0 = 0; i0 < len0; i0++) {
                let data6 = data5[i0];
                if (data6 && typeof data6 == "object" && !Array.isArray(data6)) {
                  if (data6.questionId === void 0) {
                    const err15 = { instancePath: instancePath + "/answers/" + i0, schemaPath: "#/anyOf/1/properties/answers/items/required", keyword: "required", params: { missingProperty: "questionId" }, message: "must have required property 'questionId'" };
                    if (vErrors === null) {
                      vErrors = [err15];
                    } else {
                      vErrors.push(err15);
                    }
                    errors++;
                  }
                  if (data6.optionIds === void 0) {
                    const err16 = { instancePath: instancePath + "/answers/" + i0, schemaPath: "#/anyOf/1/properties/answers/items/required", keyword: "required", params: { missingProperty: "optionIds" }, message: "must have required property 'optionIds'" };
                    if (vErrors === null) {
                      vErrors = [err16];
                    } else {
                      vErrors.push(err16);
                    }
                    errors++;
                  }
                  for (const key2 in data6) {
                    if (!(key2 === "questionId" || key2 === "optionIds" || key2 === "otherText")) {
                      const err17 = { instancePath: instancePath + "/answers/" + i0, schemaPath: "#/anyOf/1/properties/answers/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err17];
                      } else {
                        vErrors.push(err17);
                      }
                      errors++;
                    }
                  }
                  if (data6.questionId !== void 0) {
                    if (typeof data6.questionId !== "string") {
                      const err18 = { instancePath: instancePath + "/answers/" + i0 + "/questionId", schemaPath: "#/anyOf/1/properties/answers/items/properties/questionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err18];
                      } else {
                        vErrors.push(err18);
                      }
                      errors++;
                    }
                  }
                  if (data6.optionIds !== void 0) {
                    let data8 = data6.optionIds;
                    if (Array.isArray(data8)) {
                      const len1 = data8.length;
                      for (let i1 = 0; i1 < len1; i1++) {
                        if (typeof data8[i1] !== "string") {
                          const err19 = { instancePath: instancePath + "/answers/" + i0 + "/optionIds/" + i1, schemaPath: "#/anyOf/1/properties/answers/items/properties/optionIds/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err19];
                          } else {
                            vErrors.push(err19);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err20 = { instancePath: instancePath + "/answers/" + i0 + "/optionIds", schemaPath: "#/anyOf/1/properties/answers/items/properties/optionIds/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                      if (vErrors === null) {
                        vErrors = [err20];
                      } else {
                        vErrors.push(err20);
                      }
                      errors++;
                    }
                  }
                  if (data6.otherText !== void 0) {
                    if (typeof data6.otherText !== "string") {
                      const err21 = { instancePath: instancePath + "/answers/" + i0 + "/otherText", schemaPath: "#/anyOf/1/properties/answers/items/properties/otherText/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err21];
                      } else {
                        vErrors.push(err21);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err22 = { instancePath: instancePath + "/answers/" + i0, schemaPath: "#/anyOf/1/properties/answers/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err22];
                  } else {
                    vErrors.push(err22);
                  }
                  errors++;
                }
              }
            } else {
              const err23 = { instancePath: instancePath + "/answers", schemaPath: "#/anyOf/1/properties/answers/type", keyword: "type", params: { type: "array" }, message: "must be array" };
              if (vErrors === null) {
                vErrors = [err23];
              } else {
                vErrors.push(err23);
              }
              errors++;
            }
          }
        } else {
          const err24 = { instancePath, schemaPath: "#/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err24];
          } else {
            vErrors.push(err24);
          }
          errors++;
        }
        var _valid0 = _errs10 === errors;
        valid0 = valid0 || _valid0;
        if (!valid0) {
          const _errs30 = errors;
          if (data && typeof data == "object" && !Array.isArray(data)) {
            if (data.kind === void 0) {
              const err25 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
              if (vErrors === null) {
                vErrors = [err25];
              } else {
                vErrors.push(err25);
              }
              errors++;
            }
            if (data.requestId === void 0) {
              const err26 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "requestId" }, message: "must have required property 'requestId'" };
              if (vErrors === null) {
                vErrors = [err26];
              } else {
                vErrors.push(err26);
              }
              errors++;
            }
            if (data.content === void 0) {
              const err27 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "content" }, message: "must have required property 'content'" };
              if (vErrors === null) {
                vErrors = [err27];
              } else {
                vErrors.push(err27);
              }
              errors++;
            }
            for (const key3 in data) {
              if (!(key3 === "kind" || key3 === "requestId" || key3 === "content")) {
                const err28 = { instancePath, schemaPath: "#/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err28];
                } else {
                  vErrors.push(err28);
                }
                errors++;
              }
            }
            if (data.kind !== void 0) {
              let data11 = data.kind;
              if (typeof data11 !== "string") {
                const err29 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/2/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err29];
                } else {
                  vErrors.push(err29);
                }
                errors++;
              }
              if ("reply_to_question" !== data11) {
                const err30 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/2/properties/kind/const", keyword: "const", params: { allowedValue: "reply_to_question" }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err30];
                } else {
                  vErrors.push(err30);
                }
                errors++;
              }
            }
            if (data.requestId !== void 0) {
              if (typeof data.requestId !== "string") {
                const err31 = { instancePath: instancePath + "/requestId", schemaPath: "#/anyOf/2/properties/requestId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err31];
                } else {
                  vErrors.push(err31);
                }
                errors++;
              }
            }
            if (data.content !== void 0) {
              if (typeof data.content !== "string") {
                const err32 = { instancePath: instancePath + "/content", schemaPath: "#/anyOf/2/properties/content/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err32];
                } else {
                  vErrors.push(err32);
                }
                errors++;
              }
            }
          } else {
            const err33 = { instancePath, schemaPath: "#/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err33];
            } else {
              vErrors.push(err33);
            }
            errors++;
          }
          var _valid0 = _errs30 === errors;
          valid0 = valid0 || _valid0;
          if (!valid0) {
            const _errs39 = errors;
            if (data && typeof data == "object" && !Array.isArray(data)) {
              if (data.kind === void 0) {
                const err34 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                if (vErrors === null) {
                  vErrors = [err34];
                } else {
                  vErrors.push(err34);
                }
                errors++;
              }
              if (data.requestId === void 0) {
                const err35 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "requestId" }, message: "must have required property 'requestId'" };
                if (vErrors === null) {
                  vErrors = [err35];
                } else {
                  vErrors.push(err35);
                }
                errors++;
              }
              for (const key4 in data) {
                if (!(key4 === "kind" || key4 === "requestId")) {
                  const err36 = { instancePath, schemaPath: "#/anyOf/3/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key4 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err36];
                  } else {
                    vErrors.push(err36);
                  }
                  errors++;
                }
              }
              if (data.kind !== void 0) {
                let data14 = data.kind;
                if (typeof data14 !== "string") {
                  const err37 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/3/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err37];
                  } else {
                    vErrors.push(err37);
                  }
                  errors++;
                }
                if ("skip_question" !== data14) {
                  const err38 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/3/properties/kind/const", keyword: "const", params: { allowedValue: "skip_question" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err38];
                  } else {
                    vErrors.push(err38);
                  }
                  errors++;
                }
              }
              if (data.requestId !== void 0) {
                if (typeof data.requestId !== "string") {
                  const err39 = { instancePath: instancePath + "/requestId", schemaPath: "#/anyOf/3/properties/requestId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err39];
                  } else {
                    vErrors.push(err39);
                  }
                  errors++;
                }
              }
            } else {
              const err40 = { instancePath, schemaPath: "#/anyOf/3/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err40];
              } else {
                vErrors.push(err40);
              }
              errors++;
            }
            var _valid0 = _errs39 === errors;
            valid0 = valid0 || _valid0;
            if (!valid0) {
              const _errs46 = errors;
              if (data && typeof data == "object" && !Array.isArray(data)) {
                if (data.kind === void 0) {
                  const err41 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                  if (vErrors === null) {
                    vErrors = [err41];
                  } else {
                    vErrors.push(err41);
                  }
                  errors++;
                }
                if (data.actionId === void 0) {
                  const err42 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "actionId" }, message: "must have required property 'actionId'" };
                  if (vErrors === null) {
                    vErrors = [err42];
                  } else {
                    vErrors.push(err42);
                  }
                  errors++;
                }
                for (const key5 in data) {
                  if (!(key5 === "kind" || key5 === "actionId" || key5 === "scope" || key5 === "approvalInputId")) {
                    const err43 = { instancePath, schemaPath: "#/anyOf/4/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key5 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err43];
                    } else {
                      vErrors.push(err43);
                    }
                    errors++;
                  }
                }
                if (data.kind !== void 0) {
                  let data16 = data.kind;
                  if (typeof data16 !== "string") {
                    const err44 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/4/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err44];
                    } else {
                      vErrors.push(err44);
                    }
                    errors++;
                  }
                  if ("approve_action" !== data16) {
                    const err45 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/4/properties/kind/const", keyword: "const", params: { allowedValue: "approve_action" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err45];
                    } else {
                      vErrors.push(err45);
                    }
                    errors++;
                  }
                }
                if (data.actionId !== void 0) {
                  if (typeof data.actionId !== "string") {
                    const err46 = { instancePath: instancePath + "/actionId", schemaPath: "#/anyOf/4/properties/actionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err46];
                    } else {
                      vErrors.push(err46);
                    }
                    errors++;
                  }
                }
                if (data.scope !== void 0) {
                  let data18 = data.scope;
                  if (typeof data18 !== "string") {
                    const err47 = { instancePath: instancePath + "/scope", schemaPath: "#/anyOf/4/properties/scope/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err47];
                    } else {
                      vErrors.push(err47);
                    }
                    errors++;
                  }
                  if (!(data18 === "action" || data18 === "goal" || data18 === "workspace")) {
                    const err48 = { instancePath: instancePath + "/scope", schemaPath: "#/anyOf/4/properties/scope/enum", keyword: "enum", params: { allowedValues: schema32.anyOf[4].properties.scope.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err48];
                    } else {
                      vErrors.push(err48);
                    }
                    errors++;
                  }
                }
                if (data.approvalInputId !== void 0) {
                  if (typeof data.approvalInputId !== "string") {
                    const err49 = { instancePath: instancePath + "/approvalInputId", schemaPath: "#/anyOf/4/properties/approvalInputId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err49];
                    } else {
                      vErrors.push(err49);
                    }
                    errors++;
                  }
                }
              } else {
                const err50 = { instancePath, schemaPath: "#/anyOf/4/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err50];
                } else {
                  vErrors.push(err50);
                }
                errors++;
              }
              var _valid0 = _errs46 === errors;
              valid0 = valid0 || _valid0;
              if (!valid0) {
                const _errs57 = errors;
                if (data && typeof data == "object" && !Array.isArray(data)) {
                  if (data.kind === void 0) {
                    const err51 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                    if (vErrors === null) {
                      vErrors = [err51];
                    } else {
                      vErrors.push(err51);
                    }
                    errors++;
                  }
                  if (data.actionId === void 0) {
                    const err52 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "actionId" }, message: "must have required property 'actionId'" };
                    if (vErrors === null) {
                      vErrors = [err52];
                    } else {
                      vErrors.push(err52);
                    }
                    errors++;
                  }
                  if (data.input === void 0) {
                    const err53 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "input" }, message: "must have required property 'input'" };
                    if (vErrors === null) {
                      vErrors = [err53];
                    } else {
                      vErrors.push(err53);
                    }
                    errors++;
                  }
                  if (data.reviewRef === void 0) {
                    const err54 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "reviewRef" }, message: "must have required property 'reviewRef'" };
                    if (vErrors === null) {
                      vErrors = [err54];
                    } else {
                      vErrors.push(err54);
                    }
                    errors++;
                  }
                  for (const key6 in data) {
                    if (!(key6 === "kind" || key6 === "actionId" || key6 === "input" || key6 === "scope" || key6 === "reviewRef" || key6 === "approvalInputId")) {
                      const err55 = { instancePath, schemaPath: "#/anyOf/5/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key6 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err55];
                      } else {
                        vErrors.push(err55);
                      }
                      errors++;
                    }
                  }
                  if (data.kind !== void 0) {
                    let data20 = data.kind;
                    if (typeof data20 !== "string") {
                      const err56 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/5/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err56];
                      } else {
                        vErrors.push(err56);
                      }
                      errors++;
                    }
                    if ("approve_action_revision" !== data20) {
                      const err57 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/5/properties/kind/const", keyword: "const", params: { allowedValue: "approve_action_revision" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err57];
                      } else {
                        vErrors.push(err57);
                      }
                      errors++;
                    }
                  }
                  if (data.actionId !== void 0) {
                    if (typeof data.actionId !== "string") {
                      const err58 = { instancePath: instancePath + "/actionId", schemaPath: "#/anyOf/5/properties/actionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err58];
                      } else {
                        vErrors.push(err58);
                      }
                      errors++;
                    }
                  }
                  if (data.input !== void 0) {
                    if (!validate13(data.input, { instancePath: instancePath + "/input", parentData: data, parentDataProperty: "input", rootData })) {
                      vErrors = vErrors === null ? validate13.errors : vErrors.concat(validate13.errors);
                      errors = vErrors.length;
                    }
                  }
                  if (data.scope !== void 0) {
                    let data23 = data.scope;
                    if (typeof data23 !== "string") {
                      const err59 = { instancePath: instancePath + "/scope", schemaPath: "#/anyOf/5/properties/scope/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err59];
                      } else {
                        vErrors.push(err59);
                      }
                      errors++;
                    }
                    if (!(data23 === "action" || data23 === "goal" || data23 === "workspace")) {
                      const err60 = { instancePath: instancePath + "/scope", schemaPath: "#/anyOf/5/properties/scope/enum", keyword: "enum", params: { allowedValues: schema32.anyOf[5].properties.scope.enum }, message: "must be equal to one of the allowed values" };
                      if (vErrors === null) {
                        vErrors = [err60];
                      } else {
                        vErrors.push(err60);
                      }
                      errors++;
                    }
                  }
                  if (data.reviewRef !== void 0) {
                    if (typeof data.reviewRef !== "string") {
                      const err61 = { instancePath: instancePath + "/reviewRef", schemaPath: "#/anyOf/5/properties/reviewRef/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err61];
                      } else {
                        vErrors.push(err61);
                      }
                      errors++;
                    }
                  }
                  if (data.approvalInputId !== void 0) {
                    if (typeof data.approvalInputId !== "string") {
                      const err62 = { instancePath: instancePath + "/approvalInputId", schemaPath: "#/anyOf/5/properties/approvalInputId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err62];
                      } else {
                        vErrors.push(err62);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err63 = { instancePath, schemaPath: "#/anyOf/5/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err63];
                  } else {
                    vErrors.push(err63);
                  }
                  errors++;
                }
                var _valid0 = _errs57 === errors;
                valid0 = valid0 || _valid0;
                if (!valid0) {
                  const _errs71 = errors;
                  if (data && typeof data == "object" && !Array.isArray(data)) {
                    if (data.kind === void 0) {
                      const err64 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                      if (vErrors === null) {
                        vErrors = [err64];
                      } else {
                        vErrors.push(err64);
                      }
                      errors++;
                    }
                    if (data.actionId === void 0) {
                      const err65 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "actionId" }, message: "must have required property 'actionId'" };
                      if (vErrors === null) {
                        vErrors = [err65];
                      } else {
                        vErrors.push(err65);
                      }
                      errors++;
                    }
                    if (data.recoveryRef === void 0) {
                      const err66 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "recoveryRef" }, message: "must have required property 'recoveryRef'" };
                      if (vErrors === null) {
                        vErrors = [err66];
                      } else {
                        vErrors.push(err66);
                      }
                      errors++;
                    }
                    for (const key7 in data) {
                      if (!(key7 === "kind" || key7 === "actionId" || key7 === "recoveryRef")) {
                        const err67 = { instancePath, schemaPath: "#/anyOf/6/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key7 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err67];
                        } else {
                          vErrors.push(err67);
                        }
                        errors++;
                      }
                    }
                    if (data.kind !== void 0) {
                      let data26 = data.kind;
                      if (typeof data26 !== "string") {
                        const err68 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/6/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err68];
                        } else {
                          vErrors.push(err68);
                        }
                        errors++;
                      }
                      if ("retry_unknown_action" !== data26) {
                        const err69 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/6/properties/kind/const", keyword: "const", params: { allowedValue: "retry_unknown_action" }, message: "must be equal to constant" };
                        if (vErrors === null) {
                          vErrors = [err69];
                        } else {
                          vErrors.push(err69);
                        }
                        errors++;
                      }
                    }
                    if (data.actionId !== void 0) {
                      if (typeof data.actionId !== "string") {
                        const err70 = { instancePath: instancePath + "/actionId", schemaPath: "#/anyOf/6/properties/actionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err70];
                        } else {
                          vErrors.push(err70);
                        }
                        errors++;
                      }
                    }
                    if (data.recoveryRef !== void 0) {
                      if (typeof data.recoveryRef !== "string") {
                        const err71 = { instancePath: instancePath + "/recoveryRef", schemaPath: "#/anyOf/6/properties/recoveryRef/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err71];
                        } else {
                          vErrors.push(err71);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err72 = { instancePath, schemaPath: "#/anyOf/6/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err72];
                    } else {
                      vErrors.push(err72);
                    }
                    errors++;
                  }
                  var _valid0 = _errs71 === errors;
                  valid0 = valid0 || _valid0;
                  if (!valid0) {
                    const _errs80 = errors;
                    if (data && typeof data == "object" && !Array.isArray(data)) {
                      if (data.kind === void 0) {
                        const err73 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                        if (vErrors === null) {
                          vErrors = [err73];
                        } else {
                          vErrors.push(err73);
                        }
                        errors++;
                      }
                      if (data.actionId === void 0) {
                        const err74 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "actionId" }, message: "must have required property 'actionId'" };
                        if (vErrors === null) {
                          vErrors = [err74];
                        } else {
                          vErrors.push(err74);
                        }
                        errors++;
                      }
                      if (data.recoveryRef === void 0) {
                        const err75 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "recoveryRef" }, message: "must have required property 'recoveryRef'" };
                        if (vErrors === null) {
                          vErrors = [err75];
                        } else {
                          vErrors.push(err75);
                        }
                        errors++;
                      }
                      if (data.reason === void 0) {
                        const err76 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "reason" }, message: "must have required property 'reason'" };
                        if (vErrors === null) {
                          vErrors = [err76];
                        } else {
                          vErrors.push(err76);
                        }
                        errors++;
                      }
                      for (const key8 in data) {
                        if (!(key8 === "kind" || key8 === "actionId" || key8 === "recoveryRef" || key8 === "reason")) {
                          const err77 = { instancePath, schemaPath: "#/anyOf/7/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key8 }, message: "must NOT have additional properties" };
                          if (vErrors === null) {
                            vErrors = [err77];
                          } else {
                            vErrors.push(err77);
                          }
                          errors++;
                        }
                      }
                      if (data.kind !== void 0) {
                        let data29 = data.kind;
                        if (typeof data29 !== "string") {
                          const err78 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/7/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err78];
                          } else {
                            vErrors.push(err78);
                          }
                          errors++;
                        }
                        if ("decline_unknown_action_retry" !== data29) {
                          const err79 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/7/properties/kind/const", keyword: "const", params: { allowedValue: "decline_unknown_action_retry" }, message: "must be equal to constant" };
                          if (vErrors === null) {
                            vErrors = [err79];
                          } else {
                            vErrors.push(err79);
                          }
                          errors++;
                        }
                      }
                      if (data.actionId !== void 0) {
                        if (typeof data.actionId !== "string") {
                          const err80 = { instancePath: instancePath + "/actionId", schemaPath: "#/anyOf/7/properties/actionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err80];
                          } else {
                            vErrors.push(err80);
                          }
                          errors++;
                        }
                      }
                      if (data.recoveryRef !== void 0) {
                        if (typeof data.recoveryRef !== "string") {
                          const err81 = { instancePath: instancePath + "/recoveryRef", schemaPath: "#/anyOf/7/properties/recoveryRef/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err81];
                          } else {
                            vErrors.push(err81);
                          }
                          errors++;
                        }
                      }
                      if (data.reason !== void 0) {
                        if (typeof data.reason !== "string") {
                          const err82 = { instancePath: instancePath + "/reason", schemaPath: "#/anyOf/7/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err82];
                          } else {
                            vErrors.push(err82);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err83 = { instancePath, schemaPath: "#/anyOf/7/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                      if (vErrors === null) {
                        vErrors = [err83];
                      } else {
                        vErrors.push(err83);
                      }
                      errors++;
                    }
                    var _valid0 = _errs80 === errors;
                    valid0 = valid0 || _valid0;
                    if (!valid0) {
                      const _errs91 = errors;
                      if (data && typeof data == "object" && !Array.isArray(data)) {
                        if (data.kind === void 0) {
                          const err84 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                          if (vErrors === null) {
                            vErrors = [err84];
                          } else {
                            vErrors.push(err84);
                          }
                          errors++;
                        }
                        if (data.actionId === void 0) {
                          const err85 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "actionId" }, message: "must have required property 'actionId'" };
                          if (vErrors === null) {
                            vErrors = [err85];
                          } else {
                            vErrors.push(err85);
                          }
                          errors++;
                        }
                        if (data.reason === void 0) {
                          const err86 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "reason" }, message: "must have required property 'reason'" };
                          if (vErrors === null) {
                            vErrors = [err86];
                          } else {
                            vErrors.push(err86);
                          }
                          errors++;
                        }
                        for (const key9 in data) {
                          if (!(key9 === "kind" || key9 === "actionId" || key9 === "reason")) {
                            const err87 = { instancePath, schemaPath: "#/anyOf/8/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key9 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err87];
                            } else {
                              vErrors.push(err87);
                            }
                            errors++;
                          }
                        }
                        if (data.kind !== void 0) {
                          let data33 = data.kind;
                          if (typeof data33 !== "string") {
                            const err88 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/8/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err88];
                            } else {
                              vErrors.push(err88);
                            }
                            errors++;
                          }
                          if ("reject_action" !== data33) {
                            const err89 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/8/properties/kind/const", keyword: "const", params: { allowedValue: "reject_action" }, message: "must be equal to constant" };
                            if (vErrors === null) {
                              vErrors = [err89];
                            } else {
                              vErrors.push(err89);
                            }
                            errors++;
                          }
                        }
                        if (data.actionId !== void 0) {
                          if (typeof data.actionId !== "string") {
                            const err90 = { instancePath: instancePath + "/actionId", schemaPath: "#/anyOf/8/properties/actionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err90];
                            } else {
                              vErrors.push(err90);
                            }
                            errors++;
                          }
                        }
                        if (data.reason !== void 0) {
                          if (typeof data.reason !== "string") {
                            const err91 = { instancePath: instancePath + "/reason", schemaPath: "#/anyOf/8/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err91];
                            } else {
                              vErrors.push(err91);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err92 = { instancePath, schemaPath: "#/anyOf/8/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err92];
                        } else {
                          vErrors.push(err92);
                        }
                        errors++;
                      }
                      var _valid0 = _errs91 === errors;
                      valid0 = valid0 || _valid0;
                      if (!valid0) {
                        const _errs100 = errors;
                        if (data && typeof data == "object" && !Array.isArray(data)) {
                          if (data.kind === void 0) {
                            const err93 = { instancePath, schemaPath: "#/anyOf/9/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                            if (vErrors === null) {
                              vErrors = [err93];
                            } else {
                              vErrors.push(err93);
                            }
                            errors++;
                          }
                          if (data.requestId === void 0) {
                            const err94 = { instancePath, schemaPath: "#/anyOf/9/required", keyword: "required", params: { missingProperty: "requestId" }, message: "must have required property 'requestId'" };
                            if (vErrors === null) {
                              vErrors = [err94];
                            } else {
                              vErrors.push(err94);
                            }
                            errors++;
                          }
                          for (const key10 in data) {
                            if (!(key10 === "kind" || key10 === "requestId")) {
                              const err95 = { instancePath, schemaPath: "#/anyOf/9/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key10 }, message: "must NOT have additional properties" };
                              if (vErrors === null) {
                                vErrors = [err95];
                              } else {
                                vErrors.push(err95);
                              }
                              errors++;
                            }
                          }
                          if (data.kind !== void 0) {
                            let data36 = data.kind;
                            if (typeof data36 !== "string") {
                              const err96 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/9/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err96];
                              } else {
                                vErrors.push(err96);
                              }
                              errors++;
                            }
                            if ("approve" !== data36) {
                              const err97 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/9/properties/kind/const", keyword: "const", params: { allowedValue: "approve" }, message: "must be equal to constant" };
                              if (vErrors === null) {
                                vErrors = [err97];
                              } else {
                                vErrors.push(err97);
                              }
                              errors++;
                            }
                          }
                          if (data.requestId !== void 0) {
                            if (typeof data.requestId !== "string") {
                              const err98 = { instancePath: instancePath + "/requestId", schemaPath: "#/anyOf/9/properties/requestId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err98];
                              } else {
                                vErrors.push(err98);
                              }
                              errors++;
                            }
                          }
                        } else {
                          const err99 = { instancePath, schemaPath: "#/anyOf/9/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                          if (vErrors === null) {
                            vErrors = [err99];
                          } else {
                            vErrors.push(err99);
                          }
                          errors++;
                        }
                        var _valid0 = _errs100 === errors;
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
      if (!valid0) {
        const err100 = { instancePath, schemaPath: "#/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
        if (vErrors === null) {
          vErrors = [err100];
        } else {
          vErrors.push(err100);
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
      validate12.errors = vErrors;
      return errors === 0;
    }
    var pattern2 = new RegExp("^[A-Za-z0-9_-]{1,256}$", "u");
    function validate16(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.name === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.text === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "text" }, message: "must have required property 'text'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "name" || key0 === "text" || key0 === "architectureReference" || key0 === "architectureImplementation")) {
            const err2 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
        }
        if (data.name !== void 0) {
          let data0 = data.name;
          if (typeof data0 === "string") {
            if (func11(data0) > 4096) {
              const err3 = { instancePath: instancePath + "/name", schemaPath: "#/properties/name/maxLength", keyword: "maxLength", params: { limit: 4096 }, message: "must NOT have more than 4096 characters" };
              if (vErrors === null) {
                vErrors = [err3];
              } else {
                vErrors.push(err3);
              }
              errors++;
            }
            if (func11(data0) < 1) {
              const err4 = { instancePath: instancePath + "/name", schemaPath: "#/properties/name/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
              if (vErrors === null) {
                vErrors = [err4];
              } else {
                vErrors.push(err4);
              }
              errors++;
            }
          } else {
            const err5 = { instancePath: instancePath + "/name", schemaPath: "#/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
        if (data.text !== void 0) {
          let data1 = data.text;
          if (typeof data1 === "string") {
            if (func11(data1) > 32768) {
              const err6 = { instancePath: instancePath + "/text", schemaPath: "#/properties/text/maxLength", keyword: "maxLength", params: { limit: 32768 }, message: "must NOT have more than 32768 characters" };
              if (vErrors === null) {
                vErrors = [err6];
              } else {
                vErrors.push(err6);
              }
              errors++;
            }
            if (func11(data1) < 1) {
              const err7 = { instancePath: instancePath + "/text", schemaPath: "#/properties/text/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
              if (vErrors === null) {
                vErrors = [err7];
              } else {
                vErrors.push(err7);
              }
              errors++;
            }
          } else {
            const err8 = { instancePath: instancePath + "/text", schemaPath: "#/properties/text/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
        }
        if (data.architectureReference !== void 0) {
          let data2 = data.architectureReference;
          if (typeof data2 === "string") {
            if (func11(data2) > 2048) {
              const err9 = { instancePath: instancePath + "/architectureReference", schemaPath: "#/properties/architectureReference/maxLength", keyword: "maxLength", params: { limit: 2048 }, message: "must NOT have more than 2048 characters" };
              if (vErrors === null) {
                vErrors = [err9];
              } else {
                vErrors.push(err9);
              }
              errors++;
            }
            if (func11(data2) < 1) {
              const err10 = { instancePath: instancePath + "/architectureReference", schemaPath: "#/properties/architectureReference/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
              if (vErrors === null) {
                vErrors = [err10];
              } else {
                vErrors.push(err10);
              }
              errors++;
            }
          } else {
            const err11 = { instancePath: instancePath + "/architectureReference", schemaPath: "#/properties/architectureReference/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err11];
            } else {
              vErrors.push(err11);
            }
            errors++;
          }
        }
        if (data.architectureImplementation !== void 0) {
          let data3 = data.architectureImplementation;
          if (data3 && typeof data3 == "object" && !Array.isArray(data3)) {
            if (data3.runId === void 0) {
              const err12 = { instancePath: instancePath + "/architectureImplementation", schemaPath: "#/definitions/ArchitectureImplementationRef/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
              if (vErrors === null) {
                vErrors = [err12];
              } else {
                vErrors.push(err12);
              }
              errors++;
            }
            if (data3.sequence === void 0) {
              const err13 = { instancePath: instancePath + "/architectureImplementation", schemaPath: "#/definitions/ArchitectureImplementationRef/required", keyword: "required", params: { missingProperty: "sequence" }, message: "must have required property 'sequence'" };
              if (vErrors === null) {
                vErrors = [err13];
              } else {
                vErrors.push(err13);
              }
              errors++;
            }
            if (data3.revision === void 0) {
              const err14 = { instancePath: instancePath + "/architectureImplementation", schemaPath: "#/definitions/ArchitectureImplementationRef/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
              if (vErrors === null) {
                vErrors = [err14];
              } else {
                vErrors.push(err14);
              }
              errors++;
            }
            for (const key1 in data3) {
              if (!(key1 === "runId" || key1 === "sequence" || key1 === "revision")) {
                const err15 = { instancePath: instancePath + "/architectureImplementation", schemaPath: "#/definitions/ArchitectureImplementationRef/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err15];
                } else {
                  vErrors.push(err15);
                }
                errors++;
              }
            }
            if (data3.runId !== void 0) {
              let data4 = data3.runId;
              if (typeof data4 === "string") {
                if (!pattern2.test(data4)) {
                  const err16 = { instancePath: instancePath + "/architectureImplementation/runId", schemaPath: "#/definitions/ArchitectureImplementationRef/properties/runId/pattern", keyword: "pattern", params: { pattern: "^[A-Za-z0-9_-]{1,256}$" }, message: 'must match pattern "^[A-Za-z0-9_-]{1,256}$"' };
                  if (vErrors === null) {
                    vErrors = [err16];
                  } else {
                    vErrors.push(err16);
                  }
                  errors++;
                }
              } else {
                const err17 = { instancePath: instancePath + "/architectureImplementation/runId", schemaPath: "#/definitions/ArchitectureImplementationRef/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err17];
                } else {
                  vErrors.push(err17);
                }
                errors++;
              }
            }
            if (data3.sequence !== void 0) {
              let data5 = data3.sequence;
              if (!(typeof data5 == "number" && (!(data5 % 1) && !isNaN(data5)) && isFinite(data5))) {
                const err18 = { instancePath: instancePath + "/architectureImplementation/sequence", schemaPath: "#/definitions/ArchitectureImplementationRef/properties/sequence/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                if (vErrors === null) {
                  vErrors = [err18];
                } else {
                  vErrors.push(err18);
                }
                errors++;
              }
              if (typeof data5 == "number" && isFinite(data5)) {
                if (data5 > 9007199254740991 || isNaN(data5)) {
                  const err19 = { instancePath: instancePath + "/architectureImplementation/sequence", schemaPath: "#/definitions/ArchitectureImplementationRef/properties/sequence/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                  if (vErrors === null) {
                    vErrors = [err19];
                  } else {
                    vErrors.push(err19);
                  }
                  errors++;
                }
                if (data5 < 1 || isNaN(data5)) {
                  const err20 = { instancePath: instancePath + "/architectureImplementation/sequence", schemaPath: "#/definitions/ArchitectureImplementationRef/properties/sequence/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
                  if (vErrors === null) {
                    vErrors = [err20];
                  } else {
                    vErrors.push(err20);
                  }
                  errors++;
                }
              }
            }
            if (data3.revision !== void 0) {
              let data6 = data3.revision;
              if (typeof data6 === "string") {
                if (!pattern3.test(data6)) {
                  const err21 = { instancePath: instancePath + "/architectureImplementation/revision", schemaPath: "#/definitions/ArchitectureImplementationRef/properties/revision/pattern", keyword: "pattern", params: { pattern: "^[0-9a-f]{64}$" }, message: 'must match pattern "^[0-9a-f]{64}$"' };
                  if (vErrors === null) {
                    vErrors = [err21];
                  } else {
                    vErrors.push(err21);
                  }
                  errors++;
                }
              } else {
                const err22 = { instancePath: instancePath + "/architectureImplementation/revision", schemaPath: "#/definitions/ArchitectureImplementationRef/properties/revision/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err22];
                } else {
                  vErrors.push(err22);
                }
                errors++;
              }
            }
          } else {
            const err23 = { instancePath: instancePath + "/architectureImplementation", schemaPath: "#/definitions/ArchitectureImplementationRef/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err23];
            } else {
              vErrors.push(err23);
            }
            errors++;
          }
        }
      } else {
        const err24 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err24];
        } else {
          vErrors.push(err24);
        }
        errors++;
      }
      validate16.errors = vErrors;
      return errors === 0;
    }
    function validate11(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      const _errs0 = errors;
      let valid0 = false;
      const _errs1 = errors;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.id === void 0) {
          const err0 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.name === void 0) {
          const err1 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.type === void 0) {
          const err2 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.source === void 0) {
          const err3 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        if (data.target === void 0) {
          const err4 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
          if (vErrors === null) {
            vErrors = [err4];
          } else {
            vErrors.push(err4);
          }
          errors++;
        }
        if (data.payload === void 0) {
          const err5 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "payload" }, message: "must have required property 'payload'" };
          if (vErrors === null) {
            vErrors = [err5];
          } else {
            vErrors.push(err5);
          }
          errors++;
        }
        if (data.sentAt === void 0) {
          const err6 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "sentAt" }, message: "must have required property 'sentAt'" };
          if (vErrors === null) {
            vErrors = [err6];
          } else {
            vErrors.push(err6);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "id" || key0 === "name" || key0 === "type" || key0 === "source" || key0 === "target" || key0 === "payload" || key0 === "sentAt")) {
            const err7 = { instancePath, schemaPath: "#/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
        }
        if (data.id !== void 0) {
          if (typeof data.id !== "string") {
            const err8 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/0/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
        }
        if (data.name !== void 0) {
          if (typeof data.name !== "string") {
            const err9 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/0/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err9];
            } else {
              vErrors.push(err9);
            }
            errors++;
          }
        }
        if (data.type !== void 0) {
          let data2 = data.type;
          if (typeof data2 !== "string") {
            const err10 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/0/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err10];
            } else {
              vErrors.push(err10);
            }
            errors++;
          }
          if ("work" !== data2) {
            const err11 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/0/properties/type/const", keyword: "const", params: { allowedValue: "work" }, message: "must be equal to constant" };
            if (vErrors === null) {
              vErrors = [err11];
            } else {
              vErrors.push(err11);
            }
            errors++;
          }
        }
        if (data.source !== void 0) {
          let data3 = data.source;
          const _errs12 = errors;
          let valid3 = false;
          const _errs13 = errors;
          if (data3 && typeof data3 == "object" && !Array.isArray(data3)) {
            if (data3.role === void 0) {
              const err12 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
              if (vErrors === null) {
                vErrors = [err12];
              } else {
                vErrors.push(err12);
              }
              errors++;
            }
            if (data3.workerId === void 0) {
              const err13 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
              if (vErrors === null) {
                vErrors = [err13];
              } else {
                vErrors.push(err13);
              }
              errors++;
            }
            if (data3.generation === void 0) {
              const err14 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
              if (vErrors === null) {
                vErrors = [err14];
              } else {
                vErrors.push(err14);
              }
              errors++;
            }
            for (const key1 in data3) {
              if (!(key1 === "role" || key1 === "workerId" || key1 === "generation")) {
                const err15 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err15];
                } else {
                  vErrors.push(err15);
                }
                errors++;
              }
            }
            if (data3.role !== void 0) {
              let data4 = data3.role;
              if (typeof data4 !== "string") {
                const err16 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err16];
                } else {
                  vErrors.push(err16);
                }
                errors++;
              }
              if ("worker" !== data4) {
                const err17 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/const", keyword: "const", params: { allowedValue: "worker" }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err17];
                } else {
                  vErrors.push(err17);
                }
                errors++;
              }
            }
            if (data3.workerId !== void 0) {
              if (typeof data3.workerId !== "string") {
                const err18 = { instancePath: instancePath + "/source/workerId", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err18];
                } else {
                  vErrors.push(err18);
                }
                errors++;
              }
            }
            if (data3.generation !== void 0) {
              if (typeof data3.generation !== "string") {
                const err19 = { instancePath: instancePath + "/source/generation", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err19];
                } else {
                  vErrors.push(err19);
                }
                errors++;
              }
            }
          } else {
            const err20 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err20];
            } else {
              vErrors.push(err20);
            }
            errors++;
          }
          var _valid1 = _errs13 === errors;
          valid3 = valid3 || _valid1;
          if (!valid3) {
            const _errs22 = errors;
            if (data3 && typeof data3 == "object" && !Array.isArray(data3)) {
              if (data3.role === void 0) {
                const err21 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                if (vErrors === null) {
                  vErrors = [err21];
                } else {
                  vErrors.push(err21);
                }
                errors++;
              }
              if (data3.externalId === void 0) {
                const err22 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "externalId" }, message: "must have required property 'externalId'" };
                if (vErrors === null) {
                  vErrors = [err22];
                } else {
                  vErrors.push(err22);
                }
                errors++;
              }
              for (const key2 in data3) {
                if (!(key2 === "role" || key2 === "externalId")) {
                  const err23 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err23];
                  } else {
                    vErrors.push(err23);
                  }
                  errors++;
                }
              }
              if (data3.role !== void 0) {
                let data7 = data3.role;
                if (typeof data7 !== "string") {
                  const err24 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err24];
                  } else {
                    vErrors.push(err24);
                  }
                  errors++;
                }
                if ("external" !== data7) {
                  const err25 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/const", keyword: "const", params: { allowedValue: "external" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err25];
                  } else {
                    vErrors.push(err25);
                  }
                  errors++;
                }
              }
              if (data3.externalId !== void 0) {
                if (typeof data3.externalId !== "string") {
                  const err26 = { instancePath: instancePath + "/source/externalId", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/externalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err26];
                  } else {
                    vErrors.push(err26);
                  }
                  errors++;
                }
              }
            } else {
              const err27 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err27];
              } else {
                vErrors.push(err27);
              }
              errors++;
            }
            var _valid1 = _errs22 === errors;
            valid3 = valid3 || _valid1;
            if (!valid3) {
              const _errs29 = errors;
              if (data3 && typeof data3 == "object" && !Array.isArray(data3)) {
                if (data3.role === void 0) {
                  const err28 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                  if (vErrors === null) {
                    vErrors = [err28];
                  } else {
                    vErrors.push(err28);
                  }
                  errors++;
                }
                for (const key3 in data3) {
                  if (!(key3 === "role")) {
                    const err29 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err29];
                    } else {
                      vErrors.push(err29);
                    }
                    errors++;
                  }
                }
                if (data3.role !== void 0) {
                  let data9 = data3.role;
                  if (typeof data9 !== "string") {
                    const err30 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err30];
                    } else {
                      vErrors.push(err30);
                    }
                    errors++;
                  }
                  if ("supervisor" !== data9) {
                    const err31 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/const", keyword: "const", params: { allowedValue: "supervisor" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err31];
                    } else {
                      vErrors.push(err31);
                    }
                    errors++;
                  }
                }
              } else {
                const err32 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err32];
                } else {
                  vErrors.push(err32);
                }
                errors++;
              }
              var _valid1 = _errs29 === errors;
              valid3 = valid3 || _valid1;
            }
          }
          if (!valid3) {
            const err33 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
            if (vErrors === null) {
              vErrors = [err33];
            } else {
              vErrors.push(err33);
            }
            errors++;
          } else {
            errors = _errs12;
            if (vErrors !== null) {
              if (_errs12) {
                vErrors.length = _errs12;
              } else {
                vErrors = null;
              }
            }
          }
        }
        if (data.target !== void 0) {
          let data10 = data.target;
          if (typeof data10 !== "string") {
            const err34 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err34];
            } else {
              vErrors.push(err34);
            }
            errors++;
          }
          if (!(data10 === "supervisor" || data10 === "worker")) {
            const err35 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err35];
            } else {
              vErrors.push(err35);
            }
            errors++;
          }
        }
        if (data.payload !== void 0) {
          let data11 = data.payload;
          if (data11 && typeof data11 == "object" && !Array.isArray(data11)) {
            if (data11.action === void 0) {
              const err36 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/0/properties/payload/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
              if (vErrors === null) {
                vErrors = [err36];
              } else {
                vErrors.push(err36);
              }
              errors++;
            }
            if (data11.material === void 0) {
              const err37 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/0/properties/payload/required", keyword: "required", params: { missingProperty: "material" }, message: "must have required property 'material'" };
              if (vErrors === null) {
                vErrors = [err37];
              } else {
                vErrors.push(err37);
              }
              errors++;
            }
            for (const key4 in data11) {
              if (!(key4 === "action" || key4 === "material" || key4 === "skillSelection" || key4 === "delegationId")) {
                const err38 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/0/properties/payload/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key4 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err38];
                } else {
                  vErrors.push(err38);
                }
                errors++;
              }
            }
            if (data11.action !== void 0) {
              let data12 = data11.action;
              if (typeof data12 !== "string") {
                const err39 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/0/properties/payload/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err39];
                } else {
                  vErrors.push(err39);
                }
                errors++;
              }
              if ("submitted" !== data12) {
                const err40 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/0/properties/payload/properties/action/const", keyword: "const", params: { allowedValue: "submitted" }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err40];
                } else {
                  vErrors.push(err40);
                }
                errors++;
              }
            }
            if (data11.material !== void 0) {
              let data13 = data11.material;
              if (data13 && typeof data13 == "object" && !Array.isArray(data13)) {
                if (data13.kind === void 0) {
                  const err41 = { instancePath: instancePath + "/payload/material", schemaPath: "#/anyOf/0/properties/payload/properties/material/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                  if (vErrors === null) {
                    vErrors = [err41];
                  } else {
                    vErrors.push(err41);
                  }
                  errors++;
                }
                if (data13.text === void 0) {
                  const err42 = { instancePath: instancePath + "/payload/material", schemaPath: "#/anyOf/0/properties/payload/properties/material/required", keyword: "required", params: { missingProperty: "text" }, message: "must have required property 'text'" };
                  if (vErrors === null) {
                    vErrors = [err42];
                  } else {
                    vErrors.push(err42);
                  }
                  errors++;
                }
                for (const key5 in data13) {
                  if (!(key5 === "kind" || key5 === "text")) {
                    const err43 = { instancePath: instancePath + "/payload/material", schemaPath: "#/anyOf/0/properties/payload/properties/material/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key5 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err43];
                    } else {
                      vErrors.push(err43);
                    }
                    errors++;
                  }
                }
                if (data13.kind !== void 0) {
                  let data14 = data13.kind;
                  if (typeof data14 !== "string") {
                    const err44 = { instancePath: instancePath + "/payload/material/kind", schemaPath: "#/anyOf/0/properties/payload/properties/material/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err44];
                    } else {
                      vErrors.push(err44);
                    }
                    errors++;
                  }
                  if ("text" !== data14) {
                    const err45 = { instancePath: instancePath + "/payload/material/kind", schemaPath: "#/anyOf/0/properties/payload/properties/material/properties/kind/const", keyword: "const", params: { allowedValue: "text" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err45];
                    } else {
                      vErrors.push(err45);
                    }
                    errors++;
                  }
                }
                if (data13.text !== void 0) {
                  if (typeof data13.text !== "string") {
                    const err46 = { instancePath: instancePath + "/payload/material/text", schemaPath: "#/anyOf/0/properties/payload/properties/material/properties/text/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err46];
                    } else {
                      vErrors.push(err46);
                    }
                    errors++;
                  }
                }
              } else {
                const err47 = { instancePath: instancePath + "/payload/material", schemaPath: "#/anyOf/0/properties/payload/properties/material/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err47];
                } else {
                  vErrors.push(err47);
                }
                errors++;
              }
            }
            if (data11.skillSelection !== void 0) {
              let data16 = data11.skillSelection;
              const _errs50 = errors;
              let valid10 = false;
              const _errs51 = errors;
              if (data16 && typeof data16 == "object" && !Array.isArray(data16)) {
                if (data16.id === void 0) {
                  const err48 = { instancePath: instancePath + "/payload/skillSelection", schemaPath: "#/definitions/SkillSelection/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                  if (vErrors === null) {
                    vErrors = [err48];
                  } else {
                    vErrors.push(err48);
                  }
                  errors++;
                }
                if (data16.version === void 0) {
                  const err49 = { instancePath: instancePath + "/payload/skillSelection", schemaPath: "#/definitions/SkillSelection/required", keyword: "required", params: { missingProperty: "version" }, message: "must have required property 'version'" };
                  if (vErrors === null) {
                    vErrors = [err49];
                  } else {
                    vErrors.push(err49);
                  }
                  errors++;
                }
                for (const key6 in data16) {
                  if (!(key6 === "id" || key6 === "version")) {
                    const err50 = { instancePath: instancePath + "/payload/skillSelection", schemaPath: "#/definitions/SkillSelection/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key6 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err50];
                    } else {
                      vErrors.push(err50);
                    }
                    errors++;
                  }
                }
                if (data16.id !== void 0) {
                  let data17 = data16.id;
                  if (typeof data17 === "string") {
                    if (!pattern0.test(data17)) {
                      const err51 = { instancePath: instancePath + "/payload/skillSelection/id", schemaPath: "#/definitions/SkillSelection/properties/id/pattern", keyword: "pattern", params: { pattern: "^(?:global|project):(?=[a-z0-9-]{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$" }, message: 'must match pattern "^(?:global|project):(?=[a-z0-9-]{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$"' };
                      if (vErrors === null) {
                        vErrors = [err51];
                      } else {
                        vErrors.push(err51);
                      }
                      errors++;
                    }
                  } else {
                    const err52 = { instancePath: instancePath + "/payload/skillSelection/id", schemaPath: "#/definitions/SkillSelection/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err52];
                    } else {
                      vErrors.push(err52);
                    }
                    errors++;
                  }
                }
                if (data16.version !== void 0) {
                  let data18 = data16.version;
                  if (typeof data18 === "string") {
                    if (!pattern1.test(data18)) {
                      const err53 = { instancePath: instancePath + "/payload/skillSelection/version", schemaPath: "#/definitions/SkillSelection/properties/version/pattern", keyword: "pattern", params: { pattern: "^[a-f0-9]{64}$" }, message: 'must match pattern "^[a-f0-9]{64}$"' };
                      if (vErrors === null) {
                        vErrors = [err53];
                      } else {
                        vErrors.push(err53);
                      }
                      errors++;
                    }
                  } else {
                    const err54 = { instancePath: instancePath + "/payload/skillSelection/version", schemaPath: "#/definitions/SkillSelection/properties/version/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err54];
                    } else {
                      vErrors.push(err54);
                    }
                    errors++;
                  }
                }
              } else {
                const err55 = { instancePath: instancePath + "/payload/skillSelection", schemaPath: "#/definitions/SkillSelection/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err55];
                } else {
                  vErrors.push(err55);
                }
                errors++;
              }
              var _valid2 = _errs51 === errors;
              valid10 = valid10 || _valid2;
              if (!valid10) {
                const _errs59 = errors;
                if (data16 !== null) {
                  const err56 = { instancePath: instancePath + "/payload/skillSelection", schemaPath: "#/anyOf/0/properties/payload/properties/skillSelection/anyOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
                  if (vErrors === null) {
                    vErrors = [err56];
                  } else {
                    vErrors.push(err56);
                  }
                  errors++;
                }
                var _valid2 = _errs59 === errors;
                valid10 = valid10 || _valid2;
              }
              if (!valid10) {
                const err57 = { instancePath: instancePath + "/payload/skillSelection", schemaPath: "#/anyOf/0/properties/payload/properties/skillSelection/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                if (vErrors === null) {
                  vErrors = [err57];
                } else {
                  vErrors.push(err57);
                }
                errors++;
              } else {
                errors = _errs50;
                if (vErrors !== null) {
                  if (_errs50) {
                    vErrors.length = _errs50;
                  } else {
                    vErrors = null;
                  }
                }
              }
            }
            if (data11.delegationId !== void 0) {
              if (typeof data11.delegationId !== "string") {
                const err58 = { instancePath: instancePath + "/payload/delegationId", schemaPath: "#/anyOf/0/properties/payload/properties/delegationId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err58];
                } else {
                  vErrors.push(err58);
                }
                errors++;
              }
            }
          } else {
            const err59 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/0/properties/payload/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err59];
            } else {
              vErrors.push(err59);
            }
            errors++;
          }
        }
        if (data.sentAt !== void 0) {
          if (typeof data.sentAt !== "string") {
            const err60 = { instancePath: instancePath + "/sentAt", schemaPath: "#/anyOf/0/properties/sentAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err60];
            } else {
              vErrors.push(err60);
            }
            errors++;
          }
        }
      } else {
        const err61 = { instancePath, schemaPath: "#/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err61];
        } else {
          vErrors.push(err61);
        }
        errors++;
      }
      var _valid0 = _errs1 === errors;
      valid0 = valid0 || _valid0;
      if (!valid0) {
        const _errs65 = errors;
        if (data && typeof data == "object" && !Array.isArray(data)) {
          if (data.id === void 0) {
            const err62 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
            if (vErrors === null) {
              vErrors = [err62];
            } else {
              vErrors.push(err62);
            }
            errors++;
          }
          if (data.name === void 0) {
            const err63 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
            if (vErrors === null) {
              vErrors = [err63];
            } else {
              vErrors.push(err63);
            }
            errors++;
          }
          if (data.type === void 0) {
            const err64 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
            if (vErrors === null) {
              vErrors = [err64];
            } else {
              vErrors.push(err64);
            }
            errors++;
          }
          if (data.source === void 0) {
            const err65 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
            if (vErrors === null) {
              vErrors = [err65];
            } else {
              vErrors.push(err65);
            }
            errors++;
          }
          if (data.target === void 0) {
            const err66 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
            if (vErrors === null) {
              vErrors = [err66];
            } else {
              vErrors.push(err66);
            }
            errors++;
          }
          if (data.payload === void 0) {
            const err67 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "payload" }, message: "must have required property 'payload'" };
            if (vErrors === null) {
              vErrors = [err67];
            } else {
              vErrors.push(err67);
            }
            errors++;
          }
          if (data.sentAt === void 0) {
            const err68 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "sentAt" }, message: "must have required property 'sentAt'" };
            if (vErrors === null) {
              vErrors = [err68];
            } else {
              vErrors.push(err68);
            }
            errors++;
          }
          if (data.goalId === void 0) {
            const err69 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
            if (vErrors === null) {
              vErrors = [err69];
            } else {
              vErrors.push(err69);
            }
            errors++;
          }
          if (data.replyTo === void 0) {
            const err70 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "replyTo" }, message: "must have required property 'replyTo'" };
            if (vErrors === null) {
              vErrors = [err70];
            } else {
              vErrors.push(err70);
            }
            errors++;
          }
          for (const key7 in data) {
            if (!func2.call(schema12.anyOf[1].properties, key7)) {
              const err71 = { instancePath, schemaPath: "#/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key7 }, message: "must NOT have additional properties" };
              if (vErrors === null) {
                vErrors = [err71];
              } else {
                vErrors.push(err71);
              }
              errors++;
            }
          }
          if (data.id !== void 0) {
            if (typeof data.id !== "string") {
              const err72 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/1/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err72];
              } else {
                vErrors.push(err72);
              }
              errors++;
            }
          }
          if (data.name !== void 0) {
            if (typeof data.name !== "string") {
              const err73 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/1/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err73];
              } else {
                vErrors.push(err73);
              }
              errors++;
            }
          }
          if (data.type !== void 0) {
            let data23 = data.type;
            if (typeof data23 !== "string") {
              const err74 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/1/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err74];
              } else {
                vErrors.push(err74);
              }
              errors++;
            }
            if ("response" !== data23) {
              const err75 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/1/properties/type/const", keyword: "const", params: { allowedValue: "response" }, message: "must be equal to constant" };
              if (vErrors === null) {
                vErrors = [err75];
              } else {
                vErrors.push(err75);
              }
              errors++;
            }
          }
          if (data.source !== void 0) {
            let data24 = data.source;
            const _errs76 = errors;
            let valid15 = false;
            const _errs77 = errors;
            if (data24 && typeof data24 == "object" && !Array.isArray(data24)) {
              if (data24.role === void 0) {
                const err76 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                if (vErrors === null) {
                  vErrors = [err76];
                } else {
                  vErrors.push(err76);
                }
                errors++;
              }
              if (data24.workerId === void 0) {
                const err77 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
                if (vErrors === null) {
                  vErrors = [err77];
                } else {
                  vErrors.push(err77);
                }
                errors++;
              }
              if (data24.generation === void 0) {
                const err78 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                if (vErrors === null) {
                  vErrors = [err78];
                } else {
                  vErrors.push(err78);
                }
                errors++;
              }
              for (const key8 in data24) {
                if (!(key8 === "role" || key8 === "workerId" || key8 === "generation")) {
                  const err79 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key8 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err79];
                  } else {
                    vErrors.push(err79);
                  }
                  errors++;
                }
              }
              if (data24.role !== void 0) {
                let data25 = data24.role;
                if (typeof data25 !== "string") {
                  const err80 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err80];
                  } else {
                    vErrors.push(err80);
                  }
                  errors++;
                }
                if ("worker" !== data25) {
                  const err81 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/const", keyword: "const", params: { allowedValue: "worker" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err81];
                  } else {
                    vErrors.push(err81);
                  }
                  errors++;
                }
              }
              if (data24.workerId !== void 0) {
                if (typeof data24.workerId !== "string") {
                  const err82 = { instancePath: instancePath + "/source/workerId", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err82];
                  } else {
                    vErrors.push(err82);
                  }
                  errors++;
                }
              }
              if (data24.generation !== void 0) {
                if (typeof data24.generation !== "string") {
                  const err83 = { instancePath: instancePath + "/source/generation", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err83];
                  } else {
                    vErrors.push(err83);
                  }
                  errors++;
                }
              }
            } else {
              const err84 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err84];
              } else {
                vErrors.push(err84);
              }
              errors++;
            }
            var _valid3 = _errs77 === errors;
            valid15 = valid15 || _valid3;
            if (!valid15) {
              const _errs86 = errors;
              if (data24 && typeof data24 == "object" && !Array.isArray(data24)) {
                if (data24.role === void 0) {
                  const err85 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                  if (vErrors === null) {
                    vErrors = [err85];
                  } else {
                    vErrors.push(err85);
                  }
                  errors++;
                }
                if (data24.externalId === void 0) {
                  const err86 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "externalId" }, message: "must have required property 'externalId'" };
                  if (vErrors === null) {
                    vErrors = [err86];
                  } else {
                    vErrors.push(err86);
                  }
                  errors++;
                }
                for (const key9 in data24) {
                  if (!(key9 === "role" || key9 === "externalId")) {
                    const err87 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key9 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err87];
                    } else {
                      vErrors.push(err87);
                    }
                    errors++;
                  }
                }
                if (data24.role !== void 0) {
                  let data28 = data24.role;
                  if (typeof data28 !== "string") {
                    const err88 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err88];
                    } else {
                      vErrors.push(err88);
                    }
                    errors++;
                  }
                  if ("external" !== data28) {
                    const err89 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/const", keyword: "const", params: { allowedValue: "external" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err89];
                    } else {
                      vErrors.push(err89);
                    }
                    errors++;
                  }
                }
                if (data24.externalId !== void 0) {
                  if (typeof data24.externalId !== "string") {
                    const err90 = { instancePath: instancePath + "/source/externalId", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/externalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err90];
                    } else {
                      vErrors.push(err90);
                    }
                    errors++;
                  }
                }
              } else {
                const err91 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err91];
                } else {
                  vErrors.push(err91);
                }
                errors++;
              }
              var _valid3 = _errs86 === errors;
              valid15 = valid15 || _valid3;
              if (!valid15) {
                const _errs93 = errors;
                if (data24 && typeof data24 == "object" && !Array.isArray(data24)) {
                  if (data24.role === void 0) {
                    const err92 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                    if (vErrors === null) {
                      vErrors = [err92];
                    } else {
                      vErrors.push(err92);
                    }
                    errors++;
                  }
                  for (const key10 in data24) {
                    if (!(key10 === "role")) {
                      const err93 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key10 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err93];
                      } else {
                        vErrors.push(err93);
                      }
                      errors++;
                    }
                  }
                  if (data24.role !== void 0) {
                    let data30 = data24.role;
                    if (typeof data30 !== "string") {
                      const err94 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err94];
                      } else {
                        vErrors.push(err94);
                      }
                      errors++;
                    }
                    if ("supervisor" !== data30) {
                      const err95 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/const", keyword: "const", params: { allowedValue: "supervisor" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err95];
                      } else {
                        vErrors.push(err95);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err96 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err96];
                  } else {
                    vErrors.push(err96);
                  }
                  errors++;
                }
                var _valid3 = _errs93 === errors;
                valid15 = valid15 || _valid3;
              }
            }
            if (!valid15) {
              const err97 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
              if (vErrors === null) {
                vErrors = [err97];
              } else {
                vErrors.push(err97);
              }
              errors++;
            } else {
              errors = _errs76;
              if (vErrors !== null) {
                if (_errs76) {
                  vErrors.length = _errs76;
                } else {
                  vErrors = null;
                }
              }
            }
          }
          if (data.target !== void 0) {
            let data31 = data.target;
            if (typeof data31 !== "string") {
              const err98 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err98];
              } else {
                vErrors.push(err98);
              }
              errors++;
            }
            if (!(data31 === "supervisor" || data31 === "worker")) {
              const err99 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
              if (vErrors === null) {
                vErrors = [err99];
              } else {
                vErrors.push(err99);
              }
              errors++;
            }
          }
          if (data.payload !== void 0) {
            let data32 = data.payload;
            if (data32 && typeof data32 == "object" && !Array.isArray(data32)) {
              if (data32.action === void 0) {
                const err100 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/1/properties/payload/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                if (vErrors === null) {
                  vErrors = [err100];
                } else {
                  vErrors.push(err100);
                }
                errors++;
              }
              for (const key11 in data32) {
                if (!(key11 === "action")) {
                  const err101 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/1/properties/payload/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key11 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err101];
                  } else {
                    vErrors.push(err101);
                  }
                  errors++;
                }
              }
              if (data32.action !== void 0) {
                let data33 = data32.action;
                if (typeof data33 !== "string") {
                  const err102 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/1/properties/payload/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err102];
                  } else {
                    vErrors.push(err102);
                  }
                  errors++;
                }
                if ("goal_created" !== data33) {
                  const err103 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/1/properties/payload/properties/action/const", keyword: "const", params: { allowedValue: "goal_created" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err103];
                  } else {
                    vErrors.push(err103);
                  }
                  errors++;
                }
              }
            } else {
              const err104 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/1/properties/payload/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err104];
              } else {
                vErrors.push(err104);
              }
              errors++;
            }
          }
          if (data.sentAt !== void 0) {
            if (typeof data.sentAt !== "string") {
              const err105 = { instancePath: instancePath + "/sentAt", schemaPath: "#/anyOf/1/properties/sentAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err105];
              } else {
                vErrors.push(err105);
              }
              errors++;
            }
          }
          if (data.goalId !== void 0) {
            if (typeof data.goalId !== "string") {
              const err106 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/1/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err106];
              } else {
                vErrors.push(err106);
              }
              errors++;
            }
          }
          if (data.replyTo !== void 0) {
            if (typeof data.replyTo !== "string") {
              const err107 = { instancePath: instancePath + "/replyTo", schemaPath: "#/anyOf/1/properties/replyTo/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err107];
              } else {
                vErrors.push(err107);
              }
              errors++;
            }
          }
        } else {
          const err108 = { instancePath, schemaPath: "#/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err108];
          } else {
            vErrors.push(err108);
          }
          errors++;
        }
        var _valid0 = _errs65 === errors;
        valid0 = valid0 || _valid0;
        if (!valid0) {
          const _errs112 = errors;
          if (data && typeof data == "object" && !Array.isArray(data)) {
            if (data.id === void 0) {
              const err109 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
              if (vErrors === null) {
                vErrors = [err109];
              } else {
                vErrors.push(err109);
              }
              errors++;
            }
            if (data.name === void 0) {
              const err110 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
              if (vErrors === null) {
                vErrors = [err110];
              } else {
                vErrors.push(err110);
              }
              errors++;
            }
            if (data.type === void 0) {
              const err111 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
              if (vErrors === null) {
                vErrors = [err111];
              } else {
                vErrors.push(err111);
              }
              errors++;
            }
            if (data.source === void 0) {
              const err112 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
              if (vErrors === null) {
                vErrors = [err112];
              } else {
                vErrors.push(err112);
              }
              errors++;
            }
            if (data.target === void 0) {
              const err113 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
              if (vErrors === null) {
                vErrors = [err113];
              } else {
                vErrors.push(err113);
              }
              errors++;
            }
            if (data.payload === void 0) {
              const err114 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "payload" }, message: "must have required property 'payload'" };
              if (vErrors === null) {
                vErrors = [err114];
              } else {
                vErrors.push(err114);
              }
              errors++;
            }
            if (data.sentAt === void 0) {
              const err115 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "sentAt" }, message: "must have required property 'sentAt'" };
              if (vErrors === null) {
                vErrors = [err115];
              } else {
                vErrors.push(err115);
              }
              errors++;
            }
            if (data.goalId === void 0) {
              const err116 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
              if (vErrors === null) {
                vErrors = [err116];
              } else {
                vErrors.push(err116);
              }
              errors++;
            }
            if (data.replyTo === void 0) {
              const err117 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "replyTo" }, message: "must have required property 'replyTo'" };
              if (vErrors === null) {
                vErrors = [err117];
              } else {
                vErrors.push(err117);
              }
              errors++;
            }
            for (const key12 in data) {
              if (!func2.call(schema12.anyOf[2].properties, key12)) {
                const err118 = { instancePath, schemaPath: "#/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key12 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err118];
                } else {
                  vErrors.push(err118);
                }
                errors++;
              }
            }
            if (data.id !== void 0) {
              if (typeof data.id !== "string") {
                const err119 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/2/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err119];
                } else {
                  vErrors.push(err119);
                }
                errors++;
              }
            }
            if (data.name !== void 0) {
              if (typeof data.name !== "string") {
                const err120 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/2/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err120];
                } else {
                  vErrors.push(err120);
                }
                errors++;
              }
            }
            if (data.type !== void 0) {
              let data39 = data.type;
              if (typeof data39 !== "string") {
                const err121 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/2/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err121];
                } else {
                  vErrors.push(err121);
                }
                errors++;
              }
              if ("response" !== data39) {
                const err122 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/2/properties/type/const", keyword: "const", params: { allowedValue: "response" }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err122];
                } else {
                  vErrors.push(err122);
                }
                errors++;
              }
            }
            if (data.source !== void 0) {
              let data40 = data.source;
              const _errs123 = errors;
              let valid23 = false;
              const _errs124 = errors;
              if (data40 && typeof data40 == "object" && !Array.isArray(data40)) {
                if (data40.role === void 0) {
                  const err123 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                  if (vErrors === null) {
                    vErrors = [err123];
                  } else {
                    vErrors.push(err123);
                  }
                  errors++;
                }
                if (data40.workerId === void 0) {
                  const err124 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
                  if (vErrors === null) {
                    vErrors = [err124];
                  } else {
                    vErrors.push(err124);
                  }
                  errors++;
                }
                if (data40.generation === void 0) {
                  const err125 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                  if (vErrors === null) {
                    vErrors = [err125];
                  } else {
                    vErrors.push(err125);
                  }
                  errors++;
                }
                for (const key13 in data40) {
                  if (!(key13 === "role" || key13 === "workerId" || key13 === "generation")) {
                    const err126 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key13 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err126];
                    } else {
                      vErrors.push(err126);
                    }
                    errors++;
                  }
                }
                if (data40.role !== void 0) {
                  let data41 = data40.role;
                  if (typeof data41 !== "string") {
                    const err127 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err127];
                    } else {
                      vErrors.push(err127);
                    }
                    errors++;
                  }
                  if ("worker" !== data41) {
                    const err128 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/const", keyword: "const", params: { allowedValue: "worker" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err128];
                    } else {
                      vErrors.push(err128);
                    }
                    errors++;
                  }
                }
                if (data40.workerId !== void 0) {
                  if (typeof data40.workerId !== "string") {
                    const err129 = { instancePath: instancePath + "/source/workerId", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err129];
                    } else {
                      vErrors.push(err129);
                    }
                    errors++;
                  }
                }
                if (data40.generation !== void 0) {
                  if (typeof data40.generation !== "string") {
                    const err130 = { instancePath: instancePath + "/source/generation", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err130];
                    } else {
                      vErrors.push(err130);
                    }
                    errors++;
                  }
                }
              } else {
                const err131 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err131];
                } else {
                  vErrors.push(err131);
                }
                errors++;
              }
              var _valid4 = _errs124 === errors;
              valid23 = valid23 || _valid4;
              if (!valid23) {
                const _errs133 = errors;
                if (data40 && typeof data40 == "object" && !Array.isArray(data40)) {
                  if (data40.role === void 0) {
                    const err132 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                    if (vErrors === null) {
                      vErrors = [err132];
                    } else {
                      vErrors.push(err132);
                    }
                    errors++;
                  }
                  if (data40.externalId === void 0) {
                    const err133 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "externalId" }, message: "must have required property 'externalId'" };
                    if (vErrors === null) {
                      vErrors = [err133];
                    } else {
                      vErrors.push(err133);
                    }
                    errors++;
                  }
                  for (const key14 in data40) {
                    if (!(key14 === "role" || key14 === "externalId")) {
                      const err134 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key14 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err134];
                      } else {
                        vErrors.push(err134);
                      }
                      errors++;
                    }
                  }
                  if (data40.role !== void 0) {
                    let data44 = data40.role;
                    if (typeof data44 !== "string") {
                      const err135 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err135];
                      } else {
                        vErrors.push(err135);
                      }
                      errors++;
                    }
                    if ("external" !== data44) {
                      const err136 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/const", keyword: "const", params: { allowedValue: "external" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err136];
                      } else {
                        vErrors.push(err136);
                      }
                      errors++;
                    }
                  }
                  if (data40.externalId !== void 0) {
                    if (typeof data40.externalId !== "string") {
                      const err137 = { instancePath: instancePath + "/source/externalId", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/externalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err137];
                      } else {
                        vErrors.push(err137);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err138 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err138];
                  } else {
                    vErrors.push(err138);
                  }
                  errors++;
                }
                var _valid4 = _errs133 === errors;
                valid23 = valid23 || _valid4;
                if (!valid23) {
                  const _errs140 = errors;
                  if (data40 && typeof data40 == "object" && !Array.isArray(data40)) {
                    if (data40.role === void 0) {
                      const err139 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                      if (vErrors === null) {
                        vErrors = [err139];
                      } else {
                        vErrors.push(err139);
                      }
                      errors++;
                    }
                    for (const key15 in data40) {
                      if (!(key15 === "role")) {
                        const err140 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key15 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err140];
                        } else {
                          vErrors.push(err140);
                        }
                        errors++;
                      }
                    }
                    if (data40.role !== void 0) {
                      let data46 = data40.role;
                      if (typeof data46 !== "string") {
                        const err141 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err141];
                        } else {
                          vErrors.push(err141);
                        }
                        errors++;
                      }
                      if ("supervisor" !== data46) {
                        const err142 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/const", keyword: "const", params: { allowedValue: "supervisor" }, message: "must be equal to constant" };
                        if (vErrors === null) {
                          vErrors = [err142];
                        } else {
                          vErrors.push(err142);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err143 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err143];
                    } else {
                      vErrors.push(err143);
                    }
                    errors++;
                  }
                  var _valid4 = _errs140 === errors;
                  valid23 = valid23 || _valid4;
                }
              }
              if (!valid23) {
                const err144 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                if (vErrors === null) {
                  vErrors = [err144];
                } else {
                  vErrors.push(err144);
                }
                errors++;
              } else {
                errors = _errs123;
                if (vErrors !== null) {
                  if (_errs123) {
                    vErrors.length = _errs123;
                  } else {
                    vErrors = null;
                  }
                }
              }
            }
            if (data.target !== void 0) {
              let data47 = data.target;
              if (typeof data47 !== "string") {
                const err145 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err145];
                } else {
                  vErrors.push(err145);
                }
                errors++;
              }
              if (!(data47 === "supervisor" || data47 === "worker")) {
                const err146 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
                if (vErrors === null) {
                  vErrors = [err146];
                } else {
                  vErrors.push(err146);
                }
                errors++;
              }
            }
            if (data.payload !== void 0) {
              let data48 = data.payload;
              const _errs149 = errors;
              let valid28 = false;
              const _errs150 = errors;
              if (data48 && typeof data48 == "object" && !Array.isArray(data48)) {
                if (data48.action === void 0) {
                  const err147 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/2/properties/payload/anyOf/0/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                  if (vErrors === null) {
                    vErrors = [err147];
                  } else {
                    vErrors.push(err147);
                  }
                  errors++;
                }
                if (data48.runId === void 0) {
                  const err148 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/2/properties/payload/anyOf/0/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                  if (vErrors === null) {
                    vErrors = [err148];
                  } else {
                    vErrors.push(err148);
                  }
                  errors++;
                }
                if (data48.status === void 0) {
                  const err149 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/2/properties/payload/anyOf/0/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
                  if (vErrors === null) {
                    vErrors = [err149];
                  } else {
                    vErrors.push(err149);
                  }
                  errors++;
                }
                for (const key16 in data48) {
                  if (!(key16 === "action" || key16 === "runId" || key16 === "status")) {
                    const err150 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/2/properties/payload/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key16 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err150];
                    } else {
                      vErrors.push(err150);
                    }
                    errors++;
                  }
                }
                if (data48.action !== void 0) {
                  let data49 = data48.action;
                  if (typeof data49 !== "string") {
                    const err151 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/2/properties/payload/anyOf/0/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err151];
                    } else {
                      vErrors.push(err151);
                    }
                    errors++;
                  }
                  if ("progress" !== data49) {
                    const err152 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/2/properties/payload/anyOf/0/properties/action/const", keyword: "const", params: { allowedValue: "progress" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err152];
                    } else {
                      vErrors.push(err152);
                    }
                    errors++;
                  }
                }
                if (data48.runId !== void 0) {
                  if (typeof data48.runId !== "string") {
                    const err153 = { instancePath: instancePath + "/payload/runId", schemaPath: "#/anyOf/2/properties/payload/anyOf/0/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err153];
                    } else {
                      vErrors.push(err153);
                    }
                    errors++;
                  }
                }
                if (data48.status !== void 0) {
                  let data51 = data48.status;
                  if (typeof data51 !== "string") {
                    const err154 = { instancePath: instancePath + "/payload/status", schemaPath: "#/anyOf/2/properties/payload/anyOf/0/properties/status/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err154];
                    } else {
                      vErrors.push(err154);
                    }
                    errors++;
                  }
                  if ("running" !== data51) {
                    const err155 = { instancePath: instancePath + "/payload/status", schemaPath: "#/anyOf/2/properties/payload/anyOf/0/properties/status/const", keyword: "const", params: { allowedValue: "running" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err155];
                    } else {
                      vErrors.push(err155);
                    }
                    errors++;
                  }
                }
              } else {
                const err156 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/2/properties/payload/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err156];
                } else {
                  vErrors.push(err156);
                }
                errors++;
              }
              var _valid5 = _errs150 === errors;
              valid28 = valid28 || _valid5;
              if (!valid28) {
                const _errs159 = errors;
                if (data48 && typeof data48 == "object" && !Array.isArray(data48)) {
                  if (data48.action === void 0) {
                    const err157 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/2/properties/payload/anyOf/1/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                    if (vErrors === null) {
                      vErrors = [err157];
                    } else {
                      vErrors.push(err157);
                    }
                    errors++;
                  }
                  if (data48.runId === void 0) {
                    const err158 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/2/properties/payload/anyOf/1/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                    if (vErrors === null) {
                      vErrors = [err158];
                    } else {
                      vErrors.push(err158);
                    }
                    errors++;
                  }
                  if (data48.status === void 0) {
                    const err159 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/2/properties/payload/anyOf/1/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
                    if (vErrors === null) {
                      vErrors = [err159];
                    } else {
                      vErrors.push(err159);
                    }
                    errors++;
                  }
                  if (data48.waitingFor === void 0) {
                    const err160 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/2/properties/payload/anyOf/1/required", keyword: "required", params: { missingProperty: "waitingFor" }, message: "must have required property 'waitingFor'" };
                    if (vErrors === null) {
                      vErrors = [err160];
                    } else {
                      vErrors.push(err160);
                    }
                    errors++;
                  }
                  for (const key17 in data48) {
                    if (!(key17 === "action" || key17 === "runId" || key17 === "status" || key17 === "waitingFor")) {
                      const err161 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/2/properties/payload/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key17 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err161];
                      } else {
                        vErrors.push(err161);
                      }
                      errors++;
                    }
                  }
                  if (data48.action !== void 0) {
                    let data52 = data48.action;
                    if (typeof data52 !== "string") {
                      const err162 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/2/properties/payload/anyOf/1/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err162];
                      } else {
                        vErrors.push(err162);
                      }
                      errors++;
                    }
                    if ("progress" !== data52) {
                      const err163 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/2/properties/payload/anyOf/1/properties/action/const", keyword: "const", params: { allowedValue: "progress" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err163];
                      } else {
                        vErrors.push(err163);
                      }
                      errors++;
                    }
                  }
                  if (data48.runId !== void 0) {
                    if (typeof data48.runId !== "string") {
                      const err164 = { instancePath: instancePath + "/payload/runId", schemaPath: "#/anyOf/2/properties/payload/anyOf/1/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err164];
                      } else {
                        vErrors.push(err164);
                      }
                      errors++;
                    }
                  }
                  if (data48.status !== void 0) {
                    let data54 = data48.status;
                    if (typeof data54 !== "string") {
                      const err165 = { instancePath: instancePath + "/payload/status", schemaPath: "#/anyOf/2/properties/payload/anyOf/1/properties/status/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err165];
                      } else {
                        vErrors.push(err165);
                      }
                      errors++;
                    }
                    if ("waiting" !== data54) {
                      const err166 = { instancePath: instancePath + "/payload/status", schemaPath: "#/anyOf/2/properties/payload/anyOf/1/properties/status/const", keyword: "const", params: { allowedValue: "waiting" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err166];
                      } else {
                        vErrors.push(err166);
                      }
                      errors++;
                    }
                  }
                  if (data48.waitingFor !== void 0) {
                    let data55 = data48.waitingFor;
                    if (typeof data55 !== "string") {
                      const err167 = { instancePath: instancePath + "/payload/waitingFor", schemaPath: "#/anyOf/2/properties/payload/anyOf/1/properties/waitingFor/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err167];
                      } else {
                        vErrors.push(err167);
                      }
                      errors++;
                    }
                    if (!(data55 === "ask_user" || data55 === "action_approval" || data55 === "action_recovery" || data55 === "blocked")) {
                      const err168 = { instancePath: instancePath + "/payload/waitingFor", schemaPath: "#/anyOf/2/properties/payload/anyOf/1/properties/waitingFor/enum", keyword: "enum", params: { allowedValues: schema12.anyOf[2].properties.payload.anyOf[1].properties.waitingFor.enum }, message: "must be equal to one of the allowed values" };
                      if (vErrors === null) {
                        vErrors = [err168];
                      } else {
                        vErrors.push(err168);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err169 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/2/properties/payload/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err169];
                  } else {
                    vErrors.push(err169);
                  }
                  errors++;
                }
                var _valid5 = _errs159 === errors;
                valid28 = valid28 || _valid5;
              }
              if (!valid28) {
                const err170 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/2/properties/payload/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                if (vErrors === null) {
                  vErrors = [err170];
                } else {
                  vErrors.push(err170);
                }
                errors++;
              } else {
                errors = _errs149;
                if (vErrors !== null) {
                  if (_errs149) {
                    vErrors.length = _errs149;
                  } else {
                    vErrors = null;
                  }
                }
              }
            }
            if (data.sentAt !== void 0) {
              if (typeof data.sentAt !== "string") {
                const err171 = { instancePath: instancePath + "/sentAt", schemaPath: "#/anyOf/2/properties/sentAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err171];
                } else {
                  vErrors.push(err171);
                }
                errors++;
              }
            }
            if (data.goalId !== void 0) {
              if (typeof data.goalId !== "string") {
                const err172 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/2/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err172];
                } else {
                  vErrors.push(err172);
                }
                errors++;
              }
            }
            if (data.replyTo !== void 0) {
              if (typeof data.replyTo !== "string") {
                const err173 = { instancePath: instancePath + "/replyTo", schemaPath: "#/anyOf/2/properties/replyTo/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err173];
                } else {
                  vErrors.push(err173);
                }
                errors++;
              }
            }
          } else {
            const err174 = { instancePath, schemaPath: "#/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err174];
            } else {
              vErrors.push(err174);
            }
            errors++;
          }
          var _valid0 = _errs112 === errors;
          valid0 = valid0 || _valid0;
          if (!valid0) {
            const _errs176 = errors;
            if (data && typeof data == "object" && !Array.isArray(data)) {
              if (data.id === void 0) {
                const err175 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                if (vErrors === null) {
                  vErrors = [err175];
                } else {
                  vErrors.push(err175);
                }
                errors++;
              }
              if (data.name === void 0) {
                const err176 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                if (vErrors === null) {
                  vErrors = [err176];
                } else {
                  vErrors.push(err176);
                }
                errors++;
              }
              if (data.type === void 0) {
                const err177 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                if (vErrors === null) {
                  vErrors = [err177];
                } else {
                  vErrors.push(err177);
                }
                errors++;
              }
              if (data.source === void 0) {
                const err178 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
                if (vErrors === null) {
                  vErrors = [err178];
                } else {
                  vErrors.push(err178);
                }
                errors++;
              }
              if (data.target === void 0) {
                const err179 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
                if (vErrors === null) {
                  vErrors = [err179];
                } else {
                  vErrors.push(err179);
                }
                errors++;
              }
              if (data.payload === void 0) {
                const err180 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "payload" }, message: "must have required property 'payload'" };
                if (vErrors === null) {
                  vErrors = [err180];
                } else {
                  vErrors.push(err180);
                }
                errors++;
              }
              if (data.sentAt === void 0) {
                const err181 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "sentAt" }, message: "must have required property 'sentAt'" };
                if (vErrors === null) {
                  vErrors = [err181];
                } else {
                  vErrors.push(err181);
                }
                errors++;
              }
              if (data.goalId === void 0) {
                const err182 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                if (vErrors === null) {
                  vErrors = [err182];
                } else {
                  vErrors.push(err182);
                }
                errors++;
              }
              if (data.replyTo === void 0) {
                const err183 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "replyTo" }, message: "must have required property 'replyTo'" };
                if (vErrors === null) {
                  vErrors = [err183];
                } else {
                  vErrors.push(err183);
                }
                errors++;
              }
              for (const key18 in data) {
                if (!func2.call(schema12.anyOf[3].properties, key18)) {
                  const err184 = { instancePath, schemaPath: "#/anyOf/3/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key18 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err184];
                  } else {
                    vErrors.push(err184);
                  }
                  errors++;
                }
              }
              if (data.id !== void 0) {
                if (typeof data.id !== "string") {
                  const err185 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/3/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err185];
                  } else {
                    vErrors.push(err185);
                  }
                  errors++;
                }
              }
              if (data.name !== void 0) {
                if (typeof data.name !== "string") {
                  const err186 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/3/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err186];
                  } else {
                    vErrors.push(err186);
                  }
                  errors++;
                }
              }
              if (data.type !== void 0) {
                let data61 = data.type;
                if (typeof data61 !== "string") {
                  const err187 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/3/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err187];
                  } else {
                    vErrors.push(err187);
                  }
                  errors++;
                }
                if ("response" !== data61) {
                  const err188 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/3/properties/type/const", keyword: "const", params: { allowedValue: "response" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err188];
                  } else {
                    vErrors.push(err188);
                  }
                  errors++;
                }
              }
              if (data.source !== void 0) {
                let data62 = data.source;
                const _errs187 = errors;
                let valid33 = false;
                const _errs188 = errors;
                if (data62 && typeof data62 == "object" && !Array.isArray(data62)) {
                  if (data62.role === void 0) {
                    const err189 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                    if (vErrors === null) {
                      vErrors = [err189];
                    } else {
                      vErrors.push(err189);
                    }
                    errors++;
                  }
                  if (data62.workerId === void 0) {
                    const err190 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
                    if (vErrors === null) {
                      vErrors = [err190];
                    } else {
                      vErrors.push(err190);
                    }
                    errors++;
                  }
                  if (data62.generation === void 0) {
                    const err191 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                    if (vErrors === null) {
                      vErrors = [err191];
                    } else {
                      vErrors.push(err191);
                    }
                    errors++;
                  }
                  for (const key19 in data62) {
                    if (!(key19 === "role" || key19 === "workerId" || key19 === "generation")) {
                      const err192 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key19 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err192];
                      } else {
                        vErrors.push(err192);
                      }
                      errors++;
                    }
                  }
                  if (data62.role !== void 0) {
                    let data63 = data62.role;
                    if (typeof data63 !== "string") {
                      const err193 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err193];
                      } else {
                        vErrors.push(err193);
                      }
                      errors++;
                    }
                    if ("worker" !== data63) {
                      const err194 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/const", keyword: "const", params: { allowedValue: "worker" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err194];
                      } else {
                        vErrors.push(err194);
                      }
                      errors++;
                    }
                  }
                  if (data62.workerId !== void 0) {
                    if (typeof data62.workerId !== "string") {
                      const err195 = { instancePath: instancePath + "/source/workerId", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err195];
                      } else {
                        vErrors.push(err195);
                      }
                      errors++;
                    }
                  }
                  if (data62.generation !== void 0) {
                    if (typeof data62.generation !== "string") {
                      const err196 = { instancePath: instancePath + "/source/generation", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err196];
                      } else {
                        vErrors.push(err196);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err197 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err197];
                  } else {
                    vErrors.push(err197);
                  }
                  errors++;
                }
                var _valid6 = _errs188 === errors;
                valid33 = valid33 || _valid6;
                if (!valid33) {
                  const _errs197 = errors;
                  if (data62 && typeof data62 == "object" && !Array.isArray(data62)) {
                    if (data62.role === void 0) {
                      const err198 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                      if (vErrors === null) {
                        vErrors = [err198];
                      } else {
                        vErrors.push(err198);
                      }
                      errors++;
                    }
                    if (data62.externalId === void 0) {
                      const err199 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "externalId" }, message: "must have required property 'externalId'" };
                      if (vErrors === null) {
                        vErrors = [err199];
                      } else {
                        vErrors.push(err199);
                      }
                      errors++;
                    }
                    for (const key20 in data62) {
                      if (!(key20 === "role" || key20 === "externalId")) {
                        const err200 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key20 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err200];
                        } else {
                          vErrors.push(err200);
                        }
                        errors++;
                      }
                    }
                    if (data62.role !== void 0) {
                      let data66 = data62.role;
                      if (typeof data66 !== "string") {
                        const err201 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err201];
                        } else {
                          vErrors.push(err201);
                        }
                        errors++;
                      }
                      if ("external" !== data66) {
                        const err202 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/const", keyword: "const", params: { allowedValue: "external" }, message: "must be equal to constant" };
                        if (vErrors === null) {
                          vErrors = [err202];
                        } else {
                          vErrors.push(err202);
                        }
                        errors++;
                      }
                    }
                    if (data62.externalId !== void 0) {
                      if (typeof data62.externalId !== "string") {
                        const err203 = { instancePath: instancePath + "/source/externalId", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/externalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err203];
                        } else {
                          vErrors.push(err203);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err204 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err204];
                    } else {
                      vErrors.push(err204);
                    }
                    errors++;
                  }
                  var _valid6 = _errs197 === errors;
                  valid33 = valid33 || _valid6;
                  if (!valid33) {
                    const _errs204 = errors;
                    if (data62 && typeof data62 == "object" && !Array.isArray(data62)) {
                      if (data62.role === void 0) {
                        const err205 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                        if (vErrors === null) {
                          vErrors = [err205];
                        } else {
                          vErrors.push(err205);
                        }
                        errors++;
                      }
                      for (const key21 in data62) {
                        if (!(key21 === "role")) {
                          const err206 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key21 }, message: "must NOT have additional properties" };
                          if (vErrors === null) {
                            vErrors = [err206];
                          } else {
                            vErrors.push(err206);
                          }
                          errors++;
                        }
                      }
                      if (data62.role !== void 0) {
                        let data68 = data62.role;
                        if (typeof data68 !== "string") {
                          const err207 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err207];
                          } else {
                            vErrors.push(err207);
                          }
                          errors++;
                        }
                        if ("supervisor" !== data68) {
                          const err208 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/const", keyword: "const", params: { allowedValue: "supervisor" }, message: "must be equal to constant" };
                          if (vErrors === null) {
                            vErrors = [err208];
                          } else {
                            vErrors.push(err208);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err209 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                      if (vErrors === null) {
                        vErrors = [err209];
                      } else {
                        vErrors.push(err209);
                      }
                      errors++;
                    }
                    var _valid6 = _errs204 === errors;
                    valid33 = valid33 || _valid6;
                  }
                }
                if (!valid33) {
                  const err210 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                  if (vErrors === null) {
                    vErrors = [err210];
                  } else {
                    vErrors.push(err210);
                  }
                  errors++;
                } else {
                  errors = _errs187;
                  if (vErrors !== null) {
                    if (_errs187) {
                      vErrors.length = _errs187;
                    } else {
                      vErrors = null;
                    }
                  }
                }
              }
              if (data.target !== void 0) {
                let data69 = data.target;
                if (typeof data69 !== "string") {
                  const err211 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err211];
                  } else {
                    vErrors.push(err211);
                  }
                  errors++;
                }
                if (!(data69 === "supervisor" || data69 === "worker")) {
                  const err212 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
                  if (vErrors === null) {
                    vErrors = [err212];
                  } else {
                    vErrors.push(err212);
                  }
                  errors++;
                }
              }
              if (data.payload !== void 0) {
                let data70 = data.payload;
                if (data70 && typeof data70 == "object" && !Array.isArray(data70)) {
                  if (data70.action === void 0) {
                    const err213 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/3/properties/payload/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                    if (vErrors === null) {
                      vErrors = [err213];
                    } else {
                      vErrors.push(err213);
                    }
                    errors++;
                  }
                  if (data70.runId === void 0) {
                    const err214 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/3/properties/payload/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                    if (vErrors === null) {
                      vErrors = [err214];
                    } else {
                      vErrors.push(err214);
                    }
                    errors++;
                  }
                  if (data70.answer === void 0) {
                    const err215 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/3/properties/payload/required", keyword: "required", params: { missingProperty: "answer" }, message: "must have required property 'answer'" };
                    if (vErrors === null) {
                      vErrors = [err215];
                    } else {
                      vErrors.push(err215);
                    }
                    errors++;
                  }
                  for (const key22 in data70) {
                    if (!(key22 === "action" || key22 === "runId" || key22 === "answer")) {
                      const err216 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/3/properties/payload/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key22 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err216];
                      } else {
                        vErrors.push(err216);
                      }
                      errors++;
                    }
                  }
                  if (data70.action !== void 0) {
                    let data71 = data70.action;
                    if (typeof data71 !== "string") {
                      const err217 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/3/properties/payload/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err217];
                      } else {
                        vErrors.push(err217);
                      }
                      errors++;
                    }
                    if ("completed" !== data71) {
                      const err218 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/3/properties/payload/properties/action/const", keyword: "const", params: { allowedValue: "completed" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err218];
                      } else {
                        vErrors.push(err218);
                      }
                      errors++;
                    }
                  }
                  if (data70.runId !== void 0) {
                    if (typeof data70.runId !== "string") {
                      const err219 = { instancePath: instancePath + "/payload/runId", schemaPath: "#/anyOf/3/properties/payload/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err219];
                      } else {
                        vErrors.push(err219);
                      }
                      errors++;
                    }
                  }
                  if (data70.answer !== void 0) {
                    if (typeof data70.answer !== "string") {
                      const err220 = { instancePath: instancePath + "/payload/answer", schemaPath: "#/anyOf/3/properties/payload/properties/answer/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err220];
                      } else {
                        vErrors.push(err220);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err221 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/3/properties/payload/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err221];
                  } else {
                    vErrors.push(err221);
                  }
                  errors++;
                }
              }
              if (data.sentAt !== void 0) {
                if (typeof data.sentAt !== "string") {
                  const err222 = { instancePath: instancePath + "/sentAt", schemaPath: "#/anyOf/3/properties/sentAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err222];
                  } else {
                    vErrors.push(err222);
                  }
                  errors++;
                }
              }
              if (data.goalId !== void 0) {
                if (typeof data.goalId !== "string") {
                  const err223 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/3/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err223];
                  } else {
                    vErrors.push(err223);
                  }
                  errors++;
                }
              }
              if (data.replyTo !== void 0) {
                if (typeof data.replyTo !== "string") {
                  const err224 = { instancePath: instancePath + "/replyTo", schemaPath: "#/anyOf/3/properties/replyTo/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err224];
                  } else {
                    vErrors.push(err224);
                  }
                  errors++;
                }
              }
            } else {
              const err225 = { instancePath, schemaPath: "#/anyOf/3/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err225];
              } else {
                vErrors.push(err225);
              }
              errors++;
            }
            var _valid0 = _errs176 === errors;
            valid0 = valid0 || _valid0;
            if (!valid0) {
              const _errs227 = errors;
              if (data && typeof data == "object" && !Array.isArray(data)) {
                if (data.id === void 0) {
                  const err226 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                  if (vErrors === null) {
                    vErrors = [err226];
                  } else {
                    vErrors.push(err226);
                  }
                  errors++;
                }
                if (data.name === void 0) {
                  const err227 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                  if (vErrors === null) {
                    vErrors = [err227];
                  } else {
                    vErrors.push(err227);
                  }
                  errors++;
                }
                if (data.type === void 0) {
                  const err228 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                  if (vErrors === null) {
                    vErrors = [err228];
                  } else {
                    vErrors.push(err228);
                  }
                  errors++;
                }
                if (data.source === void 0) {
                  const err229 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
                  if (vErrors === null) {
                    vErrors = [err229];
                  } else {
                    vErrors.push(err229);
                  }
                  errors++;
                }
                if (data.target === void 0) {
                  const err230 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
                  if (vErrors === null) {
                    vErrors = [err230];
                  } else {
                    vErrors.push(err230);
                  }
                  errors++;
                }
                if (data.payload === void 0) {
                  const err231 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "payload" }, message: "must have required property 'payload'" };
                  if (vErrors === null) {
                    vErrors = [err231];
                  } else {
                    vErrors.push(err231);
                  }
                  errors++;
                }
                if (data.sentAt === void 0) {
                  const err232 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "sentAt" }, message: "must have required property 'sentAt'" };
                  if (vErrors === null) {
                    vErrors = [err232];
                  } else {
                    vErrors.push(err232);
                  }
                  errors++;
                }
                if (data.goalId === void 0) {
                  const err233 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                  if (vErrors === null) {
                    vErrors = [err233];
                  } else {
                    vErrors.push(err233);
                  }
                  errors++;
                }
                if (data.replyTo === void 0) {
                  const err234 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "replyTo" }, message: "must have required property 'replyTo'" };
                  if (vErrors === null) {
                    vErrors = [err234];
                  } else {
                    vErrors.push(err234);
                  }
                  errors++;
                }
                for (const key23 in data) {
                  if (!func2.call(schema12.anyOf[4].properties, key23)) {
                    const err235 = { instancePath, schemaPath: "#/anyOf/4/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key23 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err235];
                    } else {
                      vErrors.push(err235);
                    }
                    errors++;
                  }
                }
                if (data.id !== void 0) {
                  if (typeof data.id !== "string") {
                    const err236 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/4/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err236];
                    } else {
                      vErrors.push(err236);
                    }
                    errors++;
                  }
                }
                if (data.name !== void 0) {
                  if (typeof data.name !== "string") {
                    const err237 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/4/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err237];
                    } else {
                      vErrors.push(err237);
                    }
                    errors++;
                  }
                }
                if (data.type !== void 0) {
                  let data79 = data.type;
                  if (typeof data79 !== "string") {
                    const err238 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/4/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err238];
                    } else {
                      vErrors.push(err238);
                    }
                    errors++;
                  }
                  if ("response" !== data79) {
                    const err239 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/4/properties/type/const", keyword: "const", params: { allowedValue: "response" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err239];
                    } else {
                      vErrors.push(err239);
                    }
                    errors++;
                  }
                }
                if (data.source !== void 0) {
                  let data80 = data.source;
                  const _errs238 = errors;
                  let valid41 = false;
                  const _errs239 = errors;
                  if (data80 && typeof data80 == "object" && !Array.isArray(data80)) {
                    if (data80.role === void 0) {
                      const err240 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                      if (vErrors === null) {
                        vErrors = [err240];
                      } else {
                        vErrors.push(err240);
                      }
                      errors++;
                    }
                    if (data80.workerId === void 0) {
                      const err241 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
                      if (vErrors === null) {
                        vErrors = [err241];
                      } else {
                        vErrors.push(err241);
                      }
                      errors++;
                    }
                    if (data80.generation === void 0) {
                      const err242 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                      if (vErrors === null) {
                        vErrors = [err242];
                      } else {
                        vErrors.push(err242);
                      }
                      errors++;
                    }
                    for (const key24 in data80) {
                      if (!(key24 === "role" || key24 === "workerId" || key24 === "generation")) {
                        const err243 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key24 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err243];
                        } else {
                          vErrors.push(err243);
                        }
                        errors++;
                      }
                    }
                    if (data80.role !== void 0) {
                      let data81 = data80.role;
                      if (typeof data81 !== "string") {
                        const err244 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err244];
                        } else {
                          vErrors.push(err244);
                        }
                        errors++;
                      }
                      if ("worker" !== data81) {
                        const err245 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/const", keyword: "const", params: { allowedValue: "worker" }, message: "must be equal to constant" };
                        if (vErrors === null) {
                          vErrors = [err245];
                        } else {
                          vErrors.push(err245);
                        }
                        errors++;
                      }
                    }
                    if (data80.workerId !== void 0) {
                      if (typeof data80.workerId !== "string") {
                        const err246 = { instancePath: instancePath + "/source/workerId", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err246];
                        } else {
                          vErrors.push(err246);
                        }
                        errors++;
                      }
                    }
                    if (data80.generation !== void 0) {
                      if (typeof data80.generation !== "string") {
                        const err247 = { instancePath: instancePath + "/source/generation", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err247];
                        } else {
                          vErrors.push(err247);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err248 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err248];
                    } else {
                      vErrors.push(err248);
                    }
                    errors++;
                  }
                  var _valid7 = _errs239 === errors;
                  valid41 = valid41 || _valid7;
                  if (!valid41) {
                    const _errs248 = errors;
                    if (data80 && typeof data80 == "object" && !Array.isArray(data80)) {
                      if (data80.role === void 0) {
                        const err249 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                        if (vErrors === null) {
                          vErrors = [err249];
                        } else {
                          vErrors.push(err249);
                        }
                        errors++;
                      }
                      if (data80.externalId === void 0) {
                        const err250 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "externalId" }, message: "must have required property 'externalId'" };
                        if (vErrors === null) {
                          vErrors = [err250];
                        } else {
                          vErrors.push(err250);
                        }
                        errors++;
                      }
                      for (const key25 in data80) {
                        if (!(key25 === "role" || key25 === "externalId")) {
                          const err251 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key25 }, message: "must NOT have additional properties" };
                          if (vErrors === null) {
                            vErrors = [err251];
                          } else {
                            vErrors.push(err251);
                          }
                          errors++;
                        }
                      }
                      if (data80.role !== void 0) {
                        let data84 = data80.role;
                        if (typeof data84 !== "string") {
                          const err252 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err252];
                          } else {
                            vErrors.push(err252);
                          }
                          errors++;
                        }
                        if ("external" !== data84) {
                          const err253 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/const", keyword: "const", params: { allowedValue: "external" }, message: "must be equal to constant" };
                          if (vErrors === null) {
                            vErrors = [err253];
                          } else {
                            vErrors.push(err253);
                          }
                          errors++;
                        }
                      }
                      if (data80.externalId !== void 0) {
                        if (typeof data80.externalId !== "string") {
                          const err254 = { instancePath: instancePath + "/source/externalId", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/externalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err254];
                          } else {
                            vErrors.push(err254);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err255 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                      if (vErrors === null) {
                        vErrors = [err255];
                      } else {
                        vErrors.push(err255);
                      }
                      errors++;
                    }
                    var _valid7 = _errs248 === errors;
                    valid41 = valid41 || _valid7;
                    if (!valid41) {
                      const _errs255 = errors;
                      if (data80 && typeof data80 == "object" && !Array.isArray(data80)) {
                        if (data80.role === void 0) {
                          const err256 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                          if (vErrors === null) {
                            vErrors = [err256];
                          } else {
                            vErrors.push(err256);
                          }
                          errors++;
                        }
                        for (const key26 in data80) {
                          if (!(key26 === "role")) {
                            const err257 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key26 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err257];
                            } else {
                              vErrors.push(err257);
                            }
                            errors++;
                          }
                        }
                        if (data80.role !== void 0) {
                          let data86 = data80.role;
                          if (typeof data86 !== "string") {
                            const err258 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err258];
                            } else {
                              vErrors.push(err258);
                            }
                            errors++;
                          }
                          if ("supervisor" !== data86) {
                            const err259 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/const", keyword: "const", params: { allowedValue: "supervisor" }, message: "must be equal to constant" };
                            if (vErrors === null) {
                              vErrors = [err259];
                            } else {
                              vErrors.push(err259);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err260 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err260];
                        } else {
                          vErrors.push(err260);
                        }
                        errors++;
                      }
                      var _valid7 = _errs255 === errors;
                      valid41 = valid41 || _valid7;
                    }
                  }
                  if (!valid41) {
                    const err261 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                    if (vErrors === null) {
                      vErrors = [err261];
                    } else {
                      vErrors.push(err261);
                    }
                    errors++;
                  } else {
                    errors = _errs238;
                    if (vErrors !== null) {
                      if (_errs238) {
                        vErrors.length = _errs238;
                      } else {
                        vErrors = null;
                      }
                    }
                  }
                }
                if (data.target !== void 0) {
                  let data87 = data.target;
                  if (typeof data87 !== "string") {
                    const err262 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err262];
                    } else {
                      vErrors.push(err262);
                    }
                    errors++;
                  }
                  if (!(data87 === "supervisor" || data87 === "worker")) {
                    const err263 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err263];
                    } else {
                      vErrors.push(err263);
                    }
                    errors++;
                  }
                }
                if (data.payload !== void 0) {
                  let data88 = data.payload;
                  if (data88 && typeof data88 == "object" && !Array.isArray(data88)) {
                    if (data88.action === void 0) {
                      const err264 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/4/properties/payload/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                      if (vErrors === null) {
                        vErrors = [err264];
                      } else {
                        vErrors.push(err264);
                      }
                      errors++;
                    }
                    if (data88.runId === void 0) {
                      const err265 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/4/properties/payload/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                      if (vErrors === null) {
                        vErrors = [err265];
                      } else {
                        vErrors.push(err265);
                      }
                      errors++;
                    }
                    for (const key27 in data88) {
                      if (!(key27 === "action" || key27 === "runId")) {
                        const err266 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/4/properties/payload/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key27 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err266];
                        } else {
                          vErrors.push(err266);
                        }
                        errors++;
                      }
                    }
                    if (data88.action !== void 0) {
                      let data89 = data88.action;
                      if (typeof data89 !== "string") {
                        const err267 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/4/properties/payload/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err267];
                        } else {
                          vErrors.push(err267);
                        }
                        errors++;
                      }
                      if (!(data89 === "failed" || data89 === "cancelled")) {
                        const err268 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/4/properties/payload/properties/action/enum", keyword: "enum", params: { allowedValues: schema12.anyOf[4].properties.payload.properties.action.enum }, message: "must be equal to one of the allowed values" };
                        if (vErrors === null) {
                          vErrors = [err268];
                        } else {
                          vErrors.push(err268);
                        }
                        errors++;
                      }
                    }
                    if (data88.runId !== void 0) {
                      if (typeof data88.runId !== "string") {
                        const err269 = { instancePath: instancePath + "/payload/runId", schemaPath: "#/anyOf/4/properties/payload/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err269];
                        } else {
                          vErrors.push(err269);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err270 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/4/properties/payload/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err270];
                    } else {
                      vErrors.push(err270);
                    }
                    errors++;
                  }
                }
                if (data.sentAt !== void 0) {
                  if (typeof data.sentAt !== "string") {
                    const err271 = { instancePath: instancePath + "/sentAt", schemaPath: "#/anyOf/4/properties/sentAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err271];
                    } else {
                      vErrors.push(err271);
                    }
                    errors++;
                  }
                }
                if (data.goalId !== void 0) {
                  if (typeof data.goalId !== "string") {
                    const err272 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/4/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err272];
                    } else {
                      vErrors.push(err272);
                    }
                    errors++;
                  }
                }
                if (data.replyTo !== void 0) {
                  if (typeof data.replyTo !== "string") {
                    const err273 = { instancePath: instancePath + "/replyTo", schemaPath: "#/anyOf/4/properties/replyTo/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err273];
                    } else {
                      vErrors.push(err273);
                    }
                    errors++;
                  }
                }
              } else {
                const err274 = { instancePath, schemaPath: "#/anyOf/4/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err274];
                } else {
                  vErrors.push(err274);
                }
                errors++;
              }
              var _valid0 = _errs227 === errors;
              valid0 = valid0 || _valid0;
              if (!valid0) {
                const _errs276 = errors;
                if (data && typeof data == "object" && !Array.isArray(data)) {
                  if (data.id === void 0) {
                    const err275 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                    if (vErrors === null) {
                      vErrors = [err275];
                    } else {
                      vErrors.push(err275);
                    }
                    errors++;
                  }
                  if (data.name === void 0) {
                    const err276 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                    if (vErrors === null) {
                      vErrors = [err276];
                    } else {
                      vErrors.push(err276);
                    }
                    errors++;
                  }
                  if (data.type === void 0) {
                    const err277 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                    if (vErrors === null) {
                      vErrors = [err277];
                    } else {
                      vErrors.push(err277);
                    }
                    errors++;
                  }
                  if (data.source === void 0) {
                    const err278 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
                    if (vErrors === null) {
                      vErrors = [err278];
                    } else {
                      vErrors.push(err278);
                    }
                    errors++;
                  }
                  if (data.target === void 0) {
                    const err279 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
                    if (vErrors === null) {
                      vErrors = [err279];
                    } else {
                      vErrors.push(err279);
                    }
                    errors++;
                  }
                  if (data.payload === void 0) {
                    const err280 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "payload" }, message: "must have required property 'payload'" };
                    if (vErrors === null) {
                      vErrors = [err280];
                    } else {
                      vErrors.push(err280);
                    }
                    errors++;
                  }
                  if (data.sentAt === void 0) {
                    const err281 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "sentAt" }, message: "must have required property 'sentAt'" };
                    if (vErrors === null) {
                      vErrors = [err281];
                    } else {
                      vErrors.push(err281);
                    }
                    errors++;
                  }
                  if (data.goalId === void 0) {
                    const err282 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                    if (vErrors === null) {
                      vErrors = [err282];
                    } else {
                      vErrors.push(err282);
                    }
                    errors++;
                  }
                  for (const key28 in data) {
                    if (!(key28 === "id" || key28 === "name" || key28 === "type" || key28 === "source" || key28 === "target" || key28 === "payload" || key28 === "sentAt" || key28 === "goalId")) {
                      const err283 = { instancePath, schemaPath: "#/anyOf/5/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key28 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err283];
                      } else {
                        vErrors.push(err283);
                      }
                      errors++;
                    }
                  }
                  if (data.id !== void 0) {
                    if (typeof data.id !== "string") {
                      const err284 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/5/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err284];
                      } else {
                        vErrors.push(err284);
                      }
                      errors++;
                    }
                  }
                  if (data.name !== void 0) {
                    if (typeof data.name !== "string") {
                      const err285 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/5/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err285];
                      } else {
                        vErrors.push(err285);
                      }
                      errors++;
                    }
                  }
                  if (data.type !== void 0) {
                    let data96 = data.type;
                    if (typeof data96 !== "string") {
                      const err286 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/5/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err286];
                      } else {
                        vErrors.push(err286);
                      }
                      errors++;
                    }
                    if ("permission" !== data96) {
                      const err287 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/5/properties/type/const", keyword: "const", params: { allowedValue: "permission" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err287];
                      } else {
                        vErrors.push(err287);
                      }
                      errors++;
                    }
                  }
                  if (data.source !== void 0) {
                    let data97 = data.source;
                    const _errs287 = errors;
                    let valid49 = false;
                    const _errs288 = errors;
                    if (data97 && typeof data97 == "object" && !Array.isArray(data97)) {
                      if (data97.role === void 0) {
                        const err288 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                        if (vErrors === null) {
                          vErrors = [err288];
                        } else {
                          vErrors.push(err288);
                        }
                        errors++;
                      }
                      if (data97.workerId === void 0) {
                        const err289 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
                        if (vErrors === null) {
                          vErrors = [err289];
                        } else {
                          vErrors.push(err289);
                        }
                        errors++;
                      }
                      if (data97.generation === void 0) {
                        const err290 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                        if (vErrors === null) {
                          vErrors = [err290];
                        } else {
                          vErrors.push(err290);
                        }
                        errors++;
                      }
                      for (const key29 in data97) {
                        if (!(key29 === "role" || key29 === "workerId" || key29 === "generation")) {
                          const err291 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key29 }, message: "must NOT have additional properties" };
                          if (vErrors === null) {
                            vErrors = [err291];
                          } else {
                            vErrors.push(err291);
                          }
                          errors++;
                        }
                      }
                      if (data97.role !== void 0) {
                        let data98 = data97.role;
                        if (typeof data98 !== "string") {
                          const err292 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err292];
                          } else {
                            vErrors.push(err292);
                          }
                          errors++;
                        }
                        if ("worker" !== data98) {
                          const err293 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/const", keyword: "const", params: { allowedValue: "worker" }, message: "must be equal to constant" };
                          if (vErrors === null) {
                            vErrors = [err293];
                          } else {
                            vErrors.push(err293);
                          }
                          errors++;
                        }
                      }
                      if (data97.workerId !== void 0) {
                        if (typeof data97.workerId !== "string") {
                          const err294 = { instancePath: instancePath + "/source/workerId", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err294];
                          } else {
                            vErrors.push(err294);
                          }
                          errors++;
                        }
                      }
                      if (data97.generation !== void 0) {
                        if (typeof data97.generation !== "string") {
                          const err295 = { instancePath: instancePath + "/source/generation", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err295];
                          } else {
                            vErrors.push(err295);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err296 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                      if (vErrors === null) {
                        vErrors = [err296];
                      } else {
                        vErrors.push(err296);
                      }
                      errors++;
                    }
                    var _valid8 = _errs288 === errors;
                    valid49 = valid49 || _valid8;
                    if (!valid49) {
                      const _errs297 = errors;
                      if (data97 && typeof data97 == "object" && !Array.isArray(data97)) {
                        if (data97.role === void 0) {
                          const err297 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                          if (vErrors === null) {
                            vErrors = [err297];
                          } else {
                            vErrors.push(err297);
                          }
                          errors++;
                        }
                        if (data97.externalId === void 0) {
                          const err298 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "externalId" }, message: "must have required property 'externalId'" };
                          if (vErrors === null) {
                            vErrors = [err298];
                          } else {
                            vErrors.push(err298);
                          }
                          errors++;
                        }
                        for (const key30 in data97) {
                          if (!(key30 === "role" || key30 === "externalId")) {
                            const err299 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key30 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err299];
                            } else {
                              vErrors.push(err299);
                            }
                            errors++;
                          }
                        }
                        if (data97.role !== void 0) {
                          let data101 = data97.role;
                          if (typeof data101 !== "string") {
                            const err300 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err300];
                            } else {
                              vErrors.push(err300);
                            }
                            errors++;
                          }
                          if ("external" !== data101) {
                            const err301 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/const", keyword: "const", params: { allowedValue: "external" }, message: "must be equal to constant" };
                            if (vErrors === null) {
                              vErrors = [err301];
                            } else {
                              vErrors.push(err301);
                            }
                            errors++;
                          }
                        }
                        if (data97.externalId !== void 0) {
                          if (typeof data97.externalId !== "string") {
                            const err302 = { instancePath: instancePath + "/source/externalId", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/externalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err302];
                            } else {
                              vErrors.push(err302);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err303 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err303];
                        } else {
                          vErrors.push(err303);
                        }
                        errors++;
                      }
                      var _valid8 = _errs297 === errors;
                      valid49 = valid49 || _valid8;
                      if (!valid49) {
                        const _errs304 = errors;
                        if (data97 && typeof data97 == "object" && !Array.isArray(data97)) {
                          if (data97.role === void 0) {
                            const err304 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                            if (vErrors === null) {
                              vErrors = [err304];
                            } else {
                              vErrors.push(err304);
                            }
                            errors++;
                          }
                          for (const key31 in data97) {
                            if (!(key31 === "role")) {
                              const err305 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key31 }, message: "must NOT have additional properties" };
                              if (vErrors === null) {
                                vErrors = [err305];
                              } else {
                                vErrors.push(err305);
                              }
                              errors++;
                            }
                          }
                          if (data97.role !== void 0) {
                            let data103 = data97.role;
                            if (typeof data103 !== "string") {
                              const err306 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err306];
                              } else {
                                vErrors.push(err306);
                              }
                              errors++;
                            }
                            if ("supervisor" !== data103) {
                              const err307 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/const", keyword: "const", params: { allowedValue: "supervisor" }, message: "must be equal to constant" };
                              if (vErrors === null) {
                                vErrors = [err307];
                              } else {
                                vErrors.push(err307);
                              }
                              errors++;
                            }
                          }
                        } else {
                          const err308 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                          if (vErrors === null) {
                            vErrors = [err308];
                          } else {
                            vErrors.push(err308);
                          }
                          errors++;
                        }
                        var _valid8 = _errs304 === errors;
                        valid49 = valid49 || _valid8;
                      }
                    }
                    if (!valid49) {
                      const err309 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                      if (vErrors === null) {
                        vErrors = [err309];
                      } else {
                        vErrors.push(err309);
                      }
                      errors++;
                    } else {
                      errors = _errs287;
                      if (vErrors !== null) {
                        if (_errs287) {
                          vErrors.length = _errs287;
                        } else {
                          vErrors = null;
                        }
                      }
                    }
                  }
                  if (data.target !== void 0) {
                    let data104 = data.target;
                    if (typeof data104 !== "string") {
                      const err310 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err310];
                      } else {
                        vErrors.push(err310);
                      }
                      errors++;
                    }
                    if (!(data104 === "supervisor" || data104 === "worker")) {
                      const err311 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
                      if (vErrors === null) {
                        vErrors = [err311];
                      } else {
                        vErrors.push(err311);
                      }
                      errors++;
                    }
                  }
                  if (data.payload !== void 0) {
                    let data105 = data.payload;
                    if (data105 && typeof data105 == "object" && !Array.isArray(data105)) {
                      if (data105.action === void 0) {
                        const err312 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/5/properties/payload/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                        if (vErrors === null) {
                          vErrors = [err312];
                        } else {
                          vErrors.push(err312);
                        }
                        errors++;
                      }
                      if (data105.runId === void 0) {
                        const err313 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/5/properties/payload/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                        if (vErrors === null) {
                          vErrors = [err313];
                        } else {
                          vErrors.push(err313);
                        }
                        errors++;
                      }
                      if (data105.actionId === void 0) {
                        const err314 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/5/properties/payload/required", keyword: "required", params: { missingProperty: "actionId" }, message: "must have required property 'actionId'" };
                        if (vErrors === null) {
                          vErrors = [err314];
                        } else {
                          vErrors.push(err314);
                        }
                        errors++;
                      }
                      if (data105.interactionId === void 0) {
                        const err315 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/5/properties/payload/required", keyword: "required", params: { missingProperty: "interactionId" }, message: "must have required property 'interactionId'" };
                        if (vErrors === null) {
                          vErrors = [err315];
                        } else {
                          vErrors.push(err315);
                        }
                        errors++;
                      }
                      if (data105.commitRevision === void 0) {
                        const err316 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/5/properties/payload/required", keyword: "required", params: { missingProperty: "commitRevision" }, message: "must have required property 'commitRevision'" };
                        if (vErrors === null) {
                          vErrors = [err316];
                        } else {
                          vErrors.push(err316);
                        }
                        errors++;
                      }
                      for (const key32 in data105) {
                        if (!(key32 === "action" || key32 === "runId" || key32 === "actionId" || key32 === "interactionId" || key32 === "commitRevision")) {
                          const err317 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/5/properties/payload/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key32 }, message: "must NOT have additional properties" };
                          if (vErrors === null) {
                            vErrors = [err317];
                          } else {
                            vErrors.push(err317);
                          }
                          errors++;
                        }
                      }
                      if (data105.action !== void 0) {
                        let data106 = data105.action;
                        if (typeof data106 !== "string") {
                          const err318 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/5/properties/payload/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err318];
                          } else {
                            vErrors.push(err318);
                          }
                          errors++;
                        }
                        if ("requested" !== data106) {
                          const err319 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/5/properties/payload/properties/action/const", keyword: "const", params: { allowedValue: "requested" }, message: "must be equal to constant" };
                          if (vErrors === null) {
                            vErrors = [err319];
                          } else {
                            vErrors.push(err319);
                          }
                          errors++;
                        }
                      }
                      if (data105.runId !== void 0) {
                        if (typeof data105.runId !== "string") {
                          const err320 = { instancePath: instancePath + "/payload/runId", schemaPath: "#/anyOf/5/properties/payload/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err320];
                          } else {
                            vErrors.push(err320);
                          }
                          errors++;
                        }
                      }
                      if (data105.actionId !== void 0) {
                        if (typeof data105.actionId !== "string") {
                          const err321 = { instancePath: instancePath + "/payload/actionId", schemaPath: "#/anyOf/5/properties/payload/properties/actionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err321];
                          } else {
                            vErrors.push(err321);
                          }
                          errors++;
                        }
                      }
                      if (data105.interactionId !== void 0) {
                        if (typeof data105.interactionId !== "string") {
                          const err322 = { instancePath: instancePath + "/payload/interactionId", schemaPath: "#/anyOf/5/properties/payload/properties/interactionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err322];
                          } else {
                            vErrors.push(err322);
                          }
                          errors++;
                        }
                      }
                      if (data105.commitRevision !== void 0) {
                        let data110 = data105.commitRevision;
                        if (!(typeof data110 == "number" && isFinite(data110))) {
                          const err323 = { instancePath: instancePath + "/payload/commitRevision", schemaPath: "#/anyOf/5/properties/payload/properties/commitRevision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                          if (vErrors === null) {
                            vErrors = [err323];
                          } else {
                            vErrors.push(err323);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err324 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/5/properties/payload/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                      if (vErrors === null) {
                        vErrors = [err324];
                      } else {
                        vErrors.push(err324);
                      }
                      errors++;
                    }
                  }
                  if (data.sentAt !== void 0) {
                    if (typeof data.sentAt !== "string") {
                      const err325 = { instancePath: instancePath + "/sentAt", schemaPath: "#/anyOf/5/properties/sentAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err325];
                      } else {
                        vErrors.push(err325);
                      }
                      errors++;
                    }
                  }
                  if (data.goalId !== void 0) {
                    if (typeof data.goalId !== "string") {
                      const err326 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/5/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err326];
                      } else {
                        vErrors.push(err326);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err327 = { instancePath, schemaPath: "#/anyOf/5/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err327];
                  } else {
                    vErrors.push(err327);
                  }
                  errors++;
                }
                var _valid0 = _errs276 === errors;
                valid0 = valid0 || _valid0;
                if (!valid0) {
                  const _errs329 = errors;
                  if (data && typeof data == "object" && !Array.isArray(data)) {
                    if (data.id === void 0) {
                      const err328 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                      if (vErrors === null) {
                        vErrors = [err328];
                      } else {
                        vErrors.push(err328);
                      }
                      errors++;
                    }
                    if (data.name === void 0) {
                      const err329 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                      if (vErrors === null) {
                        vErrors = [err329];
                      } else {
                        vErrors.push(err329);
                      }
                      errors++;
                    }
                    if (data.type === void 0) {
                      const err330 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                      if (vErrors === null) {
                        vErrors = [err330];
                      } else {
                        vErrors.push(err330);
                      }
                      errors++;
                    }
                    if (data.source === void 0) {
                      const err331 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
                      if (vErrors === null) {
                        vErrors = [err331];
                      } else {
                        vErrors.push(err331);
                      }
                      errors++;
                    }
                    if (data.target === void 0) {
                      const err332 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
                      if (vErrors === null) {
                        vErrors = [err332];
                      } else {
                        vErrors.push(err332);
                      }
                      errors++;
                    }
                    if (data.payload === void 0) {
                      const err333 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "payload" }, message: "must have required property 'payload'" };
                      if (vErrors === null) {
                        vErrors = [err333];
                      } else {
                        vErrors.push(err333);
                      }
                      errors++;
                    }
                    if (data.sentAt === void 0) {
                      const err334 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "sentAt" }, message: "must have required property 'sentAt'" };
                      if (vErrors === null) {
                        vErrors = [err334];
                      } else {
                        vErrors.push(err334);
                      }
                      errors++;
                    }
                    if (data.goalId === void 0) {
                      const err335 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                      if (vErrors === null) {
                        vErrors = [err335];
                      } else {
                        vErrors.push(err335);
                      }
                      errors++;
                    }
                    if (data.replyTo === void 0) {
                      const err336 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "replyTo" }, message: "must have required property 'replyTo'" };
                      if (vErrors === null) {
                        vErrors = [err336];
                      } else {
                        vErrors.push(err336);
                      }
                      errors++;
                    }
                    for (const key33 in data) {
                      if (!func2.call(schema12.anyOf[6].properties, key33)) {
                        const err337 = { instancePath, schemaPath: "#/anyOf/6/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key33 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err337];
                        } else {
                          vErrors.push(err337);
                        }
                        errors++;
                      }
                    }
                    if (data.id !== void 0) {
                      if (typeof data.id !== "string") {
                        const err338 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/6/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err338];
                        } else {
                          vErrors.push(err338);
                        }
                        errors++;
                      }
                    }
                    if (data.name !== void 0) {
                      if (typeof data.name !== "string") {
                        const err339 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/6/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err339];
                        } else {
                          vErrors.push(err339);
                        }
                        errors++;
                      }
                    }
                    if (data.type !== void 0) {
                      let data115 = data.type;
                      if (typeof data115 !== "string") {
                        const err340 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/6/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err340];
                        } else {
                          vErrors.push(err340);
                        }
                        errors++;
                      }
                      if ("permission" !== data115) {
                        const err341 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/6/properties/type/const", keyword: "const", params: { allowedValue: "permission" }, message: "must be equal to constant" };
                        if (vErrors === null) {
                          vErrors = [err341];
                        } else {
                          vErrors.push(err341);
                        }
                        errors++;
                      }
                    }
                    if (data.source !== void 0) {
                      let data116 = data.source;
                      const _errs340 = errors;
                      let valid57 = false;
                      const _errs341 = errors;
                      if (data116 && typeof data116 == "object" && !Array.isArray(data116)) {
                        if (data116.role === void 0) {
                          const err342 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                          if (vErrors === null) {
                            vErrors = [err342];
                          } else {
                            vErrors.push(err342);
                          }
                          errors++;
                        }
                        if (data116.workerId === void 0) {
                          const err343 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
                          if (vErrors === null) {
                            vErrors = [err343];
                          } else {
                            vErrors.push(err343);
                          }
                          errors++;
                        }
                        if (data116.generation === void 0) {
                          const err344 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                          if (vErrors === null) {
                            vErrors = [err344];
                          } else {
                            vErrors.push(err344);
                          }
                          errors++;
                        }
                        for (const key34 in data116) {
                          if (!(key34 === "role" || key34 === "workerId" || key34 === "generation")) {
                            const err345 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key34 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err345];
                            } else {
                              vErrors.push(err345);
                            }
                            errors++;
                          }
                        }
                        if (data116.role !== void 0) {
                          let data117 = data116.role;
                          if (typeof data117 !== "string") {
                            const err346 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err346];
                            } else {
                              vErrors.push(err346);
                            }
                            errors++;
                          }
                          if ("worker" !== data117) {
                            const err347 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/const", keyword: "const", params: { allowedValue: "worker" }, message: "must be equal to constant" };
                            if (vErrors === null) {
                              vErrors = [err347];
                            } else {
                              vErrors.push(err347);
                            }
                            errors++;
                          }
                        }
                        if (data116.workerId !== void 0) {
                          if (typeof data116.workerId !== "string") {
                            const err348 = { instancePath: instancePath + "/source/workerId", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err348];
                            } else {
                              vErrors.push(err348);
                            }
                            errors++;
                          }
                        }
                        if (data116.generation !== void 0) {
                          if (typeof data116.generation !== "string") {
                            const err349 = { instancePath: instancePath + "/source/generation", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err349];
                            } else {
                              vErrors.push(err349);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err350 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err350];
                        } else {
                          vErrors.push(err350);
                        }
                        errors++;
                      }
                      var _valid9 = _errs341 === errors;
                      valid57 = valid57 || _valid9;
                      if (!valid57) {
                        const _errs350 = errors;
                        if (data116 && typeof data116 == "object" && !Array.isArray(data116)) {
                          if (data116.role === void 0) {
                            const err351 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                            if (vErrors === null) {
                              vErrors = [err351];
                            } else {
                              vErrors.push(err351);
                            }
                            errors++;
                          }
                          if (data116.externalId === void 0) {
                            const err352 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "externalId" }, message: "must have required property 'externalId'" };
                            if (vErrors === null) {
                              vErrors = [err352];
                            } else {
                              vErrors.push(err352);
                            }
                            errors++;
                          }
                          for (const key35 in data116) {
                            if (!(key35 === "role" || key35 === "externalId")) {
                              const err353 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key35 }, message: "must NOT have additional properties" };
                              if (vErrors === null) {
                                vErrors = [err353];
                              } else {
                                vErrors.push(err353);
                              }
                              errors++;
                            }
                          }
                          if (data116.role !== void 0) {
                            let data120 = data116.role;
                            if (typeof data120 !== "string") {
                              const err354 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err354];
                              } else {
                                vErrors.push(err354);
                              }
                              errors++;
                            }
                            if ("external" !== data120) {
                              const err355 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/const", keyword: "const", params: { allowedValue: "external" }, message: "must be equal to constant" };
                              if (vErrors === null) {
                                vErrors = [err355];
                              } else {
                                vErrors.push(err355);
                              }
                              errors++;
                            }
                          }
                          if (data116.externalId !== void 0) {
                            if (typeof data116.externalId !== "string") {
                              const err356 = { instancePath: instancePath + "/source/externalId", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/externalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err356];
                              } else {
                                vErrors.push(err356);
                              }
                              errors++;
                            }
                          }
                        } else {
                          const err357 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                          if (vErrors === null) {
                            vErrors = [err357];
                          } else {
                            vErrors.push(err357);
                          }
                          errors++;
                        }
                        var _valid9 = _errs350 === errors;
                        valid57 = valid57 || _valid9;
                        if (!valid57) {
                          const _errs357 = errors;
                          if (data116 && typeof data116 == "object" && !Array.isArray(data116)) {
                            if (data116.role === void 0) {
                              const err358 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                              if (vErrors === null) {
                                vErrors = [err358];
                              } else {
                                vErrors.push(err358);
                              }
                              errors++;
                            }
                            for (const key36 in data116) {
                              if (!(key36 === "role")) {
                                const err359 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key36 }, message: "must NOT have additional properties" };
                                if (vErrors === null) {
                                  vErrors = [err359];
                                } else {
                                  vErrors.push(err359);
                                }
                                errors++;
                              }
                            }
                            if (data116.role !== void 0) {
                              let data122 = data116.role;
                              if (typeof data122 !== "string") {
                                const err360 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err360];
                                } else {
                                  vErrors.push(err360);
                                }
                                errors++;
                              }
                              if ("supervisor" !== data122) {
                                const err361 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/const", keyword: "const", params: { allowedValue: "supervisor" }, message: "must be equal to constant" };
                                if (vErrors === null) {
                                  vErrors = [err361];
                                } else {
                                  vErrors.push(err361);
                                }
                                errors++;
                              }
                            }
                          } else {
                            const err362 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                            if (vErrors === null) {
                              vErrors = [err362];
                            } else {
                              vErrors.push(err362);
                            }
                            errors++;
                          }
                          var _valid9 = _errs357 === errors;
                          valid57 = valid57 || _valid9;
                        }
                      }
                      if (!valid57) {
                        const err363 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                        if (vErrors === null) {
                          vErrors = [err363];
                        } else {
                          vErrors.push(err363);
                        }
                        errors++;
                      } else {
                        errors = _errs340;
                        if (vErrors !== null) {
                          if (_errs340) {
                            vErrors.length = _errs340;
                          } else {
                            vErrors = null;
                          }
                        }
                      }
                    }
                    if (data.target !== void 0) {
                      let data123 = data.target;
                      if (typeof data123 !== "string") {
                        const err364 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err364];
                        } else {
                          vErrors.push(err364);
                        }
                        errors++;
                      }
                      if (!(data123 === "supervisor" || data123 === "worker")) {
                        const err365 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
                        if (vErrors === null) {
                          vErrors = [err365];
                        } else {
                          vErrors.push(err365);
                        }
                        errors++;
                      }
                    }
                    if (data.payload !== void 0) {
                      let data124 = data.payload;
                      if (data124 && typeof data124 == "object" && !Array.isArray(data124)) {
                        if (data124.action === void 0) {
                          const err366 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/6/properties/payload/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                          if (vErrors === null) {
                            vErrors = [err366];
                          } else {
                            vErrors.push(err366);
                          }
                          errors++;
                        }
                        if (data124.decision === void 0) {
                          const err367 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/6/properties/payload/required", keyword: "required", params: { missingProperty: "decision" }, message: "must have required property 'decision'" };
                          if (vErrors === null) {
                            vErrors = [err367];
                          } else {
                            vErrors.push(err367);
                          }
                          errors++;
                        }
                        if (data124.scope === void 0) {
                          const err368 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/6/properties/payload/required", keyword: "required", params: { missingProperty: "scope" }, message: "must have required property 'scope'" };
                          if (vErrors === null) {
                            vErrors = [err368];
                          } else {
                            vErrors.push(err368);
                          }
                          errors++;
                        }
                        for (const key37 in data124) {
                          if (!(key37 === "action" || key37 === "decision" || key37 === "scope" || key37 === "reason")) {
                            const err369 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/6/properties/payload/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key37 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err369];
                            } else {
                              vErrors.push(err369);
                            }
                            errors++;
                          }
                        }
                        if (data124.action !== void 0) {
                          let data125 = data124.action;
                          if (typeof data125 !== "string") {
                            const err370 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/6/properties/payload/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err370];
                            } else {
                              vErrors.push(err370);
                            }
                            errors++;
                          }
                          if ("decided" !== data125) {
                            const err371 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/6/properties/payload/properties/action/const", keyword: "const", params: { allowedValue: "decided" }, message: "must be equal to constant" };
                            if (vErrors === null) {
                              vErrors = [err371];
                            } else {
                              vErrors.push(err371);
                            }
                            errors++;
                          }
                        }
                        if (data124.decision !== void 0) {
                          let data126 = data124.decision;
                          if (typeof data126 !== "string") {
                            const err372 = { instancePath: instancePath + "/payload/decision", schemaPath: "#/anyOf/6/properties/payload/properties/decision/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err372];
                            } else {
                              vErrors.push(err372);
                            }
                            errors++;
                          }
                          if ("approve" !== data126) {
                            const err373 = { instancePath: instancePath + "/payload/decision", schemaPath: "#/anyOf/6/properties/payload/properties/decision/const", keyword: "const", params: { allowedValue: "approve" }, message: "must be equal to constant" };
                            if (vErrors === null) {
                              vErrors = [err373];
                            } else {
                              vErrors.push(err373);
                            }
                            errors++;
                          }
                        }
                        if (data124.scope !== void 0) {
                          let data127 = data124.scope;
                          if (typeof data127 !== "string") {
                            const err374 = { instancePath: instancePath + "/payload/scope", schemaPath: "#/anyOf/6/properties/payload/properties/scope/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err374];
                            } else {
                              vErrors.push(err374);
                            }
                            errors++;
                          }
                          if ("action" !== data127) {
                            const err375 = { instancePath: instancePath + "/payload/scope", schemaPath: "#/anyOf/6/properties/payload/properties/scope/const", keyword: "const", params: { allowedValue: "action" }, message: "must be equal to constant" };
                            if (vErrors === null) {
                              vErrors = [err375];
                            } else {
                              vErrors.push(err375);
                            }
                            errors++;
                          }
                        }
                        if (data124.reason !== void 0) {
                          if (typeof data124.reason !== "string") {
                            const err376 = { instancePath: instancePath + "/payload/reason", schemaPath: "#/anyOf/6/properties/payload/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err376];
                            } else {
                              vErrors.push(err376);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err377 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/6/properties/payload/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err377];
                        } else {
                          vErrors.push(err377);
                        }
                        errors++;
                      }
                    }
                    if (data.sentAt !== void 0) {
                      if (typeof data.sentAt !== "string") {
                        const err378 = { instancePath: instancePath + "/sentAt", schemaPath: "#/anyOf/6/properties/sentAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err378];
                        } else {
                          vErrors.push(err378);
                        }
                        errors++;
                      }
                    }
                    if (data.goalId !== void 0) {
                      if (typeof data.goalId !== "string") {
                        const err379 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/6/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err379];
                        } else {
                          vErrors.push(err379);
                        }
                        errors++;
                      }
                    }
                    if (data.replyTo !== void 0) {
                      if (typeof data.replyTo !== "string") {
                        const err380 = { instancePath: instancePath + "/replyTo", schemaPath: "#/anyOf/6/properties/replyTo/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err380];
                        } else {
                          vErrors.push(err380);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err381 = { instancePath, schemaPath: "#/anyOf/6/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err381];
                    } else {
                      vErrors.push(err381);
                    }
                    errors++;
                  }
                  var _valid0 = _errs329 === errors;
                  valid0 = valid0 || _valid0;
                  if (!valid0) {
                    const _errs382 = errors;
                    if (data && typeof data == "object" && !Array.isArray(data)) {
                      if (data.id === void 0) {
                        const err382 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                        if (vErrors === null) {
                          vErrors = [err382];
                        } else {
                          vErrors.push(err382);
                        }
                        errors++;
                      }
                      if (data.name === void 0) {
                        const err383 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                        if (vErrors === null) {
                          vErrors = [err383];
                        } else {
                          vErrors.push(err383);
                        }
                        errors++;
                      }
                      if (data.type === void 0) {
                        const err384 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                        if (vErrors === null) {
                          vErrors = [err384];
                        } else {
                          vErrors.push(err384);
                        }
                        errors++;
                      }
                      if (data.source === void 0) {
                        const err385 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
                        if (vErrors === null) {
                          vErrors = [err385];
                        } else {
                          vErrors.push(err385);
                        }
                        errors++;
                      }
                      if (data.target === void 0) {
                        const err386 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
                        if (vErrors === null) {
                          vErrors = [err386];
                        } else {
                          vErrors.push(err386);
                        }
                        errors++;
                      }
                      if (data.payload === void 0) {
                        const err387 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "payload" }, message: "must have required property 'payload'" };
                        if (vErrors === null) {
                          vErrors = [err387];
                        } else {
                          vErrors.push(err387);
                        }
                        errors++;
                      }
                      if (data.sentAt === void 0) {
                        const err388 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "sentAt" }, message: "must have required property 'sentAt'" };
                        if (vErrors === null) {
                          vErrors = [err388];
                        } else {
                          vErrors.push(err388);
                        }
                        errors++;
                      }
                      if (data.goalId === void 0) {
                        const err389 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                        if (vErrors === null) {
                          vErrors = [err389];
                        } else {
                          vErrors.push(err389);
                        }
                        errors++;
                      }
                      if (data.replyTo === void 0) {
                        const err390 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "replyTo" }, message: "must have required property 'replyTo'" };
                        if (vErrors === null) {
                          vErrors = [err390];
                        } else {
                          vErrors.push(err390);
                        }
                        errors++;
                      }
                      for (const key38 in data) {
                        if (!func2.call(schema12.anyOf[7].properties, key38)) {
                          const err391 = { instancePath, schemaPath: "#/anyOf/7/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key38 }, message: "must NOT have additional properties" };
                          if (vErrors === null) {
                            vErrors = [err391];
                          } else {
                            vErrors.push(err391);
                          }
                          errors++;
                        }
                      }
                      if (data.id !== void 0) {
                        if (typeof data.id !== "string") {
                          const err392 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/7/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err392];
                          } else {
                            vErrors.push(err392);
                          }
                          errors++;
                        }
                      }
                      if (data.name !== void 0) {
                        if (typeof data.name !== "string") {
                          const err393 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/7/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err393];
                          } else {
                            vErrors.push(err393);
                          }
                          errors++;
                        }
                      }
                      if (data.type !== void 0) {
                        let data134 = data.type;
                        if (typeof data134 !== "string") {
                          const err394 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/7/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err394];
                          } else {
                            vErrors.push(err394);
                          }
                          errors++;
                        }
                        if ("permission" !== data134) {
                          const err395 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/7/properties/type/const", keyword: "const", params: { allowedValue: "permission" }, message: "must be equal to constant" };
                          if (vErrors === null) {
                            vErrors = [err395];
                          } else {
                            vErrors.push(err395);
                          }
                          errors++;
                        }
                      }
                      if (data.source !== void 0) {
                        let data135 = data.source;
                        const _errs393 = errors;
                        let valid65 = false;
                        const _errs394 = errors;
                        if (data135 && typeof data135 == "object" && !Array.isArray(data135)) {
                          if (data135.role === void 0) {
                            const err396 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                            if (vErrors === null) {
                              vErrors = [err396];
                            } else {
                              vErrors.push(err396);
                            }
                            errors++;
                          }
                          if (data135.workerId === void 0) {
                            const err397 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
                            if (vErrors === null) {
                              vErrors = [err397];
                            } else {
                              vErrors.push(err397);
                            }
                            errors++;
                          }
                          if (data135.generation === void 0) {
                            const err398 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                            if (vErrors === null) {
                              vErrors = [err398];
                            } else {
                              vErrors.push(err398);
                            }
                            errors++;
                          }
                          for (const key39 in data135) {
                            if (!(key39 === "role" || key39 === "workerId" || key39 === "generation")) {
                              const err399 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key39 }, message: "must NOT have additional properties" };
                              if (vErrors === null) {
                                vErrors = [err399];
                              } else {
                                vErrors.push(err399);
                              }
                              errors++;
                            }
                          }
                          if (data135.role !== void 0) {
                            let data136 = data135.role;
                            if (typeof data136 !== "string") {
                              const err400 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err400];
                              } else {
                                vErrors.push(err400);
                              }
                              errors++;
                            }
                            if ("worker" !== data136) {
                              const err401 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/const", keyword: "const", params: { allowedValue: "worker" }, message: "must be equal to constant" };
                              if (vErrors === null) {
                                vErrors = [err401];
                              } else {
                                vErrors.push(err401);
                              }
                              errors++;
                            }
                          }
                          if (data135.workerId !== void 0) {
                            if (typeof data135.workerId !== "string") {
                              const err402 = { instancePath: instancePath + "/source/workerId", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err402];
                              } else {
                                vErrors.push(err402);
                              }
                              errors++;
                            }
                          }
                          if (data135.generation !== void 0) {
                            if (typeof data135.generation !== "string") {
                              const err403 = { instancePath: instancePath + "/source/generation", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err403];
                              } else {
                                vErrors.push(err403);
                              }
                              errors++;
                            }
                          }
                        } else {
                          const err404 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                          if (vErrors === null) {
                            vErrors = [err404];
                          } else {
                            vErrors.push(err404);
                          }
                          errors++;
                        }
                        var _valid10 = _errs394 === errors;
                        valid65 = valid65 || _valid10;
                        if (!valid65) {
                          const _errs403 = errors;
                          if (data135 && typeof data135 == "object" && !Array.isArray(data135)) {
                            if (data135.role === void 0) {
                              const err405 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                              if (vErrors === null) {
                                vErrors = [err405];
                              } else {
                                vErrors.push(err405);
                              }
                              errors++;
                            }
                            if (data135.externalId === void 0) {
                              const err406 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "externalId" }, message: "must have required property 'externalId'" };
                              if (vErrors === null) {
                                vErrors = [err406];
                              } else {
                                vErrors.push(err406);
                              }
                              errors++;
                            }
                            for (const key40 in data135) {
                              if (!(key40 === "role" || key40 === "externalId")) {
                                const err407 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key40 }, message: "must NOT have additional properties" };
                                if (vErrors === null) {
                                  vErrors = [err407];
                                } else {
                                  vErrors.push(err407);
                                }
                                errors++;
                              }
                            }
                            if (data135.role !== void 0) {
                              let data139 = data135.role;
                              if (typeof data139 !== "string") {
                                const err408 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err408];
                                } else {
                                  vErrors.push(err408);
                                }
                                errors++;
                              }
                              if ("external" !== data139) {
                                const err409 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/const", keyword: "const", params: { allowedValue: "external" }, message: "must be equal to constant" };
                                if (vErrors === null) {
                                  vErrors = [err409];
                                } else {
                                  vErrors.push(err409);
                                }
                                errors++;
                              }
                            }
                            if (data135.externalId !== void 0) {
                              if (typeof data135.externalId !== "string") {
                                const err410 = { instancePath: instancePath + "/source/externalId", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/externalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err410];
                                } else {
                                  vErrors.push(err410);
                                }
                                errors++;
                              }
                            }
                          } else {
                            const err411 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                            if (vErrors === null) {
                              vErrors = [err411];
                            } else {
                              vErrors.push(err411);
                            }
                            errors++;
                          }
                          var _valid10 = _errs403 === errors;
                          valid65 = valid65 || _valid10;
                          if (!valid65) {
                            const _errs410 = errors;
                            if (data135 && typeof data135 == "object" && !Array.isArray(data135)) {
                              if (data135.role === void 0) {
                                const err412 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                if (vErrors === null) {
                                  vErrors = [err412];
                                } else {
                                  vErrors.push(err412);
                                }
                                errors++;
                              }
                              for (const key41 in data135) {
                                if (!(key41 === "role")) {
                                  const err413 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key41 }, message: "must NOT have additional properties" };
                                  if (vErrors === null) {
                                    vErrors = [err413];
                                  } else {
                                    vErrors.push(err413);
                                  }
                                  errors++;
                                }
                              }
                              if (data135.role !== void 0) {
                                let data141 = data135.role;
                                if (typeof data141 !== "string") {
                                  const err414 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err414];
                                  } else {
                                    vErrors.push(err414);
                                  }
                                  errors++;
                                }
                                if ("supervisor" !== data141) {
                                  const err415 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/const", keyword: "const", params: { allowedValue: "supervisor" }, message: "must be equal to constant" };
                                  if (vErrors === null) {
                                    vErrors = [err415];
                                  } else {
                                    vErrors.push(err415);
                                  }
                                  errors++;
                                }
                              }
                            } else {
                              const err416 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                              if (vErrors === null) {
                                vErrors = [err416];
                              } else {
                                vErrors.push(err416);
                              }
                              errors++;
                            }
                            var _valid10 = _errs410 === errors;
                            valid65 = valid65 || _valid10;
                          }
                        }
                        if (!valid65) {
                          const err417 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                          if (vErrors === null) {
                            vErrors = [err417];
                          } else {
                            vErrors.push(err417);
                          }
                          errors++;
                        } else {
                          errors = _errs393;
                          if (vErrors !== null) {
                            if (_errs393) {
                              vErrors.length = _errs393;
                            } else {
                              vErrors = null;
                            }
                          }
                        }
                      }
                      if (data.target !== void 0) {
                        let data142 = data.target;
                        if (typeof data142 !== "string") {
                          const err418 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err418];
                          } else {
                            vErrors.push(err418);
                          }
                          errors++;
                        }
                        if (!(data142 === "supervisor" || data142 === "worker")) {
                          const err419 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
                          if (vErrors === null) {
                            vErrors = [err419];
                          } else {
                            vErrors.push(err419);
                          }
                          errors++;
                        }
                      }
                      if (data.payload !== void 0) {
                        let data143 = data.payload;
                        if (data143 && typeof data143 == "object" && !Array.isArray(data143)) {
                          if (data143.action === void 0) {
                            const err420 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/7/properties/payload/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                            if (vErrors === null) {
                              vErrors = [err420];
                            } else {
                              vErrors.push(err420);
                            }
                            errors++;
                          }
                          if (data143.decision === void 0) {
                            const err421 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/7/properties/payload/required", keyword: "required", params: { missingProperty: "decision" }, message: "must have required property 'decision'" };
                            if (vErrors === null) {
                              vErrors = [err421];
                            } else {
                              vErrors.push(err421);
                            }
                            errors++;
                          }
                          if (data143.scope === void 0) {
                            const err422 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/7/properties/payload/required", keyword: "required", params: { missingProperty: "scope" }, message: "must have required property 'scope'" };
                            if (vErrors === null) {
                              vErrors = [err422];
                            } else {
                              vErrors.push(err422);
                            }
                            errors++;
                          }
                          if (data143.reason === void 0) {
                            const err423 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/7/properties/payload/required", keyword: "required", params: { missingProperty: "reason" }, message: "must have required property 'reason'" };
                            if (vErrors === null) {
                              vErrors = [err423];
                            } else {
                              vErrors.push(err423);
                            }
                            errors++;
                          }
                          for (const key42 in data143) {
                            if (!(key42 === "action" || key42 === "decision" || key42 === "scope" || key42 === "reason")) {
                              const err424 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/7/properties/payload/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key42 }, message: "must NOT have additional properties" };
                              if (vErrors === null) {
                                vErrors = [err424];
                              } else {
                                vErrors.push(err424);
                              }
                              errors++;
                            }
                          }
                          if (data143.action !== void 0) {
                            let data144 = data143.action;
                            if (typeof data144 !== "string") {
                              const err425 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/7/properties/payload/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err425];
                              } else {
                                vErrors.push(err425);
                              }
                              errors++;
                            }
                            if ("decided" !== data144) {
                              const err426 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/7/properties/payload/properties/action/const", keyword: "const", params: { allowedValue: "decided" }, message: "must be equal to constant" };
                              if (vErrors === null) {
                                vErrors = [err426];
                              } else {
                                vErrors.push(err426);
                              }
                              errors++;
                            }
                          }
                          if (data143.decision !== void 0) {
                            let data145 = data143.decision;
                            if (typeof data145 !== "string") {
                              const err427 = { instancePath: instancePath + "/payload/decision", schemaPath: "#/anyOf/7/properties/payload/properties/decision/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err427];
                              } else {
                                vErrors.push(err427);
                              }
                              errors++;
                            }
                            if ("reject" !== data145) {
                              const err428 = { instancePath: instancePath + "/payload/decision", schemaPath: "#/anyOf/7/properties/payload/properties/decision/const", keyword: "const", params: { allowedValue: "reject" }, message: "must be equal to constant" };
                              if (vErrors === null) {
                                vErrors = [err428];
                              } else {
                                vErrors.push(err428);
                              }
                              errors++;
                            }
                          }
                          if (data143.scope !== void 0) {
                            let data146 = data143.scope;
                            if (typeof data146 !== "string") {
                              const err429 = { instancePath: instancePath + "/payload/scope", schemaPath: "#/anyOf/7/properties/payload/properties/scope/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err429];
                              } else {
                                vErrors.push(err429);
                              }
                              errors++;
                            }
                            if ("action" !== data146) {
                              const err430 = { instancePath: instancePath + "/payload/scope", schemaPath: "#/anyOf/7/properties/payload/properties/scope/const", keyword: "const", params: { allowedValue: "action" }, message: "must be equal to constant" };
                              if (vErrors === null) {
                                vErrors = [err430];
                              } else {
                                vErrors.push(err430);
                              }
                              errors++;
                            }
                          }
                          if (data143.reason !== void 0) {
                            if (typeof data143.reason !== "string") {
                              const err431 = { instancePath: instancePath + "/payload/reason", schemaPath: "#/anyOf/7/properties/payload/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err431];
                              } else {
                                vErrors.push(err431);
                              }
                              errors++;
                            }
                          }
                        } else {
                          const err432 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/7/properties/payload/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                          if (vErrors === null) {
                            vErrors = [err432];
                          } else {
                            vErrors.push(err432);
                          }
                          errors++;
                        }
                      }
                      if (data.sentAt !== void 0) {
                        if (typeof data.sentAt !== "string") {
                          const err433 = { instancePath: instancePath + "/sentAt", schemaPath: "#/anyOf/7/properties/sentAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err433];
                          } else {
                            vErrors.push(err433);
                          }
                          errors++;
                        }
                      }
                      if (data.goalId !== void 0) {
                        if (typeof data.goalId !== "string") {
                          const err434 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/7/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err434];
                          } else {
                            vErrors.push(err434);
                          }
                          errors++;
                        }
                      }
                      if (data.replyTo !== void 0) {
                        if (typeof data.replyTo !== "string") {
                          const err435 = { instancePath: instancePath + "/replyTo", schemaPath: "#/anyOf/7/properties/replyTo/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err435];
                          } else {
                            vErrors.push(err435);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err436 = { instancePath, schemaPath: "#/anyOf/7/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                      if (vErrors === null) {
                        vErrors = [err436];
                      } else {
                        vErrors.push(err436);
                      }
                      errors++;
                    }
                    var _valid0 = _errs382 === errors;
                    valid0 = valid0 || _valid0;
                    if (!valid0) {
                      const _errs435 = errors;
                      if (data && typeof data == "object" && !Array.isArray(data)) {
                        if (data.id === void 0) {
                          const err437 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                          if (vErrors === null) {
                            vErrors = [err437];
                          } else {
                            vErrors.push(err437);
                          }
                          errors++;
                        }
                        if (data.name === void 0) {
                          const err438 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                          if (vErrors === null) {
                            vErrors = [err438];
                          } else {
                            vErrors.push(err438);
                          }
                          errors++;
                        }
                        if (data.type === void 0) {
                          const err439 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                          if (vErrors === null) {
                            vErrors = [err439];
                          } else {
                            vErrors.push(err439);
                          }
                          errors++;
                        }
                        if (data.source === void 0) {
                          const err440 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
                          if (vErrors === null) {
                            vErrors = [err440];
                          } else {
                            vErrors.push(err440);
                          }
                          errors++;
                        }
                        if (data.target === void 0) {
                          const err441 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
                          if (vErrors === null) {
                            vErrors = [err441];
                          } else {
                            vErrors.push(err441);
                          }
                          errors++;
                        }
                        if (data.payload === void 0) {
                          const err442 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "payload" }, message: "must have required property 'payload'" };
                          if (vErrors === null) {
                            vErrors = [err442];
                          } else {
                            vErrors.push(err442);
                          }
                          errors++;
                        }
                        if (data.sentAt === void 0) {
                          const err443 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "sentAt" }, message: "must have required property 'sentAt'" };
                          if (vErrors === null) {
                            vErrors = [err443];
                          } else {
                            vErrors.push(err443);
                          }
                          errors++;
                        }
                        if (data.goalId === void 0) {
                          const err444 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                          if (vErrors === null) {
                            vErrors = [err444];
                          } else {
                            vErrors.push(err444);
                          }
                          errors++;
                        }
                        if (data.replyTo === void 0) {
                          const err445 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "replyTo" }, message: "must have required property 'replyTo'" };
                          if (vErrors === null) {
                            vErrors = [err445];
                          } else {
                            vErrors.push(err445);
                          }
                          errors++;
                        }
                        for (const key43 in data) {
                          if (!func2.call(schema12.anyOf[8].properties, key43)) {
                            const err446 = { instancePath, schemaPath: "#/anyOf/8/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key43 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err446];
                            } else {
                              vErrors.push(err446);
                            }
                            errors++;
                          }
                        }
                        if (data.id !== void 0) {
                          if (typeof data.id !== "string") {
                            const err447 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/8/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err447];
                            } else {
                              vErrors.push(err447);
                            }
                            errors++;
                          }
                        }
                        if (data.name !== void 0) {
                          if (typeof data.name !== "string") {
                            const err448 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/8/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err448];
                            } else {
                              vErrors.push(err448);
                            }
                            errors++;
                          }
                        }
                        if (data.type !== void 0) {
                          let data153 = data.type;
                          if (typeof data153 !== "string") {
                            const err449 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/8/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err449];
                            } else {
                              vErrors.push(err449);
                            }
                            errors++;
                          }
                          if ("interaction" !== data153) {
                            const err450 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/8/properties/type/const", keyword: "const", params: { allowedValue: "interaction" }, message: "must be equal to constant" };
                            if (vErrors === null) {
                              vErrors = [err450];
                            } else {
                              vErrors.push(err450);
                            }
                            errors++;
                          }
                        }
                        if (data.source !== void 0) {
                          let data154 = data.source;
                          const _errs446 = errors;
                          let valid73 = false;
                          const _errs447 = errors;
                          if (data154 && typeof data154 == "object" && !Array.isArray(data154)) {
                            if (data154.role === void 0) {
                              const err451 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                              if (vErrors === null) {
                                vErrors = [err451];
                              } else {
                                vErrors.push(err451);
                              }
                              errors++;
                            }
                            if (data154.workerId === void 0) {
                              const err452 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
                              if (vErrors === null) {
                                vErrors = [err452];
                              } else {
                                vErrors.push(err452);
                              }
                              errors++;
                            }
                            if (data154.generation === void 0) {
                              const err453 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                              if (vErrors === null) {
                                vErrors = [err453];
                              } else {
                                vErrors.push(err453);
                              }
                              errors++;
                            }
                            for (const key44 in data154) {
                              if (!(key44 === "role" || key44 === "workerId" || key44 === "generation")) {
                                const err454 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key44 }, message: "must NOT have additional properties" };
                                if (vErrors === null) {
                                  vErrors = [err454];
                                } else {
                                  vErrors.push(err454);
                                }
                                errors++;
                              }
                            }
                            if (data154.role !== void 0) {
                              let data155 = data154.role;
                              if (typeof data155 !== "string") {
                                const err455 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err455];
                                } else {
                                  vErrors.push(err455);
                                }
                                errors++;
                              }
                              if ("worker" !== data155) {
                                const err456 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/const", keyword: "const", params: { allowedValue: "worker" }, message: "must be equal to constant" };
                                if (vErrors === null) {
                                  vErrors = [err456];
                                } else {
                                  vErrors.push(err456);
                                }
                                errors++;
                              }
                            }
                            if (data154.workerId !== void 0) {
                              if (typeof data154.workerId !== "string") {
                                const err457 = { instancePath: instancePath + "/source/workerId", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err457];
                                } else {
                                  vErrors.push(err457);
                                }
                                errors++;
                              }
                            }
                            if (data154.generation !== void 0) {
                              if (typeof data154.generation !== "string") {
                                const err458 = { instancePath: instancePath + "/source/generation", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err458];
                                } else {
                                  vErrors.push(err458);
                                }
                                errors++;
                              }
                            }
                          } else {
                            const err459 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                            if (vErrors === null) {
                              vErrors = [err459];
                            } else {
                              vErrors.push(err459);
                            }
                            errors++;
                          }
                          var _valid11 = _errs447 === errors;
                          valid73 = valid73 || _valid11;
                          if (!valid73) {
                            const _errs456 = errors;
                            if (data154 && typeof data154 == "object" && !Array.isArray(data154)) {
                              if (data154.role === void 0) {
                                const err460 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                if (vErrors === null) {
                                  vErrors = [err460];
                                } else {
                                  vErrors.push(err460);
                                }
                                errors++;
                              }
                              if (data154.externalId === void 0) {
                                const err461 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "externalId" }, message: "must have required property 'externalId'" };
                                if (vErrors === null) {
                                  vErrors = [err461];
                                } else {
                                  vErrors.push(err461);
                                }
                                errors++;
                              }
                              for (const key45 in data154) {
                                if (!(key45 === "role" || key45 === "externalId")) {
                                  const err462 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key45 }, message: "must NOT have additional properties" };
                                  if (vErrors === null) {
                                    vErrors = [err462];
                                  } else {
                                    vErrors.push(err462);
                                  }
                                  errors++;
                                }
                              }
                              if (data154.role !== void 0) {
                                let data158 = data154.role;
                                if (typeof data158 !== "string") {
                                  const err463 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err463];
                                  } else {
                                    vErrors.push(err463);
                                  }
                                  errors++;
                                }
                                if ("external" !== data158) {
                                  const err464 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/const", keyword: "const", params: { allowedValue: "external" }, message: "must be equal to constant" };
                                  if (vErrors === null) {
                                    vErrors = [err464];
                                  } else {
                                    vErrors.push(err464);
                                  }
                                  errors++;
                                }
                              }
                              if (data154.externalId !== void 0) {
                                if (typeof data154.externalId !== "string") {
                                  const err465 = { instancePath: instancePath + "/source/externalId", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/externalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err465];
                                  } else {
                                    vErrors.push(err465);
                                  }
                                  errors++;
                                }
                              }
                            } else {
                              const err466 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                              if (vErrors === null) {
                                vErrors = [err466];
                              } else {
                                vErrors.push(err466);
                              }
                              errors++;
                            }
                            var _valid11 = _errs456 === errors;
                            valid73 = valid73 || _valid11;
                            if (!valid73) {
                              const _errs463 = errors;
                              if (data154 && typeof data154 == "object" && !Array.isArray(data154)) {
                                if (data154.role === void 0) {
                                  const err467 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                  if (vErrors === null) {
                                    vErrors = [err467];
                                  } else {
                                    vErrors.push(err467);
                                  }
                                  errors++;
                                }
                                for (const key46 in data154) {
                                  if (!(key46 === "role")) {
                                    const err468 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key46 }, message: "must NOT have additional properties" };
                                    if (vErrors === null) {
                                      vErrors = [err468];
                                    } else {
                                      vErrors.push(err468);
                                    }
                                    errors++;
                                  }
                                }
                                if (data154.role !== void 0) {
                                  let data160 = data154.role;
                                  if (typeof data160 !== "string") {
                                    const err469 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err469];
                                    } else {
                                      vErrors.push(err469);
                                    }
                                    errors++;
                                  }
                                  if ("supervisor" !== data160) {
                                    const err470 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/const", keyword: "const", params: { allowedValue: "supervisor" }, message: "must be equal to constant" };
                                    if (vErrors === null) {
                                      vErrors = [err470];
                                    } else {
                                      vErrors.push(err470);
                                    }
                                    errors++;
                                  }
                                }
                              } else {
                                const err471 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                if (vErrors === null) {
                                  vErrors = [err471];
                                } else {
                                  vErrors.push(err471);
                                }
                                errors++;
                              }
                              var _valid11 = _errs463 === errors;
                              valid73 = valid73 || _valid11;
                            }
                          }
                          if (!valid73) {
                            const err472 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                            if (vErrors === null) {
                              vErrors = [err472];
                            } else {
                              vErrors.push(err472);
                            }
                            errors++;
                          } else {
                            errors = _errs446;
                            if (vErrors !== null) {
                              if (_errs446) {
                                vErrors.length = _errs446;
                              } else {
                                vErrors = null;
                              }
                            }
                          }
                        }
                        if (data.target !== void 0) {
                          let data161 = data.target;
                          if (typeof data161 !== "string") {
                            const err473 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err473];
                            } else {
                              vErrors.push(err473);
                            }
                            errors++;
                          }
                          if (!(data161 === "supervisor" || data161 === "worker")) {
                            const err474 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
                            if (vErrors === null) {
                              vErrors = [err474];
                            } else {
                              vErrors.push(err474);
                            }
                            errors++;
                          }
                        }
                        if (data.payload !== void 0) {
                          let data162 = data.payload;
                          if (data162 && typeof data162 == "object" && !Array.isArray(data162)) {
                            if (data162.action === void 0) {
                              const err475 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/8/properties/payload/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                              if (vErrors === null) {
                                vErrors = [err475];
                              } else {
                                vErrors.push(err475);
                              }
                              errors++;
                            }
                            if (data162.answer === void 0) {
                              const err476 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/8/properties/payload/required", keyword: "required", params: { missingProperty: "answer" }, message: "must have required property 'answer'" };
                              if (vErrors === null) {
                                vErrors = [err476];
                              } else {
                                vErrors.push(err476);
                              }
                              errors++;
                            }
                            for (const key47 in data162) {
                              if (!(key47 === "action" || key47 === "answer")) {
                                const err477 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/8/properties/payload/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key47 }, message: "must NOT have additional properties" };
                                if (vErrors === null) {
                                  vErrors = [err477];
                                } else {
                                  vErrors.push(err477);
                                }
                                errors++;
                              }
                            }
                            if (data162.action !== void 0) {
                              let data163 = data162.action;
                              if (typeof data163 !== "string") {
                                const err478 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/8/properties/payload/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err478];
                                } else {
                                  vErrors.push(err478);
                                }
                                errors++;
                              }
                              if ("answered" !== data163) {
                                const err479 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/8/properties/payload/properties/action/const", keyword: "const", params: { allowedValue: "answered" }, message: "must be equal to constant" };
                                if (vErrors === null) {
                                  vErrors = [err479];
                                } else {
                                  vErrors.push(err479);
                                }
                                errors++;
                              }
                            }
                            if (data162.answer !== void 0) {
                              if (!validate12(data162.answer, { instancePath: instancePath + "/payload/answer", parentData: data162, parentDataProperty: "answer", rootData })) {
                                vErrors = vErrors === null ? validate12.errors : vErrors.concat(validate12.errors);
                                errors = vErrors.length;
                              }
                            }
                          } else {
                            const err480 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/8/properties/payload/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                            if (vErrors === null) {
                              vErrors = [err480];
                            } else {
                              vErrors.push(err480);
                            }
                            errors++;
                          }
                        }
                        if (data.sentAt !== void 0) {
                          if (typeof data.sentAt !== "string") {
                            const err481 = { instancePath: instancePath + "/sentAt", schemaPath: "#/anyOf/8/properties/sentAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err481];
                            } else {
                              vErrors.push(err481);
                            }
                            errors++;
                          }
                        }
                        if (data.goalId !== void 0) {
                          if (typeof data.goalId !== "string") {
                            const err482 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/8/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err482];
                            } else {
                              vErrors.push(err482);
                            }
                            errors++;
                          }
                        }
                        if (data.replyTo !== void 0) {
                          if (typeof data.replyTo !== "string") {
                            const err483 = { instancePath: instancePath + "/replyTo", schemaPath: "#/anyOf/8/properties/replyTo/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err483];
                            } else {
                              vErrors.push(err483);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err484 = { instancePath, schemaPath: "#/anyOf/8/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err484];
                        } else {
                          vErrors.push(err484);
                        }
                        errors++;
                      }
                      var _valid0 = _errs435 === errors;
                      valid0 = valid0 || _valid0;
                      if (!valid0) {
                        const _errs483 = errors;
                        if (data && typeof data == "object" && !Array.isArray(data)) {
                          if (data.id === void 0) {
                            const err485 = { instancePath, schemaPath: "#/anyOf/9/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                            if (vErrors === null) {
                              vErrors = [err485];
                            } else {
                              vErrors.push(err485);
                            }
                            errors++;
                          }
                          if (data.name === void 0) {
                            const err486 = { instancePath, schemaPath: "#/anyOf/9/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                            if (vErrors === null) {
                              vErrors = [err486];
                            } else {
                              vErrors.push(err486);
                            }
                            errors++;
                          }
                          if (data.type === void 0) {
                            const err487 = { instancePath, schemaPath: "#/anyOf/9/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                            if (vErrors === null) {
                              vErrors = [err487];
                            } else {
                              vErrors.push(err487);
                            }
                            errors++;
                          }
                          if (data.source === void 0) {
                            const err488 = { instancePath, schemaPath: "#/anyOf/9/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
                            if (vErrors === null) {
                              vErrors = [err488];
                            } else {
                              vErrors.push(err488);
                            }
                            errors++;
                          }
                          if (data.target === void 0) {
                            const err489 = { instancePath, schemaPath: "#/anyOf/9/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
                            if (vErrors === null) {
                              vErrors = [err489];
                            } else {
                              vErrors.push(err489);
                            }
                            errors++;
                          }
                          if (data.payload === void 0) {
                            const err490 = { instancePath, schemaPath: "#/anyOf/9/required", keyword: "required", params: { missingProperty: "payload" }, message: "must have required property 'payload'" };
                            if (vErrors === null) {
                              vErrors = [err490];
                            } else {
                              vErrors.push(err490);
                            }
                            errors++;
                          }
                          if (data.sentAt === void 0) {
                            const err491 = { instancePath, schemaPath: "#/anyOf/9/required", keyword: "required", params: { missingProperty: "sentAt" }, message: "must have required property 'sentAt'" };
                            if (vErrors === null) {
                              vErrors = [err491];
                            } else {
                              vErrors.push(err491);
                            }
                            errors++;
                          }
                          if (data.goalId === void 0) {
                            const err492 = { instancePath, schemaPath: "#/anyOf/9/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                            if (vErrors === null) {
                              vErrors = [err492];
                            } else {
                              vErrors.push(err492);
                            }
                            errors++;
                          }
                          for (const key48 in data) {
                            if (!(key48 === "id" || key48 === "name" || key48 === "type" || key48 === "source" || key48 === "target" || key48 === "payload" || key48 === "sentAt" || key48 === "goalId")) {
                              const err493 = { instancePath, schemaPath: "#/anyOf/9/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key48 }, message: "must NOT have additional properties" };
                              if (vErrors === null) {
                                vErrors = [err493];
                              } else {
                                vErrors.push(err493);
                              }
                              errors++;
                            }
                          }
                          if (data.id !== void 0) {
                            if (typeof data.id !== "string") {
                              const err494 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/9/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err494];
                              } else {
                                vErrors.push(err494);
                              }
                              errors++;
                            }
                          }
                          if (data.name !== void 0) {
                            if (typeof data.name !== "string") {
                              const err495 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/9/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err495];
                              } else {
                                vErrors.push(err495);
                              }
                              errors++;
                            }
                          }
                          if (data.type !== void 0) {
                            let data170 = data.type;
                            if (typeof data170 !== "string") {
                              const err496 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/9/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err496];
                              } else {
                                vErrors.push(err496);
                              }
                              errors++;
                            }
                            if ("instruction" !== data170) {
                              const err497 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/9/properties/type/const", keyword: "const", params: { allowedValue: "instruction" }, message: "must be equal to constant" };
                              if (vErrors === null) {
                                vErrors = [err497];
                              } else {
                                vErrors.push(err497);
                              }
                              errors++;
                            }
                          }
                          if (data.source !== void 0) {
                            let data171 = data.source;
                            const _errs494 = errors;
                            let valid81 = false;
                            const _errs495 = errors;
                            if (data171 && typeof data171 == "object" && !Array.isArray(data171)) {
                              if (data171.role === void 0) {
                                const err498 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                if (vErrors === null) {
                                  vErrors = [err498];
                                } else {
                                  vErrors.push(err498);
                                }
                                errors++;
                              }
                              if (data171.workerId === void 0) {
                                const err499 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
                                if (vErrors === null) {
                                  vErrors = [err499];
                                } else {
                                  vErrors.push(err499);
                                }
                                errors++;
                              }
                              if (data171.generation === void 0) {
                                const err500 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                                if (vErrors === null) {
                                  vErrors = [err500];
                                } else {
                                  vErrors.push(err500);
                                }
                                errors++;
                              }
                              for (const key49 in data171) {
                                if (!(key49 === "role" || key49 === "workerId" || key49 === "generation")) {
                                  const err501 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key49 }, message: "must NOT have additional properties" };
                                  if (vErrors === null) {
                                    vErrors = [err501];
                                  } else {
                                    vErrors.push(err501);
                                  }
                                  errors++;
                                }
                              }
                              if (data171.role !== void 0) {
                                let data172 = data171.role;
                                if (typeof data172 !== "string") {
                                  const err502 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err502];
                                  } else {
                                    vErrors.push(err502);
                                  }
                                  errors++;
                                }
                                if ("worker" !== data172) {
                                  const err503 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/const", keyword: "const", params: { allowedValue: "worker" }, message: "must be equal to constant" };
                                  if (vErrors === null) {
                                    vErrors = [err503];
                                  } else {
                                    vErrors.push(err503);
                                  }
                                  errors++;
                                }
                              }
                              if (data171.workerId !== void 0) {
                                if (typeof data171.workerId !== "string") {
                                  const err504 = { instancePath: instancePath + "/source/workerId", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err504];
                                  } else {
                                    vErrors.push(err504);
                                  }
                                  errors++;
                                }
                              }
                              if (data171.generation !== void 0) {
                                if (typeof data171.generation !== "string") {
                                  const err505 = { instancePath: instancePath + "/source/generation", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err505];
                                  } else {
                                    vErrors.push(err505);
                                  }
                                  errors++;
                                }
                              }
                            } else {
                              const err506 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                              if (vErrors === null) {
                                vErrors = [err506];
                              } else {
                                vErrors.push(err506);
                              }
                              errors++;
                            }
                            var _valid12 = _errs495 === errors;
                            valid81 = valid81 || _valid12;
                            if (!valid81) {
                              const _errs504 = errors;
                              if (data171 && typeof data171 == "object" && !Array.isArray(data171)) {
                                if (data171.role === void 0) {
                                  const err507 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                  if (vErrors === null) {
                                    vErrors = [err507];
                                  } else {
                                    vErrors.push(err507);
                                  }
                                  errors++;
                                }
                                if (data171.externalId === void 0) {
                                  const err508 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "externalId" }, message: "must have required property 'externalId'" };
                                  if (vErrors === null) {
                                    vErrors = [err508];
                                  } else {
                                    vErrors.push(err508);
                                  }
                                  errors++;
                                }
                                for (const key50 in data171) {
                                  if (!(key50 === "role" || key50 === "externalId")) {
                                    const err509 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key50 }, message: "must NOT have additional properties" };
                                    if (vErrors === null) {
                                      vErrors = [err509];
                                    } else {
                                      vErrors.push(err509);
                                    }
                                    errors++;
                                  }
                                }
                                if (data171.role !== void 0) {
                                  let data175 = data171.role;
                                  if (typeof data175 !== "string") {
                                    const err510 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err510];
                                    } else {
                                      vErrors.push(err510);
                                    }
                                    errors++;
                                  }
                                  if ("external" !== data175) {
                                    const err511 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/const", keyword: "const", params: { allowedValue: "external" }, message: "must be equal to constant" };
                                    if (vErrors === null) {
                                      vErrors = [err511];
                                    } else {
                                      vErrors.push(err511);
                                    }
                                    errors++;
                                  }
                                }
                                if (data171.externalId !== void 0) {
                                  if (typeof data171.externalId !== "string") {
                                    const err512 = { instancePath: instancePath + "/source/externalId", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/externalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err512];
                                    } else {
                                      vErrors.push(err512);
                                    }
                                    errors++;
                                  }
                                }
                              } else {
                                const err513 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                if (vErrors === null) {
                                  vErrors = [err513];
                                } else {
                                  vErrors.push(err513);
                                }
                                errors++;
                              }
                              var _valid12 = _errs504 === errors;
                              valid81 = valid81 || _valid12;
                              if (!valid81) {
                                const _errs511 = errors;
                                if (data171 && typeof data171 == "object" && !Array.isArray(data171)) {
                                  if (data171.role === void 0) {
                                    const err514 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                    if (vErrors === null) {
                                      vErrors = [err514];
                                    } else {
                                      vErrors.push(err514);
                                    }
                                    errors++;
                                  }
                                  for (const key51 in data171) {
                                    if (!(key51 === "role")) {
                                      const err515 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key51 }, message: "must NOT have additional properties" };
                                      if (vErrors === null) {
                                        vErrors = [err515];
                                      } else {
                                        vErrors.push(err515);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data171.role !== void 0) {
                                    let data177 = data171.role;
                                    if (typeof data177 !== "string") {
                                      const err516 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err516];
                                      } else {
                                        vErrors.push(err516);
                                      }
                                      errors++;
                                    }
                                    if ("supervisor" !== data177) {
                                      const err517 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/const", keyword: "const", params: { allowedValue: "supervisor" }, message: "must be equal to constant" };
                                      if (vErrors === null) {
                                        vErrors = [err517];
                                      } else {
                                        vErrors.push(err517);
                                      }
                                      errors++;
                                    }
                                  }
                                } else {
                                  const err518 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                  if (vErrors === null) {
                                    vErrors = [err518];
                                  } else {
                                    vErrors.push(err518);
                                  }
                                  errors++;
                                }
                                var _valid12 = _errs511 === errors;
                                valid81 = valid81 || _valid12;
                              }
                            }
                            if (!valid81) {
                              const err519 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                              if (vErrors === null) {
                                vErrors = [err519];
                              } else {
                                vErrors.push(err519);
                              }
                              errors++;
                            } else {
                              errors = _errs494;
                              if (vErrors !== null) {
                                if (_errs494) {
                                  vErrors.length = _errs494;
                                } else {
                                  vErrors = null;
                                }
                              }
                            }
                          }
                          if (data.target !== void 0) {
                            let data178 = data.target;
                            if (typeof data178 !== "string") {
                              const err520 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err520];
                              } else {
                                vErrors.push(err520);
                              }
                              errors++;
                            }
                            if (!(data178 === "supervisor" || data178 === "worker")) {
                              const err521 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
                              if (vErrors === null) {
                                vErrors = [err521];
                              } else {
                                vErrors.push(err521);
                              }
                              errors++;
                            }
                          }
                          if (data.payload !== void 0) {
                            let data179 = data.payload;
                            if (data179 && typeof data179 == "object" && !Array.isArray(data179)) {
                              if (data179.action === void 0) {
                                const err522 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/9/properties/payload/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                                if (vErrors === null) {
                                  vErrors = [err522];
                                } else {
                                  vErrors.push(err522);
                                }
                                errors++;
                              }
                              if (data179.runId === void 0) {
                                const err523 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/9/properties/payload/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                                if (vErrors === null) {
                                  vErrors = [err523];
                                } else {
                                  vErrors.push(err523);
                                }
                                errors++;
                              }
                              for (const key52 in data179) {
                                if (!(key52 === "action" || key52 === "runId")) {
                                  const err524 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/9/properties/payload/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key52 }, message: "must NOT have additional properties" };
                                  if (vErrors === null) {
                                    vErrors = [err524];
                                  } else {
                                    vErrors.push(err524);
                                  }
                                  errors++;
                                }
                              }
                              if (data179.action !== void 0) {
                                let data180 = data179.action;
                                if (typeof data180 !== "string") {
                                  const err525 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/9/properties/payload/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err525];
                                  } else {
                                    vErrors.push(err525);
                                  }
                                  errors++;
                                }
                                if ("cancel" !== data180) {
                                  const err526 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/9/properties/payload/properties/action/const", keyword: "const", params: { allowedValue: "cancel" }, message: "must be equal to constant" };
                                  if (vErrors === null) {
                                    vErrors = [err526];
                                  } else {
                                    vErrors.push(err526);
                                  }
                                  errors++;
                                }
                              }
                              if (data179.runId !== void 0) {
                                if (typeof data179.runId !== "string") {
                                  const err527 = { instancePath: instancePath + "/payload/runId", schemaPath: "#/anyOf/9/properties/payload/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err527];
                                  } else {
                                    vErrors.push(err527);
                                  }
                                  errors++;
                                }
                              }
                            } else {
                              const err528 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/9/properties/payload/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                              if (vErrors === null) {
                                vErrors = [err528];
                              } else {
                                vErrors.push(err528);
                              }
                              errors++;
                            }
                          }
                          if (data.sentAt !== void 0) {
                            if (typeof data.sentAt !== "string") {
                              const err529 = { instancePath: instancePath + "/sentAt", schemaPath: "#/anyOf/9/properties/sentAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err529];
                              } else {
                                vErrors.push(err529);
                              }
                              errors++;
                            }
                          }
                          if (data.goalId !== void 0) {
                            if (typeof data.goalId !== "string") {
                              const err530 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/9/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err530];
                              } else {
                                vErrors.push(err530);
                              }
                              errors++;
                            }
                          }
                        } else {
                          const err531 = { instancePath, schemaPath: "#/anyOf/9/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                          if (vErrors === null) {
                            vErrors = [err531];
                          } else {
                            vErrors.push(err531);
                          }
                          errors++;
                        }
                        var _valid0 = _errs483 === errors;
                        valid0 = valid0 || _valid0;
                        if (!valid0) {
                          const _errs530 = errors;
                          if (data && typeof data == "object" && !Array.isArray(data)) {
                            if (data.id === void 0) {
                              const err532 = { instancePath, schemaPath: "#/anyOf/10/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                              if (vErrors === null) {
                                vErrors = [err532];
                              } else {
                                vErrors.push(err532);
                              }
                              errors++;
                            }
                            if (data.name === void 0) {
                              const err533 = { instancePath, schemaPath: "#/anyOf/10/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                              if (vErrors === null) {
                                vErrors = [err533];
                              } else {
                                vErrors.push(err533);
                              }
                              errors++;
                            }
                            if (data.type === void 0) {
                              const err534 = { instancePath, schemaPath: "#/anyOf/10/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                              if (vErrors === null) {
                                vErrors = [err534];
                              } else {
                                vErrors.push(err534);
                              }
                              errors++;
                            }
                            if (data.source === void 0) {
                              const err535 = { instancePath, schemaPath: "#/anyOf/10/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
                              if (vErrors === null) {
                                vErrors = [err535];
                              } else {
                                vErrors.push(err535);
                              }
                              errors++;
                            }
                            if (data.target === void 0) {
                              const err536 = { instancePath, schemaPath: "#/anyOf/10/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
                              if (vErrors === null) {
                                vErrors = [err536];
                              } else {
                                vErrors.push(err536);
                              }
                              errors++;
                            }
                            if (data.payload === void 0) {
                              const err537 = { instancePath, schemaPath: "#/anyOf/10/required", keyword: "required", params: { missingProperty: "payload" }, message: "must have required property 'payload'" };
                              if (vErrors === null) {
                                vErrors = [err537];
                              } else {
                                vErrors.push(err537);
                              }
                              errors++;
                            }
                            if (data.sentAt === void 0) {
                              const err538 = { instancePath, schemaPath: "#/anyOf/10/required", keyword: "required", params: { missingProperty: "sentAt" }, message: "must have required property 'sentAt'" };
                              if (vErrors === null) {
                                vErrors = [err538];
                              } else {
                                vErrors.push(err538);
                              }
                              errors++;
                            }
                            if (data.goalId === void 0) {
                              const err539 = { instancePath, schemaPath: "#/anyOf/10/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                              if (vErrors === null) {
                                vErrors = [err539];
                              } else {
                                vErrors.push(err539);
                              }
                              errors++;
                            }
                            if (data.replyTo === void 0) {
                              const err540 = { instancePath, schemaPath: "#/anyOf/10/required", keyword: "required", params: { missingProperty: "replyTo" }, message: "must have required property 'replyTo'" };
                              if (vErrors === null) {
                                vErrors = [err540];
                              } else {
                                vErrors.push(err540);
                              }
                              errors++;
                            }
                            for (const key53 in data) {
                              if (!func2.call(schema12.anyOf[10].properties, key53)) {
                                const err541 = { instancePath, schemaPath: "#/anyOf/10/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key53 }, message: "must NOT have additional properties" };
                                if (vErrors === null) {
                                  vErrors = [err541];
                                } else {
                                  vErrors.push(err541);
                                }
                                errors++;
                              }
                            }
                            if (data.id !== void 0) {
                              if (typeof data.id !== "string") {
                                const err542 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/10/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err542];
                                } else {
                                  vErrors.push(err542);
                                }
                                errors++;
                              }
                            }
                            if (data.name !== void 0) {
                              if (typeof data.name !== "string") {
                                const err543 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/10/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err543];
                                } else {
                                  vErrors.push(err543);
                                }
                                errors++;
                              }
                            }
                            if (data.type !== void 0) {
                              let data186 = data.type;
                              if (typeof data186 !== "string") {
                                const err544 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/10/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err544];
                                } else {
                                  vErrors.push(err544);
                                }
                                errors++;
                              }
                              if ("instruction" !== data186) {
                                const err545 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/10/properties/type/const", keyword: "const", params: { allowedValue: "instruction" }, message: "must be equal to constant" };
                                if (vErrors === null) {
                                  vErrors = [err545];
                                } else {
                                  vErrors.push(err545);
                                }
                                errors++;
                              }
                            }
                            if (data.source !== void 0) {
                              let data187 = data.source;
                              const _errs541 = errors;
                              let valid89 = false;
                              const _errs542 = errors;
                              if (data187 && typeof data187 == "object" && !Array.isArray(data187)) {
                                if (data187.role === void 0) {
                                  const err546 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                  if (vErrors === null) {
                                    vErrors = [err546];
                                  } else {
                                    vErrors.push(err546);
                                  }
                                  errors++;
                                }
                                if (data187.workerId === void 0) {
                                  const err547 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
                                  if (vErrors === null) {
                                    vErrors = [err547];
                                  } else {
                                    vErrors.push(err547);
                                  }
                                  errors++;
                                }
                                if (data187.generation === void 0) {
                                  const err548 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                                  if (vErrors === null) {
                                    vErrors = [err548];
                                  } else {
                                    vErrors.push(err548);
                                  }
                                  errors++;
                                }
                                for (const key54 in data187) {
                                  if (!(key54 === "role" || key54 === "workerId" || key54 === "generation")) {
                                    const err549 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key54 }, message: "must NOT have additional properties" };
                                    if (vErrors === null) {
                                      vErrors = [err549];
                                    } else {
                                      vErrors.push(err549);
                                    }
                                    errors++;
                                  }
                                }
                                if (data187.role !== void 0) {
                                  let data188 = data187.role;
                                  if (typeof data188 !== "string") {
                                    const err550 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err550];
                                    } else {
                                      vErrors.push(err550);
                                    }
                                    errors++;
                                  }
                                  if ("worker" !== data188) {
                                    const err551 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/const", keyword: "const", params: { allowedValue: "worker" }, message: "must be equal to constant" };
                                    if (vErrors === null) {
                                      vErrors = [err551];
                                    } else {
                                      vErrors.push(err551);
                                    }
                                    errors++;
                                  }
                                }
                                if (data187.workerId !== void 0) {
                                  if (typeof data187.workerId !== "string") {
                                    const err552 = { instancePath: instancePath + "/source/workerId", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err552];
                                    } else {
                                      vErrors.push(err552);
                                    }
                                    errors++;
                                  }
                                }
                                if (data187.generation !== void 0) {
                                  if (typeof data187.generation !== "string") {
                                    const err553 = { instancePath: instancePath + "/source/generation", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err553];
                                    } else {
                                      vErrors.push(err553);
                                    }
                                    errors++;
                                  }
                                }
                              } else {
                                const err554 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                if (vErrors === null) {
                                  vErrors = [err554];
                                } else {
                                  vErrors.push(err554);
                                }
                                errors++;
                              }
                              var _valid13 = _errs542 === errors;
                              valid89 = valid89 || _valid13;
                              if (!valid89) {
                                const _errs551 = errors;
                                if (data187 && typeof data187 == "object" && !Array.isArray(data187)) {
                                  if (data187.role === void 0) {
                                    const err555 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                    if (vErrors === null) {
                                      vErrors = [err555];
                                    } else {
                                      vErrors.push(err555);
                                    }
                                    errors++;
                                  }
                                  if (data187.externalId === void 0) {
                                    const err556 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "externalId" }, message: "must have required property 'externalId'" };
                                    if (vErrors === null) {
                                      vErrors = [err556];
                                    } else {
                                      vErrors.push(err556);
                                    }
                                    errors++;
                                  }
                                  for (const key55 in data187) {
                                    if (!(key55 === "role" || key55 === "externalId")) {
                                      const err557 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key55 }, message: "must NOT have additional properties" };
                                      if (vErrors === null) {
                                        vErrors = [err557];
                                      } else {
                                        vErrors.push(err557);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data187.role !== void 0) {
                                    let data191 = data187.role;
                                    if (typeof data191 !== "string") {
                                      const err558 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err558];
                                      } else {
                                        vErrors.push(err558);
                                      }
                                      errors++;
                                    }
                                    if ("external" !== data191) {
                                      const err559 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/const", keyword: "const", params: { allowedValue: "external" }, message: "must be equal to constant" };
                                      if (vErrors === null) {
                                        vErrors = [err559];
                                      } else {
                                        vErrors.push(err559);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data187.externalId !== void 0) {
                                    if (typeof data187.externalId !== "string") {
                                      const err560 = { instancePath: instancePath + "/source/externalId", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/externalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err560];
                                      } else {
                                        vErrors.push(err560);
                                      }
                                      errors++;
                                    }
                                  }
                                } else {
                                  const err561 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                  if (vErrors === null) {
                                    vErrors = [err561];
                                  } else {
                                    vErrors.push(err561);
                                  }
                                  errors++;
                                }
                                var _valid13 = _errs551 === errors;
                                valid89 = valid89 || _valid13;
                                if (!valid89) {
                                  const _errs558 = errors;
                                  if (data187 && typeof data187 == "object" && !Array.isArray(data187)) {
                                    if (data187.role === void 0) {
                                      const err562 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                      if (vErrors === null) {
                                        vErrors = [err562];
                                      } else {
                                        vErrors.push(err562);
                                      }
                                      errors++;
                                    }
                                    for (const key56 in data187) {
                                      if (!(key56 === "role")) {
                                        const err563 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key56 }, message: "must NOT have additional properties" };
                                        if (vErrors === null) {
                                          vErrors = [err563];
                                        } else {
                                          vErrors.push(err563);
                                        }
                                        errors++;
                                      }
                                    }
                                    if (data187.role !== void 0) {
                                      let data193 = data187.role;
                                      if (typeof data193 !== "string") {
                                        const err564 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                        if (vErrors === null) {
                                          vErrors = [err564];
                                        } else {
                                          vErrors.push(err564);
                                        }
                                        errors++;
                                      }
                                      if ("supervisor" !== data193) {
                                        const err565 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/const", keyword: "const", params: { allowedValue: "supervisor" }, message: "must be equal to constant" };
                                        if (vErrors === null) {
                                          vErrors = [err565];
                                        } else {
                                          vErrors.push(err565);
                                        }
                                        errors++;
                                      }
                                    }
                                  } else {
                                    const err566 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                    if (vErrors === null) {
                                      vErrors = [err566];
                                    } else {
                                      vErrors.push(err566);
                                    }
                                    errors++;
                                  }
                                  var _valid13 = _errs558 === errors;
                                  valid89 = valid89 || _valid13;
                                }
                              }
                              if (!valid89) {
                                const err567 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                                if (vErrors === null) {
                                  vErrors = [err567];
                                } else {
                                  vErrors.push(err567);
                                }
                                errors++;
                              } else {
                                errors = _errs541;
                                if (vErrors !== null) {
                                  if (_errs541) {
                                    vErrors.length = _errs541;
                                  } else {
                                    vErrors = null;
                                  }
                                }
                              }
                            }
                            if (data.target !== void 0) {
                              let data194 = data.target;
                              if (typeof data194 !== "string") {
                                const err568 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err568];
                                } else {
                                  vErrors.push(err568);
                                }
                                errors++;
                              }
                              if (!(data194 === "supervisor" || data194 === "worker")) {
                                const err569 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
                                if (vErrors === null) {
                                  vErrors = [err569];
                                } else {
                                  vErrors.push(err569);
                                }
                                errors++;
                              }
                            }
                            if (data.payload !== void 0) {
                              let data195 = data.payload;
                              if (data195 && typeof data195 == "object" && !Array.isArray(data195)) {
                                if (data195.action === void 0) {
                                  const err570 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/10/properties/payload/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                                  if (vErrors === null) {
                                    vErrors = [err570];
                                  } else {
                                    vErrors.push(err570);
                                  }
                                  errors++;
                                }
                                if (data195.runId === void 0) {
                                  const err571 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/10/properties/payload/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                                  if (vErrors === null) {
                                    vErrors = [err571];
                                  } else {
                                    vErrors.push(err571);
                                  }
                                  errors++;
                                }
                                if (data195.acknowledgeUnknownEffects === void 0) {
                                  const err572 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/10/properties/payload/required", keyword: "required", params: { missingProperty: "acknowledgeUnknownEffects" }, message: "must have required property 'acknowledgeUnknownEffects'" };
                                  if (vErrors === null) {
                                    vErrors = [err572];
                                  } else {
                                    vErrors.push(err572);
                                  }
                                  errors++;
                                }
                                for (const key57 in data195) {
                                  if (!(key57 === "action" || key57 === "runId" || key57 === "acknowledgeUnknownEffects")) {
                                    const err573 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/10/properties/payload/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key57 }, message: "must NOT have additional properties" };
                                    if (vErrors === null) {
                                      vErrors = [err573];
                                    } else {
                                      vErrors.push(err573);
                                    }
                                    errors++;
                                  }
                                }
                                if (data195.action !== void 0) {
                                  let data196 = data195.action;
                                  if (typeof data196 !== "string") {
                                    const err574 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/10/properties/payload/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err574];
                                    } else {
                                      vErrors.push(err574);
                                    }
                                    errors++;
                                  }
                                  if ("resume" !== data196) {
                                    const err575 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/10/properties/payload/properties/action/const", keyword: "const", params: { allowedValue: "resume" }, message: "must be equal to constant" };
                                    if (vErrors === null) {
                                      vErrors = [err575];
                                    } else {
                                      vErrors.push(err575);
                                    }
                                    errors++;
                                  }
                                }
                                if (data195.runId !== void 0) {
                                  if (typeof data195.runId !== "string") {
                                    const err576 = { instancePath: instancePath + "/payload/runId", schemaPath: "#/anyOf/10/properties/payload/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err576];
                                    } else {
                                      vErrors.push(err576);
                                    }
                                    errors++;
                                  }
                                }
                                if (data195.acknowledgeUnknownEffects !== void 0) {
                                  if (typeof data195.acknowledgeUnknownEffects !== "boolean") {
                                    const err577 = { instancePath: instancePath + "/payload/acknowledgeUnknownEffects", schemaPath: "#/anyOf/10/properties/payload/properties/acknowledgeUnknownEffects/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                                    if (vErrors === null) {
                                      vErrors = [err577];
                                    } else {
                                      vErrors.push(err577);
                                    }
                                    errors++;
                                  }
                                }
                              } else {
                                const err578 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/10/properties/payload/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                if (vErrors === null) {
                                  vErrors = [err578];
                                } else {
                                  vErrors.push(err578);
                                }
                                errors++;
                              }
                            }
                            if (data.sentAt !== void 0) {
                              if (typeof data.sentAt !== "string") {
                                const err579 = { instancePath: instancePath + "/sentAt", schemaPath: "#/anyOf/10/properties/sentAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err579];
                                } else {
                                  vErrors.push(err579);
                                }
                                errors++;
                              }
                            }
                            if (data.goalId !== void 0) {
                              if (typeof data.goalId !== "string") {
                                const err580 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/10/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err580];
                                } else {
                                  vErrors.push(err580);
                                }
                                errors++;
                              }
                            }
                            if (data.replyTo !== void 0) {
                              if (typeof data.replyTo !== "string") {
                                const err581 = { instancePath: instancePath + "/replyTo", schemaPath: "#/anyOf/10/properties/replyTo/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err581];
                                } else {
                                  vErrors.push(err581);
                                }
                                errors++;
                              }
                            }
                          } else {
                            const err582 = { instancePath, schemaPath: "#/anyOf/10/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                            if (vErrors === null) {
                              vErrors = [err582];
                            } else {
                              vErrors.push(err582);
                            }
                            errors++;
                          }
                          var _valid0 = _errs530 === errors;
                          valid0 = valid0 || _valid0;
                          if (!valid0) {
                            const _errs581 = errors;
                            if (data && typeof data == "object" && !Array.isArray(data)) {
                              if (data.id === void 0) {
                                const err583 = { instancePath, schemaPath: "#/anyOf/11/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                                if (vErrors === null) {
                                  vErrors = [err583];
                                } else {
                                  vErrors.push(err583);
                                }
                                errors++;
                              }
                              if (data.name === void 0) {
                                const err584 = { instancePath, schemaPath: "#/anyOf/11/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                                if (vErrors === null) {
                                  vErrors = [err584];
                                } else {
                                  vErrors.push(err584);
                                }
                                errors++;
                              }
                              if (data.type === void 0) {
                                const err585 = { instancePath, schemaPath: "#/anyOf/11/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                                if (vErrors === null) {
                                  vErrors = [err585];
                                } else {
                                  vErrors.push(err585);
                                }
                                errors++;
                              }
                              if (data.source === void 0) {
                                const err586 = { instancePath, schemaPath: "#/anyOf/11/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
                                if (vErrors === null) {
                                  vErrors = [err586];
                                } else {
                                  vErrors.push(err586);
                                }
                                errors++;
                              }
                              if (data.target === void 0) {
                                const err587 = { instancePath, schemaPath: "#/anyOf/11/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
                                if (vErrors === null) {
                                  vErrors = [err587];
                                } else {
                                  vErrors.push(err587);
                                }
                                errors++;
                              }
                              if (data.payload === void 0) {
                                const err588 = { instancePath, schemaPath: "#/anyOf/11/required", keyword: "required", params: { missingProperty: "payload" }, message: "must have required property 'payload'" };
                                if (vErrors === null) {
                                  vErrors = [err588];
                                } else {
                                  vErrors.push(err588);
                                }
                                errors++;
                              }
                              if (data.sentAt === void 0) {
                                const err589 = { instancePath, schemaPath: "#/anyOf/11/required", keyword: "required", params: { missingProperty: "sentAt" }, message: "must have required property 'sentAt'" };
                                if (vErrors === null) {
                                  vErrors = [err589];
                                } else {
                                  vErrors.push(err589);
                                }
                                errors++;
                              }
                              if (data.goalId === void 0) {
                                const err590 = { instancePath, schemaPath: "#/anyOf/11/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                                if (vErrors === null) {
                                  vErrors = [err590];
                                } else {
                                  vErrors.push(err590);
                                }
                                errors++;
                              }
                              if (data.replyTo === void 0) {
                                const err591 = { instancePath, schemaPath: "#/anyOf/11/required", keyword: "required", params: { missingProperty: "replyTo" }, message: "must have required property 'replyTo'" };
                                if (vErrors === null) {
                                  vErrors = [err591];
                                } else {
                                  vErrors.push(err591);
                                }
                                errors++;
                              }
                              for (const key58 in data) {
                                if (!func2.call(schema12.anyOf[11].properties, key58)) {
                                  const err592 = { instancePath, schemaPath: "#/anyOf/11/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key58 }, message: "must NOT have additional properties" };
                                  if (vErrors === null) {
                                    vErrors = [err592];
                                  } else {
                                    vErrors.push(err592);
                                  }
                                  errors++;
                                }
                              }
                              if (data.id !== void 0) {
                                if (typeof data.id !== "string") {
                                  const err593 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/11/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err593];
                                  } else {
                                    vErrors.push(err593);
                                  }
                                  errors++;
                                }
                              }
                              if (data.name !== void 0) {
                                if (typeof data.name !== "string") {
                                  const err594 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/11/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err594];
                                  } else {
                                    vErrors.push(err594);
                                  }
                                  errors++;
                                }
                              }
                              if (data.type !== void 0) {
                                let data204 = data.type;
                                if (typeof data204 !== "string") {
                                  const err595 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/11/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err595];
                                  } else {
                                    vErrors.push(err595);
                                  }
                                  errors++;
                                }
                                if ("instruction" !== data204) {
                                  const err596 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/11/properties/type/const", keyword: "const", params: { allowedValue: "instruction" }, message: "must be equal to constant" };
                                  if (vErrors === null) {
                                    vErrors = [err596];
                                  } else {
                                    vErrors.push(err596);
                                  }
                                  errors++;
                                }
                              }
                              if (data.source !== void 0) {
                                let data205 = data.source;
                                const _errs592 = errors;
                                let valid97 = false;
                                const _errs593 = errors;
                                if (data205 && typeof data205 == "object" && !Array.isArray(data205)) {
                                  if (data205.role === void 0) {
                                    const err597 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                    if (vErrors === null) {
                                      vErrors = [err597];
                                    } else {
                                      vErrors.push(err597);
                                    }
                                    errors++;
                                  }
                                  if (data205.workerId === void 0) {
                                    const err598 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
                                    if (vErrors === null) {
                                      vErrors = [err598];
                                    } else {
                                      vErrors.push(err598);
                                    }
                                    errors++;
                                  }
                                  if (data205.generation === void 0) {
                                    const err599 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                                    if (vErrors === null) {
                                      vErrors = [err599];
                                    } else {
                                      vErrors.push(err599);
                                    }
                                    errors++;
                                  }
                                  for (const key59 in data205) {
                                    if (!(key59 === "role" || key59 === "workerId" || key59 === "generation")) {
                                      const err600 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key59 }, message: "must NOT have additional properties" };
                                      if (vErrors === null) {
                                        vErrors = [err600];
                                      } else {
                                        vErrors.push(err600);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data205.role !== void 0) {
                                    let data206 = data205.role;
                                    if (typeof data206 !== "string") {
                                      const err601 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err601];
                                      } else {
                                        vErrors.push(err601);
                                      }
                                      errors++;
                                    }
                                    if ("worker" !== data206) {
                                      const err602 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/const", keyword: "const", params: { allowedValue: "worker" }, message: "must be equal to constant" };
                                      if (vErrors === null) {
                                        vErrors = [err602];
                                      } else {
                                        vErrors.push(err602);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data205.workerId !== void 0) {
                                    if (typeof data205.workerId !== "string") {
                                      const err603 = { instancePath: instancePath + "/source/workerId", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err603];
                                      } else {
                                        vErrors.push(err603);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data205.generation !== void 0) {
                                    if (typeof data205.generation !== "string") {
                                      const err604 = { instancePath: instancePath + "/source/generation", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err604];
                                      } else {
                                        vErrors.push(err604);
                                      }
                                      errors++;
                                    }
                                  }
                                } else {
                                  const err605 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                  if (vErrors === null) {
                                    vErrors = [err605];
                                  } else {
                                    vErrors.push(err605);
                                  }
                                  errors++;
                                }
                                var _valid14 = _errs593 === errors;
                                valid97 = valid97 || _valid14;
                                if (!valid97) {
                                  const _errs602 = errors;
                                  if (data205 && typeof data205 == "object" && !Array.isArray(data205)) {
                                    if (data205.role === void 0) {
                                      const err606 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                      if (vErrors === null) {
                                        vErrors = [err606];
                                      } else {
                                        vErrors.push(err606);
                                      }
                                      errors++;
                                    }
                                    if (data205.externalId === void 0) {
                                      const err607 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "externalId" }, message: "must have required property 'externalId'" };
                                      if (vErrors === null) {
                                        vErrors = [err607];
                                      } else {
                                        vErrors.push(err607);
                                      }
                                      errors++;
                                    }
                                    for (const key60 in data205) {
                                      if (!(key60 === "role" || key60 === "externalId")) {
                                        const err608 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key60 }, message: "must NOT have additional properties" };
                                        if (vErrors === null) {
                                          vErrors = [err608];
                                        } else {
                                          vErrors.push(err608);
                                        }
                                        errors++;
                                      }
                                    }
                                    if (data205.role !== void 0) {
                                      let data209 = data205.role;
                                      if (typeof data209 !== "string") {
                                        const err609 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                        if (vErrors === null) {
                                          vErrors = [err609];
                                        } else {
                                          vErrors.push(err609);
                                        }
                                        errors++;
                                      }
                                      if ("external" !== data209) {
                                        const err610 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/const", keyword: "const", params: { allowedValue: "external" }, message: "must be equal to constant" };
                                        if (vErrors === null) {
                                          vErrors = [err610];
                                        } else {
                                          vErrors.push(err610);
                                        }
                                        errors++;
                                      }
                                    }
                                    if (data205.externalId !== void 0) {
                                      if (typeof data205.externalId !== "string") {
                                        const err611 = { instancePath: instancePath + "/source/externalId", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/externalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                        if (vErrors === null) {
                                          vErrors = [err611];
                                        } else {
                                          vErrors.push(err611);
                                        }
                                        errors++;
                                      }
                                    }
                                  } else {
                                    const err612 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                    if (vErrors === null) {
                                      vErrors = [err612];
                                    } else {
                                      vErrors.push(err612);
                                    }
                                    errors++;
                                  }
                                  var _valid14 = _errs602 === errors;
                                  valid97 = valid97 || _valid14;
                                  if (!valid97) {
                                    const _errs609 = errors;
                                    if (data205 && typeof data205 == "object" && !Array.isArray(data205)) {
                                      if (data205.role === void 0) {
                                        const err613 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                        if (vErrors === null) {
                                          vErrors = [err613];
                                        } else {
                                          vErrors.push(err613);
                                        }
                                        errors++;
                                      }
                                      for (const key61 in data205) {
                                        if (!(key61 === "role")) {
                                          const err614 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key61 }, message: "must NOT have additional properties" };
                                          if (vErrors === null) {
                                            vErrors = [err614];
                                          } else {
                                            vErrors.push(err614);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data205.role !== void 0) {
                                        let data211 = data205.role;
                                        if (typeof data211 !== "string") {
                                          const err615 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err615];
                                          } else {
                                            vErrors.push(err615);
                                          }
                                          errors++;
                                        }
                                        if ("supervisor" !== data211) {
                                          const err616 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/const", keyword: "const", params: { allowedValue: "supervisor" }, message: "must be equal to constant" };
                                          if (vErrors === null) {
                                            vErrors = [err616];
                                          } else {
                                            vErrors.push(err616);
                                          }
                                          errors++;
                                        }
                                      }
                                    } else {
                                      const err617 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                      if (vErrors === null) {
                                        vErrors = [err617];
                                      } else {
                                        vErrors.push(err617);
                                      }
                                      errors++;
                                    }
                                    var _valid14 = _errs609 === errors;
                                    valid97 = valid97 || _valid14;
                                  }
                                }
                                if (!valid97) {
                                  const err618 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                                  if (vErrors === null) {
                                    vErrors = [err618];
                                  } else {
                                    vErrors.push(err618);
                                  }
                                  errors++;
                                } else {
                                  errors = _errs592;
                                  if (vErrors !== null) {
                                    if (_errs592) {
                                      vErrors.length = _errs592;
                                    } else {
                                      vErrors = null;
                                    }
                                  }
                                }
                              }
                              if (data.target !== void 0) {
                                let data212 = data.target;
                                if (typeof data212 !== "string") {
                                  const err619 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err619];
                                  } else {
                                    vErrors.push(err619);
                                  }
                                  errors++;
                                }
                                if (!(data212 === "supervisor" || data212 === "worker")) {
                                  const err620 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
                                  if (vErrors === null) {
                                    vErrors = [err620];
                                  } else {
                                    vErrors.push(err620);
                                  }
                                  errors++;
                                }
                              }
                              if (data.payload !== void 0) {
                                let data213 = data.payload;
                                if (data213 && typeof data213 == "object" && !Array.isArray(data213)) {
                                  if (data213.action === void 0) {
                                    const err621 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/11/properties/payload/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                                    if (vErrors === null) {
                                      vErrors = [err621];
                                    } else {
                                      vErrors.push(err621);
                                    }
                                    errors++;
                                  }
                                  if (data213.runId === void 0) {
                                    const err622 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/11/properties/payload/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                                    if (vErrors === null) {
                                      vErrors = [err622];
                                    } else {
                                      vErrors.push(err622);
                                    }
                                    errors++;
                                  }
                                  if (data213.content === void 0) {
                                    const err623 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/11/properties/payload/required", keyword: "required", params: { missingProperty: "content" }, message: "must have required property 'content'" };
                                    if (vErrors === null) {
                                      vErrors = [err623];
                                    } else {
                                      vErrors.push(err623);
                                    }
                                    errors++;
                                  }
                                  for (const key62 in data213) {
                                    if (!(key62 === "action" || key62 === "textAttachments" || key62 === "textAttachmentsDigest" || key62 === "skillSelection" || key62 === "runId" || key62 === "content" || key62 === "reasoningEffort" || key62 === "purpose")) {
                                      const err624 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/11/properties/payload/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key62 }, message: "must NOT have additional properties" };
                                      if (vErrors === null) {
                                        vErrors = [err624];
                                      } else {
                                        vErrors.push(err624);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data213.action !== void 0) {
                                    let data214 = data213.action;
                                    if (typeof data214 !== "string") {
                                      const err625 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/11/properties/payload/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err625];
                                      } else {
                                        vErrors.push(err625);
                                      }
                                      errors++;
                                    }
                                    if ("continue" !== data214) {
                                      const err626 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/11/properties/payload/properties/action/const", keyword: "const", params: { allowedValue: "continue" }, message: "must be equal to constant" };
                                      if (vErrors === null) {
                                        vErrors = [err626];
                                      } else {
                                        vErrors.push(err626);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data213.textAttachments !== void 0) {
                                    let data215 = data213.textAttachments;
                                    if (Array.isArray(data215)) {
                                      if (data215.length > 4) {
                                        const err627 = { instancePath: instancePath + "/payload/textAttachments", schemaPath: "#/anyOf/11/properties/payload/properties/textAttachments/maxItems", keyword: "maxItems", params: { limit: 4 }, message: "must NOT have more than 4 items" };
                                        if (vErrors === null) {
                                          vErrors = [err627];
                                        } else {
                                          vErrors.push(err627);
                                        }
                                        errors++;
                                      }
                                      if (data215.length < 1) {
                                        const err628 = { instancePath: instancePath + "/payload/textAttachments", schemaPath: "#/anyOf/11/properties/payload/properties/textAttachments/minItems", keyword: "minItems", params: { limit: 1 }, message: "must NOT have fewer than 1 items" };
                                        if (vErrors === null) {
                                          vErrors = [err628];
                                        } else {
                                          vErrors.push(err628);
                                        }
                                        errors++;
                                      }
                                      const len0 = data215.length;
                                      for (let i0 = 0; i0 < len0; i0++) {
                                        if (!validate16(data215[i0], { instancePath: instancePath + "/payload/textAttachments/" + i0, parentData: data215, parentDataProperty: i0, rootData })) {
                                          vErrors = vErrors === null ? validate16.errors : vErrors.concat(validate16.errors);
                                          errors = vErrors.length;
                                        }
                                      }
                                    } else {
                                      const err629 = { instancePath: instancePath + "/payload/textAttachments", schemaPath: "#/anyOf/11/properties/payload/properties/textAttachments/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                                      if (vErrors === null) {
                                        vErrors = [err629];
                                      } else {
                                        vErrors.push(err629);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data213.textAttachmentsDigest !== void 0) {
                                    let data217 = data213.textAttachmentsDigest;
                                    if (typeof data217 === "string") {
                                      if (!pattern3.test(data217)) {
                                        const err630 = { instancePath: instancePath + "/payload/textAttachmentsDigest", schemaPath: "#/anyOf/11/properties/payload/properties/textAttachmentsDigest/pattern", keyword: "pattern", params: { pattern: "^[0-9a-f]{64}$" }, message: 'must match pattern "^[0-9a-f]{64}$"' };
                                        if (vErrors === null) {
                                          vErrors = [err630];
                                        } else {
                                          vErrors.push(err630);
                                        }
                                        errors++;
                                      }
                                    } else {
                                      const err631 = { instancePath: instancePath + "/payload/textAttachmentsDigest", schemaPath: "#/anyOf/11/properties/payload/properties/textAttachmentsDigest/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err631];
                                      } else {
                                        vErrors.push(err631);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data213.skillSelection !== void 0) {
                                    let data218 = data213.skillSelection;
                                    const _errs628 = errors;
                                    let valid105 = false;
                                    const _errs629 = errors;
                                    if (data218 && typeof data218 == "object" && !Array.isArray(data218)) {
                                      if (data218.id === void 0) {
                                        const err632 = { instancePath: instancePath + "/payload/skillSelection", schemaPath: "#/definitions/SkillSelection/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                                        if (vErrors === null) {
                                          vErrors = [err632];
                                        } else {
                                          vErrors.push(err632);
                                        }
                                        errors++;
                                      }
                                      if (data218.version === void 0) {
                                        const err633 = { instancePath: instancePath + "/payload/skillSelection", schemaPath: "#/definitions/SkillSelection/required", keyword: "required", params: { missingProperty: "version" }, message: "must have required property 'version'" };
                                        if (vErrors === null) {
                                          vErrors = [err633];
                                        } else {
                                          vErrors.push(err633);
                                        }
                                        errors++;
                                      }
                                      for (const key63 in data218) {
                                        if (!(key63 === "id" || key63 === "version")) {
                                          const err634 = { instancePath: instancePath + "/payload/skillSelection", schemaPath: "#/definitions/SkillSelection/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key63 }, message: "must NOT have additional properties" };
                                          if (vErrors === null) {
                                            vErrors = [err634];
                                          } else {
                                            vErrors.push(err634);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data218.id !== void 0) {
                                        let data219 = data218.id;
                                        if (typeof data219 === "string") {
                                          if (!pattern0.test(data219)) {
                                            const err635 = { instancePath: instancePath + "/payload/skillSelection/id", schemaPath: "#/definitions/SkillSelection/properties/id/pattern", keyword: "pattern", params: { pattern: "^(?:global|project):(?=[a-z0-9-]{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$" }, message: 'must match pattern "^(?:global|project):(?=[a-z0-9-]{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$"' };
                                            if (vErrors === null) {
                                              vErrors = [err635];
                                            } else {
                                              vErrors.push(err635);
                                            }
                                            errors++;
                                          }
                                        } else {
                                          const err636 = { instancePath: instancePath + "/payload/skillSelection/id", schemaPath: "#/definitions/SkillSelection/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err636];
                                          } else {
                                            vErrors.push(err636);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data218.version !== void 0) {
                                        let data220 = data218.version;
                                        if (typeof data220 === "string") {
                                          if (!pattern1.test(data220)) {
                                            const err637 = { instancePath: instancePath + "/payload/skillSelection/version", schemaPath: "#/definitions/SkillSelection/properties/version/pattern", keyword: "pattern", params: { pattern: "^[a-f0-9]{64}$" }, message: 'must match pattern "^[a-f0-9]{64}$"' };
                                            if (vErrors === null) {
                                              vErrors = [err637];
                                            } else {
                                              vErrors.push(err637);
                                            }
                                            errors++;
                                          }
                                        } else {
                                          const err638 = { instancePath: instancePath + "/payload/skillSelection/version", schemaPath: "#/definitions/SkillSelection/properties/version/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err638];
                                          } else {
                                            vErrors.push(err638);
                                          }
                                          errors++;
                                        }
                                      }
                                    } else {
                                      const err639 = { instancePath: instancePath + "/payload/skillSelection", schemaPath: "#/definitions/SkillSelection/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                      if (vErrors === null) {
                                        vErrors = [err639];
                                      } else {
                                        vErrors.push(err639);
                                      }
                                      errors++;
                                    }
                                    var _valid15 = _errs629 === errors;
                                    valid105 = valid105 || _valid15;
                                    if (!valid105) {
                                      const _errs637 = errors;
                                      if (data218 !== null) {
                                        const err640 = { instancePath: instancePath + "/payload/skillSelection", schemaPath: "#/anyOf/11/properties/payload/properties/skillSelection/anyOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
                                        if (vErrors === null) {
                                          vErrors = [err640];
                                        } else {
                                          vErrors.push(err640);
                                        }
                                        errors++;
                                      }
                                      var _valid15 = _errs637 === errors;
                                      valid105 = valid105 || _valid15;
                                    }
                                    if (!valid105) {
                                      const err641 = { instancePath: instancePath + "/payload/skillSelection", schemaPath: "#/anyOf/11/properties/payload/properties/skillSelection/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                                      if (vErrors === null) {
                                        vErrors = [err641];
                                      } else {
                                        vErrors.push(err641);
                                      }
                                      errors++;
                                    } else {
                                      errors = _errs628;
                                      if (vErrors !== null) {
                                        if (_errs628) {
                                          vErrors.length = _errs628;
                                        } else {
                                          vErrors = null;
                                        }
                                      }
                                    }
                                  }
                                  if (data213.runId !== void 0) {
                                    if (typeof data213.runId !== "string") {
                                      const err642 = { instancePath: instancePath + "/payload/runId", schemaPath: "#/anyOf/11/properties/payload/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err642];
                                      } else {
                                        vErrors.push(err642);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data213.content !== void 0) {
                                    if (typeof data213.content !== "string") {
                                      const err643 = { instancePath: instancePath + "/payload/content", schemaPath: "#/anyOf/11/properties/payload/properties/content/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err643];
                                      } else {
                                        vErrors.push(err643);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data213.reasoningEffort !== void 0) {
                                    let data223 = data213.reasoningEffort;
                                    if (typeof data223 !== "string") {
                                      const err644 = { instancePath: instancePath + "/payload/reasoningEffort", schemaPath: "#/anyOf/11/properties/payload/properties/reasoningEffort/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err644];
                                      } else {
                                        vErrors.push(err644);
                                      }
                                      errors++;
                                    }
                                    if (!(data223 === "none" || data223 === "low" || data223 === "medium" || data223 === "high" || data223 === "xhigh" || data223 === "max")) {
                                      const err645 = { instancePath: instancePath + "/payload/reasoningEffort", schemaPath: "#/anyOf/11/properties/payload/properties/reasoningEffort/enum", keyword: "enum", params: { allowedValues: schema12.anyOf[11].properties.payload.properties.reasoningEffort.enum }, message: "must be equal to one of the allowed values" };
                                      if (vErrors === null) {
                                        vErrors = [err645];
                                      } else {
                                        vErrors.push(err645);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data213.purpose !== void 0) {
                                    let data224 = data213.purpose;
                                    if (typeof data224 !== "string") {
                                      const err646 = { instancePath: instancePath + "/payload/purpose", schemaPath: "#/anyOf/11/properties/payload/properties/purpose/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err646];
                                      } else {
                                        vErrors.push(err646);
                                      }
                                      errors++;
                                    }
                                    if (!(data224 === "spec" || data224 === "architecture-proposal")) {
                                      const err647 = { instancePath: instancePath + "/payload/purpose", schemaPath: "#/anyOf/11/properties/payload/properties/purpose/enum", keyword: "enum", params: { allowedValues: schema12.anyOf[11].properties.payload.properties.purpose.enum }, message: "must be equal to one of the allowed values" };
                                      if (vErrors === null) {
                                        vErrors = [err647];
                                      } else {
                                        vErrors.push(err647);
                                      }
                                      errors++;
                                    }
                                  }
                                } else {
                                  const err648 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/11/properties/payload/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                  if (vErrors === null) {
                                    vErrors = [err648];
                                  } else {
                                    vErrors.push(err648);
                                  }
                                  errors++;
                                }
                              }
                              if (data.sentAt !== void 0) {
                                if (typeof data.sentAt !== "string") {
                                  const err649 = { instancePath: instancePath + "/sentAt", schemaPath: "#/anyOf/11/properties/sentAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err649];
                                  } else {
                                    vErrors.push(err649);
                                  }
                                  errors++;
                                }
                              }
                              if (data.goalId !== void 0) {
                                if (typeof data.goalId !== "string") {
                                  const err650 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/11/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err650];
                                  } else {
                                    vErrors.push(err650);
                                  }
                                  errors++;
                                }
                              }
                              if (data.replyTo !== void 0) {
                                if (typeof data.replyTo !== "string") {
                                  const err651 = { instancePath: instancePath + "/replyTo", schemaPath: "#/anyOf/11/properties/replyTo/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err651];
                                  } else {
                                    vErrors.push(err651);
                                  }
                                  errors++;
                                }
                              }
                            } else {
                              const err652 = { instancePath, schemaPath: "#/anyOf/11/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                              if (vErrors === null) {
                                vErrors = [err652];
                              } else {
                                vErrors.push(err652);
                              }
                              errors++;
                            }
                            var _valid0 = _errs581 === errors;
                            valid0 = valid0 || _valid0;
                            if (!valid0) {
                              const _errs653 = errors;
                              if (data && typeof data == "object" && !Array.isArray(data)) {
                                if (data.id === void 0) {
                                  const err653 = { instancePath, schemaPath: "#/anyOf/12/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                                  if (vErrors === null) {
                                    vErrors = [err653];
                                  } else {
                                    vErrors.push(err653);
                                  }
                                  errors++;
                                }
                                if (data.name === void 0) {
                                  const err654 = { instancePath, schemaPath: "#/anyOf/12/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                                  if (vErrors === null) {
                                    vErrors = [err654];
                                  } else {
                                    vErrors.push(err654);
                                  }
                                  errors++;
                                }
                                if (data.type === void 0) {
                                  const err655 = { instancePath, schemaPath: "#/anyOf/12/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                                  if (vErrors === null) {
                                    vErrors = [err655];
                                  } else {
                                    vErrors.push(err655);
                                  }
                                  errors++;
                                }
                                if (data.source === void 0) {
                                  const err656 = { instancePath, schemaPath: "#/anyOf/12/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
                                  if (vErrors === null) {
                                    vErrors = [err656];
                                  } else {
                                    vErrors.push(err656);
                                  }
                                  errors++;
                                }
                                if (data.target === void 0) {
                                  const err657 = { instancePath, schemaPath: "#/anyOf/12/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
                                  if (vErrors === null) {
                                    vErrors = [err657];
                                  } else {
                                    vErrors.push(err657);
                                  }
                                  errors++;
                                }
                                if (data.payload === void 0) {
                                  const err658 = { instancePath, schemaPath: "#/anyOf/12/required", keyword: "required", params: { missingProperty: "payload" }, message: "must have required property 'payload'" };
                                  if (vErrors === null) {
                                    vErrors = [err658];
                                  } else {
                                    vErrors.push(err658);
                                  }
                                  errors++;
                                }
                                if (data.sentAt === void 0) {
                                  const err659 = { instancePath, schemaPath: "#/anyOf/12/required", keyword: "required", params: { missingProperty: "sentAt" }, message: "must have required property 'sentAt'" };
                                  if (vErrors === null) {
                                    vErrors = [err659];
                                  } else {
                                    vErrors.push(err659);
                                  }
                                  errors++;
                                }
                                for (const key64 in data) {
                                  if (!(key64 === "id" || key64 === "name" || key64 === "type" || key64 === "source" || key64 === "target" || key64 === "payload" || key64 === "sentAt")) {
                                    const err660 = { instancePath, schemaPath: "#/anyOf/12/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key64 }, message: "must NOT have additional properties" };
                                    if (vErrors === null) {
                                      vErrors = [err660];
                                    } else {
                                      vErrors.push(err660);
                                    }
                                    errors++;
                                  }
                                }
                                if (data.id !== void 0) {
                                  if (typeof data.id !== "string") {
                                    const err661 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/12/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err661];
                                    } else {
                                      vErrors.push(err661);
                                    }
                                    errors++;
                                  }
                                }
                                if (data.name !== void 0) {
                                  if (typeof data.name !== "string") {
                                    const err662 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/12/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err662];
                                    } else {
                                      vErrors.push(err662);
                                    }
                                    errors++;
                                  }
                                }
                                if (data.type !== void 0) {
                                  let data230 = data.type;
                                  if (typeof data230 !== "string") {
                                    const err663 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/12/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err663];
                                    } else {
                                      vErrors.push(err663);
                                    }
                                    errors++;
                                  }
                                  if ("lifecycle" !== data230) {
                                    const err664 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/12/properties/type/const", keyword: "const", params: { allowedValue: "lifecycle" }, message: "must be equal to constant" };
                                    if (vErrors === null) {
                                      vErrors = [err664];
                                    } else {
                                      vErrors.push(err664);
                                    }
                                    errors++;
                                  }
                                }
                                if (data.source !== void 0) {
                                  let data231 = data.source;
                                  const _errs664 = errors;
                                  let valid110 = false;
                                  const _errs665 = errors;
                                  if (data231 && typeof data231 == "object" && !Array.isArray(data231)) {
                                    if (data231.role === void 0) {
                                      const err665 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                      if (vErrors === null) {
                                        vErrors = [err665];
                                      } else {
                                        vErrors.push(err665);
                                      }
                                      errors++;
                                    }
                                    if (data231.workerId === void 0) {
                                      const err666 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
                                      if (vErrors === null) {
                                        vErrors = [err666];
                                      } else {
                                        vErrors.push(err666);
                                      }
                                      errors++;
                                    }
                                    if (data231.generation === void 0) {
                                      const err667 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                                      if (vErrors === null) {
                                        vErrors = [err667];
                                      } else {
                                        vErrors.push(err667);
                                      }
                                      errors++;
                                    }
                                    for (const key65 in data231) {
                                      if (!(key65 === "role" || key65 === "workerId" || key65 === "generation")) {
                                        const err668 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key65 }, message: "must NOT have additional properties" };
                                        if (vErrors === null) {
                                          vErrors = [err668];
                                        } else {
                                          vErrors.push(err668);
                                        }
                                        errors++;
                                      }
                                    }
                                    if (data231.role !== void 0) {
                                      let data232 = data231.role;
                                      if (typeof data232 !== "string") {
                                        const err669 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                        if (vErrors === null) {
                                          vErrors = [err669];
                                        } else {
                                          vErrors.push(err669);
                                        }
                                        errors++;
                                      }
                                      if ("worker" !== data232) {
                                        const err670 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/const", keyword: "const", params: { allowedValue: "worker" }, message: "must be equal to constant" };
                                        if (vErrors === null) {
                                          vErrors = [err670];
                                        } else {
                                          vErrors.push(err670);
                                        }
                                        errors++;
                                      }
                                    }
                                    if (data231.workerId !== void 0) {
                                      if (typeof data231.workerId !== "string") {
                                        const err671 = { instancePath: instancePath + "/source/workerId", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                        if (vErrors === null) {
                                          vErrors = [err671];
                                        } else {
                                          vErrors.push(err671);
                                        }
                                        errors++;
                                      }
                                    }
                                    if (data231.generation !== void 0) {
                                      if (typeof data231.generation !== "string") {
                                        const err672 = { instancePath: instancePath + "/source/generation", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                        if (vErrors === null) {
                                          vErrors = [err672];
                                        } else {
                                          vErrors.push(err672);
                                        }
                                        errors++;
                                      }
                                    }
                                  } else {
                                    const err673 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                    if (vErrors === null) {
                                      vErrors = [err673];
                                    } else {
                                      vErrors.push(err673);
                                    }
                                    errors++;
                                  }
                                  var _valid16 = _errs665 === errors;
                                  valid110 = valid110 || _valid16;
                                  if (!valid110) {
                                    const _errs674 = errors;
                                    if (data231 && typeof data231 == "object" && !Array.isArray(data231)) {
                                      if (data231.role === void 0) {
                                        const err674 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                        if (vErrors === null) {
                                          vErrors = [err674];
                                        } else {
                                          vErrors.push(err674);
                                        }
                                        errors++;
                                      }
                                      if (data231.externalId === void 0) {
                                        const err675 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "externalId" }, message: "must have required property 'externalId'" };
                                        if (vErrors === null) {
                                          vErrors = [err675];
                                        } else {
                                          vErrors.push(err675);
                                        }
                                        errors++;
                                      }
                                      for (const key66 in data231) {
                                        if (!(key66 === "role" || key66 === "externalId")) {
                                          const err676 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key66 }, message: "must NOT have additional properties" };
                                          if (vErrors === null) {
                                            vErrors = [err676];
                                          } else {
                                            vErrors.push(err676);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data231.role !== void 0) {
                                        let data235 = data231.role;
                                        if (typeof data235 !== "string") {
                                          const err677 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err677];
                                          } else {
                                            vErrors.push(err677);
                                          }
                                          errors++;
                                        }
                                        if ("external" !== data235) {
                                          const err678 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/const", keyword: "const", params: { allowedValue: "external" }, message: "must be equal to constant" };
                                          if (vErrors === null) {
                                            vErrors = [err678];
                                          } else {
                                            vErrors.push(err678);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data231.externalId !== void 0) {
                                        if (typeof data231.externalId !== "string") {
                                          const err679 = { instancePath: instancePath + "/source/externalId", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/externalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err679];
                                          } else {
                                            vErrors.push(err679);
                                          }
                                          errors++;
                                        }
                                      }
                                    } else {
                                      const err680 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                      if (vErrors === null) {
                                        vErrors = [err680];
                                      } else {
                                        vErrors.push(err680);
                                      }
                                      errors++;
                                    }
                                    var _valid16 = _errs674 === errors;
                                    valid110 = valid110 || _valid16;
                                    if (!valid110) {
                                      const _errs681 = errors;
                                      if (data231 && typeof data231 == "object" && !Array.isArray(data231)) {
                                        if (data231.role === void 0) {
                                          const err681 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                          if (vErrors === null) {
                                            vErrors = [err681];
                                          } else {
                                            vErrors.push(err681);
                                          }
                                          errors++;
                                        }
                                        for (const key67 in data231) {
                                          if (!(key67 === "role")) {
                                            const err682 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key67 }, message: "must NOT have additional properties" };
                                            if (vErrors === null) {
                                              vErrors = [err682];
                                            } else {
                                              vErrors.push(err682);
                                            }
                                            errors++;
                                          }
                                        }
                                        if (data231.role !== void 0) {
                                          let data237 = data231.role;
                                          if (typeof data237 !== "string") {
                                            const err683 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                            if (vErrors === null) {
                                              vErrors = [err683];
                                            } else {
                                              vErrors.push(err683);
                                            }
                                            errors++;
                                          }
                                          if ("supervisor" !== data237) {
                                            const err684 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/const", keyword: "const", params: { allowedValue: "supervisor" }, message: "must be equal to constant" };
                                            if (vErrors === null) {
                                              vErrors = [err684];
                                            } else {
                                              vErrors.push(err684);
                                            }
                                            errors++;
                                          }
                                        }
                                      } else {
                                        const err685 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                        if (vErrors === null) {
                                          vErrors = [err685];
                                        } else {
                                          vErrors.push(err685);
                                        }
                                        errors++;
                                      }
                                      var _valid16 = _errs681 === errors;
                                      valid110 = valid110 || _valid16;
                                    }
                                  }
                                  if (!valid110) {
                                    const err686 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                                    if (vErrors === null) {
                                      vErrors = [err686];
                                    } else {
                                      vErrors.push(err686);
                                    }
                                    errors++;
                                  } else {
                                    errors = _errs664;
                                    if (vErrors !== null) {
                                      if (_errs664) {
                                        vErrors.length = _errs664;
                                      } else {
                                        vErrors = null;
                                      }
                                    }
                                  }
                                }
                                if (data.target !== void 0) {
                                  let data238 = data.target;
                                  if (typeof data238 !== "string") {
                                    const err687 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err687];
                                    } else {
                                      vErrors.push(err687);
                                    }
                                    errors++;
                                  }
                                  if (!(data238 === "supervisor" || data238 === "worker")) {
                                    const err688 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
                                    if (vErrors === null) {
                                      vErrors = [err688];
                                    } else {
                                      vErrors.push(err688);
                                    }
                                    errors++;
                                  }
                                }
                                if (data.payload !== void 0) {
                                  let data239 = data.payload;
                                  if (data239 && typeof data239 == "object" && !Array.isArray(data239)) {
                                    if (data239.action === void 0) {
                                      const err689 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/12/properties/payload/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                                      if (vErrors === null) {
                                        vErrors = [err689];
                                      } else {
                                        vErrors.push(err689);
                                      }
                                      errors++;
                                    }
                                    for (const key68 in data239) {
                                      if (!(key68 === "action")) {
                                        const err690 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/12/properties/payload/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key68 }, message: "must NOT have additional properties" };
                                        if (vErrors === null) {
                                          vErrors = [err690];
                                        } else {
                                          vErrors.push(err690);
                                        }
                                        errors++;
                                      }
                                    }
                                    if (data239.action !== void 0) {
                                      let data240 = data239.action;
                                      if (typeof data240 !== "string") {
                                        const err691 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/12/properties/payload/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                        if (vErrors === null) {
                                          vErrors = [err691];
                                        } else {
                                          vErrors.push(err691);
                                        }
                                        errors++;
                                      }
                                      if ("started" !== data240) {
                                        const err692 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/12/properties/payload/properties/action/const", keyword: "const", params: { allowedValue: "started" }, message: "must be equal to constant" };
                                        if (vErrors === null) {
                                          vErrors = [err692];
                                        } else {
                                          vErrors.push(err692);
                                        }
                                        errors++;
                                      }
                                    }
                                  } else {
                                    const err693 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/12/properties/payload/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                    if (vErrors === null) {
                                      vErrors = [err693];
                                    } else {
                                      vErrors.push(err693);
                                    }
                                    errors++;
                                  }
                                }
                                if (data.sentAt !== void 0) {
                                  if (typeof data.sentAt !== "string") {
                                    const err694 = { instancePath: instancePath + "/sentAt", schemaPath: "#/anyOf/12/properties/sentAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err694];
                                    } else {
                                      vErrors.push(err694);
                                    }
                                    errors++;
                                  }
                                }
                              } else {
                                const err695 = { instancePath, schemaPath: "#/anyOf/12/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                if (vErrors === null) {
                                  vErrors = [err695];
                                } else {
                                  vErrors.push(err695);
                                }
                                errors++;
                              }
                              var _valid0 = _errs653 === errors;
                              valid0 = valid0 || _valid0;
                              if (!valid0) {
                                const _errs696 = errors;
                                if (data && typeof data == "object" && !Array.isArray(data)) {
                                  if (data.id === void 0) {
                                    const err696 = { instancePath, schemaPath: "#/anyOf/13/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                                    if (vErrors === null) {
                                      vErrors = [err696];
                                    } else {
                                      vErrors.push(err696);
                                    }
                                    errors++;
                                  }
                                  if (data.name === void 0) {
                                    const err697 = { instancePath, schemaPath: "#/anyOf/13/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                                    if (vErrors === null) {
                                      vErrors = [err697];
                                    } else {
                                      vErrors.push(err697);
                                    }
                                    errors++;
                                  }
                                  if (data.type === void 0) {
                                    const err698 = { instancePath, schemaPath: "#/anyOf/13/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                                    if (vErrors === null) {
                                      vErrors = [err698];
                                    } else {
                                      vErrors.push(err698);
                                    }
                                    errors++;
                                  }
                                  if (data.source === void 0) {
                                    const err699 = { instancePath, schemaPath: "#/anyOf/13/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
                                    if (vErrors === null) {
                                      vErrors = [err699];
                                    } else {
                                      vErrors.push(err699);
                                    }
                                    errors++;
                                  }
                                  if (data.target === void 0) {
                                    const err700 = { instancePath, schemaPath: "#/anyOf/13/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
                                    if (vErrors === null) {
                                      vErrors = [err700];
                                    } else {
                                      vErrors.push(err700);
                                    }
                                    errors++;
                                  }
                                  if (data.payload === void 0) {
                                    const err701 = { instancePath, schemaPath: "#/anyOf/13/required", keyword: "required", params: { missingProperty: "payload" }, message: "must have required property 'payload'" };
                                    if (vErrors === null) {
                                      vErrors = [err701];
                                    } else {
                                      vErrors.push(err701);
                                    }
                                    errors++;
                                  }
                                  if (data.sentAt === void 0) {
                                    const err702 = { instancePath, schemaPath: "#/anyOf/13/required", keyword: "required", params: { missingProperty: "sentAt" }, message: "must have required property 'sentAt'" };
                                    if (vErrors === null) {
                                      vErrors = [err702];
                                    } else {
                                      vErrors.push(err702);
                                    }
                                    errors++;
                                  }
                                  for (const key69 in data) {
                                    if (!(key69 === "id" || key69 === "name" || key69 === "type" || key69 === "source" || key69 === "target" || key69 === "payload" || key69 === "sentAt")) {
                                      const err703 = { instancePath, schemaPath: "#/anyOf/13/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key69 }, message: "must NOT have additional properties" };
                                      if (vErrors === null) {
                                        vErrors = [err703];
                                      } else {
                                        vErrors.push(err703);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data.id !== void 0) {
                                    if (typeof data.id !== "string") {
                                      const err704 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/13/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err704];
                                      } else {
                                        vErrors.push(err704);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data.name !== void 0) {
                                    if (typeof data.name !== "string") {
                                      const err705 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/13/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err705];
                                      } else {
                                        vErrors.push(err705);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data.type !== void 0) {
                                    let data244 = data.type;
                                    if (typeof data244 !== "string") {
                                      const err706 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/13/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err706];
                                      } else {
                                        vErrors.push(err706);
                                      }
                                      errors++;
                                    }
                                    if ("lifecycle" !== data244) {
                                      const err707 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/13/properties/type/const", keyword: "const", params: { allowedValue: "lifecycle" }, message: "must be equal to constant" };
                                      if (vErrors === null) {
                                        vErrors = [err707];
                                      } else {
                                        vErrors.push(err707);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data.source !== void 0) {
                                    let data245 = data.source;
                                    const _errs707 = errors;
                                    let valid118 = false;
                                    const _errs708 = errors;
                                    if (data245 && typeof data245 == "object" && !Array.isArray(data245)) {
                                      if (data245.role === void 0) {
                                        const err708 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                        if (vErrors === null) {
                                          vErrors = [err708];
                                        } else {
                                          vErrors.push(err708);
                                        }
                                        errors++;
                                      }
                                      if (data245.workerId === void 0) {
                                        const err709 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
                                        if (vErrors === null) {
                                          vErrors = [err709];
                                        } else {
                                          vErrors.push(err709);
                                        }
                                        errors++;
                                      }
                                      if (data245.generation === void 0) {
                                        const err710 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                                        if (vErrors === null) {
                                          vErrors = [err710];
                                        } else {
                                          vErrors.push(err710);
                                        }
                                        errors++;
                                      }
                                      for (const key70 in data245) {
                                        if (!(key70 === "role" || key70 === "workerId" || key70 === "generation")) {
                                          const err711 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key70 }, message: "must NOT have additional properties" };
                                          if (vErrors === null) {
                                            vErrors = [err711];
                                          } else {
                                            vErrors.push(err711);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data245.role !== void 0) {
                                        let data246 = data245.role;
                                        if (typeof data246 !== "string") {
                                          const err712 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err712];
                                          } else {
                                            vErrors.push(err712);
                                          }
                                          errors++;
                                        }
                                        if ("worker" !== data246) {
                                          const err713 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/const", keyword: "const", params: { allowedValue: "worker" }, message: "must be equal to constant" };
                                          if (vErrors === null) {
                                            vErrors = [err713];
                                          } else {
                                            vErrors.push(err713);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data245.workerId !== void 0) {
                                        if (typeof data245.workerId !== "string") {
                                          const err714 = { instancePath: instancePath + "/source/workerId", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err714];
                                          } else {
                                            vErrors.push(err714);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data245.generation !== void 0) {
                                        if (typeof data245.generation !== "string") {
                                          const err715 = { instancePath: instancePath + "/source/generation", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err715];
                                          } else {
                                            vErrors.push(err715);
                                          }
                                          errors++;
                                        }
                                      }
                                    } else {
                                      const err716 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                      if (vErrors === null) {
                                        vErrors = [err716];
                                      } else {
                                        vErrors.push(err716);
                                      }
                                      errors++;
                                    }
                                    var _valid17 = _errs708 === errors;
                                    valid118 = valid118 || _valid17;
                                    if (!valid118) {
                                      const _errs717 = errors;
                                      if (data245 && typeof data245 == "object" && !Array.isArray(data245)) {
                                        if (data245.role === void 0) {
                                          const err717 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                          if (vErrors === null) {
                                            vErrors = [err717];
                                          } else {
                                            vErrors.push(err717);
                                          }
                                          errors++;
                                        }
                                        if (data245.externalId === void 0) {
                                          const err718 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "externalId" }, message: "must have required property 'externalId'" };
                                          if (vErrors === null) {
                                            vErrors = [err718];
                                          } else {
                                            vErrors.push(err718);
                                          }
                                          errors++;
                                        }
                                        for (const key71 in data245) {
                                          if (!(key71 === "role" || key71 === "externalId")) {
                                            const err719 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key71 }, message: "must NOT have additional properties" };
                                            if (vErrors === null) {
                                              vErrors = [err719];
                                            } else {
                                              vErrors.push(err719);
                                            }
                                            errors++;
                                          }
                                        }
                                        if (data245.role !== void 0) {
                                          let data249 = data245.role;
                                          if (typeof data249 !== "string") {
                                            const err720 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                            if (vErrors === null) {
                                              vErrors = [err720];
                                            } else {
                                              vErrors.push(err720);
                                            }
                                            errors++;
                                          }
                                          if ("external" !== data249) {
                                            const err721 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/const", keyword: "const", params: { allowedValue: "external" }, message: "must be equal to constant" };
                                            if (vErrors === null) {
                                              vErrors = [err721];
                                            } else {
                                              vErrors.push(err721);
                                            }
                                            errors++;
                                          }
                                        }
                                        if (data245.externalId !== void 0) {
                                          if (typeof data245.externalId !== "string") {
                                            const err722 = { instancePath: instancePath + "/source/externalId", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/externalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                            if (vErrors === null) {
                                              vErrors = [err722];
                                            } else {
                                              vErrors.push(err722);
                                            }
                                            errors++;
                                          }
                                        }
                                      } else {
                                        const err723 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                        if (vErrors === null) {
                                          vErrors = [err723];
                                        } else {
                                          vErrors.push(err723);
                                        }
                                        errors++;
                                      }
                                      var _valid17 = _errs717 === errors;
                                      valid118 = valid118 || _valid17;
                                      if (!valid118) {
                                        const _errs724 = errors;
                                        if (data245 && typeof data245 == "object" && !Array.isArray(data245)) {
                                          if (data245.role === void 0) {
                                            const err724 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                            if (vErrors === null) {
                                              vErrors = [err724];
                                            } else {
                                              vErrors.push(err724);
                                            }
                                            errors++;
                                          }
                                          for (const key72 in data245) {
                                            if (!(key72 === "role")) {
                                              const err725 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key72 }, message: "must NOT have additional properties" };
                                              if (vErrors === null) {
                                                vErrors = [err725];
                                              } else {
                                                vErrors.push(err725);
                                              }
                                              errors++;
                                            }
                                          }
                                          if (data245.role !== void 0) {
                                            let data251 = data245.role;
                                            if (typeof data251 !== "string") {
                                              const err726 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                              if (vErrors === null) {
                                                vErrors = [err726];
                                              } else {
                                                vErrors.push(err726);
                                              }
                                              errors++;
                                            }
                                            if ("supervisor" !== data251) {
                                              const err727 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/const", keyword: "const", params: { allowedValue: "supervisor" }, message: "must be equal to constant" };
                                              if (vErrors === null) {
                                                vErrors = [err727];
                                              } else {
                                                vErrors.push(err727);
                                              }
                                              errors++;
                                            }
                                          }
                                        } else {
                                          const err728 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                          if (vErrors === null) {
                                            vErrors = [err728];
                                          } else {
                                            vErrors.push(err728);
                                          }
                                          errors++;
                                        }
                                        var _valid17 = _errs724 === errors;
                                        valid118 = valid118 || _valid17;
                                      }
                                    }
                                    if (!valid118) {
                                      const err729 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                                      if (vErrors === null) {
                                        vErrors = [err729];
                                      } else {
                                        vErrors.push(err729);
                                      }
                                      errors++;
                                    } else {
                                      errors = _errs707;
                                      if (vErrors !== null) {
                                        if (_errs707) {
                                          vErrors.length = _errs707;
                                        } else {
                                          vErrors = null;
                                        }
                                      }
                                    }
                                  }
                                  if (data.target !== void 0) {
                                    let data252 = data.target;
                                    if (typeof data252 !== "string") {
                                      const err730 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err730];
                                      } else {
                                        vErrors.push(err730);
                                      }
                                      errors++;
                                    }
                                    if (!(data252 === "supervisor" || data252 === "worker")) {
                                      const err731 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
                                      if (vErrors === null) {
                                        vErrors = [err731];
                                      } else {
                                        vErrors.push(err731);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data.payload !== void 0) {
                                    let data253 = data.payload;
                                    if (data253 && typeof data253 == "object" && !Array.isArray(data253)) {
                                      if (data253.action === void 0) {
                                        const err732 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/13/properties/payload/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                                        if (vErrors === null) {
                                          vErrors = [err732];
                                        } else {
                                          vErrors.push(err732);
                                        }
                                        errors++;
                                      }
                                      if (data253.outcome === void 0) {
                                        const err733 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/13/properties/payload/required", keyword: "required", params: { missingProperty: "outcome" }, message: "must have required property 'outcome'" };
                                        if (vErrors === null) {
                                          vErrors = [err733];
                                        } else {
                                          vErrors.push(err733);
                                        }
                                        errors++;
                                      }
                                      for (const key73 in data253) {
                                        if (!(key73 === "action" || key73 === "outcome" || key73 === "processExit")) {
                                          const err734 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/13/properties/payload/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key73 }, message: "must NOT have additional properties" };
                                          if (vErrors === null) {
                                            vErrors = [err734];
                                          } else {
                                            vErrors.push(err734);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data253.action !== void 0) {
                                        let data254 = data253.action;
                                        if (typeof data254 !== "string") {
                                          const err735 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/13/properties/payload/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err735];
                                          } else {
                                            vErrors.push(err735);
                                          }
                                          errors++;
                                        }
                                        if ("exited" !== data254) {
                                          const err736 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/13/properties/payload/properties/action/const", keyword: "const", params: { allowedValue: "exited" }, message: "must be equal to constant" };
                                          if (vErrors === null) {
                                            vErrors = [err736];
                                          } else {
                                            vErrors.push(err736);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data253.outcome !== void 0) {
                                        let data255 = data253.outcome;
                                        if (typeof data255 !== "string") {
                                          const err737 = { instancePath: instancePath + "/payload/outcome", schemaPath: "#/anyOf/13/properties/payload/properties/outcome/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err737];
                                          } else {
                                            vErrors.push(err737);
                                          }
                                          errors++;
                                        }
                                        if (!(data255 === "normal" || data255 === "unexpected")) {
                                          const err738 = { instancePath: instancePath + "/payload/outcome", schemaPath: "#/anyOf/13/properties/payload/properties/outcome/enum", keyword: "enum", params: { allowedValues: schema12.anyOf[13].properties.payload.properties.outcome.enum }, message: "must be equal to one of the allowed values" };
                                          if (vErrors === null) {
                                            vErrors = [err738];
                                          } else {
                                            vErrors.push(err738);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data253.processExit !== void 0) {
                                        let data256 = data253.processExit;
                                        if (data256 && typeof data256 == "object" && !Array.isArray(data256)) {
                                          if (data256.workerId === void 0) {
                                            const err739 = { instancePath: instancePath + "/payload/processExit", schemaPath: "#/anyOf/13/properties/payload/properties/processExit/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
                                            if (vErrors === null) {
                                              vErrors = [err739];
                                            } else {
                                              vErrors.push(err739);
                                            }
                                            errors++;
                                          }
                                          if (data256.generation === void 0) {
                                            const err740 = { instancePath: instancePath + "/payload/processExit", schemaPath: "#/anyOf/13/properties/payload/properties/processExit/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                                            if (vErrors === null) {
                                              vErrors = [err740];
                                            } else {
                                              vErrors.push(err740);
                                            }
                                            errors++;
                                          }
                                          for (const key74 in data256) {
                                            if (!(key74 === "workerId" || key74 === "generation")) {
                                              const err741 = { instancePath: instancePath + "/payload/processExit", schemaPath: "#/anyOf/13/properties/payload/properties/processExit/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key74 }, message: "must NOT have additional properties" };
                                              if (vErrors === null) {
                                                vErrors = [err741];
                                              } else {
                                                vErrors.push(err741);
                                              }
                                              errors++;
                                            }
                                          }
                                          if (data256.workerId !== void 0) {
                                            if (typeof data256.workerId !== "string") {
                                              const err742 = { instancePath: instancePath + "/payload/processExit/workerId", schemaPath: "#/anyOf/13/properties/payload/properties/processExit/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                              if (vErrors === null) {
                                                vErrors = [err742];
                                              } else {
                                                vErrors.push(err742);
                                              }
                                              errors++;
                                            }
                                          }
                                          if (data256.generation !== void 0) {
                                            if (typeof data256.generation !== "string") {
                                              const err743 = { instancePath: instancePath + "/payload/processExit/generation", schemaPath: "#/anyOf/13/properties/payload/properties/processExit/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                              if (vErrors === null) {
                                                vErrors = [err743];
                                              } else {
                                                vErrors.push(err743);
                                              }
                                              errors++;
                                            }
                                          }
                                        } else {
                                          const err744 = { instancePath: instancePath + "/payload/processExit", schemaPath: "#/anyOf/13/properties/payload/properties/processExit/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                          if (vErrors === null) {
                                            vErrors = [err744];
                                          } else {
                                            vErrors.push(err744);
                                          }
                                          errors++;
                                        }
                                      }
                                    } else {
                                      const err745 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/13/properties/payload/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                      if (vErrors === null) {
                                        vErrors = [err745];
                                      } else {
                                        vErrors.push(err745);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data.sentAt !== void 0) {
                                    if (typeof data.sentAt !== "string") {
                                      const err746 = { instancePath: instancePath + "/sentAt", schemaPath: "#/anyOf/13/properties/sentAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err746];
                                      } else {
                                        vErrors.push(err746);
                                      }
                                      errors++;
                                    }
                                  }
                                } else {
                                  const err747 = { instancePath, schemaPath: "#/anyOf/13/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                  if (vErrors === null) {
                                    vErrors = [err747];
                                  } else {
                                    vErrors.push(err747);
                                  }
                                  errors++;
                                }
                                var _valid0 = _errs696 === errors;
                                valid0 = valid0 || _valid0;
                                if (!valid0) {
                                  const _errs748 = errors;
                                  if (data && typeof data == "object" && !Array.isArray(data)) {
                                    if (data.id === void 0) {
                                      const err748 = { instancePath, schemaPath: "#/anyOf/14/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                                      if (vErrors === null) {
                                        vErrors = [err748];
                                      } else {
                                        vErrors.push(err748);
                                      }
                                      errors++;
                                    }
                                    if (data.name === void 0) {
                                      const err749 = { instancePath, schemaPath: "#/anyOf/14/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                                      if (vErrors === null) {
                                        vErrors = [err749];
                                      } else {
                                        vErrors.push(err749);
                                      }
                                      errors++;
                                    }
                                    if (data.type === void 0) {
                                      const err750 = { instancePath, schemaPath: "#/anyOf/14/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                                      if (vErrors === null) {
                                        vErrors = [err750];
                                      } else {
                                        vErrors.push(err750);
                                      }
                                      errors++;
                                    }
                                    if (data.source === void 0) {
                                      const err751 = { instancePath, schemaPath: "#/anyOf/14/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
                                      if (vErrors === null) {
                                        vErrors = [err751];
                                      } else {
                                        vErrors.push(err751);
                                      }
                                      errors++;
                                    }
                                    if (data.target === void 0) {
                                      const err752 = { instancePath, schemaPath: "#/anyOf/14/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
                                      if (vErrors === null) {
                                        vErrors = [err752];
                                      } else {
                                        vErrors.push(err752);
                                      }
                                      errors++;
                                    }
                                    if (data.payload === void 0) {
                                      const err753 = { instancePath, schemaPath: "#/anyOf/14/required", keyword: "required", params: { missingProperty: "payload" }, message: "must have required property 'payload'" };
                                      if (vErrors === null) {
                                        vErrors = [err753];
                                      } else {
                                        vErrors.push(err753);
                                      }
                                      errors++;
                                    }
                                    if (data.sentAt === void 0) {
                                      const err754 = { instancePath, schemaPath: "#/anyOf/14/required", keyword: "required", params: { missingProperty: "sentAt" }, message: "must have required property 'sentAt'" };
                                      if (vErrors === null) {
                                        vErrors = [err754];
                                      } else {
                                        vErrors.push(err754);
                                      }
                                      errors++;
                                    }
                                    if (data.goalId === void 0) {
                                      const err755 = { instancePath, schemaPath: "#/anyOf/14/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                                      if (vErrors === null) {
                                        vErrors = [err755];
                                      } else {
                                        vErrors.push(err755);
                                      }
                                      errors++;
                                    }
                                    for (const key75 in data) {
                                      if (!(key75 === "id" || key75 === "name" || key75 === "type" || key75 === "source" || key75 === "target" || key75 === "payload" || key75 === "sentAt" || key75 === "goalId")) {
                                        const err756 = { instancePath, schemaPath: "#/anyOf/14/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key75 }, message: "must NOT have additional properties" };
                                        if (vErrors === null) {
                                          vErrors = [err756];
                                        } else {
                                          vErrors.push(err756);
                                        }
                                        errors++;
                                      }
                                    }
                                    if (data.id !== void 0) {
                                      if (typeof data.id !== "string") {
                                        const err757 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/14/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                        if (vErrors === null) {
                                          vErrors = [err757];
                                        } else {
                                          vErrors.push(err757);
                                        }
                                        errors++;
                                      }
                                    }
                                    if (data.name !== void 0) {
                                      if (typeof data.name !== "string") {
                                        const err758 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/14/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                        if (vErrors === null) {
                                          vErrors = [err758];
                                        } else {
                                          vErrors.push(err758);
                                        }
                                        errors++;
                                      }
                                    }
                                    if (data.type !== void 0) {
                                      let data262 = data.type;
                                      if (typeof data262 !== "string") {
                                        const err759 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/14/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                        if (vErrors === null) {
                                          vErrors = [err759];
                                        } else {
                                          vErrors.push(err759);
                                        }
                                        errors++;
                                      }
                                      if ("collaboration" !== data262) {
                                        const err760 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/14/properties/type/const", keyword: "const", params: { allowedValue: "collaboration" }, message: "must be equal to constant" };
                                        if (vErrors === null) {
                                          vErrors = [err760];
                                        } else {
                                          vErrors.push(err760);
                                        }
                                        errors++;
                                      }
                                    }
                                    if (data.source !== void 0) {
                                      let data263 = data.source;
                                      const _errs759 = errors;
                                      let valid127 = false;
                                      const _errs760 = errors;
                                      if (data263 && typeof data263 == "object" && !Array.isArray(data263)) {
                                        if (data263.role === void 0) {
                                          const err761 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                          if (vErrors === null) {
                                            vErrors = [err761];
                                          } else {
                                            vErrors.push(err761);
                                          }
                                          errors++;
                                        }
                                        if (data263.workerId === void 0) {
                                          const err762 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
                                          if (vErrors === null) {
                                            vErrors = [err762];
                                          } else {
                                            vErrors.push(err762);
                                          }
                                          errors++;
                                        }
                                        if (data263.generation === void 0) {
                                          const err763 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                                          if (vErrors === null) {
                                            vErrors = [err763];
                                          } else {
                                            vErrors.push(err763);
                                          }
                                          errors++;
                                        }
                                        for (const key76 in data263) {
                                          if (!(key76 === "role" || key76 === "workerId" || key76 === "generation")) {
                                            const err764 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key76 }, message: "must NOT have additional properties" };
                                            if (vErrors === null) {
                                              vErrors = [err764];
                                            } else {
                                              vErrors.push(err764);
                                            }
                                            errors++;
                                          }
                                        }
                                        if (data263.role !== void 0) {
                                          let data264 = data263.role;
                                          if (typeof data264 !== "string") {
                                            const err765 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                            if (vErrors === null) {
                                              vErrors = [err765];
                                            } else {
                                              vErrors.push(err765);
                                            }
                                            errors++;
                                          }
                                          if ("worker" !== data264) {
                                            const err766 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/const", keyword: "const", params: { allowedValue: "worker" }, message: "must be equal to constant" };
                                            if (vErrors === null) {
                                              vErrors = [err766];
                                            } else {
                                              vErrors.push(err766);
                                            }
                                            errors++;
                                          }
                                        }
                                        if (data263.workerId !== void 0) {
                                          if (typeof data263.workerId !== "string") {
                                            const err767 = { instancePath: instancePath + "/source/workerId", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                            if (vErrors === null) {
                                              vErrors = [err767];
                                            } else {
                                              vErrors.push(err767);
                                            }
                                            errors++;
                                          }
                                        }
                                        if (data263.generation !== void 0) {
                                          if (typeof data263.generation !== "string") {
                                            const err768 = { instancePath: instancePath + "/source/generation", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                            if (vErrors === null) {
                                              vErrors = [err768];
                                            } else {
                                              vErrors.push(err768);
                                            }
                                            errors++;
                                          }
                                        }
                                      } else {
                                        const err769 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                        if (vErrors === null) {
                                          vErrors = [err769];
                                        } else {
                                          vErrors.push(err769);
                                        }
                                        errors++;
                                      }
                                      var _valid18 = _errs760 === errors;
                                      valid127 = valid127 || _valid18;
                                      if (!valid127) {
                                        const _errs769 = errors;
                                        if (data263 && typeof data263 == "object" && !Array.isArray(data263)) {
                                          if (data263.role === void 0) {
                                            const err770 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                            if (vErrors === null) {
                                              vErrors = [err770];
                                            } else {
                                              vErrors.push(err770);
                                            }
                                            errors++;
                                          }
                                          if (data263.externalId === void 0) {
                                            const err771 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "externalId" }, message: "must have required property 'externalId'" };
                                            if (vErrors === null) {
                                              vErrors = [err771];
                                            } else {
                                              vErrors.push(err771);
                                            }
                                            errors++;
                                          }
                                          for (const key77 in data263) {
                                            if (!(key77 === "role" || key77 === "externalId")) {
                                              const err772 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key77 }, message: "must NOT have additional properties" };
                                              if (vErrors === null) {
                                                vErrors = [err772];
                                              } else {
                                                vErrors.push(err772);
                                              }
                                              errors++;
                                            }
                                          }
                                          if (data263.role !== void 0) {
                                            let data267 = data263.role;
                                            if (typeof data267 !== "string") {
                                              const err773 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                              if (vErrors === null) {
                                                vErrors = [err773];
                                              } else {
                                                vErrors.push(err773);
                                              }
                                              errors++;
                                            }
                                            if ("external" !== data267) {
                                              const err774 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/const", keyword: "const", params: { allowedValue: "external" }, message: "must be equal to constant" };
                                              if (vErrors === null) {
                                                vErrors = [err774];
                                              } else {
                                                vErrors.push(err774);
                                              }
                                              errors++;
                                            }
                                          }
                                          if (data263.externalId !== void 0) {
                                            if (typeof data263.externalId !== "string") {
                                              const err775 = { instancePath: instancePath + "/source/externalId", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/externalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                              if (vErrors === null) {
                                                vErrors = [err775];
                                              } else {
                                                vErrors.push(err775);
                                              }
                                              errors++;
                                            }
                                          }
                                        } else {
                                          const err776 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                          if (vErrors === null) {
                                            vErrors = [err776];
                                          } else {
                                            vErrors.push(err776);
                                          }
                                          errors++;
                                        }
                                        var _valid18 = _errs769 === errors;
                                        valid127 = valid127 || _valid18;
                                        if (!valid127) {
                                          const _errs776 = errors;
                                          if (data263 && typeof data263 == "object" && !Array.isArray(data263)) {
                                            if (data263.role === void 0) {
                                              const err777 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                              if (vErrors === null) {
                                                vErrors = [err777];
                                              } else {
                                                vErrors.push(err777);
                                              }
                                              errors++;
                                            }
                                            for (const key78 in data263) {
                                              if (!(key78 === "role")) {
                                                const err778 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key78 }, message: "must NOT have additional properties" };
                                                if (vErrors === null) {
                                                  vErrors = [err778];
                                                } else {
                                                  vErrors.push(err778);
                                                }
                                                errors++;
                                              }
                                            }
                                            if (data263.role !== void 0) {
                                              let data269 = data263.role;
                                              if (typeof data269 !== "string") {
                                                const err779 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                                if (vErrors === null) {
                                                  vErrors = [err779];
                                                } else {
                                                  vErrors.push(err779);
                                                }
                                                errors++;
                                              }
                                              if ("supervisor" !== data269) {
                                                const err780 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/const", keyword: "const", params: { allowedValue: "supervisor" }, message: "must be equal to constant" };
                                                if (vErrors === null) {
                                                  vErrors = [err780];
                                                } else {
                                                  vErrors.push(err780);
                                                }
                                                errors++;
                                              }
                                            }
                                          } else {
                                            const err781 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                            if (vErrors === null) {
                                              vErrors = [err781];
                                            } else {
                                              vErrors.push(err781);
                                            }
                                            errors++;
                                          }
                                          var _valid18 = _errs776 === errors;
                                          valid127 = valid127 || _valid18;
                                        }
                                      }
                                      if (!valid127) {
                                        const err782 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                                        if (vErrors === null) {
                                          vErrors = [err782];
                                        } else {
                                          vErrors.push(err782);
                                        }
                                        errors++;
                                      } else {
                                        errors = _errs759;
                                        if (vErrors !== null) {
                                          if (_errs759) {
                                            vErrors.length = _errs759;
                                          } else {
                                            vErrors = null;
                                          }
                                        }
                                      }
                                    }
                                    if (data.target !== void 0) {
                                      let data270 = data.target;
                                      if (typeof data270 !== "string") {
                                        const err783 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                        if (vErrors === null) {
                                          vErrors = [err783];
                                        } else {
                                          vErrors.push(err783);
                                        }
                                        errors++;
                                      }
                                      if (!(data270 === "supervisor" || data270 === "worker")) {
                                        const err784 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
                                        if (vErrors === null) {
                                          vErrors = [err784];
                                        } else {
                                          vErrors.push(err784);
                                        }
                                        errors++;
                                      }
                                    }
                                    if (data.payload !== void 0) {
                                      let data271 = data.payload;
                                      if (data271 && typeof data271 == "object" && !Array.isArray(data271)) {
                                        if (data271.action === void 0) {
                                          const err785 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/14/properties/payload/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                                          if (vErrors === null) {
                                            vErrors = [err785];
                                          } else {
                                            vErrors.push(err785);
                                          }
                                          errors++;
                                        }
                                        if (data271.parentRunId === void 0) {
                                          const err786 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/14/properties/payload/required", keyword: "required", params: { missingProperty: "parentRunId" }, message: "must have required property 'parentRunId'" };
                                          if (vErrors === null) {
                                            vErrors = [err786];
                                          } else {
                                            vErrors.push(err786);
                                          }
                                          errors++;
                                        }
                                        if (data271.childGoalId === void 0) {
                                          const err787 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/14/properties/payload/required", keyword: "required", params: { missingProperty: "childGoalId" }, message: "must have required property 'childGoalId'" };
                                          if (vErrors === null) {
                                            vErrors = [err787];
                                          } else {
                                            vErrors.push(err787);
                                          }
                                          errors++;
                                        }
                                        for (const key79 in data271) {
                                          if (!(key79 === "action" || key79 === "parentRunId" || key79 === "childGoalId")) {
                                            const err788 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/14/properties/payload/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key79 }, message: "must NOT have additional properties" };
                                            if (vErrors === null) {
                                              vErrors = [err788];
                                            } else {
                                              vErrors.push(err788);
                                            }
                                            errors++;
                                          }
                                        }
                                        if (data271.action !== void 0) {
                                          let data272 = data271.action;
                                          if (typeof data272 !== "string") {
                                            const err789 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/14/properties/payload/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                            if (vErrors === null) {
                                              vErrors = [err789];
                                            } else {
                                              vErrors.push(err789);
                                            }
                                            errors++;
                                          }
                                          if ("requested" !== data272) {
                                            const err790 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/14/properties/payload/properties/action/const", keyword: "const", params: { allowedValue: "requested" }, message: "must be equal to constant" };
                                            if (vErrors === null) {
                                              vErrors = [err790];
                                            } else {
                                              vErrors.push(err790);
                                            }
                                            errors++;
                                          }
                                        }
                                        if (data271.parentRunId !== void 0) {
                                          if (typeof data271.parentRunId !== "string") {
                                            const err791 = { instancePath: instancePath + "/payload/parentRunId", schemaPath: "#/anyOf/14/properties/payload/properties/parentRunId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                            if (vErrors === null) {
                                              vErrors = [err791];
                                            } else {
                                              vErrors.push(err791);
                                            }
                                            errors++;
                                          }
                                        }
                                        if (data271.childGoalId !== void 0) {
                                          if (typeof data271.childGoalId !== "string") {
                                            const err792 = { instancePath: instancePath + "/payload/childGoalId", schemaPath: "#/anyOf/14/properties/payload/properties/childGoalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                            if (vErrors === null) {
                                              vErrors = [err792];
                                            } else {
                                              vErrors.push(err792);
                                            }
                                            errors++;
                                          }
                                        }
                                      } else {
                                        const err793 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/14/properties/payload/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                        if (vErrors === null) {
                                          vErrors = [err793];
                                        } else {
                                          vErrors.push(err793);
                                        }
                                        errors++;
                                      }
                                    }
                                    if (data.sentAt !== void 0) {
                                      if (typeof data.sentAt !== "string") {
                                        const err794 = { instancePath: instancePath + "/sentAt", schemaPath: "#/anyOf/14/properties/sentAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                        if (vErrors === null) {
                                          vErrors = [err794];
                                        } else {
                                          vErrors.push(err794);
                                        }
                                        errors++;
                                      }
                                    }
                                    if (data.goalId !== void 0) {
                                      if (typeof data.goalId !== "string") {
                                        const err795 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/14/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                        if (vErrors === null) {
                                          vErrors = [err795];
                                        } else {
                                          vErrors.push(err795);
                                        }
                                        errors++;
                                      }
                                    }
                                  } else {
                                    const err796 = { instancePath, schemaPath: "#/anyOf/14/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                    if (vErrors === null) {
                                      vErrors = [err796];
                                    } else {
                                      vErrors.push(err796);
                                    }
                                    errors++;
                                  }
                                  var _valid0 = _errs748 === errors;
                                  valid0 = valid0 || _valid0;
                                  if (!valid0) {
                                    const _errs797 = errors;
                                    if (data && typeof data == "object" && !Array.isArray(data)) {
                                      if (data.id === void 0) {
                                        const err797 = { instancePath, schemaPath: "#/anyOf/15/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                                        if (vErrors === null) {
                                          vErrors = [err797];
                                        } else {
                                          vErrors.push(err797);
                                        }
                                        errors++;
                                      }
                                      if (data.name === void 0) {
                                        const err798 = { instancePath, schemaPath: "#/anyOf/15/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                                        if (vErrors === null) {
                                          vErrors = [err798];
                                        } else {
                                          vErrors.push(err798);
                                        }
                                        errors++;
                                      }
                                      if (data.type === void 0) {
                                        const err799 = { instancePath, schemaPath: "#/anyOf/15/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                                        if (vErrors === null) {
                                          vErrors = [err799];
                                        } else {
                                          vErrors.push(err799);
                                        }
                                        errors++;
                                      }
                                      if (data.source === void 0) {
                                        const err800 = { instancePath, schemaPath: "#/anyOf/15/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
                                        if (vErrors === null) {
                                          vErrors = [err800];
                                        } else {
                                          vErrors.push(err800);
                                        }
                                        errors++;
                                      }
                                      if (data.target === void 0) {
                                        const err801 = { instancePath, schemaPath: "#/anyOf/15/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
                                        if (vErrors === null) {
                                          vErrors = [err801];
                                        } else {
                                          vErrors.push(err801);
                                        }
                                        errors++;
                                      }
                                      if (data.payload === void 0) {
                                        const err802 = { instancePath, schemaPath: "#/anyOf/15/required", keyword: "required", params: { missingProperty: "payload" }, message: "must have required property 'payload'" };
                                        if (vErrors === null) {
                                          vErrors = [err802];
                                        } else {
                                          vErrors.push(err802);
                                        }
                                        errors++;
                                      }
                                      if (data.sentAt === void 0) {
                                        const err803 = { instancePath, schemaPath: "#/anyOf/15/required", keyword: "required", params: { missingProperty: "sentAt" }, message: "must have required property 'sentAt'" };
                                        if (vErrors === null) {
                                          vErrors = [err803];
                                        } else {
                                          vErrors.push(err803);
                                        }
                                        errors++;
                                      }
                                      if (data.goalId === void 0) {
                                        const err804 = { instancePath, schemaPath: "#/anyOf/15/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                                        if (vErrors === null) {
                                          vErrors = [err804];
                                        } else {
                                          vErrors.push(err804);
                                        }
                                        errors++;
                                      }
                                      if (data.replyTo === void 0) {
                                        const err805 = { instancePath, schemaPath: "#/anyOf/15/required", keyword: "required", params: { missingProperty: "replyTo" }, message: "must have required property 'replyTo'" };
                                        if (vErrors === null) {
                                          vErrors = [err805];
                                        } else {
                                          vErrors.push(err805);
                                        }
                                        errors++;
                                      }
                                      for (const key80 in data) {
                                        if (!func2.call(schema12.anyOf[15].properties, key80)) {
                                          const err806 = { instancePath, schemaPath: "#/anyOf/15/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key80 }, message: "must NOT have additional properties" };
                                          if (vErrors === null) {
                                            vErrors = [err806];
                                          } else {
                                            vErrors.push(err806);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data.id !== void 0) {
                                        if (typeof data.id !== "string") {
                                          const err807 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/15/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err807];
                                          } else {
                                            vErrors.push(err807);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data.name !== void 0) {
                                        if (typeof data.name !== "string") {
                                          const err808 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/15/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err808];
                                          } else {
                                            vErrors.push(err808);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data.type !== void 0) {
                                        let data279 = data.type;
                                        if (typeof data279 !== "string") {
                                          const err809 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/15/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err809];
                                          } else {
                                            vErrors.push(err809);
                                          }
                                          errors++;
                                        }
                                        if ("collaboration" !== data279) {
                                          const err810 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/15/properties/type/const", keyword: "const", params: { allowedValue: "collaboration" }, message: "must be equal to constant" };
                                          if (vErrors === null) {
                                            vErrors = [err810];
                                          } else {
                                            vErrors.push(err810);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data.source !== void 0) {
                                        let data280 = data.source;
                                        const _errs808 = errors;
                                        let valid135 = false;
                                        const _errs809 = errors;
                                        if (data280 && typeof data280 == "object" && !Array.isArray(data280)) {
                                          if (data280.role === void 0) {
                                            const err811 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                            if (vErrors === null) {
                                              vErrors = [err811];
                                            } else {
                                              vErrors.push(err811);
                                            }
                                            errors++;
                                          }
                                          if (data280.workerId === void 0) {
                                            const err812 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
                                            if (vErrors === null) {
                                              vErrors = [err812];
                                            } else {
                                              vErrors.push(err812);
                                            }
                                            errors++;
                                          }
                                          if (data280.generation === void 0) {
                                            const err813 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                                            if (vErrors === null) {
                                              vErrors = [err813];
                                            } else {
                                              vErrors.push(err813);
                                            }
                                            errors++;
                                          }
                                          for (const key81 in data280) {
                                            if (!(key81 === "role" || key81 === "workerId" || key81 === "generation")) {
                                              const err814 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key81 }, message: "must NOT have additional properties" };
                                              if (vErrors === null) {
                                                vErrors = [err814];
                                              } else {
                                                vErrors.push(err814);
                                              }
                                              errors++;
                                            }
                                          }
                                          if (data280.role !== void 0) {
                                            let data281 = data280.role;
                                            if (typeof data281 !== "string") {
                                              const err815 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                              if (vErrors === null) {
                                                vErrors = [err815];
                                              } else {
                                                vErrors.push(err815);
                                              }
                                              errors++;
                                            }
                                            if ("worker" !== data281) {
                                              const err816 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/const", keyword: "const", params: { allowedValue: "worker" }, message: "must be equal to constant" };
                                              if (vErrors === null) {
                                                vErrors = [err816];
                                              } else {
                                                vErrors.push(err816);
                                              }
                                              errors++;
                                            }
                                          }
                                          if (data280.workerId !== void 0) {
                                            if (typeof data280.workerId !== "string") {
                                              const err817 = { instancePath: instancePath + "/source/workerId", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                              if (vErrors === null) {
                                                vErrors = [err817];
                                              } else {
                                                vErrors.push(err817);
                                              }
                                              errors++;
                                            }
                                          }
                                          if (data280.generation !== void 0) {
                                            if (typeof data280.generation !== "string") {
                                              const err818 = { instancePath: instancePath + "/source/generation", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                              if (vErrors === null) {
                                                vErrors = [err818];
                                              } else {
                                                vErrors.push(err818);
                                              }
                                              errors++;
                                            }
                                          }
                                        } else {
                                          const err819 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                          if (vErrors === null) {
                                            vErrors = [err819];
                                          } else {
                                            vErrors.push(err819);
                                          }
                                          errors++;
                                        }
                                        var _valid19 = _errs809 === errors;
                                        valid135 = valid135 || _valid19;
                                        if (!valid135) {
                                          const _errs818 = errors;
                                          if (data280 && typeof data280 == "object" && !Array.isArray(data280)) {
                                            if (data280.role === void 0) {
                                              const err820 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                              if (vErrors === null) {
                                                vErrors = [err820];
                                              } else {
                                                vErrors.push(err820);
                                              }
                                              errors++;
                                            }
                                            if (data280.externalId === void 0) {
                                              const err821 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "externalId" }, message: "must have required property 'externalId'" };
                                              if (vErrors === null) {
                                                vErrors = [err821];
                                              } else {
                                                vErrors.push(err821);
                                              }
                                              errors++;
                                            }
                                            for (const key82 in data280) {
                                              if (!(key82 === "role" || key82 === "externalId")) {
                                                const err822 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key82 }, message: "must NOT have additional properties" };
                                                if (vErrors === null) {
                                                  vErrors = [err822];
                                                } else {
                                                  vErrors.push(err822);
                                                }
                                                errors++;
                                              }
                                            }
                                            if (data280.role !== void 0) {
                                              let data284 = data280.role;
                                              if (typeof data284 !== "string") {
                                                const err823 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                                if (vErrors === null) {
                                                  vErrors = [err823];
                                                } else {
                                                  vErrors.push(err823);
                                                }
                                                errors++;
                                              }
                                              if ("external" !== data284) {
                                                const err824 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/const", keyword: "const", params: { allowedValue: "external" }, message: "must be equal to constant" };
                                                if (vErrors === null) {
                                                  vErrors = [err824];
                                                } else {
                                                  vErrors.push(err824);
                                                }
                                                errors++;
                                              }
                                            }
                                            if (data280.externalId !== void 0) {
                                              if (typeof data280.externalId !== "string") {
                                                const err825 = { instancePath: instancePath + "/source/externalId", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/externalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                                if (vErrors === null) {
                                                  vErrors = [err825];
                                                } else {
                                                  vErrors.push(err825);
                                                }
                                                errors++;
                                              }
                                            }
                                          } else {
                                            const err826 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                            if (vErrors === null) {
                                              vErrors = [err826];
                                            } else {
                                              vErrors.push(err826);
                                            }
                                            errors++;
                                          }
                                          var _valid19 = _errs818 === errors;
                                          valid135 = valid135 || _valid19;
                                          if (!valid135) {
                                            const _errs825 = errors;
                                            if (data280 && typeof data280 == "object" && !Array.isArray(data280)) {
                                              if (data280.role === void 0) {
                                                const err827 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                                if (vErrors === null) {
                                                  vErrors = [err827];
                                                } else {
                                                  vErrors.push(err827);
                                                }
                                                errors++;
                                              }
                                              for (const key83 in data280) {
                                                if (!(key83 === "role")) {
                                                  const err828 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key83 }, message: "must NOT have additional properties" };
                                                  if (vErrors === null) {
                                                    vErrors = [err828];
                                                  } else {
                                                    vErrors.push(err828);
                                                  }
                                                  errors++;
                                                }
                                              }
                                              if (data280.role !== void 0) {
                                                let data286 = data280.role;
                                                if (typeof data286 !== "string") {
                                                  const err829 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                                  if (vErrors === null) {
                                                    vErrors = [err829];
                                                  } else {
                                                    vErrors.push(err829);
                                                  }
                                                  errors++;
                                                }
                                                if ("supervisor" !== data286) {
                                                  const err830 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/const", keyword: "const", params: { allowedValue: "supervisor" }, message: "must be equal to constant" };
                                                  if (vErrors === null) {
                                                    vErrors = [err830];
                                                  } else {
                                                    vErrors.push(err830);
                                                  }
                                                  errors++;
                                                }
                                              }
                                            } else {
                                              const err831 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                              if (vErrors === null) {
                                                vErrors = [err831];
                                              } else {
                                                vErrors.push(err831);
                                              }
                                              errors++;
                                            }
                                            var _valid19 = _errs825 === errors;
                                            valid135 = valid135 || _valid19;
                                          }
                                        }
                                        if (!valid135) {
                                          const err832 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                                          if (vErrors === null) {
                                            vErrors = [err832];
                                          } else {
                                            vErrors.push(err832);
                                          }
                                          errors++;
                                        } else {
                                          errors = _errs808;
                                          if (vErrors !== null) {
                                            if (_errs808) {
                                              vErrors.length = _errs808;
                                            } else {
                                              vErrors = null;
                                            }
                                          }
                                        }
                                      }
                                      if (data.target !== void 0) {
                                        let data287 = data.target;
                                        if (typeof data287 !== "string") {
                                          const err833 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err833];
                                          } else {
                                            vErrors.push(err833);
                                          }
                                          errors++;
                                        }
                                        if (!(data287 === "supervisor" || data287 === "worker")) {
                                          const err834 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
                                          if (vErrors === null) {
                                            vErrors = [err834];
                                          } else {
                                            vErrors.push(err834);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data.payload !== void 0) {
                                        let data288 = data.payload;
                                        if (data288 && typeof data288 == "object" && !Array.isArray(data288)) {
                                          if (data288.action === void 0) {
                                            const err835 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/15/properties/payload/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                                            if (vErrors === null) {
                                              vErrors = [err835];
                                            } else {
                                              vErrors.push(err835);
                                            }
                                            errors++;
                                          }
                                          if (data288.status === void 0) {
                                            const err836 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/15/properties/payload/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
                                            if (vErrors === null) {
                                              vErrors = [err836];
                                            } else {
                                              vErrors.push(err836);
                                            }
                                            errors++;
                                          }
                                          for (const key84 in data288) {
                                            if (!(key84 === "action" || key84 === "status" || key84 === "childGoalId" || key84 === "childRunId" || key84 === "responseId" || key84 === "answer")) {
                                              const err837 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/15/properties/payload/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key84 }, message: "must NOT have additional properties" };
                                              if (vErrors === null) {
                                                vErrors = [err837];
                                              } else {
                                                vErrors.push(err837);
                                              }
                                              errors++;
                                            }
                                          }
                                          if (data288.action !== void 0) {
                                            let data289 = data288.action;
                                            if (typeof data289 !== "string") {
                                              const err838 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/15/properties/payload/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                              if (vErrors === null) {
                                                vErrors = [err838];
                                              } else {
                                                vErrors.push(err838);
                                              }
                                              errors++;
                                            }
                                            if ("result" !== data289) {
                                              const err839 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/15/properties/payload/properties/action/const", keyword: "const", params: { allowedValue: "result" }, message: "must be equal to constant" };
                                              if (vErrors === null) {
                                                vErrors = [err839];
                                              } else {
                                                vErrors.push(err839);
                                              }
                                              errors++;
                                            }
                                          }
                                          if (data288.status !== void 0) {
                                            let data290 = data288.status;
                                            if (typeof data290 !== "string") {
                                              const err840 = { instancePath: instancePath + "/payload/status", schemaPath: "#/anyOf/15/properties/payload/properties/status/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                              if (vErrors === null) {
                                                vErrors = [err840];
                                              } else {
                                                vErrors.push(err840);
                                              }
                                              errors++;
                                            }
                                            if (!(data290 === "completed" || data290 === "failed" || data290 === "cancelled" || data290 === "dispatch_failed")) {
                                              const err841 = { instancePath: instancePath + "/payload/status", schemaPath: "#/anyOf/15/properties/payload/properties/status/enum", keyword: "enum", params: { allowedValues: schema12.anyOf[15].properties.payload.properties.status.enum }, message: "must be equal to one of the allowed values" };
                                              if (vErrors === null) {
                                                vErrors = [err841];
                                              } else {
                                                vErrors.push(err841);
                                              }
                                              errors++;
                                            }
                                          }
                                          if (data288.childGoalId !== void 0) {
                                            if (typeof data288.childGoalId !== "string") {
                                              const err842 = { instancePath: instancePath + "/payload/childGoalId", schemaPath: "#/anyOf/15/properties/payload/properties/childGoalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                              if (vErrors === null) {
                                                vErrors = [err842];
                                              } else {
                                                vErrors.push(err842);
                                              }
                                              errors++;
                                            }
                                          }
                                          if (data288.childRunId !== void 0) {
                                            if (typeof data288.childRunId !== "string") {
                                              const err843 = { instancePath: instancePath + "/payload/childRunId", schemaPath: "#/anyOf/15/properties/payload/properties/childRunId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                              if (vErrors === null) {
                                                vErrors = [err843];
                                              } else {
                                                vErrors.push(err843);
                                              }
                                              errors++;
                                            }
                                          }
                                          if (data288.responseId !== void 0) {
                                            if (typeof data288.responseId !== "string") {
                                              const err844 = { instancePath: instancePath + "/payload/responseId", schemaPath: "#/anyOf/15/properties/payload/properties/responseId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                              if (vErrors === null) {
                                                vErrors = [err844];
                                              } else {
                                                vErrors.push(err844);
                                              }
                                              errors++;
                                            }
                                          }
                                          if (data288.answer !== void 0) {
                                            let data294 = data288.answer;
                                            if (typeof data294 === "string") {
                                              if (func11(data294) > 8e3) {
                                                const err845 = { instancePath: instancePath + "/payload/answer", schemaPath: "#/anyOf/15/properties/payload/properties/answer/maxLength", keyword: "maxLength", params: { limit: 8e3 }, message: "must NOT have more than 8000 characters" };
                                                if (vErrors === null) {
                                                  vErrors = [err845];
                                                } else {
                                                  vErrors.push(err845);
                                                }
                                                errors++;
                                              }
                                            } else {
                                              const err846 = { instancePath: instancePath + "/payload/answer", schemaPath: "#/anyOf/15/properties/payload/properties/answer/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                              if (vErrors === null) {
                                                vErrors = [err846];
                                              } else {
                                                vErrors.push(err846);
                                              }
                                              errors++;
                                            }
                                          }
                                        } else {
                                          const err847 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/15/properties/payload/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                          if (vErrors === null) {
                                            vErrors = [err847];
                                          } else {
                                            vErrors.push(err847);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data.sentAt !== void 0) {
                                        if (typeof data.sentAt !== "string") {
                                          const err848 = { instancePath: instancePath + "/sentAt", schemaPath: "#/anyOf/15/properties/sentAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err848];
                                          } else {
                                            vErrors.push(err848);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data.goalId !== void 0) {
                                        if (typeof data.goalId !== "string") {
                                          const err849 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/15/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err849];
                                          } else {
                                            vErrors.push(err849);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data.replyTo !== void 0) {
                                        if (typeof data.replyTo !== "string") {
                                          const err850 = { instancePath: instancePath + "/replyTo", schemaPath: "#/anyOf/15/properties/replyTo/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err850];
                                          } else {
                                            vErrors.push(err850);
                                          }
                                          errors++;
                                        }
                                      }
                                    } else {
                                      const err851 = { instancePath, schemaPath: "#/anyOf/15/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                      if (vErrors === null) {
                                        vErrors = [err851];
                                      } else {
                                        vErrors.push(err851);
                                      }
                                      errors++;
                                    }
                                    var _valid0 = _errs797 === errors;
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
            }
          }
        }
      }
      if (!valid0) {
        const err852 = { instancePath, schemaPath: "#/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
        if (vErrors === null) {
          vErrors = [err852];
        } else {
          vErrors.push(err852);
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
export default require_Trigger_validator();
