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
    var schema12 = { "anyOf": [{ "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "type": { "type": "string", "const": "work" }, "source": { "$ref": "#/definitions/TriggerActor" }, "target": { "$ref": "#/definitions/TriggerTarget" }, "payload": { "type": "object", "properties": { "action": { "type": "string", "const": "submitted" }, "material": { "type": "object", "properties": { "kind": { "type": "string", "const": "text" }, "text": { "type": "string" } }, "required": ["kind", "text"], "additionalProperties": false }, "skillSelection": { "anyOf": [{ "$ref": "#/definitions/SkillSelection" }, { "type": "null" }] } }, "required": ["action", "material"], "additionalProperties": false }, "sentAt": { "type": "string" } }, "required": ["id", "name", "type", "source", "target", "payload", "sentAt"], "additionalProperties": false }, { "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "type": { "type": "string", "const": "response" }, "source": { "$ref": "#/definitions/TriggerActor" }, "target": { "$ref": "#/definitions/TriggerTarget" }, "payload": { "type": "object", "properties": { "action": { "type": "string", "const": "goal_created" } }, "required": ["action"], "additionalProperties": false }, "sentAt": { "type": "string" }, "goalId": { "type": "string" }, "replyTo": { "type": "string" } }, "required": ["id", "name", "type", "source", "target", "payload", "sentAt", "goalId", "replyTo"], "additionalProperties": false }, { "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "type": { "type": "string", "const": "response" }, "source": { "$ref": "#/definitions/TriggerActor" }, "target": { "$ref": "#/definitions/TriggerTarget" }, "payload": { "anyOf": [{ "type": "object", "properties": { "action": { "type": "string", "const": "progress" }, "runId": { "type": "string" }, "status": { "type": "string", "const": "running" } }, "required": ["action", "runId", "status"], "additionalProperties": false }, { "type": "object", "properties": { "action": { "type": "string", "const": "progress" }, "runId": { "type": "string" }, "status": { "type": "string", "const": "waiting" }, "waitingFor": { "type": "string", "enum": ["ask_user", "action_approval", "action_recovery", "blocked"] } }, "required": ["action", "runId", "status", "waitingFor"], "additionalProperties": false }] }, "sentAt": { "type": "string" }, "goalId": { "type": "string" }, "replyTo": { "type": "string" } }, "required": ["id", "name", "type", "source", "target", "payload", "sentAt", "goalId", "replyTo"], "additionalProperties": false }, { "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "type": { "type": "string", "const": "response" }, "source": { "$ref": "#/definitions/TriggerActor" }, "target": { "$ref": "#/definitions/TriggerTarget" }, "payload": { "type": "object", "properties": { "action": { "type": "string", "const": "completed" }, "runId": { "type": "string" }, "answer": { "type": "string" } }, "required": ["action", "runId", "answer"], "additionalProperties": false }, "sentAt": { "type": "string" }, "goalId": { "type": "string" }, "replyTo": { "type": "string" } }, "required": ["id", "name", "type", "source", "target", "payload", "sentAt", "goalId", "replyTo"], "additionalProperties": false }, { "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "type": { "type": "string", "const": "response" }, "source": { "$ref": "#/definitions/TriggerActor" }, "target": { "$ref": "#/definitions/TriggerTarget" }, "payload": { "type": "object", "properties": { "action": { "type": "string", "enum": ["failed", "cancelled"] }, "runId": { "type": "string" } }, "required": ["action", "runId"], "additionalProperties": false }, "sentAt": { "type": "string" }, "goalId": { "type": "string" }, "replyTo": { "type": "string" } }, "required": ["id", "name", "type", "source", "target", "payload", "sentAt", "goalId", "replyTo"], "additionalProperties": false }, { "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "type": { "type": "string", "const": "permission" }, "source": { "$ref": "#/definitions/TriggerActor" }, "target": { "$ref": "#/definitions/TriggerTarget" }, "payload": { "type": "object", "properties": { "action": { "type": "string", "const": "requested" }, "runId": { "type": "string" }, "actionId": { "type": "string" }, "interactionId": { "type": "string" }, "commitRevision": { "type": "number" } }, "required": ["action", "runId", "actionId", "interactionId", "commitRevision"], "additionalProperties": false }, "sentAt": { "type": "string" }, "goalId": { "type": "string" } }, "required": ["id", "name", "type", "source", "target", "payload", "sentAt", "goalId"], "additionalProperties": false }, { "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "type": { "type": "string", "const": "permission" }, "source": { "$ref": "#/definitions/TriggerActor" }, "target": { "$ref": "#/definitions/TriggerTarget" }, "payload": { "type": "object", "properties": { "action": { "type": "string", "const": "decided" }, "decision": { "type": "string", "const": "approve" }, "scope": { "type": "string", "const": "action" }, "reason": { "type": "string" } }, "required": ["action", "decision", "scope"], "additionalProperties": false }, "sentAt": { "type": "string" }, "goalId": { "type": "string" }, "replyTo": { "type": "string" } }, "required": ["id", "name", "type", "source", "target", "payload", "sentAt", "goalId", "replyTo"], "additionalProperties": false }, { "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "type": { "type": "string", "const": "permission" }, "source": { "$ref": "#/definitions/TriggerActor" }, "target": { "$ref": "#/definitions/TriggerTarget" }, "payload": { "type": "object", "properties": { "action": { "type": "string", "const": "decided" }, "decision": { "type": "string", "const": "reject" }, "scope": { "type": "string", "const": "action" }, "reason": { "type": "string" } }, "required": ["action", "decision", "scope", "reason"], "additionalProperties": false }, "sentAt": { "type": "string" }, "goalId": { "type": "string" }, "replyTo": { "type": "string" } }, "required": ["id", "name", "type", "source", "target", "payload", "sentAt", "goalId", "replyTo"], "additionalProperties": false }, { "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "type": { "type": "string", "const": "interaction" }, "source": { "$ref": "#/definitions/TriggerActor" }, "target": { "$ref": "#/definitions/TriggerTarget" }, "payload": { "type": "object", "properties": { "action": { "type": "string", "const": "answered" }, "answer": { "$ref": "#/definitions/GoalUserAction" } }, "required": ["action", "answer"], "additionalProperties": false }, "sentAt": { "type": "string" }, "goalId": { "type": "string" }, "replyTo": { "type": "string" } }, "required": ["id", "name", "type", "source", "target", "payload", "sentAt", "goalId", "replyTo"], "additionalProperties": false }, { "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "type": { "type": "string", "const": "instruction" }, "source": { "$ref": "#/definitions/TriggerActor" }, "target": { "$ref": "#/definitions/TriggerTarget" }, "payload": { "type": "object", "properties": { "action": { "type": "string", "const": "cancel" }, "runId": { "type": "string" } }, "required": ["action", "runId"], "additionalProperties": false }, "sentAt": { "type": "string" }, "goalId": { "type": "string" } }, "required": ["id", "name", "type", "source", "target", "payload", "sentAt", "goalId"], "additionalProperties": false }, { "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "type": { "type": "string", "const": "instruction" }, "source": { "$ref": "#/definitions/TriggerActor" }, "target": { "$ref": "#/definitions/TriggerTarget" }, "payload": { "type": "object", "properties": { "action": { "type": "string", "const": "resume" }, "runId": { "type": "string" }, "acknowledgeUnknownEffects": { "type": "boolean" } }, "required": ["action", "runId", "acknowledgeUnknownEffects"], "additionalProperties": false }, "sentAt": { "type": "string" }, "goalId": { "type": "string" }, "replyTo": { "type": "string" } }, "required": ["id", "name", "type", "source", "target", "payload", "sentAt", "goalId", "replyTo"], "additionalProperties": false }, { "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "type": { "type": "string", "const": "instruction" }, "source": { "$ref": "#/definitions/TriggerActor" }, "target": { "$ref": "#/definitions/TriggerTarget" }, "payload": { "type": "object", "properties": { "action": { "type": "string", "const": "continue" }, "textAttachments": { "type": "array", "items": { "$ref": "#/definitions/GoalTextAttachment" }, "description": "\u53D7\u7406\u65F6\u5DF2\u51BB\u7ED3\u7684\u9644\u4EF6\uFF0C\u91CD\u653E\u4E0D\u518D\u8BBF\u95EE\u78C1\u76D8\u539F\u4EF6\u3002", "minItems": 1, "maxItems": 4 }, "textAttachmentsDigest": { "type": "string", "description": "\u7528\u6237\u539F\u59CB\u9009\u62E9\u7684\u6458\u8981\uFF1B\u4EC5\u7528\u4E8E\u91CD\u8BD5\u53BB\u91CD\uFF0C\u4E0D\u8FDB\u5165\u6A21\u578B\u4E0A\u4E0B\u6587\u3002", "pattern": "^[0-9a-f]{64}$" }, "skillSelection": { "anyOf": [{ "$ref": "#/definitions/SkillSelection" }, { "type": "null" }] }, "runId": { "type": "string" }, "content": { "type": "string" }, "reasoningEffort": { "type": "string", "enum": ["none", "low", "medium", "high", "xhigh", "max"] }, "purpose": { "type": "string", "enum": ["spec", "architecture-proposal"], "description": "\u63D0\u4F9B\u65F6\u4E0B\u4E00 Run \u4EE5 Spec Writing \u76EE\u7684\u5F00\u59CB\u3002" } }, "required": ["action", "runId", "content"], "additionalProperties": false }, "sentAt": { "type": "string" }, "goalId": { "type": "string" }, "replyTo": { "type": "string" } }, "required": ["id", "name", "type", "source", "target", "payload", "sentAt", "goalId", "replyTo"], "additionalProperties": false }, { "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "type": { "type": "string", "const": "lifecycle" }, "source": { "$ref": "#/definitions/TriggerActor" }, "target": { "$ref": "#/definitions/TriggerTarget" }, "payload": { "type": "object", "properties": { "action": { "type": "string", "const": "started" } }, "required": ["action"], "additionalProperties": false }, "sentAt": { "type": "string" } }, "required": ["id", "name", "type", "source", "target", "payload", "sentAt"], "additionalProperties": false }, { "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "type": { "type": "string", "const": "lifecycle" }, "source": { "$ref": "#/definitions/TriggerActor" }, "target": { "$ref": "#/definitions/TriggerTarget" }, "payload": { "type": "object", "properties": { "action": { "type": "string", "const": "exited" }, "outcome": { "type": "string", "enum": ["normal", "unexpected"] }, "processExit": { "type": "object", "properties": { "workerId": { "type": "string" }, "generation": { "type": "string" } }, "required": ["workerId", "generation"], "additionalProperties": false, "description": "\u4EC5\u5728\u786E\u8BA4 OS \u8FDB\u7A0B\u9000\u51FA\u65F6\u63D0\u4F9B\uFF1B\u63A7\u5236\u901A\u9053\u65AD\u5F00\u4E0D\u8BC1\u660E\u9000\u51FA\u3002" } }, "required": ["action", "outcome"], "additionalProperties": false }, "sentAt": { "type": "string" } }, "required": ["id", "name", "type", "source", "target", "payload", "sentAt"], "additionalProperties": false }, { "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "type": { "type": "string", "const": "collaboration" }, "source": { "$ref": "#/definitions/TriggerActor" }, "target": { "$ref": "#/definitions/TriggerTarget" }, "payload": { "type": "object", "properties": { "action": { "type": "string", "const": "requested" } }, "required": ["action"], "additionalProperties": false }, "sentAt": { "type": "string" }, "goalId": { "type": "string" } }, "required": ["id", "name", "type", "source", "target", "payload", "sentAt"], "additionalProperties": false }, { "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "type": { "type": "string", "const": "collaboration" }, "source": { "$ref": "#/definitions/TriggerActor" }, "target": { "$ref": "#/definitions/TriggerTarget" }, "payload": { "type": "object", "properties": { "action": { "type": "string", "const": "result" } }, "required": ["action"], "additionalProperties": false }, "sentAt": { "type": "string" }, "goalId": { "type": "string" }, "replyTo": { "type": "string" } }, "required": ["id", "name", "type", "source", "target", "payload", "sentAt", "replyTo"], "additionalProperties": false }], "description": "Supervisor\u3001Worker \u4E0E\u5916\u90E8\u751F\u4EA7\u8005\u5171\u4EAB\u7684\u4E0D\u53EF\u53D8\u6D88\u606F\u534F\u8BAE\u3002" };
    var schema14 = { "type": "string", "enum": ["supervisor", "worker"], "description": "Trigger \u7684\u903B\u8F91\u6295\u9012\u89D2\u8272\u3002" };
    var pattern0 = new RegExp("^(?:global|project):(?=[a-z0-9-]{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$", "u");
    var pattern1 = new RegExp("^[a-f0-9]{64}$", "u");
    var pattern3 = new RegExp("^[0-9a-f]{64}$", "u");
    var func2 = Object.prototype.hasOwnProperty;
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
    var func11 = require_ucs2length().default;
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
              if (!(key4 === "action" || key4 === "material" || key4 === "skillSelection")) {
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
          } else {
            const err58 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/0/properties/payload/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err58];
            } else {
              vErrors.push(err58);
            }
            errors++;
          }
        }
        if (data.sentAt !== void 0) {
          if (typeof data.sentAt !== "string") {
            const err59 = { instancePath: instancePath + "/sentAt", schemaPath: "#/anyOf/0/properties/sentAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err59];
            } else {
              vErrors.push(err59);
            }
            errors++;
          }
        }
      } else {
        const err60 = { instancePath, schemaPath: "#/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err60];
        } else {
          vErrors.push(err60);
        }
        errors++;
      }
      var _valid0 = _errs1 === errors;
      valid0 = valid0 || _valid0;
      if (!valid0) {
        const _errs63 = errors;
        if (data && typeof data == "object" && !Array.isArray(data)) {
          if (data.id === void 0) {
            const err61 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
            if (vErrors === null) {
              vErrors = [err61];
            } else {
              vErrors.push(err61);
            }
            errors++;
          }
          if (data.name === void 0) {
            const err62 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
            if (vErrors === null) {
              vErrors = [err62];
            } else {
              vErrors.push(err62);
            }
            errors++;
          }
          if (data.type === void 0) {
            const err63 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
            if (vErrors === null) {
              vErrors = [err63];
            } else {
              vErrors.push(err63);
            }
            errors++;
          }
          if (data.source === void 0) {
            const err64 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
            if (vErrors === null) {
              vErrors = [err64];
            } else {
              vErrors.push(err64);
            }
            errors++;
          }
          if (data.target === void 0) {
            const err65 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
            if (vErrors === null) {
              vErrors = [err65];
            } else {
              vErrors.push(err65);
            }
            errors++;
          }
          if (data.payload === void 0) {
            const err66 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "payload" }, message: "must have required property 'payload'" };
            if (vErrors === null) {
              vErrors = [err66];
            } else {
              vErrors.push(err66);
            }
            errors++;
          }
          if (data.sentAt === void 0) {
            const err67 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "sentAt" }, message: "must have required property 'sentAt'" };
            if (vErrors === null) {
              vErrors = [err67];
            } else {
              vErrors.push(err67);
            }
            errors++;
          }
          if (data.goalId === void 0) {
            const err68 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
            if (vErrors === null) {
              vErrors = [err68];
            } else {
              vErrors.push(err68);
            }
            errors++;
          }
          if (data.replyTo === void 0) {
            const err69 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "replyTo" }, message: "must have required property 'replyTo'" };
            if (vErrors === null) {
              vErrors = [err69];
            } else {
              vErrors.push(err69);
            }
            errors++;
          }
          for (const key7 in data) {
            if (!func2.call(schema12.anyOf[1].properties, key7)) {
              const err70 = { instancePath, schemaPath: "#/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key7 }, message: "must NOT have additional properties" };
              if (vErrors === null) {
                vErrors = [err70];
              } else {
                vErrors.push(err70);
              }
              errors++;
            }
          }
          if (data.id !== void 0) {
            if (typeof data.id !== "string") {
              const err71 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/1/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err71];
              } else {
                vErrors.push(err71);
              }
              errors++;
            }
          }
          if (data.name !== void 0) {
            if (typeof data.name !== "string") {
              const err72 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/1/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err72];
              } else {
                vErrors.push(err72);
              }
              errors++;
            }
          }
          if (data.type !== void 0) {
            let data22 = data.type;
            if (typeof data22 !== "string") {
              const err73 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/1/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err73];
              } else {
                vErrors.push(err73);
              }
              errors++;
            }
            if ("response" !== data22) {
              const err74 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/1/properties/type/const", keyword: "const", params: { allowedValue: "response" }, message: "must be equal to constant" };
              if (vErrors === null) {
                vErrors = [err74];
              } else {
                vErrors.push(err74);
              }
              errors++;
            }
          }
          if (data.source !== void 0) {
            let data23 = data.source;
            const _errs74 = errors;
            let valid15 = false;
            const _errs75 = errors;
            if (data23 && typeof data23 == "object" && !Array.isArray(data23)) {
              if (data23.role === void 0) {
                const err75 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                if (vErrors === null) {
                  vErrors = [err75];
                } else {
                  vErrors.push(err75);
                }
                errors++;
              }
              if (data23.workerId === void 0) {
                const err76 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
                if (vErrors === null) {
                  vErrors = [err76];
                } else {
                  vErrors.push(err76);
                }
                errors++;
              }
              if (data23.generation === void 0) {
                const err77 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                if (vErrors === null) {
                  vErrors = [err77];
                } else {
                  vErrors.push(err77);
                }
                errors++;
              }
              for (const key8 in data23) {
                if (!(key8 === "role" || key8 === "workerId" || key8 === "generation")) {
                  const err78 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key8 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err78];
                  } else {
                    vErrors.push(err78);
                  }
                  errors++;
                }
              }
              if (data23.role !== void 0) {
                let data24 = data23.role;
                if (typeof data24 !== "string") {
                  const err79 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err79];
                  } else {
                    vErrors.push(err79);
                  }
                  errors++;
                }
                if ("worker" !== data24) {
                  const err80 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/const", keyword: "const", params: { allowedValue: "worker" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err80];
                  } else {
                    vErrors.push(err80);
                  }
                  errors++;
                }
              }
              if (data23.workerId !== void 0) {
                if (typeof data23.workerId !== "string") {
                  const err81 = { instancePath: instancePath + "/source/workerId", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err81];
                  } else {
                    vErrors.push(err81);
                  }
                  errors++;
                }
              }
              if (data23.generation !== void 0) {
                if (typeof data23.generation !== "string") {
                  const err82 = { instancePath: instancePath + "/source/generation", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err82];
                  } else {
                    vErrors.push(err82);
                  }
                  errors++;
                }
              }
            } else {
              const err83 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err83];
              } else {
                vErrors.push(err83);
              }
              errors++;
            }
            var _valid3 = _errs75 === errors;
            valid15 = valid15 || _valid3;
            if (!valid15) {
              const _errs84 = errors;
              if (data23 && typeof data23 == "object" && !Array.isArray(data23)) {
                if (data23.role === void 0) {
                  const err84 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                  if (vErrors === null) {
                    vErrors = [err84];
                  } else {
                    vErrors.push(err84);
                  }
                  errors++;
                }
                if (data23.externalId === void 0) {
                  const err85 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "externalId" }, message: "must have required property 'externalId'" };
                  if (vErrors === null) {
                    vErrors = [err85];
                  } else {
                    vErrors.push(err85);
                  }
                  errors++;
                }
                for (const key9 in data23) {
                  if (!(key9 === "role" || key9 === "externalId")) {
                    const err86 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key9 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err86];
                    } else {
                      vErrors.push(err86);
                    }
                    errors++;
                  }
                }
                if (data23.role !== void 0) {
                  let data27 = data23.role;
                  if (typeof data27 !== "string") {
                    const err87 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err87];
                    } else {
                      vErrors.push(err87);
                    }
                    errors++;
                  }
                  if ("external" !== data27) {
                    const err88 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/const", keyword: "const", params: { allowedValue: "external" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err88];
                    } else {
                      vErrors.push(err88);
                    }
                    errors++;
                  }
                }
                if (data23.externalId !== void 0) {
                  if (typeof data23.externalId !== "string") {
                    const err89 = { instancePath: instancePath + "/source/externalId", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/externalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err89];
                    } else {
                      vErrors.push(err89);
                    }
                    errors++;
                  }
                }
              } else {
                const err90 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err90];
                } else {
                  vErrors.push(err90);
                }
                errors++;
              }
              var _valid3 = _errs84 === errors;
              valid15 = valid15 || _valid3;
              if (!valid15) {
                const _errs91 = errors;
                if (data23 && typeof data23 == "object" && !Array.isArray(data23)) {
                  if (data23.role === void 0) {
                    const err91 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                    if (vErrors === null) {
                      vErrors = [err91];
                    } else {
                      vErrors.push(err91);
                    }
                    errors++;
                  }
                  for (const key10 in data23) {
                    if (!(key10 === "role")) {
                      const err92 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key10 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err92];
                      } else {
                        vErrors.push(err92);
                      }
                      errors++;
                    }
                  }
                  if (data23.role !== void 0) {
                    let data29 = data23.role;
                    if (typeof data29 !== "string") {
                      const err93 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err93];
                      } else {
                        vErrors.push(err93);
                      }
                      errors++;
                    }
                    if ("supervisor" !== data29) {
                      const err94 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/const", keyword: "const", params: { allowedValue: "supervisor" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err94];
                      } else {
                        vErrors.push(err94);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err95 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err95];
                  } else {
                    vErrors.push(err95);
                  }
                  errors++;
                }
                var _valid3 = _errs91 === errors;
                valid15 = valid15 || _valid3;
              }
            }
            if (!valid15) {
              const err96 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
              if (vErrors === null) {
                vErrors = [err96];
              } else {
                vErrors.push(err96);
              }
              errors++;
            } else {
              errors = _errs74;
              if (vErrors !== null) {
                if (_errs74) {
                  vErrors.length = _errs74;
                } else {
                  vErrors = null;
                }
              }
            }
          }
          if (data.target !== void 0) {
            let data30 = data.target;
            if (typeof data30 !== "string") {
              const err97 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err97];
              } else {
                vErrors.push(err97);
              }
              errors++;
            }
            if (!(data30 === "supervisor" || data30 === "worker")) {
              const err98 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
              if (vErrors === null) {
                vErrors = [err98];
              } else {
                vErrors.push(err98);
              }
              errors++;
            }
          }
          if (data.payload !== void 0) {
            let data31 = data.payload;
            if (data31 && typeof data31 == "object" && !Array.isArray(data31)) {
              if (data31.action === void 0) {
                const err99 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/1/properties/payload/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                if (vErrors === null) {
                  vErrors = [err99];
                } else {
                  vErrors.push(err99);
                }
                errors++;
              }
              for (const key11 in data31) {
                if (!(key11 === "action")) {
                  const err100 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/1/properties/payload/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key11 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err100];
                  } else {
                    vErrors.push(err100);
                  }
                  errors++;
                }
              }
              if (data31.action !== void 0) {
                let data32 = data31.action;
                if (typeof data32 !== "string") {
                  const err101 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/1/properties/payload/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err101];
                  } else {
                    vErrors.push(err101);
                  }
                  errors++;
                }
                if ("goal_created" !== data32) {
                  const err102 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/1/properties/payload/properties/action/const", keyword: "const", params: { allowedValue: "goal_created" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err102];
                  } else {
                    vErrors.push(err102);
                  }
                  errors++;
                }
              }
            } else {
              const err103 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/1/properties/payload/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err103];
              } else {
                vErrors.push(err103);
              }
              errors++;
            }
          }
          if (data.sentAt !== void 0) {
            if (typeof data.sentAt !== "string") {
              const err104 = { instancePath: instancePath + "/sentAt", schemaPath: "#/anyOf/1/properties/sentAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err104];
              } else {
                vErrors.push(err104);
              }
              errors++;
            }
          }
          if (data.goalId !== void 0) {
            if (typeof data.goalId !== "string") {
              const err105 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/1/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err105];
              } else {
                vErrors.push(err105);
              }
              errors++;
            }
          }
          if (data.replyTo !== void 0) {
            if (typeof data.replyTo !== "string") {
              const err106 = { instancePath: instancePath + "/replyTo", schemaPath: "#/anyOf/1/properties/replyTo/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err106];
              } else {
                vErrors.push(err106);
              }
              errors++;
            }
          }
        } else {
          const err107 = { instancePath, schemaPath: "#/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err107];
          } else {
            vErrors.push(err107);
          }
          errors++;
        }
        var _valid0 = _errs63 === errors;
        valid0 = valid0 || _valid0;
        if (!valid0) {
          const _errs110 = errors;
          if (data && typeof data == "object" && !Array.isArray(data)) {
            if (data.id === void 0) {
              const err108 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
              if (vErrors === null) {
                vErrors = [err108];
              } else {
                vErrors.push(err108);
              }
              errors++;
            }
            if (data.name === void 0) {
              const err109 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
              if (vErrors === null) {
                vErrors = [err109];
              } else {
                vErrors.push(err109);
              }
              errors++;
            }
            if (data.type === void 0) {
              const err110 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
              if (vErrors === null) {
                vErrors = [err110];
              } else {
                vErrors.push(err110);
              }
              errors++;
            }
            if (data.source === void 0) {
              const err111 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
              if (vErrors === null) {
                vErrors = [err111];
              } else {
                vErrors.push(err111);
              }
              errors++;
            }
            if (data.target === void 0) {
              const err112 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
              if (vErrors === null) {
                vErrors = [err112];
              } else {
                vErrors.push(err112);
              }
              errors++;
            }
            if (data.payload === void 0) {
              const err113 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "payload" }, message: "must have required property 'payload'" };
              if (vErrors === null) {
                vErrors = [err113];
              } else {
                vErrors.push(err113);
              }
              errors++;
            }
            if (data.sentAt === void 0) {
              const err114 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "sentAt" }, message: "must have required property 'sentAt'" };
              if (vErrors === null) {
                vErrors = [err114];
              } else {
                vErrors.push(err114);
              }
              errors++;
            }
            if (data.goalId === void 0) {
              const err115 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
              if (vErrors === null) {
                vErrors = [err115];
              } else {
                vErrors.push(err115);
              }
              errors++;
            }
            if (data.replyTo === void 0) {
              const err116 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "replyTo" }, message: "must have required property 'replyTo'" };
              if (vErrors === null) {
                vErrors = [err116];
              } else {
                vErrors.push(err116);
              }
              errors++;
            }
            for (const key12 in data) {
              if (!func2.call(schema12.anyOf[2].properties, key12)) {
                const err117 = { instancePath, schemaPath: "#/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key12 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err117];
                } else {
                  vErrors.push(err117);
                }
                errors++;
              }
            }
            if (data.id !== void 0) {
              if (typeof data.id !== "string") {
                const err118 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/2/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err118];
                } else {
                  vErrors.push(err118);
                }
                errors++;
              }
            }
            if (data.name !== void 0) {
              if (typeof data.name !== "string") {
                const err119 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/2/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err119];
                } else {
                  vErrors.push(err119);
                }
                errors++;
              }
            }
            if (data.type !== void 0) {
              let data38 = data.type;
              if (typeof data38 !== "string") {
                const err120 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/2/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err120];
                } else {
                  vErrors.push(err120);
                }
                errors++;
              }
              if ("response" !== data38) {
                const err121 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/2/properties/type/const", keyword: "const", params: { allowedValue: "response" }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err121];
                } else {
                  vErrors.push(err121);
                }
                errors++;
              }
            }
            if (data.source !== void 0) {
              let data39 = data.source;
              const _errs121 = errors;
              let valid23 = false;
              const _errs122 = errors;
              if (data39 && typeof data39 == "object" && !Array.isArray(data39)) {
                if (data39.role === void 0) {
                  const err122 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                  if (vErrors === null) {
                    vErrors = [err122];
                  } else {
                    vErrors.push(err122);
                  }
                  errors++;
                }
                if (data39.workerId === void 0) {
                  const err123 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
                  if (vErrors === null) {
                    vErrors = [err123];
                  } else {
                    vErrors.push(err123);
                  }
                  errors++;
                }
                if (data39.generation === void 0) {
                  const err124 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                  if (vErrors === null) {
                    vErrors = [err124];
                  } else {
                    vErrors.push(err124);
                  }
                  errors++;
                }
                for (const key13 in data39) {
                  if (!(key13 === "role" || key13 === "workerId" || key13 === "generation")) {
                    const err125 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key13 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err125];
                    } else {
                      vErrors.push(err125);
                    }
                    errors++;
                  }
                }
                if (data39.role !== void 0) {
                  let data40 = data39.role;
                  if (typeof data40 !== "string") {
                    const err126 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err126];
                    } else {
                      vErrors.push(err126);
                    }
                    errors++;
                  }
                  if ("worker" !== data40) {
                    const err127 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/const", keyword: "const", params: { allowedValue: "worker" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err127];
                    } else {
                      vErrors.push(err127);
                    }
                    errors++;
                  }
                }
                if (data39.workerId !== void 0) {
                  if (typeof data39.workerId !== "string") {
                    const err128 = { instancePath: instancePath + "/source/workerId", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err128];
                    } else {
                      vErrors.push(err128);
                    }
                    errors++;
                  }
                }
                if (data39.generation !== void 0) {
                  if (typeof data39.generation !== "string") {
                    const err129 = { instancePath: instancePath + "/source/generation", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err129];
                    } else {
                      vErrors.push(err129);
                    }
                    errors++;
                  }
                }
              } else {
                const err130 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err130];
                } else {
                  vErrors.push(err130);
                }
                errors++;
              }
              var _valid4 = _errs122 === errors;
              valid23 = valid23 || _valid4;
              if (!valid23) {
                const _errs131 = errors;
                if (data39 && typeof data39 == "object" && !Array.isArray(data39)) {
                  if (data39.role === void 0) {
                    const err131 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                    if (vErrors === null) {
                      vErrors = [err131];
                    } else {
                      vErrors.push(err131);
                    }
                    errors++;
                  }
                  if (data39.externalId === void 0) {
                    const err132 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "externalId" }, message: "must have required property 'externalId'" };
                    if (vErrors === null) {
                      vErrors = [err132];
                    } else {
                      vErrors.push(err132);
                    }
                    errors++;
                  }
                  for (const key14 in data39) {
                    if (!(key14 === "role" || key14 === "externalId")) {
                      const err133 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key14 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err133];
                      } else {
                        vErrors.push(err133);
                      }
                      errors++;
                    }
                  }
                  if (data39.role !== void 0) {
                    let data43 = data39.role;
                    if (typeof data43 !== "string") {
                      const err134 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err134];
                      } else {
                        vErrors.push(err134);
                      }
                      errors++;
                    }
                    if ("external" !== data43) {
                      const err135 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/const", keyword: "const", params: { allowedValue: "external" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err135];
                      } else {
                        vErrors.push(err135);
                      }
                      errors++;
                    }
                  }
                  if (data39.externalId !== void 0) {
                    if (typeof data39.externalId !== "string") {
                      const err136 = { instancePath: instancePath + "/source/externalId", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/externalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err136];
                      } else {
                        vErrors.push(err136);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err137 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err137];
                  } else {
                    vErrors.push(err137);
                  }
                  errors++;
                }
                var _valid4 = _errs131 === errors;
                valid23 = valid23 || _valid4;
                if (!valid23) {
                  const _errs138 = errors;
                  if (data39 && typeof data39 == "object" && !Array.isArray(data39)) {
                    if (data39.role === void 0) {
                      const err138 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                      if (vErrors === null) {
                        vErrors = [err138];
                      } else {
                        vErrors.push(err138);
                      }
                      errors++;
                    }
                    for (const key15 in data39) {
                      if (!(key15 === "role")) {
                        const err139 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key15 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err139];
                        } else {
                          vErrors.push(err139);
                        }
                        errors++;
                      }
                    }
                    if (data39.role !== void 0) {
                      let data45 = data39.role;
                      if (typeof data45 !== "string") {
                        const err140 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err140];
                        } else {
                          vErrors.push(err140);
                        }
                        errors++;
                      }
                      if ("supervisor" !== data45) {
                        const err141 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/const", keyword: "const", params: { allowedValue: "supervisor" }, message: "must be equal to constant" };
                        if (vErrors === null) {
                          vErrors = [err141];
                        } else {
                          vErrors.push(err141);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err142 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err142];
                    } else {
                      vErrors.push(err142);
                    }
                    errors++;
                  }
                  var _valid4 = _errs138 === errors;
                  valid23 = valid23 || _valid4;
                }
              }
              if (!valid23) {
                const err143 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                if (vErrors === null) {
                  vErrors = [err143];
                } else {
                  vErrors.push(err143);
                }
                errors++;
              } else {
                errors = _errs121;
                if (vErrors !== null) {
                  if (_errs121) {
                    vErrors.length = _errs121;
                  } else {
                    vErrors = null;
                  }
                }
              }
            }
            if (data.target !== void 0) {
              let data46 = data.target;
              if (typeof data46 !== "string") {
                const err144 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err144];
                } else {
                  vErrors.push(err144);
                }
                errors++;
              }
              if (!(data46 === "supervisor" || data46 === "worker")) {
                const err145 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
                if (vErrors === null) {
                  vErrors = [err145];
                } else {
                  vErrors.push(err145);
                }
                errors++;
              }
            }
            if (data.payload !== void 0) {
              let data47 = data.payload;
              const _errs147 = errors;
              let valid28 = false;
              const _errs148 = errors;
              if (data47 && typeof data47 == "object" && !Array.isArray(data47)) {
                if (data47.action === void 0) {
                  const err146 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/2/properties/payload/anyOf/0/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                  if (vErrors === null) {
                    vErrors = [err146];
                  } else {
                    vErrors.push(err146);
                  }
                  errors++;
                }
                if (data47.runId === void 0) {
                  const err147 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/2/properties/payload/anyOf/0/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                  if (vErrors === null) {
                    vErrors = [err147];
                  } else {
                    vErrors.push(err147);
                  }
                  errors++;
                }
                if (data47.status === void 0) {
                  const err148 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/2/properties/payload/anyOf/0/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
                  if (vErrors === null) {
                    vErrors = [err148];
                  } else {
                    vErrors.push(err148);
                  }
                  errors++;
                }
                for (const key16 in data47) {
                  if (!(key16 === "action" || key16 === "runId" || key16 === "status")) {
                    const err149 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/2/properties/payload/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key16 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err149];
                    } else {
                      vErrors.push(err149);
                    }
                    errors++;
                  }
                }
                if (data47.action !== void 0) {
                  let data48 = data47.action;
                  if (typeof data48 !== "string") {
                    const err150 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/2/properties/payload/anyOf/0/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err150];
                    } else {
                      vErrors.push(err150);
                    }
                    errors++;
                  }
                  if ("progress" !== data48) {
                    const err151 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/2/properties/payload/anyOf/0/properties/action/const", keyword: "const", params: { allowedValue: "progress" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err151];
                    } else {
                      vErrors.push(err151);
                    }
                    errors++;
                  }
                }
                if (data47.runId !== void 0) {
                  if (typeof data47.runId !== "string") {
                    const err152 = { instancePath: instancePath + "/payload/runId", schemaPath: "#/anyOf/2/properties/payload/anyOf/0/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err152];
                    } else {
                      vErrors.push(err152);
                    }
                    errors++;
                  }
                }
                if (data47.status !== void 0) {
                  let data50 = data47.status;
                  if (typeof data50 !== "string") {
                    const err153 = { instancePath: instancePath + "/payload/status", schemaPath: "#/anyOf/2/properties/payload/anyOf/0/properties/status/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err153];
                    } else {
                      vErrors.push(err153);
                    }
                    errors++;
                  }
                  if ("running" !== data50) {
                    const err154 = { instancePath: instancePath + "/payload/status", schemaPath: "#/anyOf/2/properties/payload/anyOf/0/properties/status/const", keyword: "const", params: { allowedValue: "running" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err154];
                    } else {
                      vErrors.push(err154);
                    }
                    errors++;
                  }
                }
              } else {
                const err155 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/2/properties/payload/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err155];
                } else {
                  vErrors.push(err155);
                }
                errors++;
              }
              var _valid5 = _errs148 === errors;
              valid28 = valid28 || _valid5;
              if (!valid28) {
                const _errs157 = errors;
                if (data47 && typeof data47 == "object" && !Array.isArray(data47)) {
                  if (data47.action === void 0) {
                    const err156 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/2/properties/payload/anyOf/1/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                    if (vErrors === null) {
                      vErrors = [err156];
                    } else {
                      vErrors.push(err156);
                    }
                    errors++;
                  }
                  if (data47.runId === void 0) {
                    const err157 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/2/properties/payload/anyOf/1/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                    if (vErrors === null) {
                      vErrors = [err157];
                    } else {
                      vErrors.push(err157);
                    }
                    errors++;
                  }
                  if (data47.status === void 0) {
                    const err158 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/2/properties/payload/anyOf/1/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
                    if (vErrors === null) {
                      vErrors = [err158];
                    } else {
                      vErrors.push(err158);
                    }
                    errors++;
                  }
                  if (data47.waitingFor === void 0) {
                    const err159 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/2/properties/payload/anyOf/1/required", keyword: "required", params: { missingProperty: "waitingFor" }, message: "must have required property 'waitingFor'" };
                    if (vErrors === null) {
                      vErrors = [err159];
                    } else {
                      vErrors.push(err159);
                    }
                    errors++;
                  }
                  for (const key17 in data47) {
                    if (!(key17 === "action" || key17 === "runId" || key17 === "status" || key17 === "waitingFor")) {
                      const err160 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/2/properties/payload/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key17 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err160];
                      } else {
                        vErrors.push(err160);
                      }
                      errors++;
                    }
                  }
                  if (data47.action !== void 0) {
                    let data51 = data47.action;
                    if (typeof data51 !== "string") {
                      const err161 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/2/properties/payload/anyOf/1/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err161];
                      } else {
                        vErrors.push(err161);
                      }
                      errors++;
                    }
                    if ("progress" !== data51) {
                      const err162 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/2/properties/payload/anyOf/1/properties/action/const", keyword: "const", params: { allowedValue: "progress" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err162];
                      } else {
                        vErrors.push(err162);
                      }
                      errors++;
                    }
                  }
                  if (data47.runId !== void 0) {
                    if (typeof data47.runId !== "string") {
                      const err163 = { instancePath: instancePath + "/payload/runId", schemaPath: "#/anyOf/2/properties/payload/anyOf/1/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err163];
                      } else {
                        vErrors.push(err163);
                      }
                      errors++;
                    }
                  }
                  if (data47.status !== void 0) {
                    let data53 = data47.status;
                    if (typeof data53 !== "string") {
                      const err164 = { instancePath: instancePath + "/payload/status", schemaPath: "#/anyOf/2/properties/payload/anyOf/1/properties/status/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err164];
                      } else {
                        vErrors.push(err164);
                      }
                      errors++;
                    }
                    if ("waiting" !== data53) {
                      const err165 = { instancePath: instancePath + "/payload/status", schemaPath: "#/anyOf/2/properties/payload/anyOf/1/properties/status/const", keyword: "const", params: { allowedValue: "waiting" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err165];
                      } else {
                        vErrors.push(err165);
                      }
                      errors++;
                    }
                  }
                  if (data47.waitingFor !== void 0) {
                    let data54 = data47.waitingFor;
                    if (typeof data54 !== "string") {
                      const err166 = { instancePath: instancePath + "/payload/waitingFor", schemaPath: "#/anyOf/2/properties/payload/anyOf/1/properties/waitingFor/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err166];
                      } else {
                        vErrors.push(err166);
                      }
                      errors++;
                    }
                    if (!(data54 === "ask_user" || data54 === "action_approval" || data54 === "action_recovery" || data54 === "blocked")) {
                      const err167 = { instancePath: instancePath + "/payload/waitingFor", schemaPath: "#/anyOf/2/properties/payload/anyOf/1/properties/waitingFor/enum", keyword: "enum", params: { allowedValues: schema12.anyOf[2].properties.payload.anyOf[1].properties.waitingFor.enum }, message: "must be equal to one of the allowed values" };
                      if (vErrors === null) {
                        vErrors = [err167];
                      } else {
                        vErrors.push(err167);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err168 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/2/properties/payload/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err168];
                  } else {
                    vErrors.push(err168);
                  }
                  errors++;
                }
                var _valid5 = _errs157 === errors;
                valid28 = valid28 || _valid5;
              }
              if (!valid28) {
                const err169 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/2/properties/payload/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                if (vErrors === null) {
                  vErrors = [err169];
                } else {
                  vErrors.push(err169);
                }
                errors++;
              } else {
                errors = _errs147;
                if (vErrors !== null) {
                  if (_errs147) {
                    vErrors.length = _errs147;
                  } else {
                    vErrors = null;
                  }
                }
              }
            }
            if (data.sentAt !== void 0) {
              if (typeof data.sentAt !== "string") {
                const err170 = { instancePath: instancePath + "/sentAt", schemaPath: "#/anyOf/2/properties/sentAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err170];
                } else {
                  vErrors.push(err170);
                }
                errors++;
              }
            }
            if (data.goalId !== void 0) {
              if (typeof data.goalId !== "string") {
                const err171 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/2/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err171];
                } else {
                  vErrors.push(err171);
                }
                errors++;
              }
            }
            if (data.replyTo !== void 0) {
              if (typeof data.replyTo !== "string") {
                const err172 = { instancePath: instancePath + "/replyTo", schemaPath: "#/anyOf/2/properties/replyTo/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err172];
                } else {
                  vErrors.push(err172);
                }
                errors++;
              }
            }
          } else {
            const err173 = { instancePath, schemaPath: "#/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err173];
            } else {
              vErrors.push(err173);
            }
            errors++;
          }
          var _valid0 = _errs110 === errors;
          valid0 = valid0 || _valid0;
          if (!valid0) {
            const _errs174 = errors;
            if (data && typeof data == "object" && !Array.isArray(data)) {
              if (data.id === void 0) {
                const err174 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                if (vErrors === null) {
                  vErrors = [err174];
                } else {
                  vErrors.push(err174);
                }
                errors++;
              }
              if (data.name === void 0) {
                const err175 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                if (vErrors === null) {
                  vErrors = [err175];
                } else {
                  vErrors.push(err175);
                }
                errors++;
              }
              if (data.type === void 0) {
                const err176 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                if (vErrors === null) {
                  vErrors = [err176];
                } else {
                  vErrors.push(err176);
                }
                errors++;
              }
              if (data.source === void 0) {
                const err177 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
                if (vErrors === null) {
                  vErrors = [err177];
                } else {
                  vErrors.push(err177);
                }
                errors++;
              }
              if (data.target === void 0) {
                const err178 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
                if (vErrors === null) {
                  vErrors = [err178];
                } else {
                  vErrors.push(err178);
                }
                errors++;
              }
              if (data.payload === void 0) {
                const err179 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "payload" }, message: "must have required property 'payload'" };
                if (vErrors === null) {
                  vErrors = [err179];
                } else {
                  vErrors.push(err179);
                }
                errors++;
              }
              if (data.sentAt === void 0) {
                const err180 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "sentAt" }, message: "must have required property 'sentAt'" };
                if (vErrors === null) {
                  vErrors = [err180];
                } else {
                  vErrors.push(err180);
                }
                errors++;
              }
              if (data.goalId === void 0) {
                const err181 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                if (vErrors === null) {
                  vErrors = [err181];
                } else {
                  vErrors.push(err181);
                }
                errors++;
              }
              if (data.replyTo === void 0) {
                const err182 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "replyTo" }, message: "must have required property 'replyTo'" };
                if (vErrors === null) {
                  vErrors = [err182];
                } else {
                  vErrors.push(err182);
                }
                errors++;
              }
              for (const key18 in data) {
                if (!func2.call(schema12.anyOf[3].properties, key18)) {
                  const err183 = { instancePath, schemaPath: "#/anyOf/3/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key18 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err183];
                  } else {
                    vErrors.push(err183);
                  }
                  errors++;
                }
              }
              if (data.id !== void 0) {
                if (typeof data.id !== "string") {
                  const err184 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/3/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err184];
                  } else {
                    vErrors.push(err184);
                  }
                  errors++;
                }
              }
              if (data.name !== void 0) {
                if (typeof data.name !== "string") {
                  const err185 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/3/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err185];
                  } else {
                    vErrors.push(err185);
                  }
                  errors++;
                }
              }
              if (data.type !== void 0) {
                let data60 = data.type;
                if (typeof data60 !== "string") {
                  const err186 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/3/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err186];
                  } else {
                    vErrors.push(err186);
                  }
                  errors++;
                }
                if ("response" !== data60) {
                  const err187 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/3/properties/type/const", keyword: "const", params: { allowedValue: "response" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err187];
                  } else {
                    vErrors.push(err187);
                  }
                  errors++;
                }
              }
              if (data.source !== void 0) {
                let data61 = data.source;
                const _errs185 = errors;
                let valid33 = false;
                const _errs186 = errors;
                if (data61 && typeof data61 == "object" && !Array.isArray(data61)) {
                  if (data61.role === void 0) {
                    const err188 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                    if (vErrors === null) {
                      vErrors = [err188];
                    } else {
                      vErrors.push(err188);
                    }
                    errors++;
                  }
                  if (data61.workerId === void 0) {
                    const err189 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
                    if (vErrors === null) {
                      vErrors = [err189];
                    } else {
                      vErrors.push(err189);
                    }
                    errors++;
                  }
                  if (data61.generation === void 0) {
                    const err190 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                    if (vErrors === null) {
                      vErrors = [err190];
                    } else {
                      vErrors.push(err190);
                    }
                    errors++;
                  }
                  for (const key19 in data61) {
                    if (!(key19 === "role" || key19 === "workerId" || key19 === "generation")) {
                      const err191 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key19 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err191];
                      } else {
                        vErrors.push(err191);
                      }
                      errors++;
                    }
                  }
                  if (data61.role !== void 0) {
                    let data62 = data61.role;
                    if (typeof data62 !== "string") {
                      const err192 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err192];
                      } else {
                        vErrors.push(err192);
                      }
                      errors++;
                    }
                    if ("worker" !== data62) {
                      const err193 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/const", keyword: "const", params: { allowedValue: "worker" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err193];
                      } else {
                        vErrors.push(err193);
                      }
                      errors++;
                    }
                  }
                  if (data61.workerId !== void 0) {
                    if (typeof data61.workerId !== "string") {
                      const err194 = { instancePath: instancePath + "/source/workerId", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err194];
                      } else {
                        vErrors.push(err194);
                      }
                      errors++;
                    }
                  }
                  if (data61.generation !== void 0) {
                    if (typeof data61.generation !== "string") {
                      const err195 = { instancePath: instancePath + "/source/generation", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err195];
                      } else {
                        vErrors.push(err195);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err196 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err196];
                  } else {
                    vErrors.push(err196);
                  }
                  errors++;
                }
                var _valid6 = _errs186 === errors;
                valid33 = valid33 || _valid6;
                if (!valid33) {
                  const _errs195 = errors;
                  if (data61 && typeof data61 == "object" && !Array.isArray(data61)) {
                    if (data61.role === void 0) {
                      const err197 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                      if (vErrors === null) {
                        vErrors = [err197];
                      } else {
                        vErrors.push(err197);
                      }
                      errors++;
                    }
                    if (data61.externalId === void 0) {
                      const err198 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "externalId" }, message: "must have required property 'externalId'" };
                      if (vErrors === null) {
                        vErrors = [err198];
                      } else {
                        vErrors.push(err198);
                      }
                      errors++;
                    }
                    for (const key20 in data61) {
                      if (!(key20 === "role" || key20 === "externalId")) {
                        const err199 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key20 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err199];
                        } else {
                          vErrors.push(err199);
                        }
                        errors++;
                      }
                    }
                    if (data61.role !== void 0) {
                      let data65 = data61.role;
                      if (typeof data65 !== "string") {
                        const err200 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err200];
                        } else {
                          vErrors.push(err200);
                        }
                        errors++;
                      }
                      if ("external" !== data65) {
                        const err201 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/const", keyword: "const", params: { allowedValue: "external" }, message: "must be equal to constant" };
                        if (vErrors === null) {
                          vErrors = [err201];
                        } else {
                          vErrors.push(err201);
                        }
                        errors++;
                      }
                    }
                    if (data61.externalId !== void 0) {
                      if (typeof data61.externalId !== "string") {
                        const err202 = { instancePath: instancePath + "/source/externalId", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/externalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err202];
                        } else {
                          vErrors.push(err202);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err203 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err203];
                    } else {
                      vErrors.push(err203);
                    }
                    errors++;
                  }
                  var _valid6 = _errs195 === errors;
                  valid33 = valid33 || _valid6;
                  if (!valid33) {
                    const _errs202 = errors;
                    if (data61 && typeof data61 == "object" && !Array.isArray(data61)) {
                      if (data61.role === void 0) {
                        const err204 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                        if (vErrors === null) {
                          vErrors = [err204];
                        } else {
                          vErrors.push(err204);
                        }
                        errors++;
                      }
                      for (const key21 in data61) {
                        if (!(key21 === "role")) {
                          const err205 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key21 }, message: "must NOT have additional properties" };
                          if (vErrors === null) {
                            vErrors = [err205];
                          } else {
                            vErrors.push(err205);
                          }
                          errors++;
                        }
                      }
                      if (data61.role !== void 0) {
                        let data67 = data61.role;
                        if (typeof data67 !== "string") {
                          const err206 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err206];
                          } else {
                            vErrors.push(err206);
                          }
                          errors++;
                        }
                        if ("supervisor" !== data67) {
                          const err207 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/const", keyword: "const", params: { allowedValue: "supervisor" }, message: "must be equal to constant" };
                          if (vErrors === null) {
                            vErrors = [err207];
                          } else {
                            vErrors.push(err207);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err208 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                      if (vErrors === null) {
                        vErrors = [err208];
                      } else {
                        vErrors.push(err208);
                      }
                      errors++;
                    }
                    var _valid6 = _errs202 === errors;
                    valid33 = valid33 || _valid6;
                  }
                }
                if (!valid33) {
                  const err209 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                  if (vErrors === null) {
                    vErrors = [err209];
                  } else {
                    vErrors.push(err209);
                  }
                  errors++;
                } else {
                  errors = _errs185;
                  if (vErrors !== null) {
                    if (_errs185) {
                      vErrors.length = _errs185;
                    } else {
                      vErrors = null;
                    }
                  }
                }
              }
              if (data.target !== void 0) {
                let data68 = data.target;
                if (typeof data68 !== "string") {
                  const err210 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err210];
                  } else {
                    vErrors.push(err210);
                  }
                  errors++;
                }
                if (!(data68 === "supervisor" || data68 === "worker")) {
                  const err211 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
                  if (vErrors === null) {
                    vErrors = [err211];
                  } else {
                    vErrors.push(err211);
                  }
                  errors++;
                }
              }
              if (data.payload !== void 0) {
                let data69 = data.payload;
                if (data69 && typeof data69 == "object" && !Array.isArray(data69)) {
                  if (data69.action === void 0) {
                    const err212 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/3/properties/payload/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                    if (vErrors === null) {
                      vErrors = [err212];
                    } else {
                      vErrors.push(err212);
                    }
                    errors++;
                  }
                  if (data69.runId === void 0) {
                    const err213 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/3/properties/payload/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                    if (vErrors === null) {
                      vErrors = [err213];
                    } else {
                      vErrors.push(err213);
                    }
                    errors++;
                  }
                  if (data69.answer === void 0) {
                    const err214 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/3/properties/payload/required", keyword: "required", params: { missingProperty: "answer" }, message: "must have required property 'answer'" };
                    if (vErrors === null) {
                      vErrors = [err214];
                    } else {
                      vErrors.push(err214);
                    }
                    errors++;
                  }
                  for (const key22 in data69) {
                    if (!(key22 === "action" || key22 === "runId" || key22 === "answer")) {
                      const err215 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/3/properties/payload/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key22 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err215];
                      } else {
                        vErrors.push(err215);
                      }
                      errors++;
                    }
                  }
                  if (data69.action !== void 0) {
                    let data70 = data69.action;
                    if (typeof data70 !== "string") {
                      const err216 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/3/properties/payload/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err216];
                      } else {
                        vErrors.push(err216);
                      }
                      errors++;
                    }
                    if ("completed" !== data70) {
                      const err217 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/3/properties/payload/properties/action/const", keyword: "const", params: { allowedValue: "completed" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err217];
                      } else {
                        vErrors.push(err217);
                      }
                      errors++;
                    }
                  }
                  if (data69.runId !== void 0) {
                    if (typeof data69.runId !== "string") {
                      const err218 = { instancePath: instancePath + "/payload/runId", schemaPath: "#/anyOf/3/properties/payload/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err218];
                      } else {
                        vErrors.push(err218);
                      }
                      errors++;
                    }
                  }
                  if (data69.answer !== void 0) {
                    if (typeof data69.answer !== "string") {
                      const err219 = { instancePath: instancePath + "/payload/answer", schemaPath: "#/anyOf/3/properties/payload/properties/answer/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err219];
                      } else {
                        vErrors.push(err219);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err220 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/3/properties/payload/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err220];
                  } else {
                    vErrors.push(err220);
                  }
                  errors++;
                }
              }
              if (data.sentAt !== void 0) {
                if (typeof data.sentAt !== "string") {
                  const err221 = { instancePath: instancePath + "/sentAt", schemaPath: "#/anyOf/3/properties/sentAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err221];
                  } else {
                    vErrors.push(err221);
                  }
                  errors++;
                }
              }
              if (data.goalId !== void 0) {
                if (typeof data.goalId !== "string") {
                  const err222 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/3/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err222];
                  } else {
                    vErrors.push(err222);
                  }
                  errors++;
                }
              }
              if (data.replyTo !== void 0) {
                if (typeof data.replyTo !== "string") {
                  const err223 = { instancePath: instancePath + "/replyTo", schemaPath: "#/anyOf/3/properties/replyTo/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err223];
                  } else {
                    vErrors.push(err223);
                  }
                  errors++;
                }
              }
            } else {
              const err224 = { instancePath, schemaPath: "#/anyOf/3/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err224];
              } else {
                vErrors.push(err224);
              }
              errors++;
            }
            var _valid0 = _errs174 === errors;
            valid0 = valid0 || _valid0;
            if (!valid0) {
              const _errs225 = errors;
              if (data && typeof data == "object" && !Array.isArray(data)) {
                if (data.id === void 0) {
                  const err225 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                  if (vErrors === null) {
                    vErrors = [err225];
                  } else {
                    vErrors.push(err225);
                  }
                  errors++;
                }
                if (data.name === void 0) {
                  const err226 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                  if (vErrors === null) {
                    vErrors = [err226];
                  } else {
                    vErrors.push(err226);
                  }
                  errors++;
                }
                if (data.type === void 0) {
                  const err227 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                  if (vErrors === null) {
                    vErrors = [err227];
                  } else {
                    vErrors.push(err227);
                  }
                  errors++;
                }
                if (data.source === void 0) {
                  const err228 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
                  if (vErrors === null) {
                    vErrors = [err228];
                  } else {
                    vErrors.push(err228);
                  }
                  errors++;
                }
                if (data.target === void 0) {
                  const err229 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
                  if (vErrors === null) {
                    vErrors = [err229];
                  } else {
                    vErrors.push(err229);
                  }
                  errors++;
                }
                if (data.payload === void 0) {
                  const err230 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "payload" }, message: "must have required property 'payload'" };
                  if (vErrors === null) {
                    vErrors = [err230];
                  } else {
                    vErrors.push(err230);
                  }
                  errors++;
                }
                if (data.sentAt === void 0) {
                  const err231 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "sentAt" }, message: "must have required property 'sentAt'" };
                  if (vErrors === null) {
                    vErrors = [err231];
                  } else {
                    vErrors.push(err231);
                  }
                  errors++;
                }
                if (data.goalId === void 0) {
                  const err232 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                  if (vErrors === null) {
                    vErrors = [err232];
                  } else {
                    vErrors.push(err232);
                  }
                  errors++;
                }
                if (data.replyTo === void 0) {
                  const err233 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "replyTo" }, message: "must have required property 'replyTo'" };
                  if (vErrors === null) {
                    vErrors = [err233];
                  } else {
                    vErrors.push(err233);
                  }
                  errors++;
                }
                for (const key23 in data) {
                  if (!func2.call(schema12.anyOf[4].properties, key23)) {
                    const err234 = { instancePath, schemaPath: "#/anyOf/4/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key23 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err234];
                    } else {
                      vErrors.push(err234);
                    }
                    errors++;
                  }
                }
                if (data.id !== void 0) {
                  if (typeof data.id !== "string") {
                    const err235 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/4/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err235];
                    } else {
                      vErrors.push(err235);
                    }
                    errors++;
                  }
                }
                if (data.name !== void 0) {
                  if (typeof data.name !== "string") {
                    const err236 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/4/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err236];
                    } else {
                      vErrors.push(err236);
                    }
                    errors++;
                  }
                }
                if (data.type !== void 0) {
                  let data78 = data.type;
                  if (typeof data78 !== "string") {
                    const err237 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/4/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err237];
                    } else {
                      vErrors.push(err237);
                    }
                    errors++;
                  }
                  if ("response" !== data78) {
                    const err238 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/4/properties/type/const", keyword: "const", params: { allowedValue: "response" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err238];
                    } else {
                      vErrors.push(err238);
                    }
                    errors++;
                  }
                }
                if (data.source !== void 0) {
                  let data79 = data.source;
                  const _errs236 = errors;
                  let valid41 = false;
                  const _errs237 = errors;
                  if (data79 && typeof data79 == "object" && !Array.isArray(data79)) {
                    if (data79.role === void 0) {
                      const err239 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                      if (vErrors === null) {
                        vErrors = [err239];
                      } else {
                        vErrors.push(err239);
                      }
                      errors++;
                    }
                    if (data79.workerId === void 0) {
                      const err240 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
                      if (vErrors === null) {
                        vErrors = [err240];
                      } else {
                        vErrors.push(err240);
                      }
                      errors++;
                    }
                    if (data79.generation === void 0) {
                      const err241 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                      if (vErrors === null) {
                        vErrors = [err241];
                      } else {
                        vErrors.push(err241);
                      }
                      errors++;
                    }
                    for (const key24 in data79) {
                      if (!(key24 === "role" || key24 === "workerId" || key24 === "generation")) {
                        const err242 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key24 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err242];
                        } else {
                          vErrors.push(err242);
                        }
                        errors++;
                      }
                    }
                    if (data79.role !== void 0) {
                      let data80 = data79.role;
                      if (typeof data80 !== "string") {
                        const err243 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err243];
                        } else {
                          vErrors.push(err243);
                        }
                        errors++;
                      }
                      if ("worker" !== data80) {
                        const err244 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/const", keyword: "const", params: { allowedValue: "worker" }, message: "must be equal to constant" };
                        if (vErrors === null) {
                          vErrors = [err244];
                        } else {
                          vErrors.push(err244);
                        }
                        errors++;
                      }
                    }
                    if (data79.workerId !== void 0) {
                      if (typeof data79.workerId !== "string") {
                        const err245 = { instancePath: instancePath + "/source/workerId", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err245];
                        } else {
                          vErrors.push(err245);
                        }
                        errors++;
                      }
                    }
                    if (data79.generation !== void 0) {
                      if (typeof data79.generation !== "string") {
                        const err246 = { instancePath: instancePath + "/source/generation", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err246];
                        } else {
                          vErrors.push(err246);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err247 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err247];
                    } else {
                      vErrors.push(err247);
                    }
                    errors++;
                  }
                  var _valid7 = _errs237 === errors;
                  valid41 = valid41 || _valid7;
                  if (!valid41) {
                    const _errs246 = errors;
                    if (data79 && typeof data79 == "object" && !Array.isArray(data79)) {
                      if (data79.role === void 0) {
                        const err248 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                        if (vErrors === null) {
                          vErrors = [err248];
                        } else {
                          vErrors.push(err248);
                        }
                        errors++;
                      }
                      if (data79.externalId === void 0) {
                        const err249 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "externalId" }, message: "must have required property 'externalId'" };
                        if (vErrors === null) {
                          vErrors = [err249];
                        } else {
                          vErrors.push(err249);
                        }
                        errors++;
                      }
                      for (const key25 in data79) {
                        if (!(key25 === "role" || key25 === "externalId")) {
                          const err250 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key25 }, message: "must NOT have additional properties" };
                          if (vErrors === null) {
                            vErrors = [err250];
                          } else {
                            vErrors.push(err250);
                          }
                          errors++;
                        }
                      }
                      if (data79.role !== void 0) {
                        let data83 = data79.role;
                        if (typeof data83 !== "string") {
                          const err251 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err251];
                          } else {
                            vErrors.push(err251);
                          }
                          errors++;
                        }
                        if ("external" !== data83) {
                          const err252 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/const", keyword: "const", params: { allowedValue: "external" }, message: "must be equal to constant" };
                          if (vErrors === null) {
                            vErrors = [err252];
                          } else {
                            vErrors.push(err252);
                          }
                          errors++;
                        }
                      }
                      if (data79.externalId !== void 0) {
                        if (typeof data79.externalId !== "string") {
                          const err253 = { instancePath: instancePath + "/source/externalId", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/externalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err253];
                          } else {
                            vErrors.push(err253);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err254 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                      if (vErrors === null) {
                        vErrors = [err254];
                      } else {
                        vErrors.push(err254);
                      }
                      errors++;
                    }
                    var _valid7 = _errs246 === errors;
                    valid41 = valid41 || _valid7;
                    if (!valid41) {
                      const _errs253 = errors;
                      if (data79 && typeof data79 == "object" && !Array.isArray(data79)) {
                        if (data79.role === void 0) {
                          const err255 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                          if (vErrors === null) {
                            vErrors = [err255];
                          } else {
                            vErrors.push(err255);
                          }
                          errors++;
                        }
                        for (const key26 in data79) {
                          if (!(key26 === "role")) {
                            const err256 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key26 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err256];
                            } else {
                              vErrors.push(err256);
                            }
                            errors++;
                          }
                        }
                        if (data79.role !== void 0) {
                          let data85 = data79.role;
                          if (typeof data85 !== "string") {
                            const err257 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err257];
                            } else {
                              vErrors.push(err257);
                            }
                            errors++;
                          }
                          if ("supervisor" !== data85) {
                            const err258 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/const", keyword: "const", params: { allowedValue: "supervisor" }, message: "must be equal to constant" };
                            if (vErrors === null) {
                              vErrors = [err258];
                            } else {
                              vErrors.push(err258);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err259 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err259];
                        } else {
                          vErrors.push(err259);
                        }
                        errors++;
                      }
                      var _valid7 = _errs253 === errors;
                      valid41 = valid41 || _valid7;
                    }
                  }
                  if (!valid41) {
                    const err260 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                    if (vErrors === null) {
                      vErrors = [err260];
                    } else {
                      vErrors.push(err260);
                    }
                    errors++;
                  } else {
                    errors = _errs236;
                    if (vErrors !== null) {
                      if (_errs236) {
                        vErrors.length = _errs236;
                      } else {
                        vErrors = null;
                      }
                    }
                  }
                }
                if (data.target !== void 0) {
                  let data86 = data.target;
                  if (typeof data86 !== "string") {
                    const err261 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err261];
                    } else {
                      vErrors.push(err261);
                    }
                    errors++;
                  }
                  if (!(data86 === "supervisor" || data86 === "worker")) {
                    const err262 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err262];
                    } else {
                      vErrors.push(err262);
                    }
                    errors++;
                  }
                }
                if (data.payload !== void 0) {
                  let data87 = data.payload;
                  if (data87 && typeof data87 == "object" && !Array.isArray(data87)) {
                    if (data87.action === void 0) {
                      const err263 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/4/properties/payload/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                      if (vErrors === null) {
                        vErrors = [err263];
                      } else {
                        vErrors.push(err263);
                      }
                      errors++;
                    }
                    if (data87.runId === void 0) {
                      const err264 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/4/properties/payload/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                      if (vErrors === null) {
                        vErrors = [err264];
                      } else {
                        vErrors.push(err264);
                      }
                      errors++;
                    }
                    for (const key27 in data87) {
                      if (!(key27 === "action" || key27 === "runId")) {
                        const err265 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/4/properties/payload/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key27 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err265];
                        } else {
                          vErrors.push(err265);
                        }
                        errors++;
                      }
                    }
                    if (data87.action !== void 0) {
                      let data88 = data87.action;
                      if (typeof data88 !== "string") {
                        const err266 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/4/properties/payload/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err266];
                        } else {
                          vErrors.push(err266);
                        }
                        errors++;
                      }
                      if (!(data88 === "failed" || data88 === "cancelled")) {
                        const err267 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/4/properties/payload/properties/action/enum", keyword: "enum", params: { allowedValues: schema12.anyOf[4].properties.payload.properties.action.enum }, message: "must be equal to one of the allowed values" };
                        if (vErrors === null) {
                          vErrors = [err267];
                        } else {
                          vErrors.push(err267);
                        }
                        errors++;
                      }
                    }
                    if (data87.runId !== void 0) {
                      if (typeof data87.runId !== "string") {
                        const err268 = { instancePath: instancePath + "/payload/runId", schemaPath: "#/anyOf/4/properties/payload/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err268];
                        } else {
                          vErrors.push(err268);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err269 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/4/properties/payload/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err269];
                    } else {
                      vErrors.push(err269);
                    }
                    errors++;
                  }
                }
                if (data.sentAt !== void 0) {
                  if (typeof data.sentAt !== "string") {
                    const err270 = { instancePath: instancePath + "/sentAt", schemaPath: "#/anyOf/4/properties/sentAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err270];
                    } else {
                      vErrors.push(err270);
                    }
                    errors++;
                  }
                }
                if (data.goalId !== void 0) {
                  if (typeof data.goalId !== "string") {
                    const err271 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/4/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err271];
                    } else {
                      vErrors.push(err271);
                    }
                    errors++;
                  }
                }
                if (data.replyTo !== void 0) {
                  if (typeof data.replyTo !== "string") {
                    const err272 = { instancePath: instancePath + "/replyTo", schemaPath: "#/anyOf/4/properties/replyTo/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err272];
                    } else {
                      vErrors.push(err272);
                    }
                    errors++;
                  }
                }
              } else {
                const err273 = { instancePath, schemaPath: "#/anyOf/4/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err273];
                } else {
                  vErrors.push(err273);
                }
                errors++;
              }
              var _valid0 = _errs225 === errors;
              valid0 = valid0 || _valid0;
              if (!valid0) {
                const _errs274 = errors;
                if (data && typeof data == "object" && !Array.isArray(data)) {
                  if (data.id === void 0) {
                    const err274 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                    if (vErrors === null) {
                      vErrors = [err274];
                    } else {
                      vErrors.push(err274);
                    }
                    errors++;
                  }
                  if (data.name === void 0) {
                    const err275 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                    if (vErrors === null) {
                      vErrors = [err275];
                    } else {
                      vErrors.push(err275);
                    }
                    errors++;
                  }
                  if (data.type === void 0) {
                    const err276 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                    if (vErrors === null) {
                      vErrors = [err276];
                    } else {
                      vErrors.push(err276);
                    }
                    errors++;
                  }
                  if (data.source === void 0) {
                    const err277 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
                    if (vErrors === null) {
                      vErrors = [err277];
                    } else {
                      vErrors.push(err277);
                    }
                    errors++;
                  }
                  if (data.target === void 0) {
                    const err278 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
                    if (vErrors === null) {
                      vErrors = [err278];
                    } else {
                      vErrors.push(err278);
                    }
                    errors++;
                  }
                  if (data.payload === void 0) {
                    const err279 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "payload" }, message: "must have required property 'payload'" };
                    if (vErrors === null) {
                      vErrors = [err279];
                    } else {
                      vErrors.push(err279);
                    }
                    errors++;
                  }
                  if (data.sentAt === void 0) {
                    const err280 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "sentAt" }, message: "must have required property 'sentAt'" };
                    if (vErrors === null) {
                      vErrors = [err280];
                    } else {
                      vErrors.push(err280);
                    }
                    errors++;
                  }
                  if (data.goalId === void 0) {
                    const err281 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                    if (vErrors === null) {
                      vErrors = [err281];
                    } else {
                      vErrors.push(err281);
                    }
                    errors++;
                  }
                  for (const key28 in data) {
                    if (!(key28 === "id" || key28 === "name" || key28 === "type" || key28 === "source" || key28 === "target" || key28 === "payload" || key28 === "sentAt" || key28 === "goalId")) {
                      const err282 = { instancePath, schemaPath: "#/anyOf/5/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key28 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err282];
                      } else {
                        vErrors.push(err282);
                      }
                      errors++;
                    }
                  }
                  if (data.id !== void 0) {
                    if (typeof data.id !== "string") {
                      const err283 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/5/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err283];
                      } else {
                        vErrors.push(err283);
                      }
                      errors++;
                    }
                  }
                  if (data.name !== void 0) {
                    if (typeof data.name !== "string") {
                      const err284 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/5/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err284];
                      } else {
                        vErrors.push(err284);
                      }
                      errors++;
                    }
                  }
                  if (data.type !== void 0) {
                    let data95 = data.type;
                    if (typeof data95 !== "string") {
                      const err285 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/5/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err285];
                      } else {
                        vErrors.push(err285);
                      }
                      errors++;
                    }
                    if ("permission" !== data95) {
                      const err286 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/5/properties/type/const", keyword: "const", params: { allowedValue: "permission" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err286];
                      } else {
                        vErrors.push(err286);
                      }
                      errors++;
                    }
                  }
                  if (data.source !== void 0) {
                    let data96 = data.source;
                    const _errs285 = errors;
                    let valid49 = false;
                    const _errs286 = errors;
                    if (data96 && typeof data96 == "object" && !Array.isArray(data96)) {
                      if (data96.role === void 0) {
                        const err287 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                        if (vErrors === null) {
                          vErrors = [err287];
                        } else {
                          vErrors.push(err287);
                        }
                        errors++;
                      }
                      if (data96.workerId === void 0) {
                        const err288 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
                        if (vErrors === null) {
                          vErrors = [err288];
                        } else {
                          vErrors.push(err288);
                        }
                        errors++;
                      }
                      if (data96.generation === void 0) {
                        const err289 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                        if (vErrors === null) {
                          vErrors = [err289];
                        } else {
                          vErrors.push(err289);
                        }
                        errors++;
                      }
                      for (const key29 in data96) {
                        if (!(key29 === "role" || key29 === "workerId" || key29 === "generation")) {
                          const err290 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key29 }, message: "must NOT have additional properties" };
                          if (vErrors === null) {
                            vErrors = [err290];
                          } else {
                            vErrors.push(err290);
                          }
                          errors++;
                        }
                      }
                      if (data96.role !== void 0) {
                        let data97 = data96.role;
                        if (typeof data97 !== "string") {
                          const err291 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err291];
                          } else {
                            vErrors.push(err291);
                          }
                          errors++;
                        }
                        if ("worker" !== data97) {
                          const err292 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/const", keyword: "const", params: { allowedValue: "worker" }, message: "must be equal to constant" };
                          if (vErrors === null) {
                            vErrors = [err292];
                          } else {
                            vErrors.push(err292);
                          }
                          errors++;
                        }
                      }
                      if (data96.workerId !== void 0) {
                        if (typeof data96.workerId !== "string") {
                          const err293 = { instancePath: instancePath + "/source/workerId", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err293];
                          } else {
                            vErrors.push(err293);
                          }
                          errors++;
                        }
                      }
                      if (data96.generation !== void 0) {
                        if (typeof data96.generation !== "string") {
                          const err294 = { instancePath: instancePath + "/source/generation", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err294];
                          } else {
                            vErrors.push(err294);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err295 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                      if (vErrors === null) {
                        vErrors = [err295];
                      } else {
                        vErrors.push(err295);
                      }
                      errors++;
                    }
                    var _valid8 = _errs286 === errors;
                    valid49 = valid49 || _valid8;
                    if (!valid49) {
                      const _errs295 = errors;
                      if (data96 && typeof data96 == "object" && !Array.isArray(data96)) {
                        if (data96.role === void 0) {
                          const err296 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                          if (vErrors === null) {
                            vErrors = [err296];
                          } else {
                            vErrors.push(err296);
                          }
                          errors++;
                        }
                        if (data96.externalId === void 0) {
                          const err297 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "externalId" }, message: "must have required property 'externalId'" };
                          if (vErrors === null) {
                            vErrors = [err297];
                          } else {
                            vErrors.push(err297);
                          }
                          errors++;
                        }
                        for (const key30 in data96) {
                          if (!(key30 === "role" || key30 === "externalId")) {
                            const err298 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key30 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err298];
                            } else {
                              vErrors.push(err298);
                            }
                            errors++;
                          }
                        }
                        if (data96.role !== void 0) {
                          let data100 = data96.role;
                          if (typeof data100 !== "string") {
                            const err299 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err299];
                            } else {
                              vErrors.push(err299);
                            }
                            errors++;
                          }
                          if ("external" !== data100) {
                            const err300 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/const", keyword: "const", params: { allowedValue: "external" }, message: "must be equal to constant" };
                            if (vErrors === null) {
                              vErrors = [err300];
                            } else {
                              vErrors.push(err300);
                            }
                            errors++;
                          }
                        }
                        if (data96.externalId !== void 0) {
                          if (typeof data96.externalId !== "string") {
                            const err301 = { instancePath: instancePath + "/source/externalId", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/externalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err301];
                            } else {
                              vErrors.push(err301);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err302 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err302];
                        } else {
                          vErrors.push(err302);
                        }
                        errors++;
                      }
                      var _valid8 = _errs295 === errors;
                      valid49 = valid49 || _valid8;
                      if (!valid49) {
                        const _errs302 = errors;
                        if (data96 && typeof data96 == "object" && !Array.isArray(data96)) {
                          if (data96.role === void 0) {
                            const err303 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                            if (vErrors === null) {
                              vErrors = [err303];
                            } else {
                              vErrors.push(err303);
                            }
                            errors++;
                          }
                          for (const key31 in data96) {
                            if (!(key31 === "role")) {
                              const err304 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key31 }, message: "must NOT have additional properties" };
                              if (vErrors === null) {
                                vErrors = [err304];
                              } else {
                                vErrors.push(err304);
                              }
                              errors++;
                            }
                          }
                          if (data96.role !== void 0) {
                            let data102 = data96.role;
                            if (typeof data102 !== "string") {
                              const err305 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err305];
                              } else {
                                vErrors.push(err305);
                              }
                              errors++;
                            }
                            if ("supervisor" !== data102) {
                              const err306 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/const", keyword: "const", params: { allowedValue: "supervisor" }, message: "must be equal to constant" };
                              if (vErrors === null) {
                                vErrors = [err306];
                              } else {
                                vErrors.push(err306);
                              }
                              errors++;
                            }
                          }
                        } else {
                          const err307 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                          if (vErrors === null) {
                            vErrors = [err307];
                          } else {
                            vErrors.push(err307);
                          }
                          errors++;
                        }
                        var _valid8 = _errs302 === errors;
                        valid49 = valid49 || _valid8;
                      }
                    }
                    if (!valid49) {
                      const err308 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                      if (vErrors === null) {
                        vErrors = [err308];
                      } else {
                        vErrors.push(err308);
                      }
                      errors++;
                    } else {
                      errors = _errs285;
                      if (vErrors !== null) {
                        if (_errs285) {
                          vErrors.length = _errs285;
                        } else {
                          vErrors = null;
                        }
                      }
                    }
                  }
                  if (data.target !== void 0) {
                    let data103 = data.target;
                    if (typeof data103 !== "string") {
                      const err309 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err309];
                      } else {
                        vErrors.push(err309);
                      }
                      errors++;
                    }
                    if (!(data103 === "supervisor" || data103 === "worker")) {
                      const err310 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
                      if (vErrors === null) {
                        vErrors = [err310];
                      } else {
                        vErrors.push(err310);
                      }
                      errors++;
                    }
                  }
                  if (data.payload !== void 0) {
                    let data104 = data.payload;
                    if (data104 && typeof data104 == "object" && !Array.isArray(data104)) {
                      if (data104.action === void 0) {
                        const err311 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/5/properties/payload/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                        if (vErrors === null) {
                          vErrors = [err311];
                        } else {
                          vErrors.push(err311);
                        }
                        errors++;
                      }
                      if (data104.runId === void 0) {
                        const err312 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/5/properties/payload/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                        if (vErrors === null) {
                          vErrors = [err312];
                        } else {
                          vErrors.push(err312);
                        }
                        errors++;
                      }
                      if (data104.actionId === void 0) {
                        const err313 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/5/properties/payload/required", keyword: "required", params: { missingProperty: "actionId" }, message: "must have required property 'actionId'" };
                        if (vErrors === null) {
                          vErrors = [err313];
                        } else {
                          vErrors.push(err313);
                        }
                        errors++;
                      }
                      if (data104.interactionId === void 0) {
                        const err314 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/5/properties/payload/required", keyword: "required", params: { missingProperty: "interactionId" }, message: "must have required property 'interactionId'" };
                        if (vErrors === null) {
                          vErrors = [err314];
                        } else {
                          vErrors.push(err314);
                        }
                        errors++;
                      }
                      if (data104.commitRevision === void 0) {
                        const err315 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/5/properties/payload/required", keyword: "required", params: { missingProperty: "commitRevision" }, message: "must have required property 'commitRevision'" };
                        if (vErrors === null) {
                          vErrors = [err315];
                        } else {
                          vErrors.push(err315);
                        }
                        errors++;
                      }
                      for (const key32 in data104) {
                        if (!(key32 === "action" || key32 === "runId" || key32 === "actionId" || key32 === "interactionId" || key32 === "commitRevision")) {
                          const err316 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/5/properties/payload/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key32 }, message: "must NOT have additional properties" };
                          if (vErrors === null) {
                            vErrors = [err316];
                          } else {
                            vErrors.push(err316);
                          }
                          errors++;
                        }
                      }
                      if (data104.action !== void 0) {
                        let data105 = data104.action;
                        if (typeof data105 !== "string") {
                          const err317 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/5/properties/payload/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err317];
                          } else {
                            vErrors.push(err317);
                          }
                          errors++;
                        }
                        if ("requested" !== data105) {
                          const err318 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/5/properties/payload/properties/action/const", keyword: "const", params: { allowedValue: "requested" }, message: "must be equal to constant" };
                          if (vErrors === null) {
                            vErrors = [err318];
                          } else {
                            vErrors.push(err318);
                          }
                          errors++;
                        }
                      }
                      if (data104.runId !== void 0) {
                        if (typeof data104.runId !== "string") {
                          const err319 = { instancePath: instancePath + "/payload/runId", schemaPath: "#/anyOf/5/properties/payload/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err319];
                          } else {
                            vErrors.push(err319);
                          }
                          errors++;
                        }
                      }
                      if (data104.actionId !== void 0) {
                        if (typeof data104.actionId !== "string") {
                          const err320 = { instancePath: instancePath + "/payload/actionId", schemaPath: "#/anyOf/5/properties/payload/properties/actionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err320];
                          } else {
                            vErrors.push(err320);
                          }
                          errors++;
                        }
                      }
                      if (data104.interactionId !== void 0) {
                        if (typeof data104.interactionId !== "string") {
                          const err321 = { instancePath: instancePath + "/payload/interactionId", schemaPath: "#/anyOf/5/properties/payload/properties/interactionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err321];
                          } else {
                            vErrors.push(err321);
                          }
                          errors++;
                        }
                      }
                      if (data104.commitRevision !== void 0) {
                        let data109 = data104.commitRevision;
                        if (!(typeof data109 == "number" && isFinite(data109))) {
                          const err322 = { instancePath: instancePath + "/payload/commitRevision", schemaPath: "#/anyOf/5/properties/payload/properties/commitRevision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                          if (vErrors === null) {
                            vErrors = [err322];
                          } else {
                            vErrors.push(err322);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err323 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/5/properties/payload/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                      if (vErrors === null) {
                        vErrors = [err323];
                      } else {
                        vErrors.push(err323);
                      }
                      errors++;
                    }
                  }
                  if (data.sentAt !== void 0) {
                    if (typeof data.sentAt !== "string") {
                      const err324 = { instancePath: instancePath + "/sentAt", schemaPath: "#/anyOf/5/properties/sentAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err324];
                      } else {
                        vErrors.push(err324);
                      }
                      errors++;
                    }
                  }
                  if (data.goalId !== void 0) {
                    if (typeof data.goalId !== "string") {
                      const err325 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/5/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err325];
                      } else {
                        vErrors.push(err325);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err326 = { instancePath, schemaPath: "#/anyOf/5/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err326];
                  } else {
                    vErrors.push(err326);
                  }
                  errors++;
                }
                var _valid0 = _errs274 === errors;
                valid0 = valid0 || _valid0;
                if (!valid0) {
                  const _errs327 = errors;
                  if (data && typeof data == "object" && !Array.isArray(data)) {
                    if (data.id === void 0) {
                      const err327 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                      if (vErrors === null) {
                        vErrors = [err327];
                      } else {
                        vErrors.push(err327);
                      }
                      errors++;
                    }
                    if (data.name === void 0) {
                      const err328 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                      if (vErrors === null) {
                        vErrors = [err328];
                      } else {
                        vErrors.push(err328);
                      }
                      errors++;
                    }
                    if (data.type === void 0) {
                      const err329 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                      if (vErrors === null) {
                        vErrors = [err329];
                      } else {
                        vErrors.push(err329);
                      }
                      errors++;
                    }
                    if (data.source === void 0) {
                      const err330 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
                      if (vErrors === null) {
                        vErrors = [err330];
                      } else {
                        vErrors.push(err330);
                      }
                      errors++;
                    }
                    if (data.target === void 0) {
                      const err331 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
                      if (vErrors === null) {
                        vErrors = [err331];
                      } else {
                        vErrors.push(err331);
                      }
                      errors++;
                    }
                    if (data.payload === void 0) {
                      const err332 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "payload" }, message: "must have required property 'payload'" };
                      if (vErrors === null) {
                        vErrors = [err332];
                      } else {
                        vErrors.push(err332);
                      }
                      errors++;
                    }
                    if (data.sentAt === void 0) {
                      const err333 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "sentAt" }, message: "must have required property 'sentAt'" };
                      if (vErrors === null) {
                        vErrors = [err333];
                      } else {
                        vErrors.push(err333);
                      }
                      errors++;
                    }
                    if (data.goalId === void 0) {
                      const err334 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                      if (vErrors === null) {
                        vErrors = [err334];
                      } else {
                        vErrors.push(err334);
                      }
                      errors++;
                    }
                    if (data.replyTo === void 0) {
                      const err335 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "replyTo" }, message: "must have required property 'replyTo'" };
                      if (vErrors === null) {
                        vErrors = [err335];
                      } else {
                        vErrors.push(err335);
                      }
                      errors++;
                    }
                    for (const key33 in data) {
                      if (!func2.call(schema12.anyOf[6].properties, key33)) {
                        const err336 = { instancePath, schemaPath: "#/anyOf/6/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key33 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err336];
                        } else {
                          vErrors.push(err336);
                        }
                        errors++;
                      }
                    }
                    if (data.id !== void 0) {
                      if (typeof data.id !== "string") {
                        const err337 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/6/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err337];
                        } else {
                          vErrors.push(err337);
                        }
                        errors++;
                      }
                    }
                    if (data.name !== void 0) {
                      if (typeof data.name !== "string") {
                        const err338 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/6/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err338];
                        } else {
                          vErrors.push(err338);
                        }
                        errors++;
                      }
                    }
                    if (data.type !== void 0) {
                      let data114 = data.type;
                      if (typeof data114 !== "string") {
                        const err339 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/6/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err339];
                        } else {
                          vErrors.push(err339);
                        }
                        errors++;
                      }
                      if ("permission" !== data114) {
                        const err340 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/6/properties/type/const", keyword: "const", params: { allowedValue: "permission" }, message: "must be equal to constant" };
                        if (vErrors === null) {
                          vErrors = [err340];
                        } else {
                          vErrors.push(err340);
                        }
                        errors++;
                      }
                    }
                    if (data.source !== void 0) {
                      let data115 = data.source;
                      const _errs338 = errors;
                      let valid57 = false;
                      const _errs339 = errors;
                      if (data115 && typeof data115 == "object" && !Array.isArray(data115)) {
                        if (data115.role === void 0) {
                          const err341 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                          if (vErrors === null) {
                            vErrors = [err341];
                          } else {
                            vErrors.push(err341);
                          }
                          errors++;
                        }
                        if (data115.workerId === void 0) {
                          const err342 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
                          if (vErrors === null) {
                            vErrors = [err342];
                          } else {
                            vErrors.push(err342);
                          }
                          errors++;
                        }
                        if (data115.generation === void 0) {
                          const err343 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                          if (vErrors === null) {
                            vErrors = [err343];
                          } else {
                            vErrors.push(err343);
                          }
                          errors++;
                        }
                        for (const key34 in data115) {
                          if (!(key34 === "role" || key34 === "workerId" || key34 === "generation")) {
                            const err344 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key34 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err344];
                            } else {
                              vErrors.push(err344);
                            }
                            errors++;
                          }
                        }
                        if (data115.role !== void 0) {
                          let data116 = data115.role;
                          if (typeof data116 !== "string") {
                            const err345 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err345];
                            } else {
                              vErrors.push(err345);
                            }
                            errors++;
                          }
                          if ("worker" !== data116) {
                            const err346 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/const", keyword: "const", params: { allowedValue: "worker" }, message: "must be equal to constant" };
                            if (vErrors === null) {
                              vErrors = [err346];
                            } else {
                              vErrors.push(err346);
                            }
                            errors++;
                          }
                        }
                        if (data115.workerId !== void 0) {
                          if (typeof data115.workerId !== "string") {
                            const err347 = { instancePath: instancePath + "/source/workerId", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err347];
                            } else {
                              vErrors.push(err347);
                            }
                            errors++;
                          }
                        }
                        if (data115.generation !== void 0) {
                          if (typeof data115.generation !== "string") {
                            const err348 = { instancePath: instancePath + "/source/generation", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err348];
                            } else {
                              vErrors.push(err348);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err349 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err349];
                        } else {
                          vErrors.push(err349);
                        }
                        errors++;
                      }
                      var _valid9 = _errs339 === errors;
                      valid57 = valid57 || _valid9;
                      if (!valid57) {
                        const _errs348 = errors;
                        if (data115 && typeof data115 == "object" && !Array.isArray(data115)) {
                          if (data115.role === void 0) {
                            const err350 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                            if (vErrors === null) {
                              vErrors = [err350];
                            } else {
                              vErrors.push(err350);
                            }
                            errors++;
                          }
                          if (data115.externalId === void 0) {
                            const err351 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "externalId" }, message: "must have required property 'externalId'" };
                            if (vErrors === null) {
                              vErrors = [err351];
                            } else {
                              vErrors.push(err351);
                            }
                            errors++;
                          }
                          for (const key35 in data115) {
                            if (!(key35 === "role" || key35 === "externalId")) {
                              const err352 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key35 }, message: "must NOT have additional properties" };
                              if (vErrors === null) {
                                vErrors = [err352];
                              } else {
                                vErrors.push(err352);
                              }
                              errors++;
                            }
                          }
                          if (data115.role !== void 0) {
                            let data119 = data115.role;
                            if (typeof data119 !== "string") {
                              const err353 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err353];
                              } else {
                                vErrors.push(err353);
                              }
                              errors++;
                            }
                            if ("external" !== data119) {
                              const err354 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/const", keyword: "const", params: { allowedValue: "external" }, message: "must be equal to constant" };
                              if (vErrors === null) {
                                vErrors = [err354];
                              } else {
                                vErrors.push(err354);
                              }
                              errors++;
                            }
                          }
                          if (data115.externalId !== void 0) {
                            if (typeof data115.externalId !== "string") {
                              const err355 = { instancePath: instancePath + "/source/externalId", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/externalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err355];
                              } else {
                                vErrors.push(err355);
                              }
                              errors++;
                            }
                          }
                        } else {
                          const err356 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                          if (vErrors === null) {
                            vErrors = [err356];
                          } else {
                            vErrors.push(err356);
                          }
                          errors++;
                        }
                        var _valid9 = _errs348 === errors;
                        valid57 = valid57 || _valid9;
                        if (!valid57) {
                          const _errs355 = errors;
                          if (data115 && typeof data115 == "object" && !Array.isArray(data115)) {
                            if (data115.role === void 0) {
                              const err357 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                              if (vErrors === null) {
                                vErrors = [err357];
                              } else {
                                vErrors.push(err357);
                              }
                              errors++;
                            }
                            for (const key36 in data115) {
                              if (!(key36 === "role")) {
                                const err358 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key36 }, message: "must NOT have additional properties" };
                                if (vErrors === null) {
                                  vErrors = [err358];
                                } else {
                                  vErrors.push(err358);
                                }
                                errors++;
                              }
                            }
                            if (data115.role !== void 0) {
                              let data121 = data115.role;
                              if (typeof data121 !== "string") {
                                const err359 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err359];
                                } else {
                                  vErrors.push(err359);
                                }
                                errors++;
                              }
                              if ("supervisor" !== data121) {
                                const err360 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/const", keyword: "const", params: { allowedValue: "supervisor" }, message: "must be equal to constant" };
                                if (vErrors === null) {
                                  vErrors = [err360];
                                } else {
                                  vErrors.push(err360);
                                }
                                errors++;
                              }
                            }
                          } else {
                            const err361 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                            if (vErrors === null) {
                              vErrors = [err361];
                            } else {
                              vErrors.push(err361);
                            }
                            errors++;
                          }
                          var _valid9 = _errs355 === errors;
                          valid57 = valid57 || _valid9;
                        }
                      }
                      if (!valid57) {
                        const err362 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                        if (vErrors === null) {
                          vErrors = [err362];
                        } else {
                          vErrors.push(err362);
                        }
                        errors++;
                      } else {
                        errors = _errs338;
                        if (vErrors !== null) {
                          if (_errs338) {
                            vErrors.length = _errs338;
                          } else {
                            vErrors = null;
                          }
                        }
                      }
                    }
                    if (data.target !== void 0) {
                      let data122 = data.target;
                      if (typeof data122 !== "string") {
                        const err363 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err363];
                        } else {
                          vErrors.push(err363);
                        }
                        errors++;
                      }
                      if (!(data122 === "supervisor" || data122 === "worker")) {
                        const err364 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
                        if (vErrors === null) {
                          vErrors = [err364];
                        } else {
                          vErrors.push(err364);
                        }
                        errors++;
                      }
                    }
                    if (data.payload !== void 0) {
                      let data123 = data.payload;
                      if (data123 && typeof data123 == "object" && !Array.isArray(data123)) {
                        if (data123.action === void 0) {
                          const err365 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/6/properties/payload/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                          if (vErrors === null) {
                            vErrors = [err365];
                          } else {
                            vErrors.push(err365);
                          }
                          errors++;
                        }
                        if (data123.decision === void 0) {
                          const err366 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/6/properties/payload/required", keyword: "required", params: { missingProperty: "decision" }, message: "must have required property 'decision'" };
                          if (vErrors === null) {
                            vErrors = [err366];
                          } else {
                            vErrors.push(err366);
                          }
                          errors++;
                        }
                        if (data123.scope === void 0) {
                          const err367 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/6/properties/payload/required", keyword: "required", params: { missingProperty: "scope" }, message: "must have required property 'scope'" };
                          if (vErrors === null) {
                            vErrors = [err367];
                          } else {
                            vErrors.push(err367);
                          }
                          errors++;
                        }
                        for (const key37 in data123) {
                          if (!(key37 === "action" || key37 === "decision" || key37 === "scope" || key37 === "reason")) {
                            const err368 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/6/properties/payload/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key37 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err368];
                            } else {
                              vErrors.push(err368);
                            }
                            errors++;
                          }
                        }
                        if (data123.action !== void 0) {
                          let data124 = data123.action;
                          if (typeof data124 !== "string") {
                            const err369 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/6/properties/payload/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err369];
                            } else {
                              vErrors.push(err369);
                            }
                            errors++;
                          }
                          if ("decided" !== data124) {
                            const err370 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/6/properties/payload/properties/action/const", keyword: "const", params: { allowedValue: "decided" }, message: "must be equal to constant" };
                            if (vErrors === null) {
                              vErrors = [err370];
                            } else {
                              vErrors.push(err370);
                            }
                            errors++;
                          }
                        }
                        if (data123.decision !== void 0) {
                          let data125 = data123.decision;
                          if (typeof data125 !== "string") {
                            const err371 = { instancePath: instancePath + "/payload/decision", schemaPath: "#/anyOf/6/properties/payload/properties/decision/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err371];
                            } else {
                              vErrors.push(err371);
                            }
                            errors++;
                          }
                          if ("approve" !== data125) {
                            const err372 = { instancePath: instancePath + "/payload/decision", schemaPath: "#/anyOf/6/properties/payload/properties/decision/const", keyword: "const", params: { allowedValue: "approve" }, message: "must be equal to constant" };
                            if (vErrors === null) {
                              vErrors = [err372];
                            } else {
                              vErrors.push(err372);
                            }
                            errors++;
                          }
                        }
                        if (data123.scope !== void 0) {
                          let data126 = data123.scope;
                          if (typeof data126 !== "string") {
                            const err373 = { instancePath: instancePath + "/payload/scope", schemaPath: "#/anyOf/6/properties/payload/properties/scope/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err373];
                            } else {
                              vErrors.push(err373);
                            }
                            errors++;
                          }
                          if ("action" !== data126) {
                            const err374 = { instancePath: instancePath + "/payload/scope", schemaPath: "#/anyOf/6/properties/payload/properties/scope/const", keyword: "const", params: { allowedValue: "action" }, message: "must be equal to constant" };
                            if (vErrors === null) {
                              vErrors = [err374];
                            } else {
                              vErrors.push(err374);
                            }
                            errors++;
                          }
                        }
                        if (data123.reason !== void 0) {
                          if (typeof data123.reason !== "string") {
                            const err375 = { instancePath: instancePath + "/payload/reason", schemaPath: "#/anyOf/6/properties/payload/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err375];
                            } else {
                              vErrors.push(err375);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err376 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/6/properties/payload/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err376];
                        } else {
                          vErrors.push(err376);
                        }
                        errors++;
                      }
                    }
                    if (data.sentAt !== void 0) {
                      if (typeof data.sentAt !== "string") {
                        const err377 = { instancePath: instancePath + "/sentAt", schemaPath: "#/anyOf/6/properties/sentAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err377];
                        } else {
                          vErrors.push(err377);
                        }
                        errors++;
                      }
                    }
                    if (data.goalId !== void 0) {
                      if (typeof data.goalId !== "string") {
                        const err378 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/6/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err378];
                        } else {
                          vErrors.push(err378);
                        }
                        errors++;
                      }
                    }
                    if (data.replyTo !== void 0) {
                      if (typeof data.replyTo !== "string") {
                        const err379 = { instancePath: instancePath + "/replyTo", schemaPath: "#/anyOf/6/properties/replyTo/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err379];
                        } else {
                          vErrors.push(err379);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err380 = { instancePath, schemaPath: "#/anyOf/6/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err380];
                    } else {
                      vErrors.push(err380);
                    }
                    errors++;
                  }
                  var _valid0 = _errs327 === errors;
                  valid0 = valid0 || _valid0;
                  if (!valid0) {
                    const _errs380 = errors;
                    if (data && typeof data == "object" && !Array.isArray(data)) {
                      if (data.id === void 0) {
                        const err381 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                        if (vErrors === null) {
                          vErrors = [err381];
                        } else {
                          vErrors.push(err381);
                        }
                        errors++;
                      }
                      if (data.name === void 0) {
                        const err382 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                        if (vErrors === null) {
                          vErrors = [err382];
                        } else {
                          vErrors.push(err382);
                        }
                        errors++;
                      }
                      if (data.type === void 0) {
                        const err383 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                        if (vErrors === null) {
                          vErrors = [err383];
                        } else {
                          vErrors.push(err383);
                        }
                        errors++;
                      }
                      if (data.source === void 0) {
                        const err384 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
                        if (vErrors === null) {
                          vErrors = [err384];
                        } else {
                          vErrors.push(err384);
                        }
                        errors++;
                      }
                      if (data.target === void 0) {
                        const err385 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
                        if (vErrors === null) {
                          vErrors = [err385];
                        } else {
                          vErrors.push(err385);
                        }
                        errors++;
                      }
                      if (data.payload === void 0) {
                        const err386 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "payload" }, message: "must have required property 'payload'" };
                        if (vErrors === null) {
                          vErrors = [err386];
                        } else {
                          vErrors.push(err386);
                        }
                        errors++;
                      }
                      if (data.sentAt === void 0) {
                        const err387 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "sentAt" }, message: "must have required property 'sentAt'" };
                        if (vErrors === null) {
                          vErrors = [err387];
                        } else {
                          vErrors.push(err387);
                        }
                        errors++;
                      }
                      if (data.goalId === void 0) {
                        const err388 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                        if (vErrors === null) {
                          vErrors = [err388];
                        } else {
                          vErrors.push(err388);
                        }
                        errors++;
                      }
                      if (data.replyTo === void 0) {
                        const err389 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "replyTo" }, message: "must have required property 'replyTo'" };
                        if (vErrors === null) {
                          vErrors = [err389];
                        } else {
                          vErrors.push(err389);
                        }
                        errors++;
                      }
                      for (const key38 in data) {
                        if (!func2.call(schema12.anyOf[7].properties, key38)) {
                          const err390 = { instancePath, schemaPath: "#/anyOf/7/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key38 }, message: "must NOT have additional properties" };
                          if (vErrors === null) {
                            vErrors = [err390];
                          } else {
                            vErrors.push(err390);
                          }
                          errors++;
                        }
                      }
                      if (data.id !== void 0) {
                        if (typeof data.id !== "string") {
                          const err391 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/7/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err391];
                          } else {
                            vErrors.push(err391);
                          }
                          errors++;
                        }
                      }
                      if (data.name !== void 0) {
                        if (typeof data.name !== "string") {
                          const err392 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/7/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err392];
                          } else {
                            vErrors.push(err392);
                          }
                          errors++;
                        }
                      }
                      if (data.type !== void 0) {
                        let data133 = data.type;
                        if (typeof data133 !== "string") {
                          const err393 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/7/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err393];
                          } else {
                            vErrors.push(err393);
                          }
                          errors++;
                        }
                        if ("permission" !== data133) {
                          const err394 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/7/properties/type/const", keyword: "const", params: { allowedValue: "permission" }, message: "must be equal to constant" };
                          if (vErrors === null) {
                            vErrors = [err394];
                          } else {
                            vErrors.push(err394);
                          }
                          errors++;
                        }
                      }
                      if (data.source !== void 0) {
                        let data134 = data.source;
                        const _errs391 = errors;
                        let valid65 = false;
                        const _errs392 = errors;
                        if (data134 && typeof data134 == "object" && !Array.isArray(data134)) {
                          if (data134.role === void 0) {
                            const err395 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                            if (vErrors === null) {
                              vErrors = [err395];
                            } else {
                              vErrors.push(err395);
                            }
                            errors++;
                          }
                          if (data134.workerId === void 0) {
                            const err396 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
                            if (vErrors === null) {
                              vErrors = [err396];
                            } else {
                              vErrors.push(err396);
                            }
                            errors++;
                          }
                          if (data134.generation === void 0) {
                            const err397 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                            if (vErrors === null) {
                              vErrors = [err397];
                            } else {
                              vErrors.push(err397);
                            }
                            errors++;
                          }
                          for (const key39 in data134) {
                            if (!(key39 === "role" || key39 === "workerId" || key39 === "generation")) {
                              const err398 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key39 }, message: "must NOT have additional properties" };
                              if (vErrors === null) {
                                vErrors = [err398];
                              } else {
                                vErrors.push(err398);
                              }
                              errors++;
                            }
                          }
                          if (data134.role !== void 0) {
                            let data135 = data134.role;
                            if (typeof data135 !== "string") {
                              const err399 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err399];
                              } else {
                                vErrors.push(err399);
                              }
                              errors++;
                            }
                            if ("worker" !== data135) {
                              const err400 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/const", keyword: "const", params: { allowedValue: "worker" }, message: "must be equal to constant" };
                              if (vErrors === null) {
                                vErrors = [err400];
                              } else {
                                vErrors.push(err400);
                              }
                              errors++;
                            }
                          }
                          if (data134.workerId !== void 0) {
                            if (typeof data134.workerId !== "string") {
                              const err401 = { instancePath: instancePath + "/source/workerId", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err401];
                              } else {
                                vErrors.push(err401);
                              }
                              errors++;
                            }
                          }
                          if (data134.generation !== void 0) {
                            if (typeof data134.generation !== "string") {
                              const err402 = { instancePath: instancePath + "/source/generation", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err402];
                              } else {
                                vErrors.push(err402);
                              }
                              errors++;
                            }
                          }
                        } else {
                          const err403 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                          if (vErrors === null) {
                            vErrors = [err403];
                          } else {
                            vErrors.push(err403);
                          }
                          errors++;
                        }
                        var _valid10 = _errs392 === errors;
                        valid65 = valid65 || _valid10;
                        if (!valid65) {
                          const _errs401 = errors;
                          if (data134 && typeof data134 == "object" && !Array.isArray(data134)) {
                            if (data134.role === void 0) {
                              const err404 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                              if (vErrors === null) {
                                vErrors = [err404];
                              } else {
                                vErrors.push(err404);
                              }
                              errors++;
                            }
                            if (data134.externalId === void 0) {
                              const err405 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "externalId" }, message: "must have required property 'externalId'" };
                              if (vErrors === null) {
                                vErrors = [err405];
                              } else {
                                vErrors.push(err405);
                              }
                              errors++;
                            }
                            for (const key40 in data134) {
                              if (!(key40 === "role" || key40 === "externalId")) {
                                const err406 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key40 }, message: "must NOT have additional properties" };
                                if (vErrors === null) {
                                  vErrors = [err406];
                                } else {
                                  vErrors.push(err406);
                                }
                                errors++;
                              }
                            }
                            if (data134.role !== void 0) {
                              let data138 = data134.role;
                              if (typeof data138 !== "string") {
                                const err407 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err407];
                                } else {
                                  vErrors.push(err407);
                                }
                                errors++;
                              }
                              if ("external" !== data138) {
                                const err408 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/const", keyword: "const", params: { allowedValue: "external" }, message: "must be equal to constant" };
                                if (vErrors === null) {
                                  vErrors = [err408];
                                } else {
                                  vErrors.push(err408);
                                }
                                errors++;
                              }
                            }
                            if (data134.externalId !== void 0) {
                              if (typeof data134.externalId !== "string") {
                                const err409 = { instancePath: instancePath + "/source/externalId", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/externalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err409];
                                } else {
                                  vErrors.push(err409);
                                }
                                errors++;
                              }
                            }
                          } else {
                            const err410 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                            if (vErrors === null) {
                              vErrors = [err410];
                            } else {
                              vErrors.push(err410);
                            }
                            errors++;
                          }
                          var _valid10 = _errs401 === errors;
                          valid65 = valid65 || _valid10;
                          if (!valid65) {
                            const _errs408 = errors;
                            if (data134 && typeof data134 == "object" && !Array.isArray(data134)) {
                              if (data134.role === void 0) {
                                const err411 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                if (vErrors === null) {
                                  vErrors = [err411];
                                } else {
                                  vErrors.push(err411);
                                }
                                errors++;
                              }
                              for (const key41 in data134) {
                                if (!(key41 === "role")) {
                                  const err412 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key41 }, message: "must NOT have additional properties" };
                                  if (vErrors === null) {
                                    vErrors = [err412];
                                  } else {
                                    vErrors.push(err412);
                                  }
                                  errors++;
                                }
                              }
                              if (data134.role !== void 0) {
                                let data140 = data134.role;
                                if (typeof data140 !== "string") {
                                  const err413 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err413];
                                  } else {
                                    vErrors.push(err413);
                                  }
                                  errors++;
                                }
                                if ("supervisor" !== data140) {
                                  const err414 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/const", keyword: "const", params: { allowedValue: "supervisor" }, message: "must be equal to constant" };
                                  if (vErrors === null) {
                                    vErrors = [err414];
                                  } else {
                                    vErrors.push(err414);
                                  }
                                  errors++;
                                }
                              }
                            } else {
                              const err415 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                              if (vErrors === null) {
                                vErrors = [err415];
                              } else {
                                vErrors.push(err415);
                              }
                              errors++;
                            }
                            var _valid10 = _errs408 === errors;
                            valid65 = valid65 || _valid10;
                          }
                        }
                        if (!valid65) {
                          const err416 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                          if (vErrors === null) {
                            vErrors = [err416];
                          } else {
                            vErrors.push(err416);
                          }
                          errors++;
                        } else {
                          errors = _errs391;
                          if (vErrors !== null) {
                            if (_errs391) {
                              vErrors.length = _errs391;
                            } else {
                              vErrors = null;
                            }
                          }
                        }
                      }
                      if (data.target !== void 0) {
                        let data141 = data.target;
                        if (typeof data141 !== "string") {
                          const err417 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err417];
                          } else {
                            vErrors.push(err417);
                          }
                          errors++;
                        }
                        if (!(data141 === "supervisor" || data141 === "worker")) {
                          const err418 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
                          if (vErrors === null) {
                            vErrors = [err418];
                          } else {
                            vErrors.push(err418);
                          }
                          errors++;
                        }
                      }
                      if (data.payload !== void 0) {
                        let data142 = data.payload;
                        if (data142 && typeof data142 == "object" && !Array.isArray(data142)) {
                          if (data142.action === void 0) {
                            const err419 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/7/properties/payload/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                            if (vErrors === null) {
                              vErrors = [err419];
                            } else {
                              vErrors.push(err419);
                            }
                            errors++;
                          }
                          if (data142.decision === void 0) {
                            const err420 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/7/properties/payload/required", keyword: "required", params: { missingProperty: "decision" }, message: "must have required property 'decision'" };
                            if (vErrors === null) {
                              vErrors = [err420];
                            } else {
                              vErrors.push(err420);
                            }
                            errors++;
                          }
                          if (data142.scope === void 0) {
                            const err421 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/7/properties/payload/required", keyword: "required", params: { missingProperty: "scope" }, message: "must have required property 'scope'" };
                            if (vErrors === null) {
                              vErrors = [err421];
                            } else {
                              vErrors.push(err421);
                            }
                            errors++;
                          }
                          if (data142.reason === void 0) {
                            const err422 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/7/properties/payload/required", keyword: "required", params: { missingProperty: "reason" }, message: "must have required property 'reason'" };
                            if (vErrors === null) {
                              vErrors = [err422];
                            } else {
                              vErrors.push(err422);
                            }
                            errors++;
                          }
                          for (const key42 in data142) {
                            if (!(key42 === "action" || key42 === "decision" || key42 === "scope" || key42 === "reason")) {
                              const err423 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/7/properties/payload/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key42 }, message: "must NOT have additional properties" };
                              if (vErrors === null) {
                                vErrors = [err423];
                              } else {
                                vErrors.push(err423);
                              }
                              errors++;
                            }
                          }
                          if (data142.action !== void 0) {
                            let data143 = data142.action;
                            if (typeof data143 !== "string") {
                              const err424 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/7/properties/payload/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err424];
                              } else {
                                vErrors.push(err424);
                              }
                              errors++;
                            }
                            if ("decided" !== data143) {
                              const err425 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/7/properties/payload/properties/action/const", keyword: "const", params: { allowedValue: "decided" }, message: "must be equal to constant" };
                              if (vErrors === null) {
                                vErrors = [err425];
                              } else {
                                vErrors.push(err425);
                              }
                              errors++;
                            }
                          }
                          if (data142.decision !== void 0) {
                            let data144 = data142.decision;
                            if (typeof data144 !== "string") {
                              const err426 = { instancePath: instancePath + "/payload/decision", schemaPath: "#/anyOf/7/properties/payload/properties/decision/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err426];
                              } else {
                                vErrors.push(err426);
                              }
                              errors++;
                            }
                            if ("reject" !== data144) {
                              const err427 = { instancePath: instancePath + "/payload/decision", schemaPath: "#/anyOf/7/properties/payload/properties/decision/const", keyword: "const", params: { allowedValue: "reject" }, message: "must be equal to constant" };
                              if (vErrors === null) {
                                vErrors = [err427];
                              } else {
                                vErrors.push(err427);
                              }
                              errors++;
                            }
                          }
                          if (data142.scope !== void 0) {
                            let data145 = data142.scope;
                            if (typeof data145 !== "string") {
                              const err428 = { instancePath: instancePath + "/payload/scope", schemaPath: "#/anyOf/7/properties/payload/properties/scope/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err428];
                              } else {
                                vErrors.push(err428);
                              }
                              errors++;
                            }
                            if ("action" !== data145) {
                              const err429 = { instancePath: instancePath + "/payload/scope", schemaPath: "#/anyOf/7/properties/payload/properties/scope/const", keyword: "const", params: { allowedValue: "action" }, message: "must be equal to constant" };
                              if (vErrors === null) {
                                vErrors = [err429];
                              } else {
                                vErrors.push(err429);
                              }
                              errors++;
                            }
                          }
                          if (data142.reason !== void 0) {
                            if (typeof data142.reason !== "string") {
                              const err430 = { instancePath: instancePath + "/payload/reason", schemaPath: "#/anyOf/7/properties/payload/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err430];
                              } else {
                                vErrors.push(err430);
                              }
                              errors++;
                            }
                          }
                        } else {
                          const err431 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/7/properties/payload/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                          if (vErrors === null) {
                            vErrors = [err431];
                          } else {
                            vErrors.push(err431);
                          }
                          errors++;
                        }
                      }
                      if (data.sentAt !== void 0) {
                        if (typeof data.sentAt !== "string") {
                          const err432 = { instancePath: instancePath + "/sentAt", schemaPath: "#/anyOf/7/properties/sentAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err432];
                          } else {
                            vErrors.push(err432);
                          }
                          errors++;
                        }
                      }
                      if (data.goalId !== void 0) {
                        if (typeof data.goalId !== "string") {
                          const err433 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/7/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err433];
                          } else {
                            vErrors.push(err433);
                          }
                          errors++;
                        }
                      }
                      if (data.replyTo !== void 0) {
                        if (typeof data.replyTo !== "string") {
                          const err434 = { instancePath: instancePath + "/replyTo", schemaPath: "#/anyOf/7/properties/replyTo/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err434];
                          } else {
                            vErrors.push(err434);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err435 = { instancePath, schemaPath: "#/anyOf/7/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                      if (vErrors === null) {
                        vErrors = [err435];
                      } else {
                        vErrors.push(err435);
                      }
                      errors++;
                    }
                    var _valid0 = _errs380 === errors;
                    valid0 = valid0 || _valid0;
                    if (!valid0) {
                      const _errs433 = errors;
                      if (data && typeof data == "object" && !Array.isArray(data)) {
                        if (data.id === void 0) {
                          const err436 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                          if (vErrors === null) {
                            vErrors = [err436];
                          } else {
                            vErrors.push(err436);
                          }
                          errors++;
                        }
                        if (data.name === void 0) {
                          const err437 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                          if (vErrors === null) {
                            vErrors = [err437];
                          } else {
                            vErrors.push(err437);
                          }
                          errors++;
                        }
                        if (data.type === void 0) {
                          const err438 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                          if (vErrors === null) {
                            vErrors = [err438];
                          } else {
                            vErrors.push(err438);
                          }
                          errors++;
                        }
                        if (data.source === void 0) {
                          const err439 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
                          if (vErrors === null) {
                            vErrors = [err439];
                          } else {
                            vErrors.push(err439);
                          }
                          errors++;
                        }
                        if (data.target === void 0) {
                          const err440 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
                          if (vErrors === null) {
                            vErrors = [err440];
                          } else {
                            vErrors.push(err440);
                          }
                          errors++;
                        }
                        if (data.payload === void 0) {
                          const err441 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "payload" }, message: "must have required property 'payload'" };
                          if (vErrors === null) {
                            vErrors = [err441];
                          } else {
                            vErrors.push(err441);
                          }
                          errors++;
                        }
                        if (data.sentAt === void 0) {
                          const err442 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "sentAt" }, message: "must have required property 'sentAt'" };
                          if (vErrors === null) {
                            vErrors = [err442];
                          } else {
                            vErrors.push(err442);
                          }
                          errors++;
                        }
                        if (data.goalId === void 0) {
                          const err443 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                          if (vErrors === null) {
                            vErrors = [err443];
                          } else {
                            vErrors.push(err443);
                          }
                          errors++;
                        }
                        if (data.replyTo === void 0) {
                          const err444 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "replyTo" }, message: "must have required property 'replyTo'" };
                          if (vErrors === null) {
                            vErrors = [err444];
                          } else {
                            vErrors.push(err444);
                          }
                          errors++;
                        }
                        for (const key43 in data) {
                          if (!func2.call(schema12.anyOf[8].properties, key43)) {
                            const err445 = { instancePath, schemaPath: "#/anyOf/8/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key43 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err445];
                            } else {
                              vErrors.push(err445);
                            }
                            errors++;
                          }
                        }
                        if (data.id !== void 0) {
                          if (typeof data.id !== "string") {
                            const err446 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/8/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err446];
                            } else {
                              vErrors.push(err446);
                            }
                            errors++;
                          }
                        }
                        if (data.name !== void 0) {
                          if (typeof data.name !== "string") {
                            const err447 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/8/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err447];
                            } else {
                              vErrors.push(err447);
                            }
                            errors++;
                          }
                        }
                        if (data.type !== void 0) {
                          let data152 = data.type;
                          if (typeof data152 !== "string") {
                            const err448 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/8/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err448];
                            } else {
                              vErrors.push(err448);
                            }
                            errors++;
                          }
                          if ("interaction" !== data152) {
                            const err449 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/8/properties/type/const", keyword: "const", params: { allowedValue: "interaction" }, message: "must be equal to constant" };
                            if (vErrors === null) {
                              vErrors = [err449];
                            } else {
                              vErrors.push(err449);
                            }
                            errors++;
                          }
                        }
                        if (data.source !== void 0) {
                          let data153 = data.source;
                          const _errs444 = errors;
                          let valid73 = false;
                          const _errs445 = errors;
                          if (data153 && typeof data153 == "object" && !Array.isArray(data153)) {
                            if (data153.role === void 0) {
                              const err450 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                              if (vErrors === null) {
                                vErrors = [err450];
                              } else {
                                vErrors.push(err450);
                              }
                              errors++;
                            }
                            if (data153.workerId === void 0) {
                              const err451 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
                              if (vErrors === null) {
                                vErrors = [err451];
                              } else {
                                vErrors.push(err451);
                              }
                              errors++;
                            }
                            if (data153.generation === void 0) {
                              const err452 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                              if (vErrors === null) {
                                vErrors = [err452];
                              } else {
                                vErrors.push(err452);
                              }
                              errors++;
                            }
                            for (const key44 in data153) {
                              if (!(key44 === "role" || key44 === "workerId" || key44 === "generation")) {
                                const err453 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key44 }, message: "must NOT have additional properties" };
                                if (vErrors === null) {
                                  vErrors = [err453];
                                } else {
                                  vErrors.push(err453);
                                }
                                errors++;
                              }
                            }
                            if (data153.role !== void 0) {
                              let data154 = data153.role;
                              if (typeof data154 !== "string") {
                                const err454 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err454];
                                } else {
                                  vErrors.push(err454);
                                }
                                errors++;
                              }
                              if ("worker" !== data154) {
                                const err455 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/const", keyword: "const", params: { allowedValue: "worker" }, message: "must be equal to constant" };
                                if (vErrors === null) {
                                  vErrors = [err455];
                                } else {
                                  vErrors.push(err455);
                                }
                                errors++;
                              }
                            }
                            if (data153.workerId !== void 0) {
                              if (typeof data153.workerId !== "string") {
                                const err456 = { instancePath: instancePath + "/source/workerId", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err456];
                                } else {
                                  vErrors.push(err456);
                                }
                                errors++;
                              }
                            }
                            if (data153.generation !== void 0) {
                              if (typeof data153.generation !== "string") {
                                const err457 = { instancePath: instancePath + "/source/generation", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err457];
                                } else {
                                  vErrors.push(err457);
                                }
                                errors++;
                              }
                            }
                          } else {
                            const err458 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                            if (vErrors === null) {
                              vErrors = [err458];
                            } else {
                              vErrors.push(err458);
                            }
                            errors++;
                          }
                          var _valid11 = _errs445 === errors;
                          valid73 = valid73 || _valid11;
                          if (!valid73) {
                            const _errs454 = errors;
                            if (data153 && typeof data153 == "object" && !Array.isArray(data153)) {
                              if (data153.role === void 0) {
                                const err459 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                if (vErrors === null) {
                                  vErrors = [err459];
                                } else {
                                  vErrors.push(err459);
                                }
                                errors++;
                              }
                              if (data153.externalId === void 0) {
                                const err460 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "externalId" }, message: "must have required property 'externalId'" };
                                if (vErrors === null) {
                                  vErrors = [err460];
                                } else {
                                  vErrors.push(err460);
                                }
                                errors++;
                              }
                              for (const key45 in data153) {
                                if (!(key45 === "role" || key45 === "externalId")) {
                                  const err461 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key45 }, message: "must NOT have additional properties" };
                                  if (vErrors === null) {
                                    vErrors = [err461];
                                  } else {
                                    vErrors.push(err461);
                                  }
                                  errors++;
                                }
                              }
                              if (data153.role !== void 0) {
                                let data157 = data153.role;
                                if (typeof data157 !== "string") {
                                  const err462 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err462];
                                  } else {
                                    vErrors.push(err462);
                                  }
                                  errors++;
                                }
                                if ("external" !== data157) {
                                  const err463 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/const", keyword: "const", params: { allowedValue: "external" }, message: "must be equal to constant" };
                                  if (vErrors === null) {
                                    vErrors = [err463];
                                  } else {
                                    vErrors.push(err463);
                                  }
                                  errors++;
                                }
                              }
                              if (data153.externalId !== void 0) {
                                if (typeof data153.externalId !== "string") {
                                  const err464 = { instancePath: instancePath + "/source/externalId", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/externalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err464];
                                  } else {
                                    vErrors.push(err464);
                                  }
                                  errors++;
                                }
                              }
                            } else {
                              const err465 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                              if (vErrors === null) {
                                vErrors = [err465];
                              } else {
                                vErrors.push(err465);
                              }
                              errors++;
                            }
                            var _valid11 = _errs454 === errors;
                            valid73 = valid73 || _valid11;
                            if (!valid73) {
                              const _errs461 = errors;
                              if (data153 && typeof data153 == "object" && !Array.isArray(data153)) {
                                if (data153.role === void 0) {
                                  const err466 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                  if (vErrors === null) {
                                    vErrors = [err466];
                                  } else {
                                    vErrors.push(err466);
                                  }
                                  errors++;
                                }
                                for (const key46 in data153) {
                                  if (!(key46 === "role")) {
                                    const err467 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key46 }, message: "must NOT have additional properties" };
                                    if (vErrors === null) {
                                      vErrors = [err467];
                                    } else {
                                      vErrors.push(err467);
                                    }
                                    errors++;
                                  }
                                }
                                if (data153.role !== void 0) {
                                  let data159 = data153.role;
                                  if (typeof data159 !== "string") {
                                    const err468 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err468];
                                    } else {
                                      vErrors.push(err468);
                                    }
                                    errors++;
                                  }
                                  if ("supervisor" !== data159) {
                                    const err469 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/const", keyword: "const", params: { allowedValue: "supervisor" }, message: "must be equal to constant" };
                                    if (vErrors === null) {
                                      vErrors = [err469];
                                    } else {
                                      vErrors.push(err469);
                                    }
                                    errors++;
                                  }
                                }
                              } else {
                                const err470 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                if (vErrors === null) {
                                  vErrors = [err470];
                                } else {
                                  vErrors.push(err470);
                                }
                                errors++;
                              }
                              var _valid11 = _errs461 === errors;
                              valid73 = valid73 || _valid11;
                            }
                          }
                          if (!valid73) {
                            const err471 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                            if (vErrors === null) {
                              vErrors = [err471];
                            } else {
                              vErrors.push(err471);
                            }
                            errors++;
                          } else {
                            errors = _errs444;
                            if (vErrors !== null) {
                              if (_errs444) {
                                vErrors.length = _errs444;
                              } else {
                                vErrors = null;
                              }
                            }
                          }
                        }
                        if (data.target !== void 0) {
                          let data160 = data.target;
                          if (typeof data160 !== "string") {
                            const err472 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err472];
                            } else {
                              vErrors.push(err472);
                            }
                            errors++;
                          }
                          if (!(data160 === "supervisor" || data160 === "worker")) {
                            const err473 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
                            if (vErrors === null) {
                              vErrors = [err473];
                            } else {
                              vErrors.push(err473);
                            }
                            errors++;
                          }
                        }
                        if (data.payload !== void 0) {
                          let data161 = data.payload;
                          if (data161 && typeof data161 == "object" && !Array.isArray(data161)) {
                            if (data161.action === void 0) {
                              const err474 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/8/properties/payload/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                              if (vErrors === null) {
                                vErrors = [err474];
                              } else {
                                vErrors.push(err474);
                              }
                              errors++;
                            }
                            if (data161.answer === void 0) {
                              const err475 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/8/properties/payload/required", keyword: "required", params: { missingProperty: "answer" }, message: "must have required property 'answer'" };
                              if (vErrors === null) {
                                vErrors = [err475];
                              } else {
                                vErrors.push(err475);
                              }
                              errors++;
                            }
                            for (const key47 in data161) {
                              if (!(key47 === "action" || key47 === "answer")) {
                                const err476 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/8/properties/payload/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key47 }, message: "must NOT have additional properties" };
                                if (vErrors === null) {
                                  vErrors = [err476];
                                } else {
                                  vErrors.push(err476);
                                }
                                errors++;
                              }
                            }
                            if (data161.action !== void 0) {
                              let data162 = data161.action;
                              if (typeof data162 !== "string") {
                                const err477 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/8/properties/payload/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err477];
                                } else {
                                  vErrors.push(err477);
                                }
                                errors++;
                              }
                              if ("answered" !== data162) {
                                const err478 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/8/properties/payload/properties/action/const", keyword: "const", params: { allowedValue: "answered" }, message: "must be equal to constant" };
                                if (vErrors === null) {
                                  vErrors = [err478];
                                } else {
                                  vErrors.push(err478);
                                }
                                errors++;
                              }
                            }
                            if (data161.answer !== void 0) {
                              if (!validate12(data161.answer, { instancePath: instancePath + "/payload/answer", parentData: data161, parentDataProperty: "answer", rootData })) {
                                vErrors = vErrors === null ? validate12.errors : vErrors.concat(validate12.errors);
                                errors = vErrors.length;
                              }
                            }
                          } else {
                            const err479 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/8/properties/payload/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                            if (vErrors === null) {
                              vErrors = [err479];
                            } else {
                              vErrors.push(err479);
                            }
                            errors++;
                          }
                        }
                        if (data.sentAt !== void 0) {
                          if (typeof data.sentAt !== "string") {
                            const err480 = { instancePath: instancePath + "/sentAt", schemaPath: "#/anyOf/8/properties/sentAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err480];
                            } else {
                              vErrors.push(err480);
                            }
                            errors++;
                          }
                        }
                        if (data.goalId !== void 0) {
                          if (typeof data.goalId !== "string") {
                            const err481 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/8/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err481];
                            } else {
                              vErrors.push(err481);
                            }
                            errors++;
                          }
                        }
                        if (data.replyTo !== void 0) {
                          if (typeof data.replyTo !== "string") {
                            const err482 = { instancePath: instancePath + "/replyTo", schemaPath: "#/anyOf/8/properties/replyTo/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err482];
                            } else {
                              vErrors.push(err482);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err483 = { instancePath, schemaPath: "#/anyOf/8/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err483];
                        } else {
                          vErrors.push(err483);
                        }
                        errors++;
                      }
                      var _valid0 = _errs433 === errors;
                      valid0 = valid0 || _valid0;
                      if (!valid0) {
                        const _errs481 = errors;
                        if (data && typeof data == "object" && !Array.isArray(data)) {
                          if (data.id === void 0) {
                            const err484 = { instancePath, schemaPath: "#/anyOf/9/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                            if (vErrors === null) {
                              vErrors = [err484];
                            } else {
                              vErrors.push(err484);
                            }
                            errors++;
                          }
                          if (data.name === void 0) {
                            const err485 = { instancePath, schemaPath: "#/anyOf/9/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                            if (vErrors === null) {
                              vErrors = [err485];
                            } else {
                              vErrors.push(err485);
                            }
                            errors++;
                          }
                          if (data.type === void 0) {
                            const err486 = { instancePath, schemaPath: "#/anyOf/9/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                            if (vErrors === null) {
                              vErrors = [err486];
                            } else {
                              vErrors.push(err486);
                            }
                            errors++;
                          }
                          if (data.source === void 0) {
                            const err487 = { instancePath, schemaPath: "#/anyOf/9/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
                            if (vErrors === null) {
                              vErrors = [err487];
                            } else {
                              vErrors.push(err487);
                            }
                            errors++;
                          }
                          if (data.target === void 0) {
                            const err488 = { instancePath, schemaPath: "#/anyOf/9/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
                            if (vErrors === null) {
                              vErrors = [err488];
                            } else {
                              vErrors.push(err488);
                            }
                            errors++;
                          }
                          if (data.payload === void 0) {
                            const err489 = { instancePath, schemaPath: "#/anyOf/9/required", keyword: "required", params: { missingProperty: "payload" }, message: "must have required property 'payload'" };
                            if (vErrors === null) {
                              vErrors = [err489];
                            } else {
                              vErrors.push(err489);
                            }
                            errors++;
                          }
                          if (data.sentAt === void 0) {
                            const err490 = { instancePath, schemaPath: "#/anyOf/9/required", keyword: "required", params: { missingProperty: "sentAt" }, message: "must have required property 'sentAt'" };
                            if (vErrors === null) {
                              vErrors = [err490];
                            } else {
                              vErrors.push(err490);
                            }
                            errors++;
                          }
                          if (data.goalId === void 0) {
                            const err491 = { instancePath, schemaPath: "#/anyOf/9/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                            if (vErrors === null) {
                              vErrors = [err491];
                            } else {
                              vErrors.push(err491);
                            }
                            errors++;
                          }
                          for (const key48 in data) {
                            if (!(key48 === "id" || key48 === "name" || key48 === "type" || key48 === "source" || key48 === "target" || key48 === "payload" || key48 === "sentAt" || key48 === "goalId")) {
                              const err492 = { instancePath, schemaPath: "#/anyOf/9/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key48 }, message: "must NOT have additional properties" };
                              if (vErrors === null) {
                                vErrors = [err492];
                              } else {
                                vErrors.push(err492);
                              }
                              errors++;
                            }
                          }
                          if (data.id !== void 0) {
                            if (typeof data.id !== "string") {
                              const err493 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/9/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err493];
                              } else {
                                vErrors.push(err493);
                              }
                              errors++;
                            }
                          }
                          if (data.name !== void 0) {
                            if (typeof data.name !== "string") {
                              const err494 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/9/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err494];
                              } else {
                                vErrors.push(err494);
                              }
                              errors++;
                            }
                          }
                          if (data.type !== void 0) {
                            let data169 = data.type;
                            if (typeof data169 !== "string") {
                              const err495 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/9/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err495];
                              } else {
                                vErrors.push(err495);
                              }
                              errors++;
                            }
                            if ("instruction" !== data169) {
                              const err496 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/9/properties/type/const", keyword: "const", params: { allowedValue: "instruction" }, message: "must be equal to constant" };
                              if (vErrors === null) {
                                vErrors = [err496];
                              } else {
                                vErrors.push(err496);
                              }
                              errors++;
                            }
                          }
                          if (data.source !== void 0) {
                            let data170 = data.source;
                            const _errs492 = errors;
                            let valid81 = false;
                            const _errs493 = errors;
                            if (data170 && typeof data170 == "object" && !Array.isArray(data170)) {
                              if (data170.role === void 0) {
                                const err497 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                if (vErrors === null) {
                                  vErrors = [err497];
                                } else {
                                  vErrors.push(err497);
                                }
                                errors++;
                              }
                              if (data170.workerId === void 0) {
                                const err498 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
                                if (vErrors === null) {
                                  vErrors = [err498];
                                } else {
                                  vErrors.push(err498);
                                }
                                errors++;
                              }
                              if (data170.generation === void 0) {
                                const err499 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                                if (vErrors === null) {
                                  vErrors = [err499];
                                } else {
                                  vErrors.push(err499);
                                }
                                errors++;
                              }
                              for (const key49 in data170) {
                                if (!(key49 === "role" || key49 === "workerId" || key49 === "generation")) {
                                  const err500 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key49 }, message: "must NOT have additional properties" };
                                  if (vErrors === null) {
                                    vErrors = [err500];
                                  } else {
                                    vErrors.push(err500);
                                  }
                                  errors++;
                                }
                              }
                              if (data170.role !== void 0) {
                                let data171 = data170.role;
                                if (typeof data171 !== "string") {
                                  const err501 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err501];
                                  } else {
                                    vErrors.push(err501);
                                  }
                                  errors++;
                                }
                                if ("worker" !== data171) {
                                  const err502 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/const", keyword: "const", params: { allowedValue: "worker" }, message: "must be equal to constant" };
                                  if (vErrors === null) {
                                    vErrors = [err502];
                                  } else {
                                    vErrors.push(err502);
                                  }
                                  errors++;
                                }
                              }
                              if (data170.workerId !== void 0) {
                                if (typeof data170.workerId !== "string") {
                                  const err503 = { instancePath: instancePath + "/source/workerId", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err503];
                                  } else {
                                    vErrors.push(err503);
                                  }
                                  errors++;
                                }
                              }
                              if (data170.generation !== void 0) {
                                if (typeof data170.generation !== "string") {
                                  const err504 = { instancePath: instancePath + "/source/generation", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err504];
                                  } else {
                                    vErrors.push(err504);
                                  }
                                  errors++;
                                }
                              }
                            } else {
                              const err505 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                              if (vErrors === null) {
                                vErrors = [err505];
                              } else {
                                vErrors.push(err505);
                              }
                              errors++;
                            }
                            var _valid12 = _errs493 === errors;
                            valid81 = valid81 || _valid12;
                            if (!valid81) {
                              const _errs502 = errors;
                              if (data170 && typeof data170 == "object" && !Array.isArray(data170)) {
                                if (data170.role === void 0) {
                                  const err506 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                  if (vErrors === null) {
                                    vErrors = [err506];
                                  } else {
                                    vErrors.push(err506);
                                  }
                                  errors++;
                                }
                                if (data170.externalId === void 0) {
                                  const err507 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "externalId" }, message: "must have required property 'externalId'" };
                                  if (vErrors === null) {
                                    vErrors = [err507];
                                  } else {
                                    vErrors.push(err507);
                                  }
                                  errors++;
                                }
                                for (const key50 in data170) {
                                  if (!(key50 === "role" || key50 === "externalId")) {
                                    const err508 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key50 }, message: "must NOT have additional properties" };
                                    if (vErrors === null) {
                                      vErrors = [err508];
                                    } else {
                                      vErrors.push(err508);
                                    }
                                    errors++;
                                  }
                                }
                                if (data170.role !== void 0) {
                                  let data174 = data170.role;
                                  if (typeof data174 !== "string") {
                                    const err509 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err509];
                                    } else {
                                      vErrors.push(err509);
                                    }
                                    errors++;
                                  }
                                  if ("external" !== data174) {
                                    const err510 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/const", keyword: "const", params: { allowedValue: "external" }, message: "must be equal to constant" };
                                    if (vErrors === null) {
                                      vErrors = [err510];
                                    } else {
                                      vErrors.push(err510);
                                    }
                                    errors++;
                                  }
                                }
                                if (data170.externalId !== void 0) {
                                  if (typeof data170.externalId !== "string") {
                                    const err511 = { instancePath: instancePath + "/source/externalId", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/externalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err511];
                                    } else {
                                      vErrors.push(err511);
                                    }
                                    errors++;
                                  }
                                }
                              } else {
                                const err512 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                if (vErrors === null) {
                                  vErrors = [err512];
                                } else {
                                  vErrors.push(err512);
                                }
                                errors++;
                              }
                              var _valid12 = _errs502 === errors;
                              valid81 = valid81 || _valid12;
                              if (!valid81) {
                                const _errs509 = errors;
                                if (data170 && typeof data170 == "object" && !Array.isArray(data170)) {
                                  if (data170.role === void 0) {
                                    const err513 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                    if (vErrors === null) {
                                      vErrors = [err513];
                                    } else {
                                      vErrors.push(err513);
                                    }
                                    errors++;
                                  }
                                  for (const key51 in data170) {
                                    if (!(key51 === "role")) {
                                      const err514 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key51 }, message: "must NOT have additional properties" };
                                      if (vErrors === null) {
                                        vErrors = [err514];
                                      } else {
                                        vErrors.push(err514);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data170.role !== void 0) {
                                    let data176 = data170.role;
                                    if (typeof data176 !== "string") {
                                      const err515 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err515];
                                      } else {
                                        vErrors.push(err515);
                                      }
                                      errors++;
                                    }
                                    if ("supervisor" !== data176) {
                                      const err516 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/const", keyword: "const", params: { allowedValue: "supervisor" }, message: "must be equal to constant" };
                                      if (vErrors === null) {
                                        vErrors = [err516];
                                      } else {
                                        vErrors.push(err516);
                                      }
                                      errors++;
                                    }
                                  }
                                } else {
                                  const err517 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                  if (vErrors === null) {
                                    vErrors = [err517];
                                  } else {
                                    vErrors.push(err517);
                                  }
                                  errors++;
                                }
                                var _valid12 = _errs509 === errors;
                                valid81 = valid81 || _valid12;
                              }
                            }
                            if (!valid81) {
                              const err518 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                              if (vErrors === null) {
                                vErrors = [err518];
                              } else {
                                vErrors.push(err518);
                              }
                              errors++;
                            } else {
                              errors = _errs492;
                              if (vErrors !== null) {
                                if (_errs492) {
                                  vErrors.length = _errs492;
                                } else {
                                  vErrors = null;
                                }
                              }
                            }
                          }
                          if (data.target !== void 0) {
                            let data177 = data.target;
                            if (typeof data177 !== "string") {
                              const err519 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err519];
                              } else {
                                vErrors.push(err519);
                              }
                              errors++;
                            }
                            if (!(data177 === "supervisor" || data177 === "worker")) {
                              const err520 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
                              if (vErrors === null) {
                                vErrors = [err520];
                              } else {
                                vErrors.push(err520);
                              }
                              errors++;
                            }
                          }
                          if (data.payload !== void 0) {
                            let data178 = data.payload;
                            if (data178 && typeof data178 == "object" && !Array.isArray(data178)) {
                              if (data178.action === void 0) {
                                const err521 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/9/properties/payload/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                                if (vErrors === null) {
                                  vErrors = [err521];
                                } else {
                                  vErrors.push(err521);
                                }
                                errors++;
                              }
                              if (data178.runId === void 0) {
                                const err522 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/9/properties/payload/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                                if (vErrors === null) {
                                  vErrors = [err522];
                                } else {
                                  vErrors.push(err522);
                                }
                                errors++;
                              }
                              for (const key52 in data178) {
                                if (!(key52 === "action" || key52 === "runId")) {
                                  const err523 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/9/properties/payload/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key52 }, message: "must NOT have additional properties" };
                                  if (vErrors === null) {
                                    vErrors = [err523];
                                  } else {
                                    vErrors.push(err523);
                                  }
                                  errors++;
                                }
                              }
                              if (data178.action !== void 0) {
                                let data179 = data178.action;
                                if (typeof data179 !== "string") {
                                  const err524 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/9/properties/payload/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err524];
                                  } else {
                                    vErrors.push(err524);
                                  }
                                  errors++;
                                }
                                if ("cancel" !== data179) {
                                  const err525 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/9/properties/payload/properties/action/const", keyword: "const", params: { allowedValue: "cancel" }, message: "must be equal to constant" };
                                  if (vErrors === null) {
                                    vErrors = [err525];
                                  } else {
                                    vErrors.push(err525);
                                  }
                                  errors++;
                                }
                              }
                              if (data178.runId !== void 0) {
                                if (typeof data178.runId !== "string") {
                                  const err526 = { instancePath: instancePath + "/payload/runId", schemaPath: "#/anyOf/9/properties/payload/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err526];
                                  } else {
                                    vErrors.push(err526);
                                  }
                                  errors++;
                                }
                              }
                            } else {
                              const err527 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/9/properties/payload/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                              if (vErrors === null) {
                                vErrors = [err527];
                              } else {
                                vErrors.push(err527);
                              }
                              errors++;
                            }
                          }
                          if (data.sentAt !== void 0) {
                            if (typeof data.sentAt !== "string") {
                              const err528 = { instancePath: instancePath + "/sentAt", schemaPath: "#/anyOf/9/properties/sentAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err528];
                              } else {
                                vErrors.push(err528);
                              }
                              errors++;
                            }
                          }
                          if (data.goalId !== void 0) {
                            if (typeof data.goalId !== "string") {
                              const err529 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/9/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err529];
                              } else {
                                vErrors.push(err529);
                              }
                              errors++;
                            }
                          }
                        } else {
                          const err530 = { instancePath, schemaPath: "#/anyOf/9/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                          if (vErrors === null) {
                            vErrors = [err530];
                          } else {
                            vErrors.push(err530);
                          }
                          errors++;
                        }
                        var _valid0 = _errs481 === errors;
                        valid0 = valid0 || _valid0;
                        if (!valid0) {
                          const _errs528 = errors;
                          if (data && typeof data == "object" && !Array.isArray(data)) {
                            if (data.id === void 0) {
                              const err531 = { instancePath, schemaPath: "#/anyOf/10/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                              if (vErrors === null) {
                                vErrors = [err531];
                              } else {
                                vErrors.push(err531);
                              }
                              errors++;
                            }
                            if (data.name === void 0) {
                              const err532 = { instancePath, schemaPath: "#/anyOf/10/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                              if (vErrors === null) {
                                vErrors = [err532];
                              } else {
                                vErrors.push(err532);
                              }
                              errors++;
                            }
                            if (data.type === void 0) {
                              const err533 = { instancePath, schemaPath: "#/anyOf/10/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                              if (vErrors === null) {
                                vErrors = [err533];
                              } else {
                                vErrors.push(err533);
                              }
                              errors++;
                            }
                            if (data.source === void 0) {
                              const err534 = { instancePath, schemaPath: "#/anyOf/10/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
                              if (vErrors === null) {
                                vErrors = [err534];
                              } else {
                                vErrors.push(err534);
                              }
                              errors++;
                            }
                            if (data.target === void 0) {
                              const err535 = { instancePath, schemaPath: "#/anyOf/10/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
                              if (vErrors === null) {
                                vErrors = [err535];
                              } else {
                                vErrors.push(err535);
                              }
                              errors++;
                            }
                            if (data.payload === void 0) {
                              const err536 = { instancePath, schemaPath: "#/anyOf/10/required", keyword: "required", params: { missingProperty: "payload" }, message: "must have required property 'payload'" };
                              if (vErrors === null) {
                                vErrors = [err536];
                              } else {
                                vErrors.push(err536);
                              }
                              errors++;
                            }
                            if (data.sentAt === void 0) {
                              const err537 = { instancePath, schemaPath: "#/anyOf/10/required", keyword: "required", params: { missingProperty: "sentAt" }, message: "must have required property 'sentAt'" };
                              if (vErrors === null) {
                                vErrors = [err537];
                              } else {
                                vErrors.push(err537);
                              }
                              errors++;
                            }
                            if (data.goalId === void 0) {
                              const err538 = { instancePath, schemaPath: "#/anyOf/10/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                              if (vErrors === null) {
                                vErrors = [err538];
                              } else {
                                vErrors.push(err538);
                              }
                              errors++;
                            }
                            if (data.replyTo === void 0) {
                              const err539 = { instancePath, schemaPath: "#/anyOf/10/required", keyword: "required", params: { missingProperty: "replyTo" }, message: "must have required property 'replyTo'" };
                              if (vErrors === null) {
                                vErrors = [err539];
                              } else {
                                vErrors.push(err539);
                              }
                              errors++;
                            }
                            for (const key53 in data) {
                              if (!func2.call(schema12.anyOf[10].properties, key53)) {
                                const err540 = { instancePath, schemaPath: "#/anyOf/10/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key53 }, message: "must NOT have additional properties" };
                                if (vErrors === null) {
                                  vErrors = [err540];
                                } else {
                                  vErrors.push(err540);
                                }
                                errors++;
                              }
                            }
                            if (data.id !== void 0) {
                              if (typeof data.id !== "string") {
                                const err541 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/10/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err541];
                                } else {
                                  vErrors.push(err541);
                                }
                                errors++;
                              }
                            }
                            if (data.name !== void 0) {
                              if (typeof data.name !== "string") {
                                const err542 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/10/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err542];
                                } else {
                                  vErrors.push(err542);
                                }
                                errors++;
                              }
                            }
                            if (data.type !== void 0) {
                              let data185 = data.type;
                              if (typeof data185 !== "string") {
                                const err543 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/10/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err543];
                                } else {
                                  vErrors.push(err543);
                                }
                                errors++;
                              }
                              if ("instruction" !== data185) {
                                const err544 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/10/properties/type/const", keyword: "const", params: { allowedValue: "instruction" }, message: "must be equal to constant" };
                                if (vErrors === null) {
                                  vErrors = [err544];
                                } else {
                                  vErrors.push(err544);
                                }
                                errors++;
                              }
                            }
                            if (data.source !== void 0) {
                              let data186 = data.source;
                              const _errs539 = errors;
                              let valid89 = false;
                              const _errs540 = errors;
                              if (data186 && typeof data186 == "object" && !Array.isArray(data186)) {
                                if (data186.role === void 0) {
                                  const err545 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                  if (vErrors === null) {
                                    vErrors = [err545];
                                  } else {
                                    vErrors.push(err545);
                                  }
                                  errors++;
                                }
                                if (data186.workerId === void 0) {
                                  const err546 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
                                  if (vErrors === null) {
                                    vErrors = [err546];
                                  } else {
                                    vErrors.push(err546);
                                  }
                                  errors++;
                                }
                                if (data186.generation === void 0) {
                                  const err547 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                                  if (vErrors === null) {
                                    vErrors = [err547];
                                  } else {
                                    vErrors.push(err547);
                                  }
                                  errors++;
                                }
                                for (const key54 in data186) {
                                  if (!(key54 === "role" || key54 === "workerId" || key54 === "generation")) {
                                    const err548 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key54 }, message: "must NOT have additional properties" };
                                    if (vErrors === null) {
                                      vErrors = [err548];
                                    } else {
                                      vErrors.push(err548);
                                    }
                                    errors++;
                                  }
                                }
                                if (data186.role !== void 0) {
                                  let data187 = data186.role;
                                  if (typeof data187 !== "string") {
                                    const err549 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err549];
                                    } else {
                                      vErrors.push(err549);
                                    }
                                    errors++;
                                  }
                                  if ("worker" !== data187) {
                                    const err550 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/const", keyword: "const", params: { allowedValue: "worker" }, message: "must be equal to constant" };
                                    if (vErrors === null) {
                                      vErrors = [err550];
                                    } else {
                                      vErrors.push(err550);
                                    }
                                    errors++;
                                  }
                                }
                                if (data186.workerId !== void 0) {
                                  if (typeof data186.workerId !== "string") {
                                    const err551 = { instancePath: instancePath + "/source/workerId", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err551];
                                    } else {
                                      vErrors.push(err551);
                                    }
                                    errors++;
                                  }
                                }
                                if (data186.generation !== void 0) {
                                  if (typeof data186.generation !== "string") {
                                    const err552 = { instancePath: instancePath + "/source/generation", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err552];
                                    } else {
                                      vErrors.push(err552);
                                    }
                                    errors++;
                                  }
                                }
                              } else {
                                const err553 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                if (vErrors === null) {
                                  vErrors = [err553];
                                } else {
                                  vErrors.push(err553);
                                }
                                errors++;
                              }
                              var _valid13 = _errs540 === errors;
                              valid89 = valid89 || _valid13;
                              if (!valid89) {
                                const _errs549 = errors;
                                if (data186 && typeof data186 == "object" && !Array.isArray(data186)) {
                                  if (data186.role === void 0) {
                                    const err554 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                    if (vErrors === null) {
                                      vErrors = [err554];
                                    } else {
                                      vErrors.push(err554);
                                    }
                                    errors++;
                                  }
                                  if (data186.externalId === void 0) {
                                    const err555 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "externalId" }, message: "must have required property 'externalId'" };
                                    if (vErrors === null) {
                                      vErrors = [err555];
                                    } else {
                                      vErrors.push(err555);
                                    }
                                    errors++;
                                  }
                                  for (const key55 in data186) {
                                    if (!(key55 === "role" || key55 === "externalId")) {
                                      const err556 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key55 }, message: "must NOT have additional properties" };
                                      if (vErrors === null) {
                                        vErrors = [err556];
                                      } else {
                                        vErrors.push(err556);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data186.role !== void 0) {
                                    let data190 = data186.role;
                                    if (typeof data190 !== "string") {
                                      const err557 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err557];
                                      } else {
                                        vErrors.push(err557);
                                      }
                                      errors++;
                                    }
                                    if ("external" !== data190) {
                                      const err558 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/const", keyword: "const", params: { allowedValue: "external" }, message: "must be equal to constant" };
                                      if (vErrors === null) {
                                        vErrors = [err558];
                                      } else {
                                        vErrors.push(err558);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data186.externalId !== void 0) {
                                    if (typeof data186.externalId !== "string") {
                                      const err559 = { instancePath: instancePath + "/source/externalId", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/externalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err559];
                                      } else {
                                        vErrors.push(err559);
                                      }
                                      errors++;
                                    }
                                  }
                                } else {
                                  const err560 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                  if (vErrors === null) {
                                    vErrors = [err560];
                                  } else {
                                    vErrors.push(err560);
                                  }
                                  errors++;
                                }
                                var _valid13 = _errs549 === errors;
                                valid89 = valid89 || _valid13;
                                if (!valid89) {
                                  const _errs556 = errors;
                                  if (data186 && typeof data186 == "object" && !Array.isArray(data186)) {
                                    if (data186.role === void 0) {
                                      const err561 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                      if (vErrors === null) {
                                        vErrors = [err561];
                                      } else {
                                        vErrors.push(err561);
                                      }
                                      errors++;
                                    }
                                    for (const key56 in data186) {
                                      if (!(key56 === "role")) {
                                        const err562 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key56 }, message: "must NOT have additional properties" };
                                        if (vErrors === null) {
                                          vErrors = [err562];
                                        } else {
                                          vErrors.push(err562);
                                        }
                                        errors++;
                                      }
                                    }
                                    if (data186.role !== void 0) {
                                      let data192 = data186.role;
                                      if (typeof data192 !== "string") {
                                        const err563 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                        if (vErrors === null) {
                                          vErrors = [err563];
                                        } else {
                                          vErrors.push(err563);
                                        }
                                        errors++;
                                      }
                                      if ("supervisor" !== data192) {
                                        const err564 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/const", keyword: "const", params: { allowedValue: "supervisor" }, message: "must be equal to constant" };
                                        if (vErrors === null) {
                                          vErrors = [err564];
                                        } else {
                                          vErrors.push(err564);
                                        }
                                        errors++;
                                      }
                                    }
                                  } else {
                                    const err565 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                    if (vErrors === null) {
                                      vErrors = [err565];
                                    } else {
                                      vErrors.push(err565);
                                    }
                                    errors++;
                                  }
                                  var _valid13 = _errs556 === errors;
                                  valid89 = valid89 || _valid13;
                                }
                              }
                              if (!valid89) {
                                const err566 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                                if (vErrors === null) {
                                  vErrors = [err566];
                                } else {
                                  vErrors.push(err566);
                                }
                                errors++;
                              } else {
                                errors = _errs539;
                                if (vErrors !== null) {
                                  if (_errs539) {
                                    vErrors.length = _errs539;
                                  } else {
                                    vErrors = null;
                                  }
                                }
                              }
                            }
                            if (data.target !== void 0) {
                              let data193 = data.target;
                              if (typeof data193 !== "string") {
                                const err567 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err567];
                                } else {
                                  vErrors.push(err567);
                                }
                                errors++;
                              }
                              if (!(data193 === "supervisor" || data193 === "worker")) {
                                const err568 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
                                if (vErrors === null) {
                                  vErrors = [err568];
                                } else {
                                  vErrors.push(err568);
                                }
                                errors++;
                              }
                            }
                            if (data.payload !== void 0) {
                              let data194 = data.payload;
                              if (data194 && typeof data194 == "object" && !Array.isArray(data194)) {
                                if (data194.action === void 0) {
                                  const err569 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/10/properties/payload/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                                  if (vErrors === null) {
                                    vErrors = [err569];
                                  } else {
                                    vErrors.push(err569);
                                  }
                                  errors++;
                                }
                                if (data194.runId === void 0) {
                                  const err570 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/10/properties/payload/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                                  if (vErrors === null) {
                                    vErrors = [err570];
                                  } else {
                                    vErrors.push(err570);
                                  }
                                  errors++;
                                }
                                if (data194.acknowledgeUnknownEffects === void 0) {
                                  const err571 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/10/properties/payload/required", keyword: "required", params: { missingProperty: "acknowledgeUnknownEffects" }, message: "must have required property 'acknowledgeUnknownEffects'" };
                                  if (vErrors === null) {
                                    vErrors = [err571];
                                  } else {
                                    vErrors.push(err571);
                                  }
                                  errors++;
                                }
                                for (const key57 in data194) {
                                  if (!(key57 === "action" || key57 === "runId" || key57 === "acknowledgeUnknownEffects")) {
                                    const err572 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/10/properties/payload/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key57 }, message: "must NOT have additional properties" };
                                    if (vErrors === null) {
                                      vErrors = [err572];
                                    } else {
                                      vErrors.push(err572);
                                    }
                                    errors++;
                                  }
                                }
                                if (data194.action !== void 0) {
                                  let data195 = data194.action;
                                  if (typeof data195 !== "string") {
                                    const err573 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/10/properties/payload/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err573];
                                    } else {
                                      vErrors.push(err573);
                                    }
                                    errors++;
                                  }
                                  if ("resume" !== data195) {
                                    const err574 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/10/properties/payload/properties/action/const", keyword: "const", params: { allowedValue: "resume" }, message: "must be equal to constant" };
                                    if (vErrors === null) {
                                      vErrors = [err574];
                                    } else {
                                      vErrors.push(err574);
                                    }
                                    errors++;
                                  }
                                }
                                if (data194.runId !== void 0) {
                                  if (typeof data194.runId !== "string") {
                                    const err575 = { instancePath: instancePath + "/payload/runId", schemaPath: "#/anyOf/10/properties/payload/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err575];
                                    } else {
                                      vErrors.push(err575);
                                    }
                                    errors++;
                                  }
                                }
                                if (data194.acknowledgeUnknownEffects !== void 0) {
                                  if (typeof data194.acknowledgeUnknownEffects !== "boolean") {
                                    const err576 = { instancePath: instancePath + "/payload/acknowledgeUnknownEffects", schemaPath: "#/anyOf/10/properties/payload/properties/acknowledgeUnknownEffects/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                                    if (vErrors === null) {
                                      vErrors = [err576];
                                    } else {
                                      vErrors.push(err576);
                                    }
                                    errors++;
                                  }
                                }
                              } else {
                                const err577 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/10/properties/payload/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                if (vErrors === null) {
                                  vErrors = [err577];
                                } else {
                                  vErrors.push(err577);
                                }
                                errors++;
                              }
                            }
                            if (data.sentAt !== void 0) {
                              if (typeof data.sentAt !== "string") {
                                const err578 = { instancePath: instancePath + "/sentAt", schemaPath: "#/anyOf/10/properties/sentAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err578];
                                } else {
                                  vErrors.push(err578);
                                }
                                errors++;
                              }
                            }
                            if (data.goalId !== void 0) {
                              if (typeof data.goalId !== "string") {
                                const err579 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/10/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err579];
                                } else {
                                  vErrors.push(err579);
                                }
                                errors++;
                              }
                            }
                            if (data.replyTo !== void 0) {
                              if (typeof data.replyTo !== "string") {
                                const err580 = { instancePath: instancePath + "/replyTo", schemaPath: "#/anyOf/10/properties/replyTo/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err580];
                                } else {
                                  vErrors.push(err580);
                                }
                                errors++;
                              }
                            }
                          } else {
                            const err581 = { instancePath, schemaPath: "#/anyOf/10/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                            if (vErrors === null) {
                              vErrors = [err581];
                            } else {
                              vErrors.push(err581);
                            }
                            errors++;
                          }
                          var _valid0 = _errs528 === errors;
                          valid0 = valid0 || _valid0;
                          if (!valid0) {
                            const _errs579 = errors;
                            if (data && typeof data == "object" && !Array.isArray(data)) {
                              if (data.id === void 0) {
                                const err582 = { instancePath, schemaPath: "#/anyOf/11/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                                if (vErrors === null) {
                                  vErrors = [err582];
                                } else {
                                  vErrors.push(err582);
                                }
                                errors++;
                              }
                              if (data.name === void 0) {
                                const err583 = { instancePath, schemaPath: "#/anyOf/11/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                                if (vErrors === null) {
                                  vErrors = [err583];
                                } else {
                                  vErrors.push(err583);
                                }
                                errors++;
                              }
                              if (data.type === void 0) {
                                const err584 = { instancePath, schemaPath: "#/anyOf/11/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                                if (vErrors === null) {
                                  vErrors = [err584];
                                } else {
                                  vErrors.push(err584);
                                }
                                errors++;
                              }
                              if (data.source === void 0) {
                                const err585 = { instancePath, schemaPath: "#/anyOf/11/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
                                if (vErrors === null) {
                                  vErrors = [err585];
                                } else {
                                  vErrors.push(err585);
                                }
                                errors++;
                              }
                              if (data.target === void 0) {
                                const err586 = { instancePath, schemaPath: "#/anyOf/11/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
                                if (vErrors === null) {
                                  vErrors = [err586];
                                } else {
                                  vErrors.push(err586);
                                }
                                errors++;
                              }
                              if (data.payload === void 0) {
                                const err587 = { instancePath, schemaPath: "#/anyOf/11/required", keyword: "required", params: { missingProperty: "payload" }, message: "must have required property 'payload'" };
                                if (vErrors === null) {
                                  vErrors = [err587];
                                } else {
                                  vErrors.push(err587);
                                }
                                errors++;
                              }
                              if (data.sentAt === void 0) {
                                const err588 = { instancePath, schemaPath: "#/anyOf/11/required", keyword: "required", params: { missingProperty: "sentAt" }, message: "must have required property 'sentAt'" };
                                if (vErrors === null) {
                                  vErrors = [err588];
                                } else {
                                  vErrors.push(err588);
                                }
                                errors++;
                              }
                              if (data.goalId === void 0) {
                                const err589 = { instancePath, schemaPath: "#/anyOf/11/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                                if (vErrors === null) {
                                  vErrors = [err589];
                                } else {
                                  vErrors.push(err589);
                                }
                                errors++;
                              }
                              if (data.replyTo === void 0) {
                                const err590 = { instancePath, schemaPath: "#/anyOf/11/required", keyword: "required", params: { missingProperty: "replyTo" }, message: "must have required property 'replyTo'" };
                                if (vErrors === null) {
                                  vErrors = [err590];
                                } else {
                                  vErrors.push(err590);
                                }
                                errors++;
                              }
                              for (const key58 in data) {
                                if (!func2.call(schema12.anyOf[11].properties, key58)) {
                                  const err591 = { instancePath, schemaPath: "#/anyOf/11/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key58 }, message: "must NOT have additional properties" };
                                  if (vErrors === null) {
                                    vErrors = [err591];
                                  } else {
                                    vErrors.push(err591);
                                  }
                                  errors++;
                                }
                              }
                              if (data.id !== void 0) {
                                if (typeof data.id !== "string") {
                                  const err592 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/11/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err592];
                                  } else {
                                    vErrors.push(err592);
                                  }
                                  errors++;
                                }
                              }
                              if (data.name !== void 0) {
                                if (typeof data.name !== "string") {
                                  const err593 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/11/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err593];
                                  } else {
                                    vErrors.push(err593);
                                  }
                                  errors++;
                                }
                              }
                              if (data.type !== void 0) {
                                let data203 = data.type;
                                if (typeof data203 !== "string") {
                                  const err594 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/11/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err594];
                                  } else {
                                    vErrors.push(err594);
                                  }
                                  errors++;
                                }
                                if ("instruction" !== data203) {
                                  const err595 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/11/properties/type/const", keyword: "const", params: { allowedValue: "instruction" }, message: "must be equal to constant" };
                                  if (vErrors === null) {
                                    vErrors = [err595];
                                  } else {
                                    vErrors.push(err595);
                                  }
                                  errors++;
                                }
                              }
                              if (data.source !== void 0) {
                                let data204 = data.source;
                                const _errs590 = errors;
                                let valid97 = false;
                                const _errs591 = errors;
                                if (data204 && typeof data204 == "object" && !Array.isArray(data204)) {
                                  if (data204.role === void 0) {
                                    const err596 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                    if (vErrors === null) {
                                      vErrors = [err596];
                                    } else {
                                      vErrors.push(err596);
                                    }
                                    errors++;
                                  }
                                  if (data204.workerId === void 0) {
                                    const err597 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
                                    if (vErrors === null) {
                                      vErrors = [err597];
                                    } else {
                                      vErrors.push(err597);
                                    }
                                    errors++;
                                  }
                                  if (data204.generation === void 0) {
                                    const err598 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                                    if (vErrors === null) {
                                      vErrors = [err598];
                                    } else {
                                      vErrors.push(err598);
                                    }
                                    errors++;
                                  }
                                  for (const key59 in data204) {
                                    if (!(key59 === "role" || key59 === "workerId" || key59 === "generation")) {
                                      const err599 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key59 }, message: "must NOT have additional properties" };
                                      if (vErrors === null) {
                                        vErrors = [err599];
                                      } else {
                                        vErrors.push(err599);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data204.role !== void 0) {
                                    let data205 = data204.role;
                                    if (typeof data205 !== "string") {
                                      const err600 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err600];
                                      } else {
                                        vErrors.push(err600);
                                      }
                                      errors++;
                                    }
                                    if ("worker" !== data205) {
                                      const err601 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/const", keyword: "const", params: { allowedValue: "worker" }, message: "must be equal to constant" };
                                      if (vErrors === null) {
                                        vErrors = [err601];
                                      } else {
                                        vErrors.push(err601);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data204.workerId !== void 0) {
                                    if (typeof data204.workerId !== "string") {
                                      const err602 = { instancePath: instancePath + "/source/workerId", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err602];
                                      } else {
                                        vErrors.push(err602);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data204.generation !== void 0) {
                                    if (typeof data204.generation !== "string") {
                                      const err603 = { instancePath: instancePath + "/source/generation", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err603];
                                      } else {
                                        vErrors.push(err603);
                                      }
                                      errors++;
                                    }
                                  }
                                } else {
                                  const err604 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                  if (vErrors === null) {
                                    vErrors = [err604];
                                  } else {
                                    vErrors.push(err604);
                                  }
                                  errors++;
                                }
                                var _valid14 = _errs591 === errors;
                                valid97 = valid97 || _valid14;
                                if (!valid97) {
                                  const _errs600 = errors;
                                  if (data204 && typeof data204 == "object" && !Array.isArray(data204)) {
                                    if (data204.role === void 0) {
                                      const err605 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                      if (vErrors === null) {
                                        vErrors = [err605];
                                      } else {
                                        vErrors.push(err605);
                                      }
                                      errors++;
                                    }
                                    if (data204.externalId === void 0) {
                                      const err606 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "externalId" }, message: "must have required property 'externalId'" };
                                      if (vErrors === null) {
                                        vErrors = [err606];
                                      } else {
                                        vErrors.push(err606);
                                      }
                                      errors++;
                                    }
                                    for (const key60 in data204) {
                                      if (!(key60 === "role" || key60 === "externalId")) {
                                        const err607 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key60 }, message: "must NOT have additional properties" };
                                        if (vErrors === null) {
                                          vErrors = [err607];
                                        } else {
                                          vErrors.push(err607);
                                        }
                                        errors++;
                                      }
                                    }
                                    if (data204.role !== void 0) {
                                      let data208 = data204.role;
                                      if (typeof data208 !== "string") {
                                        const err608 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                        if (vErrors === null) {
                                          vErrors = [err608];
                                        } else {
                                          vErrors.push(err608);
                                        }
                                        errors++;
                                      }
                                      if ("external" !== data208) {
                                        const err609 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/const", keyword: "const", params: { allowedValue: "external" }, message: "must be equal to constant" };
                                        if (vErrors === null) {
                                          vErrors = [err609];
                                        } else {
                                          vErrors.push(err609);
                                        }
                                        errors++;
                                      }
                                    }
                                    if (data204.externalId !== void 0) {
                                      if (typeof data204.externalId !== "string") {
                                        const err610 = { instancePath: instancePath + "/source/externalId", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/externalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                        if (vErrors === null) {
                                          vErrors = [err610];
                                        } else {
                                          vErrors.push(err610);
                                        }
                                        errors++;
                                      }
                                    }
                                  } else {
                                    const err611 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                    if (vErrors === null) {
                                      vErrors = [err611];
                                    } else {
                                      vErrors.push(err611);
                                    }
                                    errors++;
                                  }
                                  var _valid14 = _errs600 === errors;
                                  valid97 = valid97 || _valid14;
                                  if (!valid97) {
                                    const _errs607 = errors;
                                    if (data204 && typeof data204 == "object" && !Array.isArray(data204)) {
                                      if (data204.role === void 0) {
                                        const err612 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                        if (vErrors === null) {
                                          vErrors = [err612];
                                        } else {
                                          vErrors.push(err612);
                                        }
                                        errors++;
                                      }
                                      for (const key61 in data204) {
                                        if (!(key61 === "role")) {
                                          const err613 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key61 }, message: "must NOT have additional properties" };
                                          if (vErrors === null) {
                                            vErrors = [err613];
                                          } else {
                                            vErrors.push(err613);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data204.role !== void 0) {
                                        let data210 = data204.role;
                                        if (typeof data210 !== "string") {
                                          const err614 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err614];
                                          } else {
                                            vErrors.push(err614);
                                          }
                                          errors++;
                                        }
                                        if ("supervisor" !== data210) {
                                          const err615 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/const", keyword: "const", params: { allowedValue: "supervisor" }, message: "must be equal to constant" };
                                          if (vErrors === null) {
                                            vErrors = [err615];
                                          } else {
                                            vErrors.push(err615);
                                          }
                                          errors++;
                                        }
                                      }
                                    } else {
                                      const err616 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                      if (vErrors === null) {
                                        vErrors = [err616];
                                      } else {
                                        vErrors.push(err616);
                                      }
                                      errors++;
                                    }
                                    var _valid14 = _errs607 === errors;
                                    valid97 = valid97 || _valid14;
                                  }
                                }
                                if (!valid97) {
                                  const err617 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                                  if (vErrors === null) {
                                    vErrors = [err617];
                                  } else {
                                    vErrors.push(err617);
                                  }
                                  errors++;
                                } else {
                                  errors = _errs590;
                                  if (vErrors !== null) {
                                    if (_errs590) {
                                      vErrors.length = _errs590;
                                    } else {
                                      vErrors = null;
                                    }
                                  }
                                }
                              }
                              if (data.target !== void 0) {
                                let data211 = data.target;
                                if (typeof data211 !== "string") {
                                  const err618 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err618];
                                  } else {
                                    vErrors.push(err618);
                                  }
                                  errors++;
                                }
                                if (!(data211 === "supervisor" || data211 === "worker")) {
                                  const err619 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
                                  if (vErrors === null) {
                                    vErrors = [err619];
                                  } else {
                                    vErrors.push(err619);
                                  }
                                  errors++;
                                }
                              }
                              if (data.payload !== void 0) {
                                let data212 = data.payload;
                                if (data212 && typeof data212 == "object" && !Array.isArray(data212)) {
                                  if (data212.action === void 0) {
                                    const err620 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/11/properties/payload/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                                    if (vErrors === null) {
                                      vErrors = [err620];
                                    } else {
                                      vErrors.push(err620);
                                    }
                                    errors++;
                                  }
                                  if (data212.runId === void 0) {
                                    const err621 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/11/properties/payload/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                                    if (vErrors === null) {
                                      vErrors = [err621];
                                    } else {
                                      vErrors.push(err621);
                                    }
                                    errors++;
                                  }
                                  if (data212.content === void 0) {
                                    const err622 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/11/properties/payload/required", keyword: "required", params: { missingProperty: "content" }, message: "must have required property 'content'" };
                                    if (vErrors === null) {
                                      vErrors = [err622];
                                    } else {
                                      vErrors.push(err622);
                                    }
                                    errors++;
                                  }
                                  for (const key62 in data212) {
                                    if (!(key62 === "action" || key62 === "textAttachments" || key62 === "textAttachmentsDigest" || key62 === "skillSelection" || key62 === "runId" || key62 === "content" || key62 === "reasoningEffort" || key62 === "purpose")) {
                                      const err623 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/11/properties/payload/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key62 }, message: "must NOT have additional properties" };
                                      if (vErrors === null) {
                                        vErrors = [err623];
                                      } else {
                                        vErrors.push(err623);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data212.action !== void 0) {
                                    let data213 = data212.action;
                                    if (typeof data213 !== "string") {
                                      const err624 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/11/properties/payload/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err624];
                                      } else {
                                        vErrors.push(err624);
                                      }
                                      errors++;
                                    }
                                    if ("continue" !== data213) {
                                      const err625 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/11/properties/payload/properties/action/const", keyword: "const", params: { allowedValue: "continue" }, message: "must be equal to constant" };
                                      if (vErrors === null) {
                                        vErrors = [err625];
                                      } else {
                                        vErrors.push(err625);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data212.textAttachments !== void 0) {
                                    let data214 = data212.textAttachments;
                                    if (Array.isArray(data214)) {
                                      if (data214.length > 4) {
                                        const err626 = { instancePath: instancePath + "/payload/textAttachments", schemaPath: "#/anyOf/11/properties/payload/properties/textAttachments/maxItems", keyword: "maxItems", params: { limit: 4 }, message: "must NOT have more than 4 items" };
                                        if (vErrors === null) {
                                          vErrors = [err626];
                                        } else {
                                          vErrors.push(err626);
                                        }
                                        errors++;
                                      }
                                      if (data214.length < 1) {
                                        const err627 = { instancePath: instancePath + "/payload/textAttachments", schemaPath: "#/anyOf/11/properties/payload/properties/textAttachments/minItems", keyword: "minItems", params: { limit: 1 }, message: "must NOT have fewer than 1 items" };
                                        if (vErrors === null) {
                                          vErrors = [err627];
                                        } else {
                                          vErrors.push(err627);
                                        }
                                        errors++;
                                      }
                                      const len0 = data214.length;
                                      for (let i0 = 0; i0 < len0; i0++) {
                                        if (!validate16(data214[i0], { instancePath: instancePath + "/payload/textAttachments/" + i0, parentData: data214, parentDataProperty: i0, rootData })) {
                                          vErrors = vErrors === null ? validate16.errors : vErrors.concat(validate16.errors);
                                          errors = vErrors.length;
                                        }
                                      }
                                    } else {
                                      const err628 = { instancePath: instancePath + "/payload/textAttachments", schemaPath: "#/anyOf/11/properties/payload/properties/textAttachments/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                                      if (vErrors === null) {
                                        vErrors = [err628];
                                      } else {
                                        vErrors.push(err628);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data212.textAttachmentsDigest !== void 0) {
                                    let data216 = data212.textAttachmentsDigest;
                                    if (typeof data216 === "string") {
                                      if (!pattern3.test(data216)) {
                                        const err629 = { instancePath: instancePath + "/payload/textAttachmentsDigest", schemaPath: "#/anyOf/11/properties/payload/properties/textAttachmentsDigest/pattern", keyword: "pattern", params: { pattern: "^[0-9a-f]{64}$" }, message: 'must match pattern "^[0-9a-f]{64}$"' };
                                        if (vErrors === null) {
                                          vErrors = [err629];
                                        } else {
                                          vErrors.push(err629);
                                        }
                                        errors++;
                                      }
                                    } else {
                                      const err630 = { instancePath: instancePath + "/payload/textAttachmentsDigest", schemaPath: "#/anyOf/11/properties/payload/properties/textAttachmentsDigest/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err630];
                                      } else {
                                        vErrors.push(err630);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data212.skillSelection !== void 0) {
                                    let data217 = data212.skillSelection;
                                    const _errs626 = errors;
                                    let valid105 = false;
                                    const _errs627 = errors;
                                    if (data217 && typeof data217 == "object" && !Array.isArray(data217)) {
                                      if (data217.id === void 0) {
                                        const err631 = { instancePath: instancePath + "/payload/skillSelection", schemaPath: "#/definitions/SkillSelection/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                                        if (vErrors === null) {
                                          vErrors = [err631];
                                        } else {
                                          vErrors.push(err631);
                                        }
                                        errors++;
                                      }
                                      if (data217.version === void 0) {
                                        const err632 = { instancePath: instancePath + "/payload/skillSelection", schemaPath: "#/definitions/SkillSelection/required", keyword: "required", params: { missingProperty: "version" }, message: "must have required property 'version'" };
                                        if (vErrors === null) {
                                          vErrors = [err632];
                                        } else {
                                          vErrors.push(err632);
                                        }
                                        errors++;
                                      }
                                      for (const key63 in data217) {
                                        if (!(key63 === "id" || key63 === "version")) {
                                          const err633 = { instancePath: instancePath + "/payload/skillSelection", schemaPath: "#/definitions/SkillSelection/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key63 }, message: "must NOT have additional properties" };
                                          if (vErrors === null) {
                                            vErrors = [err633];
                                          } else {
                                            vErrors.push(err633);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data217.id !== void 0) {
                                        let data218 = data217.id;
                                        if (typeof data218 === "string") {
                                          if (!pattern0.test(data218)) {
                                            const err634 = { instancePath: instancePath + "/payload/skillSelection/id", schemaPath: "#/definitions/SkillSelection/properties/id/pattern", keyword: "pattern", params: { pattern: "^(?:global|project):(?=[a-z0-9-]{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$" }, message: 'must match pattern "^(?:global|project):(?=[a-z0-9-]{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$"' };
                                            if (vErrors === null) {
                                              vErrors = [err634];
                                            } else {
                                              vErrors.push(err634);
                                            }
                                            errors++;
                                          }
                                        } else {
                                          const err635 = { instancePath: instancePath + "/payload/skillSelection/id", schemaPath: "#/definitions/SkillSelection/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err635];
                                          } else {
                                            vErrors.push(err635);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data217.version !== void 0) {
                                        let data219 = data217.version;
                                        if (typeof data219 === "string") {
                                          if (!pattern1.test(data219)) {
                                            const err636 = { instancePath: instancePath + "/payload/skillSelection/version", schemaPath: "#/definitions/SkillSelection/properties/version/pattern", keyword: "pattern", params: { pattern: "^[a-f0-9]{64}$" }, message: 'must match pattern "^[a-f0-9]{64}$"' };
                                            if (vErrors === null) {
                                              vErrors = [err636];
                                            } else {
                                              vErrors.push(err636);
                                            }
                                            errors++;
                                          }
                                        } else {
                                          const err637 = { instancePath: instancePath + "/payload/skillSelection/version", schemaPath: "#/definitions/SkillSelection/properties/version/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err637];
                                          } else {
                                            vErrors.push(err637);
                                          }
                                          errors++;
                                        }
                                      }
                                    } else {
                                      const err638 = { instancePath: instancePath + "/payload/skillSelection", schemaPath: "#/definitions/SkillSelection/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                      if (vErrors === null) {
                                        vErrors = [err638];
                                      } else {
                                        vErrors.push(err638);
                                      }
                                      errors++;
                                    }
                                    var _valid15 = _errs627 === errors;
                                    valid105 = valid105 || _valid15;
                                    if (!valid105) {
                                      const _errs635 = errors;
                                      if (data217 !== null) {
                                        const err639 = { instancePath: instancePath + "/payload/skillSelection", schemaPath: "#/anyOf/11/properties/payload/properties/skillSelection/anyOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
                                        if (vErrors === null) {
                                          vErrors = [err639];
                                        } else {
                                          vErrors.push(err639);
                                        }
                                        errors++;
                                      }
                                      var _valid15 = _errs635 === errors;
                                      valid105 = valid105 || _valid15;
                                    }
                                    if (!valid105) {
                                      const err640 = { instancePath: instancePath + "/payload/skillSelection", schemaPath: "#/anyOf/11/properties/payload/properties/skillSelection/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                                      if (vErrors === null) {
                                        vErrors = [err640];
                                      } else {
                                        vErrors.push(err640);
                                      }
                                      errors++;
                                    } else {
                                      errors = _errs626;
                                      if (vErrors !== null) {
                                        if (_errs626) {
                                          vErrors.length = _errs626;
                                        } else {
                                          vErrors = null;
                                        }
                                      }
                                    }
                                  }
                                  if (data212.runId !== void 0) {
                                    if (typeof data212.runId !== "string") {
                                      const err641 = { instancePath: instancePath + "/payload/runId", schemaPath: "#/anyOf/11/properties/payload/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err641];
                                      } else {
                                        vErrors.push(err641);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data212.content !== void 0) {
                                    if (typeof data212.content !== "string") {
                                      const err642 = { instancePath: instancePath + "/payload/content", schemaPath: "#/anyOf/11/properties/payload/properties/content/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err642];
                                      } else {
                                        vErrors.push(err642);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data212.reasoningEffort !== void 0) {
                                    let data222 = data212.reasoningEffort;
                                    if (typeof data222 !== "string") {
                                      const err643 = { instancePath: instancePath + "/payload/reasoningEffort", schemaPath: "#/anyOf/11/properties/payload/properties/reasoningEffort/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err643];
                                      } else {
                                        vErrors.push(err643);
                                      }
                                      errors++;
                                    }
                                    if (!(data222 === "none" || data222 === "low" || data222 === "medium" || data222 === "high" || data222 === "xhigh" || data222 === "max")) {
                                      const err644 = { instancePath: instancePath + "/payload/reasoningEffort", schemaPath: "#/anyOf/11/properties/payload/properties/reasoningEffort/enum", keyword: "enum", params: { allowedValues: schema12.anyOf[11].properties.payload.properties.reasoningEffort.enum }, message: "must be equal to one of the allowed values" };
                                      if (vErrors === null) {
                                        vErrors = [err644];
                                      } else {
                                        vErrors.push(err644);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data212.purpose !== void 0) {
                                    let data223 = data212.purpose;
                                    if (typeof data223 !== "string") {
                                      const err645 = { instancePath: instancePath + "/payload/purpose", schemaPath: "#/anyOf/11/properties/payload/properties/purpose/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err645];
                                      } else {
                                        vErrors.push(err645);
                                      }
                                      errors++;
                                    }
                                    if (!(data223 === "spec" || data223 === "architecture-proposal")) {
                                      const err646 = { instancePath: instancePath + "/payload/purpose", schemaPath: "#/anyOf/11/properties/payload/properties/purpose/enum", keyword: "enum", params: { allowedValues: schema12.anyOf[11].properties.payload.properties.purpose.enum }, message: "must be equal to one of the allowed values" };
                                      if (vErrors === null) {
                                        vErrors = [err646];
                                      } else {
                                        vErrors.push(err646);
                                      }
                                      errors++;
                                    }
                                  }
                                } else {
                                  const err647 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/11/properties/payload/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                  if (vErrors === null) {
                                    vErrors = [err647];
                                  } else {
                                    vErrors.push(err647);
                                  }
                                  errors++;
                                }
                              }
                              if (data.sentAt !== void 0) {
                                if (typeof data.sentAt !== "string") {
                                  const err648 = { instancePath: instancePath + "/sentAt", schemaPath: "#/anyOf/11/properties/sentAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err648];
                                  } else {
                                    vErrors.push(err648);
                                  }
                                  errors++;
                                }
                              }
                              if (data.goalId !== void 0) {
                                if (typeof data.goalId !== "string") {
                                  const err649 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/11/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err649];
                                  } else {
                                    vErrors.push(err649);
                                  }
                                  errors++;
                                }
                              }
                              if (data.replyTo !== void 0) {
                                if (typeof data.replyTo !== "string") {
                                  const err650 = { instancePath: instancePath + "/replyTo", schemaPath: "#/anyOf/11/properties/replyTo/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err650];
                                  } else {
                                    vErrors.push(err650);
                                  }
                                  errors++;
                                }
                              }
                            } else {
                              const err651 = { instancePath, schemaPath: "#/anyOf/11/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                              if (vErrors === null) {
                                vErrors = [err651];
                              } else {
                                vErrors.push(err651);
                              }
                              errors++;
                            }
                            var _valid0 = _errs579 === errors;
                            valid0 = valid0 || _valid0;
                            if (!valid0) {
                              const _errs651 = errors;
                              if (data && typeof data == "object" && !Array.isArray(data)) {
                                if (data.id === void 0) {
                                  const err652 = { instancePath, schemaPath: "#/anyOf/12/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                                  if (vErrors === null) {
                                    vErrors = [err652];
                                  } else {
                                    vErrors.push(err652);
                                  }
                                  errors++;
                                }
                                if (data.name === void 0) {
                                  const err653 = { instancePath, schemaPath: "#/anyOf/12/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                                  if (vErrors === null) {
                                    vErrors = [err653];
                                  } else {
                                    vErrors.push(err653);
                                  }
                                  errors++;
                                }
                                if (data.type === void 0) {
                                  const err654 = { instancePath, schemaPath: "#/anyOf/12/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                                  if (vErrors === null) {
                                    vErrors = [err654];
                                  } else {
                                    vErrors.push(err654);
                                  }
                                  errors++;
                                }
                                if (data.source === void 0) {
                                  const err655 = { instancePath, schemaPath: "#/anyOf/12/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
                                  if (vErrors === null) {
                                    vErrors = [err655];
                                  } else {
                                    vErrors.push(err655);
                                  }
                                  errors++;
                                }
                                if (data.target === void 0) {
                                  const err656 = { instancePath, schemaPath: "#/anyOf/12/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
                                  if (vErrors === null) {
                                    vErrors = [err656];
                                  } else {
                                    vErrors.push(err656);
                                  }
                                  errors++;
                                }
                                if (data.payload === void 0) {
                                  const err657 = { instancePath, schemaPath: "#/anyOf/12/required", keyword: "required", params: { missingProperty: "payload" }, message: "must have required property 'payload'" };
                                  if (vErrors === null) {
                                    vErrors = [err657];
                                  } else {
                                    vErrors.push(err657);
                                  }
                                  errors++;
                                }
                                if (data.sentAt === void 0) {
                                  const err658 = { instancePath, schemaPath: "#/anyOf/12/required", keyword: "required", params: { missingProperty: "sentAt" }, message: "must have required property 'sentAt'" };
                                  if (vErrors === null) {
                                    vErrors = [err658];
                                  } else {
                                    vErrors.push(err658);
                                  }
                                  errors++;
                                }
                                for (const key64 in data) {
                                  if (!(key64 === "id" || key64 === "name" || key64 === "type" || key64 === "source" || key64 === "target" || key64 === "payload" || key64 === "sentAt")) {
                                    const err659 = { instancePath, schemaPath: "#/anyOf/12/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key64 }, message: "must NOT have additional properties" };
                                    if (vErrors === null) {
                                      vErrors = [err659];
                                    } else {
                                      vErrors.push(err659);
                                    }
                                    errors++;
                                  }
                                }
                                if (data.id !== void 0) {
                                  if (typeof data.id !== "string") {
                                    const err660 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/12/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err660];
                                    } else {
                                      vErrors.push(err660);
                                    }
                                    errors++;
                                  }
                                }
                                if (data.name !== void 0) {
                                  if (typeof data.name !== "string") {
                                    const err661 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/12/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err661];
                                    } else {
                                      vErrors.push(err661);
                                    }
                                    errors++;
                                  }
                                }
                                if (data.type !== void 0) {
                                  let data229 = data.type;
                                  if (typeof data229 !== "string") {
                                    const err662 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/12/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err662];
                                    } else {
                                      vErrors.push(err662);
                                    }
                                    errors++;
                                  }
                                  if ("lifecycle" !== data229) {
                                    const err663 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/12/properties/type/const", keyword: "const", params: { allowedValue: "lifecycle" }, message: "must be equal to constant" };
                                    if (vErrors === null) {
                                      vErrors = [err663];
                                    } else {
                                      vErrors.push(err663);
                                    }
                                    errors++;
                                  }
                                }
                                if (data.source !== void 0) {
                                  let data230 = data.source;
                                  const _errs662 = errors;
                                  let valid110 = false;
                                  const _errs663 = errors;
                                  if (data230 && typeof data230 == "object" && !Array.isArray(data230)) {
                                    if (data230.role === void 0) {
                                      const err664 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                      if (vErrors === null) {
                                        vErrors = [err664];
                                      } else {
                                        vErrors.push(err664);
                                      }
                                      errors++;
                                    }
                                    if (data230.workerId === void 0) {
                                      const err665 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
                                      if (vErrors === null) {
                                        vErrors = [err665];
                                      } else {
                                        vErrors.push(err665);
                                      }
                                      errors++;
                                    }
                                    if (data230.generation === void 0) {
                                      const err666 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                                      if (vErrors === null) {
                                        vErrors = [err666];
                                      } else {
                                        vErrors.push(err666);
                                      }
                                      errors++;
                                    }
                                    for (const key65 in data230) {
                                      if (!(key65 === "role" || key65 === "workerId" || key65 === "generation")) {
                                        const err667 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key65 }, message: "must NOT have additional properties" };
                                        if (vErrors === null) {
                                          vErrors = [err667];
                                        } else {
                                          vErrors.push(err667);
                                        }
                                        errors++;
                                      }
                                    }
                                    if (data230.role !== void 0) {
                                      let data231 = data230.role;
                                      if (typeof data231 !== "string") {
                                        const err668 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                        if (vErrors === null) {
                                          vErrors = [err668];
                                        } else {
                                          vErrors.push(err668);
                                        }
                                        errors++;
                                      }
                                      if ("worker" !== data231) {
                                        const err669 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/const", keyword: "const", params: { allowedValue: "worker" }, message: "must be equal to constant" };
                                        if (vErrors === null) {
                                          vErrors = [err669];
                                        } else {
                                          vErrors.push(err669);
                                        }
                                        errors++;
                                      }
                                    }
                                    if (data230.workerId !== void 0) {
                                      if (typeof data230.workerId !== "string") {
                                        const err670 = { instancePath: instancePath + "/source/workerId", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                        if (vErrors === null) {
                                          vErrors = [err670];
                                        } else {
                                          vErrors.push(err670);
                                        }
                                        errors++;
                                      }
                                    }
                                    if (data230.generation !== void 0) {
                                      if (typeof data230.generation !== "string") {
                                        const err671 = { instancePath: instancePath + "/source/generation", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                        if (vErrors === null) {
                                          vErrors = [err671];
                                        } else {
                                          vErrors.push(err671);
                                        }
                                        errors++;
                                      }
                                    }
                                  } else {
                                    const err672 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                    if (vErrors === null) {
                                      vErrors = [err672];
                                    } else {
                                      vErrors.push(err672);
                                    }
                                    errors++;
                                  }
                                  var _valid16 = _errs663 === errors;
                                  valid110 = valid110 || _valid16;
                                  if (!valid110) {
                                    const _errs672 = errors;
                                    if (data230 && typeof data230 == "object" && !Array.isArray(data230)) {
                                      if (data230.role === void 0) {
                                        const err673 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                        if (vErrors === null) {
                                          vErrors = [err673];
                                        } else {
                                          vErrors.push(err673);
                                        }
                                        errors++;
                                      }
                                      if (data230.externalId === void 0) {
                                        const err674 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "externalId" }, message: "must have required property 'externalId'" };
                                        if (vErrors === null) {
                                          vErrors = [err674];
                                        } else {
                                          vErrors.push(err674);
                                        }
                                        errors++;
                                      }
                                      for (const key66 in data230) {
                                        if (!(key66 === "role" || key66 === "externalId")) {
                                          const err675 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key66 }, message: "must NOT have additional properties" };
                                          if (vErrors === null) {
                                            vErrors = [err675];
                                          } else {
                                            vErrors.push(err675);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data230.role !== void 0) {
                                        let data234 = data230.role;
                                        if (typeof data234 !== "string") {
                                          const err676 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err676];
                                          } else {
                                            vErrors.push(err676);
                                          }
                                          errors++;
                                        }
                                        if ("external" !== data234) {
                                          const err677 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/const", keyword: "const", params: { allowedValue: "external" }, message: "must be equal to constant" };
                                          if (vErrors === null) {
                                            vErrors = [err677];
                                          } else {
                                            vErrors.push(err677);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data230.externalId !== void 0) {
                                        if (typeof data230.externalId !== "string") {
                                          const err678 = { instancePath: instancePath + "/source/externalId", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/externalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err678];
                                          } else {
                                            vErrors.push(err678);
                                          }
                                          errors++;
                                        }
                                      }
                                    } else {
                                      const err679 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                      if (vErrors === null) {
                                        vErrors = [err679];
                                      } else {
                                        vErrors.push(err679);
                                      }
                                      errors++;
                                    }
                                    var _valid16 = _errs672 === errors;
                                    valid110 = valid110 || _valid16;
                                    if (!valid110) {
                                      const _errs679 = errors;
                                      if (data230 && typeof data230 == "object" && !Array.isArray(data230)) {
                                        if (data230.role === void 0) {
                                          const err680 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                          if (vErrors === null) {
                                            vErrors = [err680];
                                          } else {
                                            vErrors.push(err680);
                                          }
                                          errors++;
                                        }
                                        for (const key67 in data230) {
                                          if (!(key67 === "role")) {
                                            const err681 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key67 }, message: "must NOT have additional properties" };
                                            if (vErrors === null) {
                                              vErrors = [err681];
                                            } else {
                                              vErrors.push(err681);
                                            }
                                            errors++;
                                          }
                                        }
                                        if (data230.role !== void 0) {
                                          let data236 = data230.role;
                                          if (typeof data236 !== "string") {
                                            const err682 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                            if (vErrors === null) {
                                              vErrors = [err682];
                                            } else {
                                              vErrors.push(err682);
                                            }
                                            errors++;
                                          }
                                          if ("supervisor" !== data236) {
                                            const err683 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/const", keyword: "const", params: { allowedValue: "supervisor" }, message: "must be equal to constant" };
                                            if (vErrors === null) {
                                              vErrors = [err683];
                                            } else {
                                              vErrors.push(err683);
                                            }
                                            errors++;
                                          }
                                        }
                                      } else {
                                        const err684 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                        if (vErrors === null) {
                                          vErrors = [err684];
                                        } else {
                                          vErrors.push(err684);
                                        }
                                        errors++;
                                      }
                                      var _valid16 = _errs679 === errors;
                                      valid110 = valid110 || _valid16;
                                    }
                                  }
                                  if (!valid110) {
                                    const err685 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                                    if (vErrors === null) {
                                      vErrors = [err685];
                                    } else {
                                      vErrors.push(err685);
                                    }
                                    errors++;
                                  } else {
                                    errors = _errs662;
                                    if (vErrors !== null) {
                                      if (_errs662) {
                                        vErrors.length = _errs662;
                                      } else {
                                        vErrors = null;
                                      }
                                    }
                                  }
                                }
                                if (data.target !== void 0) {
                                  let data237 = data.target;
                                  if (typeof data237 !== "string") {
                                    const err686 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err686];
                                    } else {
                                      vErrors.push(err686);
                                    }
                                    errors++;
                                  }
                                  if (!(data237 === "supervisor" || data237 === "worker")) {
                                    const err687 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
                                    if (vErrors === null) {
                                      vErrors = [err687];
                                    } else {
                                      vErrors.push(err687);
                                    }
                                    errors++;
                                  }
                                }
                                if (data.payload !== void 0) {
                                  let data238 = data.payload;
                                  if (data238 && typeof data238 == "object" && !Array.isArray(data238)) {
                                    if (data238.action === void 0) {
                                      const err688 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/12/properties/payload/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                                      if (vErrors === null) {
                                        vErrors = [err688];
                                      } else {
                                        vErrors.push(err688);
                                      }
                                      errors++;
                                    }
                                    for (const key68 in data238) {
                                      if (!(key68 === "action")) {
                                        const err689 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/12/properties/payload/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key68 }, message: "must NOT have additional properties" };
                                        if (vErrors === null) {
                                          vErrors = [err689];
                                        } else {
                                          vErrors.push(err689);
                                        }
                                        errors++;
                                      }
                                    }
                                    if (data238.action !== void 0) {
                                      let data239 = data238.action;
                                      if (typeof data239 !== "string") {
                                        const err690 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/12/properties/payload/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                        if (vErrors === null) {
                                          vErrors = [err690];
                                        } else {
                                          vErrors.push(err690);
                                        }
                                        errors++;
                                      }
                                      if ("started" !== data239) {
                                        const err691 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/12/properties/payload/properties/action/const", keyword: "const", params: { allowedValue: "started" }, message: "must be equal to constant" };
                                        if (vErrors === null) {
                                          vErrors = [err691];
                                        } else {
                                          vErrors.push(err691);
                                        }
                                        errors++;
                                      }
                                    }
                                  } else {
                                    const err692 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/12/properties/payload/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                    if (vErrors === null) {
                                      vErrors = [err692];
                                    } else {
                                      vErrors.push(err692);
                                    }
                                    errors++;
                                  }
                                }
                                if (data.sentAt !== void 0) {
                                  if (typeof data.sentAt !== "string") {
                                    const err693 = { instancePath: instancePath + "/sentAt", schemaPath: "#/anyOf/12/properties/sentAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err693];
                                    } else {
                                      vErrors.push(err693);
                                    }
                                    errors++;
                                  }
                                }
                              } else {
                                const err694 = { instancePath, schemaPath: "#/anyOf/12/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                if (vErrors === null) {
                                  vErrors = [err694];
                                } else {
                                  vErrors.push(err694);
                                }
                                errors++;
                              }
                              var _valid0 = _errs651 === errors;
                              valid0 = valid0 || _valid0;
                              if (!valid0) {
                                const _errs694 = errors;
                                if (data && typeof data == "object" && !Array.isArray(data)) {
                                  if (data.id === void 0) {
                                    const err695 = { instancePath, schemaPath: "#/anyOf/13/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                                    if (vErrors === null) {
                                      vErrors = [err695];
                                    } else {
                                      vErrors.push(err695);
                                    }
                                    errors++;
                                  }
                                  if (data.name === void 0) {
                                    const err696 = { instancePath, schemaPath: "#/anyOf/13/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                                    if (vErrors === null) {
                                      vErrors = [err696];
                                    } else {
                                      vErrors.push(err696);
                                    }
                                    errors++;
                                  }
                                  if (data.type === void 0) {
                                    const err697 = { instancePath, schemaPath: "#/anyOf/13/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                                    if (vErrors === null) {
                                      vErrors = [err697];
                                    } else {
                                      vErrors.push(err697);
                                    }
                                    errors++;
                                  }
                                  if (data.source === void 0) {
                                    const err698 = { instancePath, schemaPath: "#/anyOf/13/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
                                    if (vErrors === null) {
                                      vErrors = [err698];
                                    } else {
                                      vErrors.push(err698);
                                    }
                                    errors++;
                                  }
                                  if (data.target === void 0) {
                                    const err699 = { instancePath, schemaPath: "#/anyOf/13/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
                                    if (vErrors === null) {
                                      vErrors = [err699];
                                    } else {
                                      vErrors.push(err699);
                                    }
                                    errors++;
                                  }
                                  if (data.payload === void 0) {
                                    const err700 = { instancePath, schemaPath: "#/anyOf/13/required", keyword: "required", params: { missingProperty: "payload" }, message: "must have required property 'payload'" };
                                    if (vErrors === null) {
                                      vErrors = [err700];
                                    } else {
                                      vErrors.push(err700);
                                    }
                                    errors++;
                                  }
                                  if (data.sentAt === void 0) {
                                    const err701 = { instancePath, schemaPath: "#/anyOf/13/required", keyword: "required", params: { missingProperty: "sentAt" }, message: "must have required property 'sentAt'" };
                                    if (vErrors === null) {
                                      vErrors = [err701];
                                    } else {
                                      vErrors.push(err701);
                                    }
                                    errors++;
                                  }
                                  for (const key69 in data) {
                                    if (!(key69 === "id" || key69 === "name" || key69 === "type" || key69 === "source" || key69 === "target" || key69 === "payload" || key69 === "sentAt")) {
                                      const err702 = { instancePath, schemaPath: "#/anyOf/13/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key69 }, message: "must NOT have additional properties" };
                                      if (vErrors === null) {
                                        vErrors = [err702];
                                      } else {
                                        vErrors.push(err702);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data.id !== void 0) {
                                    if (typeof data.id !== "string") {
                                      const err703 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/13/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err703];
                                      } else {
                                        vErrors.push(err703);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data.name !== void 0) {
                                    if (typeof data.name !== "string") {
                                      const err704 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/13/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err704];
                                      } else {
                                        vErrors.push(err704);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data.type !== void 0) {
                                    let data243 = data.type;
                                    if (typeof data243 !== "string") {
                                      const err705 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/13/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err705];
                                      } else {
                                        vErrors.push(err705);
                                      }
                                      errors++;
                                    }
                                    if ("lifecycle" !== data243) {
                                      const err706 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/13/properties/type/const", keyword: "const", params: { allowedValue: "lifecycle" }, message: "must be equal to constant" };
                                      if (vErrors === null) {
                                        vErrors = [err706];
                                      } else {
                                        vErrors.push(err706);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data.source !== void 0) {
                                    let data244 = data.source;
                                    const _errs705 = errors;
                                    let valid118 = false;
                                    const _errs706 = errors;
                                    if (data244 && typeof data244 == "object" && !Array.isArray(data244)) {
                                      if (data244.role === void 0) {
                                        const err707 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                        if (vErrors === null) {
                                          vErrors = [err707];
                                        } else {
                                          vErrors.push(err707);
                                        }
                                        errors++;
                                      }
                                      if (data244.workerId === void 0) {
                                        const err708 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
                                        if (vErrors === null) {
                                          vErrors = [err708];
                                        } else {
                                          vErrors.push(err708);
                                        }
                                        errors++;
                                      }
                                      if (data244.generation === void 0) {
                                        const err709 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                                        if (vErrors === null) {
                                          vErrors = [err709];
                                        } else {
                                          vErrors.push(err709);
                                        }
                                        errors++;
                                      }
                                      for (const key70 in data244) {
                                        if (!(key70 === "role" || key70 === "workerId" || key70 === "generation")) {
                                          const err710 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key70 }, message: "must NOT have additional properties" };
                                          if (vErrors === null) {
                                            vErrors = [err710];
                                          } else {
                                            vErrors.push(err710);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data244.role !== void 0) {
                                        let data245 = data244.role;
                                        if (typeof data245 !== "string") {
                                          const err711 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err711];
                                          } else {
                                            vErrors.push(err711);
                                          }
                                          errors++;
                                        }
                                        if ("worker" !== data245) {
                                          const err712 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/const", keyword: "const", params: { allowedValue: "worker" }, message: "must be equal to constant" };
                                          if (vErrors === null) {
                                            vErrors = [err712];
                                          } else {
                                            vErrors.push(err712);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data244.workerId !== void 0) {
                                        if (typeof data244.workerId !== "string") {
                                          const err713 = { instancePath: instancePath + "/source/workerId", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err713];
                                          } else {
                                            vErrors.push(err713);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data244.generation !== void 0) {
                                        if (typeof data244.generation !== "string") {
                                          const err714 = { instancePath: instancePath + "/source/generation", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err714];
                                          } else {
                                            vErrors.push(err714);
                                          }
                                          errors++;
                                        }
                                      }
                                    } else {
                                      const err715 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                      if (vErrors === null) {
                                        vErrors = [err715];
                                      } else {
                                        vErrors.push(err715);
                                      }
                                      errors++;
                                    }
                                    var _valid17 = _errs706 === errors;
                                    valid118 = valid118 || _valid17;
                                    if (!valid118) {
                                      const _errs715 = errors;
                                      if (data244 && typeof data244 == "object" && !Array.isArray(data244)) {
                                        if (data244.role === void 0) {
                                          const err716 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                          if (vErrors === null) {
                                            vErrors = [err716];
                                          } else {
                                            vErrors.push(err716);
                                          }
                                          errors++;
                                        }
                                        if (data244.externalId === void 0) {
                                          const err717 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "externalId" }, message: "must have required property 'externalId'" };
                                          if (vErrors === null) {
                                            vErrors = [err717];
                                          } else {
                                            vErrors.push(err717);
                                          }
                                          errors++;
                                        }
                                        for (const key71 in data244) {
                                          if (!(key71 === "role" || key71 === "externalId")) {
                                            const err718 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key71 }, message: "must NOT have additional properties" };
                                            if (vErrors === null) {
                                              vErrors = [err718];
                                            } else {
                                              vErrors.push(err718);
                                            }
                                            errors++;
                                          }
                                        }
                                        if (data244.role !== void 0) {
                                          let data248 = data244.role;
                                          if (typeof data248 !== "string") {
                                            const err719 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                            if (vErrors === null) {
                                              vErrors = [err719];
                                            } else {
                                              vErrors.push(err719);
                                            }
                                            errors++;
                                          }
                                          if ("external" !== data248) {
                                            const err720 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/const", keyword: "const", params: { allowedValue: "external" }, message: "must be equal to constant" };
                                            if (vErrors === null) {
                                              vErrors = [err720];
                                            } else {
                                              vErrors.push(err720);
                                            }
                                            errors++;
                                          }
                                        }
                                        if (data244.externalId !== void 0) {
                                          if (typeof data244.externalId !== "string") {
                                            const err721 = { instancePath: instancePath + "/source/externalId", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/externalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                            if (vErrors === null) {
                                              vErrors = [err721];
                                            } else {
                                              vErrors.push(err721);
                                            }
                                            errors++;
                                          }
                                        }
                                      } else {
                                        const err722 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                        if (vErrors === null) {
                                          vErrors = [err722];
                                        } else {
                                          vErrors.push(err722);
                                        }
                                        errors++;
                                      }
                                      var _valid17 = _errs715 === errors;
                                      valid118 = valid118 || _valid17;
                                      if (!valid118) {
                                        const _errs722 = errors;
                                        if (data244 && typeof data244 == "object" && !Array.isArray(data244)) {
                                          if (data244.role === void 0) {
                                            const err723 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                            if (vErrors === null) {
                                              vErrors = [err723];
                                            } else {
                                              vErrors.push(err723);
                                            }
                                            errors++;
                                          }
                                          for (const key72 in data244) {
                                            if (!(key72 === "role")) {
                                              const err724 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key72 }, message: "must NOT have additional properties" };
                                              if (vErrors === null) {
                                                vErrors = [err724];
                                              } else {
                                                vErrors.push(err724);
                                              }
                                              errors++;
                                            }
                                          }
                                          if (data244.role !== void 0) {
                                            let data250 = data244.role;
                                            if (typeof data250 !== "string") {
                                              const err725 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                              if (vErrors === null) {
                                                vErrors = [err725];
                                              } else {
                                                vErrors.push(err725);
                                              }
                                              errors++;
                                            }
                                            if ("supervisor" !== data250) {
                                              const err726 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/const", keyword: "const", params: { allowedValue: "supervisor" }, message: "must be equal to constant" };
                                              if (vErrors === null) {
                                                vErrors = [err726];
                                              } else {
                                                vErrors.push(err726);
                                              }
                                              errors++;
                                            }
                                          }
                                        } else {
                                          const err727 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                          if (vErrors === null) {
                                            vErrors = [err727];
                                          } else {
                                            vErrors.push(err727);
                                          }
                                          errors++;
                                        }
                                        var _valid17 = _errs722 === errors;
                                        valid118 = valid118 || _valid17;
                                      }
                                    }
                                    if (!valid118) {
                                      const err728 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                                      if (vErrors === null) {
                                        vErrors = [err728];
                                      } else {
                                        vErrors.push(err728);
                                      }
                                      errors++;
                                    } else {
                                      errors = _errs705;
                                      if (vErrors !== null) {
                                        if (_errs705) {
                                          vErrors.length = _errs705;
                                        } else {
                                          vErrors = null;
                                        }
                                      }
                                    }
                                  }
                                  if (data.target !== void 0) {
                                    let data251 = data.target;
                                    if (typeof data251 !== "string") {
                                      const err729 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err729];
                                      } else {
                                        vErrors.push(err729);
                                      }
                                      errors++;
                                    }
                                    if (!(data251 === "supervisor" || data251 === "worker")) {
                                      const err730 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
                                      if (vErrors === null) {
                                        vErrors = [err730];
                                      } else {
                                        vErrors.push(err730);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data.payload !== void 0) {
                                    let data252 = data.payload;
                                    if (data252 && typeof data252 == "object" && !Array.isArray(data252)) {
                                      if (data252.action === void 0) {
                                        const err731 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/13/properties/payload/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                                        if (vErrors === null) {
                                          vErrors = [err731];
                                        } else {
                                          vErrors.push(err731);
                                        }
                                        errors++;
                                      }
                                      if (data252.outcome === void 0) {
                                        const err732 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/13/properties/payload/required", keyword: "required", params: { missingProperty: "outcome" }, message: "must have required property 'outcome'" };
                                        if (vErrors === null) {
                                          vErrors = [err732];
                                        } else {
                                          vErrors.push(err732);
                                        }
                                        errors++;
                                      }
                                      for (const key73 in data252) {
                                        if (!(key73 === "action" || key73 === "outcome" || key73 === "processExit")) {
                                          const err733 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/13/properties/payload/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key73 }, message: "must NOT have additional properties" };
                                          if (vErrors === null) {
                                            vErrors = [err733];
                                          } else {
                                            vErrors.push(err733);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data252.action !== void 0) {
                                        let data253 = data252.action;
                                        if (typeof data253 !== "string") {
                                          const err734 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/13/properties/payload/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err734];
                                          } else {
                                            vErrors.push(err734);
                                          }
                                          errors++;
                                        }
                                        if ("exited" !== data253) {
                                          const err735 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/13/properties/payload/properties/action/const", keyword: "const", params: { allowedValue: "exited" }, message: "must be equal to constant" };
                                          if (vErrors === null) {
                                            vErrors = [err735];
                                          } else {
                                            vErrors.push(err735);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data252.outcome !== void 0) {
                                        let data254 = data252.outcome;
                                        if (typeof data254 !== "string") {
                                          const err736 = { instancePath: instancePath + "/payload/outcome", schemaPath: "#/anyOf/13/properties/payload/properties/outcome/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err736];
                                          } else {
                                            vErrors.push(err736);
                                          }
                                          errors++;
                                        }
                                        if (!(data254 === "normal" || data254 === "unexpected")) {
                                          const err737 = { instancePath: instancePath + "/payload/outcome", schemaPath: "#/anyOf/13/properties/payload/properties/outcome/enum", keyword: "enum", params: { allowedValues: schema12.anyOf[13].properties.payload.properties.outcome.enum }, message: "must be equal to one of the allowed values" };
                                          if (vErrors === null) {
                                            vErrors = [err737];
                                          } else {
                                            vErrors.push(err737);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data252.processExit !== void 0) {
                                        let data255 = data252.processExit;
                                        if (data255 && typeof data255 == "object" && !Array.isArray(data255)) {
                                          if (data255.workerId === void 0) {
                                            const err738 = { instancePath: instancePath + "/payload/processExit", schemaPath: "#/anyOf/13/properties/payload/properties/processExit/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
                                            if (vErrors === null) {
                                              vErrors = [err738];
                                            } else {
                                              vErrors.push(err738);
                                            }
                                            errors++;
                                          }
                                          if (data255.generation === void 0) {
                                            const err739 = { instancePath: instancePath + "/payload/processExit", schemaPath: "#/anyOf/13/properties/payload/properties/processExit/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                                            if (vErrors === null) {
                                              vErrors = [err739];
                                            } else {
                                              vErrors.push(err739);
                                            }
                                            errors++;
                                          }
                                          for (const key74 in data255) {
                                            if (!(key74 === "workerId" || key74 === "generation")) {
                                              const err740 = { instancePath: instancePath + "/payload/processExit", schemaPath: "#/anyOf/13/properties/payload/properties/processExit/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key74 }, message: "must NOT have additional properties" };
                                              if (vErrors === null) {
                                                vErrors = [err740];
                                              } else {
                                                vErrors.push(err740);
                                              }
                                              errors++;
                                            }
                                          }
                                          if (data255.workerId !== void 0) {
                                            if (typeof data255.workerId !== "string") {
                                              const err741 = { instancePath: instancePath + "/payload/processExit/workerId", schemaPath: "#/anyOf/13/properties/payload/properties/processExit/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                              if (vErrors === null) {
                                                vErrors = [err741];
                                              } else {
                                                vErrors.push(err741);
                                              }
                                              errors++;
                                            }
                                          }
                                          if (data255.generation !== void 0) {
                                            if (typeof data255.generation !== "string") {
                                              const err742 = { instancePath: instancePath + "/payload/processExit/generation", schemaPath: "#/anyOf/13/properties/payload/properties/processExit/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                              if (vErrors === null) {
                                                vErrors = [err742];
                                              } else {
                                                vErrors.push(err742);
                                              }
                                              errors++;
                                            }
                                          }
                                        } else {
                                          const err743 = { instancePath: instancePath + "/payload/processExit", schemaPath: "#/anyOf/13/properties/payload/properties/processExit/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                          if (vErrors === null) {
                                            vErrors = [err743];
                                          } else {
                                            vErrors.push(err743);
                                          }
                                          errors++;
                                        }
                                      }
                                    } else {
                                      const err744 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/13/properties/payload/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                      if (vErrors === null) {
                                        vErrors = [err744];
                                      } else {
                                        vErrors.push(err744);
                                      }
                                      errors++;
                                    }
                                  }
                                  if (data.sentAt !== void 0) {
                                    if (typeof data.sentAt !== "string") {
                                      const err745 = { instancePath: instancePath + "/sentAt", schemaPath: "#/anyOf/13/properties/sentAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err745];
                                      } else {
                                        vErrors.push(err745);
                                      }
                                      errors++;
                                    }
                                  }
                                } else {
                                  const err746 = { instancePath, schemaPath: "#/anyOf/13/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                  if (vErrors === null) {
                                    vErrors = [err746];
                                  } else {
                                    vErrors.push(err746);
                                  }
                                  errors++;
                                }
                                var _valid0 = _errs694 === errors;
                                valid0 = valid0 || _valid0;
                                if (!valid0) {
                                  const _errs746 = errors;
                                  if (data && typeof data == "object" && !Array.isArray(data)) {
                                    if (data.id === void 0) {
                                      const err747 = { instancePath, schemaPath: "#/anyOf/14/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                                      if (vErrors === null) {
                                        vErrors = [err747];
                                      } else {
                                        vErrors.push(err747);
                                      }
                                      errors++;
                                    }
                                    if (data.name === void 0) {
                                      const err748 = { instancePath, schemaPath: "#/anyOf/14/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                                      if (vErrors === null) {
                                        vErrors = [err748];
                                      } else {
                                        vErrors.push(err748);
                                      }
                                      errors++;
                                    }
                                    if (data.type === void 0) {
                                      const err749 = { instancePath, schemaPath: "#/anyOf/14/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                                      if (vErrors === null) {
                                        vErrors = [err749];
                                      } else {
                                        vErrors.push(err749);
                                      }
                                      errors++;
                                    }
                                    if (data.source === void 0) {
                                      const err750 = { instancePath, schemaPath: "#/anyOf/14/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
                                      if (vErrors === null) {
                                        vErrors = [err750];
                                      } else {
                                        vErrors.push(err750);
                                      }
                                      errors++;
                                    }
                                    if (data.target === void 0) {
                                      const err751 = { instancePath, schemaPath: "#/anyOf/14/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
                                      if (vErrors === null) {
                                        vErrors = [err751];
                                      } else {
                                        vErrors.push(err751);
                                      }
                                      errors++;
                                    }
                                    if (data.payload === void 0) {
                                      const err752 = { instancePath, schemaPath: "#/anyOf/14/required", keyword: "required", params: { missingProperty: "payload" }, message: "must have required property 'payload'" };
                                      if (vErrors === null) {
                                        vErrors = [err752];
                                      } else {
                                        vErrors.push(err752);
                                      }
                                      errors++;
                                    }
                                    if (data.sentAt === void 0) {
                                      const err753 = { instancePath, schemaPath: "#/anyOf/14/required", keyword: "required", params: { missingProperty: "sentAt" }, message: "must have required property 'sentAt'" };
                                      if (vErrors === null) {
                                        vErrors = [err753];
                                      } else {
                                        vErrors.push(err753);
                                      }
                                      errors++;
                                    }
                                    for (const key75 in data) {
                                      if (!(key75 === "id" || key75 === "name" || key75 === "type" || key75 === "source" || key75 === "target" || key75 === "payload" || key75 === "sentAt" || key75 === "goalId")) {
                                        const err754 = { instancePath, schemaPath: "#/anyOf/14/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key75 }, message: "must NOT have additional properties" };
                                        if (vErrors === null) {
                                          vErrors = [err754];
                                        } else {
                                          vErrors.push(err754);
                                        }
                                        errors++;
                                      }
                                    }
                                    if (data.id !== void 0) {
                                      if (typeof data.id !== "string") {
                                        const err755 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/14/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                        if (vErrors === null) {
                                          vErrors = [err755];
                                        } else {
                                          vErrors.push(err755);
                                        }
                                        errors++;
                                      }
                                    }
                                    if (data.name !== void 0) {
                                      if (typeof data.name !== "string") {
                                        const err756 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/14/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                        if (vErrors === null) {
                                          vErrors = [err756];
                                        } else {
                                          vErrors.push(err756);
                                        }
                                        errors++;
                                      }
                                    }
                                    if (data.type !== void 0) {
                                      let data261 = data.type;
                                      if (typeof data261 !== "string") {
                                        const err757 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/14/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                        if (vErrors === null) {
                                          vErrors = [err757];
                                        } else {
                                          vErrors.push(err757);
                                        }
                                        errors++;
                                      }
                                      if ("collaboration" !== data261) {
                                        const err758 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/14/properties/type/const", keyword: "const", params: { allowedValue: "collaboration" }, message: "must be equal to constant" };
                                        if (vErrors === null) {
                                          vErrors = [err758];
                                        } else {
                                          vErrors.push(err758);
                                        }
                                        errors++;
                                      }
                                    }
                                    if (data.source !== void 0) {
                                      let data262 = data.source;
                                      const _errs757 = errors;
                                      let valid127 = false;
                                      const _errs758 = errors;
                                      if (data262 && typeof data262 == "object" && !Array.isArray(data262)) {
                                        if (data262.role === void 0) {
                                          const err759 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                          if (vErrors === null) {
                                            vErrors = [err759];
                                          } else {
                                            vErrors.push(err759);
                                          }
                                          errors++;
                                        }
                                        if (data262.workerId === void 0) {
                                          const err760 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
                                          if (vErrors === null) {
                                            vErrors = [err760];
                                          } else {
                                            vErrors.push(err760);
                                          }
                                          errors++;
                                        }
                                        if (data262.generation === void 0) {
                                          const err761 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                                          if (vErrors === null) {
                                            vErrors = [err761];
                                          } else {
                                            vErrors.push(err761);
                                          }
                                          errors++;
                                        }
                                        for (const key76 in data262) {
                                          if (!(key76 === "role" || key76 === "workerId" || key76 === "generation")) {
                                            const err762 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key76 }, message: "must NOT have additional properties" };
                                            if (vErrors === null) {
                                              vErrors = [err762];
                                            } else {
                                              vErrors.push(err762);
                                            }
                                            errors++;
                                          }
                                        }
                                        if (data262.role !== void 0) {
                                          let data263 = data262.role;
                                          if (typeof data263 !== "string") {
                                            const err763 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                            if (vErrors === null) {
                                              vErrors = [err763];
                                            } else {
                                              vErrors.push(err763);
                                            }
                                            errors++;
                                          }
                                          if ("worker" !== data263) {
                                            const err764 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/const", keyword: "const", params: { allowedValue: "worker" }, message: "must be equal to constant" };
                                            if (vErrors === null) {
                                              vErrors = [err764];
                                            } else {
                                              vErrors.push(err764);
                                            }
                                            errors++;
                                          }
                                        }
                                        if (data262.workerId !== void 0) {
                                          if (typeof data262.workerId !== "string") {
                                            const err765 = { instancePath: instancePath + "/source/workerId", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                            if (vErrors === null) {
                                              vErrors = [err765];
                                            } else {
                                              vErrors.push(err765);
                                            }
                                            errors++;
                                          }
                                        }
                                        if (data262.generation !== void 0) {
                                          if (typeof data262.generation !== "string") {
                                            const err766 = { instancePath: instancePath + "/source/generation", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                            if (vErrors === null) {
                                              vErrors = [err766];
                                            } else {
                                              vErrors.push(err766);
                                            }
                                            errors++;
                                          }
                                        }
                                      } else {
                                        const err767 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                        if (vErrors === null) {
                                          vErrors = [err767];
                                        } else {
                                          vErrors.push(err767);
                                        }
                                        errors++;
                                      }
                                      var _valid18 = _errs758 === errors;
                                      valid127 = valid127 || _valid18;
                                      if (!valid127) {
                                        const _errs767 = errors;
                                        if (data262 && typeof data262 == "object" && !Array.isArray(data262)) {
                                          if (data262.role === void 0) {
                                            const err768 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                            if (vErrors === null) {
                                              vErrors = [err768];
                                            } else {
                                              vErrors.push(err768);
                                            }
                                            errors++;
                                          }
                                          if (data262.externalId === void 0) {
                                            const err769 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "externalId" }, message: "must have required property 'externalId'" };
                                            if (vErrors === null) {
                                              vErrors = [err769];
                                            } else {
                                              vErrors.push(err769);
                                            }
                                            errors++;
                                          }
                                          for (const key77 in data262) {
                                            if (!(key77 === "role" || key77 === "externalId")) {
                                              const err770 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key77 }, message: "must NOT have additional properties" };
                                              if (vErrors === null) {
                                                vErrors = [err770];
                                              } else {
                                                vErrors.push(err770);
                                              }
                                              errors++;
                                            }
                                          }
                                          if (data262.role !== void 0) {
                                            let data266 = data262.role;
                                            if (typeof data266 !== "string") {
                                              const err771 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                              if (vErrors === null) {
                                                vErrors = [err771];
                                              } else {
                                                vErrors.push(err771);
                                              }
                                              errors++;
                                            }
                                            if ("external" !== data266) {
                                              const err772 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/const", keyword: "const", params: { allowedValue: "external" }, message: "must be equal to constant" };
                                              if (vErrors === null) {
                                                vErrors = [err772];
                                              } else {
                                                vErrors.push(err772);
                                              }
                                              errors++;
                                            }
                                          }
                                          if (data262.externalId !== void 0) {
                                            if (typeof data262.externalId !== "string") {
                                              const err773 = { instancePath: instancePath + "/source/externalId", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/externalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                              if (vErrors === null) {
                                                vErrors = [err773];
                                              } else {
                                                vErrors.push(err773);
                                              }
                                              errors++;
                                            }
                                          }
                                        } else {
                                          const err774 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                          if (vErrors === null) {
                                            vErrors = [err774];
                                          } else {
                                            vErrors.push(err774);
                                          }
                                          errors++;
                                        }
                                        var _valid18 = _errs767 === errors;
                                        valid127 = valid127 || _valid18;
                                        if (!valid127) {
                                          const _errs774 = errors;
                                          if (data262 && typeof data262 == "object" && !Array.isArray(data262)) {
                                            if (data262.role === void 0) {
                                              const err775 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                              if (vErrors === null) {
                                                vErrors = [err775];
                                              } else {
                                                vErrors.push(err775);
                                              }
                                              errors++;
                                            }
                                            for (const key78 in data262) {
                                              if (!(key78 === "role")) {
                                                const err776 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key78 }, message: "must NOT have additional properties" };
                                                if (vErrors === null) {
                                                  vErrors = [err776];
                                                } else {
                                                  vErrors.push(err776);
                                                }
                                                errors++;
                                              }
                                            }
                                            if (data262.role !== void 0) {
                                              let data268 = data262.role;
                                              if (typeof data268 !== "string") {
                                                const err777 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                                if (vErrors === null) {
                                                  vErrors = [err777];
                                                } else {
                                                  vErrors.push(err777);
                                                }
                                                errors++;
                                              }
                                              if ("supervisor" !== data268) {
                                                const err778 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/const", keyword: "const", params: { allowedValue: "supervisor" }, message: "must be equal to constant" };
                                                if (vErrors === null) {
                                                  vErrors = [err778];
                                                } else {
                                                  vErrors.push(err778);
                                                }
                                                errors++;
                                              }
                                            }
                                          } else {
                                            const err779 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                            if (vErrors === null) {
                                              vErrors = [err779];
                                            } else {
                                              vErrors.push(err779);
                                            }
                                            errors++;
                                          }
                                          var _valid18 = _errs774 === errors;
                                          valid127 = valid127 || _valid18;
                                        }
                                      }
                                      if (!valid127) {
                                        const err780 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                                        if (vErrors === null) {
                                          vErrors = [err780];
                                        } else {
                                          vErrors.push(err780);
                                        }
                                        errors++;
                                      } else {
                                        errors = _errs757;
                                        if (vErrors !== null) {
                                          if (_errs757) {
                                            vErrors.length = _errs757;
                                          } else {
                                            vErrors = null;
                                          }
                                        }
                                      }
                                    }
                                    if (data.target !== void 0) {
                                      let data269 = data.target;
                                      if (typeof data269 !== "string") {
                                        const err781 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                        if (vErrors === null) {
                                          vErrors = [err781];
                                        } else {
                                          vErrors.push(err781);
                                        }
                                        errors++;
                                      }
                                      if (!(data269 === "supervisor" || data269 === "worker")) {
                                        const err782 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
                                        if (vErrors === null) {
                                          vErrors = [err782];
                                        } else {
                                          vErrors.push(err782);
                                        }
                                        errors++;
                                      }
                                    }
                                    if (data.payload !== void 0) {
                                      let data270 = data.payload;
                                      if (data270 && typeof data270 == "object" && !Array.isArray(data270)) {
                                        if (data270.action === void 0) {
                                          const err783 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/14/properties/payload/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                                          if (vErrors === null) {
                                            vErrors = [err783];
                                          } else {
                                            vErrors.push(err783);
                                          }
                                          errors++;
                                        }
                                        for (const key79 in data270) {
                                          if (!(key79 === "action")) {
                                            const err784 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/14/properties/payload/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key79 }, message: "must NOT have additional properties" };
                                            if (vErrors === null) {
                                              vErrors = [err784];
                                            } else {
                                              vErrors.push(err784);
                                            }
                                            errors++;
                                          }
                                        }
                                        if (data270.action !== void 0) {
                                          let data271 = data270.action;
                                          if (typeof data271 !== "string") {
                                            const err785 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/14/properties/payload/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                            if (vErrors === null) {
                                              vErrors = [err785];
                                            } else {
                                              vErrors.push(err785);
                                            }
                                            errors++;
                                          }
                                          if ("requested" !== data271) {
                                            const err786 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/14/properties/payload/properties/action/const", keyword: "const", params: { allowedValue: "requested" }, message: "must be equal to constant" };
                                            if (vErrors === null) {
                                              vErrors = [err786];
                                            } else {
                                              vErrors.push(err786);
                                            }
                                            errors++;
                                          }
                                        }
                                      } else {
                                        const err787 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/14/properties/payload/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                        if (vErrors === null) {
                                          vErrors = [err787];
                                        } else {
                                          vErrors.push(err787);
                                        }
                                        errors++;
                                      }
                                    }
                                    if (data.sentAt !== void 0) {
                                      if (typeof data.sentAt !== "string") {
                                        const err788 = { instancePath: instancePath + "/sentAt", schemaPath: "#/anyOf/14/properties/sentAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                        if (vErrors === null) {
                                          vErrors = [err788];
                                        } else {
                                          vErrors.push(err788);
                                        }
                                        errors++;
                                      }
                                    }
                                    if (data.goalId !== void 0) {
                                      if (typeof data.goalId !== "string") {
                                        const err789 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/14/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                        if (vErrors === null) {
                                          vErrors = [err789];
                                        } else {
                                          vErrors.push(err789);
                                        }
                                        errors++;
                                      }
                                    }
                                  } else {
                                    const err790 = { instancePath, schemaPath: "#/anyOf/14/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                    if (vErrors === null) {
                                      vErrors = [err790];
                                    } else {
                                      vErrors.push(err790);
                                    }
                                    errors++;
                                  }
                                  var _valid0 = _errs746 === errors;
                                  valid0 = valid0 || _valid0;
                                  if (!valid0) {
                                    const _errs791 = errors;
                                    if (data && typeof data == "object" && !Array.isArray(data)) {
                                      if (data.id === void 0) {
                                        const err791 = { instancePath, schemaPath: "#/anyOf/15/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                                        if (vErrors === null) {
                                          vErrors = [err791];
                                        } else {
                                          vErrors.push(err791);
                                        }
                                        errors++;
                                      }
                                      if (data.name === void 0) {
                                        const err792 = { instancePath, schemaPath: "#/anyOf/15/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                                        if (vErrors === null) {
                                          vErrors = [err792];
                                        } else {
                                          vErrors.push(err792);
                                        }
                                        errors++;
                                      }
                                      if (data.type === void 0) {
                                        const err793 = { instancePath, schemaPath: "#/anyOf/15/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                                        if (vErrors === null) {
                                          vErrors = [err793];
                                        } else {
                                          vErrors.push(err793);
                                        }
                                        errors++;
                                      }
                                      if (data.source === void 0) {
                                        const err794 = { instancePath, schemaPath: "#/anyOf/15/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
                                        if (vErrors === null) {
                                          vErrors = [err794];
                                        } else {
                                          vErrors.push(err794);
                                        }
                                        errors++;
                                      }
                                      if (data.target === void 0) {
                                        const err795 = { instancePath, schemaPath: "#/anyOf/15/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
                                        if (vErrors === null) {
                                          vErrors = [err795];
                                        } else {
                                          vErrors.push(err795);
                                        }
                                        errors++;
                                      }
                                      if (data.payload === void 0) {
                                        const err796 = { instancePath, schemaPath: "#/anyOf/15/required", keyword: "required", params: { missingProperty: "payload" }, message: "must have required property 'payload'" };
                                        if (vErrors === null) {
                                          vErrors = [err796];
                                        } else {
                                          vErrors.push(err796);
                                        }
                                        errors++;
                                      }
                                      if (data.sentAt === void 0) {
                                        const err797 = { instancePath, schemaPath: "#/anyOf/15/required", keyword: "required", params: { missingProperty: "sentAt" }, message: "must have required property 'sentAt'" };
                                        if (vErrors === null) {
                                          vErrors = [err797];
                                        } else {
                                          vErrors.push(err797);
                                        }
                                        errors++;
                                      }
                                      if (data.replyTo === void 0) {
                                        const err798 = { instancePath, schemaPath: "#/anyOf/15/required", keyword: "required", params: { missingProperty: "replyTo" }, message: "must have required property 'replyTo'" };
                                        if (vErrors === null) {
                                          vErrors = [err798];
                                        } else {
                                          vErrors.push(err798);
                                        }
                                        errors++;
                                      }
                                      for (const key80 in data) {
                                        if (!func2.call(schema12.anyOf[15].properties, key80)) {
                                          const err799 = { instancePath, schemaPath: "#/anyOf/15/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key80 }, message: "must NOT have additional properties" };
                                          if (vErrors === null) {
                                            vErrors = [err799];
                                          } else {
                                            vErrors.push(err799);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data.id !== void 0) {
                                        if (typeof data.id !== "string") {
                                          const err800 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/15/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err800];
                                          } else {
                                            vErrors.push(err800);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data.name !== void 0) {
                                        if (typeof data.name !== "string") {
                                          const err801 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/15/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err801];
                                          } else {
                                            vErrors.push(err801);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data.type !== void 0) {
                                        let data276 = data.type;
                                        if (typeof data276 !== "string") {
                                          const err802 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/15/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err802];
                                          } else {
                                            vErrors.push(err802);
                                          }
                                          errors++;
                                        }
                                        if ("collaboration" !== data276) {
                                          const err803 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/15/properties/type/const", keyword: "const", params: { allowedValue: "collaboration" }, message: "must be equal to constant" };
                                          if (vErrors === null) {
                                            vErrors = [err803];
                                          } else {
                                            vErrors.push(err803);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data.source !== void 0) {
                                        let data277 = data.source;
                                        const _errs802 = errors;
                                        let valid135 = false;
                                        const _errs803 = errors;
                                        if (data277 && typeof data277 == "object" && !Array.isArray(data277)) {
                                          if (data277.role === void 0) {
                                            const err804 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                            if (vErrors === null) {
                                              vErrors = [err804];
                                            } else {
                                              vErrors.push(err804);
                                            }
                                            errors++;
                                          }
                                          if (data277.workerId === void 0) {
                                            const err805 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "workerId" }, message: "must have required property 'workerId'" };
                                            if (vErrors === null) {
                                              vErrors = [err805];
                                            } else {
                                              vErrors.push(err805);
                                            }
                                            errors++;
                                          }
                                          if (data277.generation === void 0) {
                                            const err806 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                                            if (vErrors === null) {
                                              vErrors = [err806];
                                            } else {
                                              vErrors.push(err806);
                                            }
                                            errors++;
                                          }
                                          for (const key81 in data277) {
                                            if (!(key81 === "role" || key81 === "workerId" || key81 === "generation")) {
                                              const err807 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key81 }, message: "must NOT have additional properties" };
                                              if (vErrors === null) {
                                                vErrors = [err807];
                                              } else {
                                                vErrors.push(err807);
                                              }
                                              errors++;
                                            }
                                          }
                                          if (data277.role !== void 0) {
                                            let data278 = data277.role;
                                            if (typeof data278 !== "string") {
                                              const err808 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                              if (vErrors === null) {
                                                vErrors = [err808];
                                              } else {
                                                vErrors.push(err808);
                                              }
                                              errors++;
                                            }
                                            if ("worker" !== data278) {
                                              const err809 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/role/const", keyword: "const", params: { allowedValue: "worker" }, message: "must be equal to constant" };
                                              if (vErrors === null) {
                                                vErrors = [err809];
                                              } else {
                                                vErrors.push(err809);
                                              }
                                              errors++;
                                            }
                                          }
                                          if (data277.workerId !== void 0) {
                                            if (typeof data277.workerId !== "string") {
                                              const err810 = { instancePath: instancePath + "/source/workerId", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/workerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                              if (vErrors === null) {
                                                vErrors = [err810];
                                              } else {
                                                vErrors.push(err810);
                                              }
                                              errors++;
                                            }
                                          }
                                          if (data277.generation !== void 0) {
                                            if (typeof data277.generation !== "string") {
                                              const err811 = { instancePath: instancePath + "/source/generation", schemaPath: "#/definitions/TriggerActor/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                              if (vErrors === null) {
                                                vErrors = [err811];
                                              } else {
                                                vErrors.push(err811);
                                              }
                                              errors++;
                                            }
                                          }
                                        } else {
                                          const err812 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                          if (vErrors === null) {
                                            vErrors = [err812];
                                          } else {
                                            vErrors.push(err812);
                                          }
                                          errors++;
                                        }
                                        var _valid19 = _errs803 === errors;
                                        valid135 = valid135 || _valid19;
                                        if (!valid135) {
                                          const _errs812 = errors;
                                          if (data277 && typeof data277 == "object" && !Array.isArray(data277)) {
                                            if (data277.role === void 0) {
                                              const err813 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                              if (vErrors === null) {
                                                vErrors = [err813];
                                              } else {
                                                vErrors.push(err813);
                                              }
                                              errors++;
                                            }
                                            if (data277.externalId === void 0) {
                                              const err814 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/required", keyword: "required", params: { missingProperty: "externalId" }, message: "must have required property 'externalId'" };
                                              if (vErrors === null) {
                                                vErrors = [err814];
                                              } else {
                                                vErrors.push(err814);
                                              }
                                              errors++;
                                            }
                                            for (const key82 in data277) {
                                              if (!(key82 === "role" || key82 === "externalId")) {
                                                const err815 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key82 }, message: "must NOT have additional properties" };
                                                if (vErrors === null) {
                                                  vErrors = [err815];
                                                } else {
                                                  vErrors.push(err815);
                                                }
                                                errors++;
                                              }
                                            }
                                            if (data277.role !== void 0) {
                                              let data281 = data277.role;
                                              if (typeof data281 !== "string") {
                                                const err816 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                                if (vErrors === null) {
                                                  vErrors = [err816];
                                                } else {
                                                  vErrors.push(err816);
                                                }
                                                errors++;
                                              }
                                              if ("external" !== data281) {
                                                const err817 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/role/const", keyword: "const", params: { allowedValue: "external" }, message: "must be equal to constant" };
                                                if (vErrors === null) {
                                                  vErrors = [err817];
                                                } else {
                                                  vErrors.push(err817);
                                                }
                                                errors++;
                                              }
                                            }
                                            if (data277.externalId !== void 0) {
                                              if (typeof data277.externalId !== "string") {
                                                const err818 = { instancePath: instancePath + "/source/externalId", schemaPath: "#/definitions/TriggerActor/anyOf/1/properties/externalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                                if (vErrors === null) {
                                                  vErrors = [err818];
                                                } else {
                                                  vErrors.push(err818);
                                                }
                                                errors++;
                                              }
                                            }
                                          } else {
                                            const err819 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                            if (vErrors === null) {
                                              vErrors = [err819];
                                            } else {
                                              vErrors.push(err819);
                                            }
                                            errors++;
                                          }
                                          var _valid19 = _errs812 === errors;
                                          valid135 = valid135 || _valid19;
                                          if (!valid135) {
                                            const _errs819 = errors;
                                            if (data277 && typeof data277 == "object" && !Array.isArray(data277)) {
                                              if (data277.role === void 0) {
                                                const err820 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                                                if (vErrors === null) {
                                                  vErrors = [err820];
                                                } else {
                                                  vErrors.push(err820);
                                                }
                                                errors++;
                                              }
                                              for (const key83 in data277) {
                                                if (!(key83 === "role")) {
                                                  const err821 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key83 }, message: "must NOT have additional properties" };
                                                  if (vErrors === null) {
                                                    vErrors = [err821];
                                                  } else {
                                                    vErrors.push(err821);
                                                  }
                                                  errors++;
                                                }
                                              }
                                              if (data277.role !== void 0) {
                                                let data283 = data277.role;
                                                if (typeof data283 !== "string") {
                                                  const err822 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                                  if (vErrors === null) {
                                                    vErrors = [err822];
                                                  } else {
                                                    vErrors.push(err822);
                                                  }
                                                  errors++;
                                                }
                                                if ("supervisor" !== data283) {
                                                  const err823 = { instancePath: instancePath + "/source/role", schemaPath: "#/definitions/TriggerActor/anyOf/2/properties/role/const", keyword: "const", params: { allowedValue: "supervisor" }, message: "must be equal to constant" };
                                                  if (vErrors === null) {
                                                    vErrors = [err823];
                                                  } else {
                                                    vErrors.push(err823);
                                                  }
                                                  errors++;
                                                }
                                              }
                                            } else {
                                              const err824 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                              if (vErrors === null) {
                                                vErrors = [err824];
                                              } else {
                                                vErrors.push(err824);
                                              }
                                              errors++;
                                            }
                                            var _valid19 = _errs819 === errors;
                                            valid135 = valid135 || _valid19;
                                          }
                                        }
                                        if (!valid135) {
                                          const err825 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/TriggerActor/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                                          if (vErrors === null) {
                                            vErrors = [err825];
                                          } else {
                                            vErrors.push(err825);
                                          }
                                          errors++;
                                        } else {
                                          errors = _errs802;
                                          if (vErrors !== null) {
                                            if (_errs802) {
                                              vErrors.length = _errs802;
                                            } else {
                                              vErrors = null;
                                            }
                                          }
                                        }
                                      }
                                      if (data.target !== void 0) {
                                        let data284 = data.target;
                                        if (typeof data284 !== "string") {
                                          const err826 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err826];
                                          } else {
                                            vErrors.push(err826);
                                          }
                                          errors++;
                                        }
                                        if (!(data284 === "supervisor" || data284 === "worker")) {
                                          const err827 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/TriggerTarget/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
                                          if (vErrors === null) {
                                            vErrors = [err827];
                                          } else {
                                            vErrors.push(err827);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data.payload !== void 0) {
                                        let data285 = data.payload;
                                        if (data285 && typeof data285 == "object" && !Array.isArray(data285)) {
                                          if (data285.action === void 0) {
                                            const err828 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/15/properties/payload/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                                            if (vErrors === null) {
                                              vErrors = [err828];
                                            } else {
                                              vErrors.push(err828);
                                            }
                                            errors++;
                                          }
                                          for (const key84 in data285) {
                                            if (!(key84 === "action")) {
                                              const err829 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/15/properties/payload/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key84 }, message: "must NOT have additional properties" };
                                              if (vErrors === null) {
                                                vErrors = [err829];
                                              } else {
                                                vErrors.push(err829);
                                              }
                                              errors++;
                                            }
                                          }
                                          if (data285.action !== void 0) {
                                            let data286 = data285.action;
                                            if (typeof data286 !== "string") {
                                              const err830 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/15/properties/payload/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                              if (vErrors === null) {
                                                vErrors = [err830];
                                              } else {
                                                vErrors.push(err830);
                                              }
                                              errors++;
                                            }
                                            if ("result" !== data286) {
                                              const err831 = { instancePath: instancePath + "/payload/action", schemaPath: "#/anyOf/15/properties/payload/properties/action/const", keyword: "const", params: { allowedValue: "result" }, message: "must be equal to constant" };
                                              if (vErrors === null) {
                                                vErrors = [err831];
                                              } else {
                                                vErrors.push(err831);
                                              }
                                              errors++;
                                            }
                                          }
                                        } else {
                                          const err832 = { instancePath: instancePath + "/payload", schemaPath: "#/anyOf/15/properties/payload/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                          if (vErrors === null) {
                                            vErrors = [err832];
                                          } else {
                                            vErrors.push(err832);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data.sentAt !== void 0) {
                                        if (typeof data.sentAt !== "string") {
                                          const err833 = { instancePath: instancePath + "/sentAt", schemaPath: "#/anyOf/15/properties/sentAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err833];
                                          } else {
                                            vErrors.push(err833);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data.goalId !== void 0) {
                                        if (typeof data.goalId !== "string") {
                                          const err834 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/15/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err834];
                                          } else {
                                            vErrors.push(err834);
                                          }
                                          errors++;
                                        }
                                      }
                                      if (data.replyTo !== void 0) {
                                        if (typeof data.replyTo !== "string") {
                                          const err835 = { instancePath: instancePath + "/replyTo", schemaPath: "#/anyOf/15/properties/replyTo/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err835];
                                          } else {
                                            vErrors.push(err835);
                                          }
                                          errors++;
                                        }
                                      }
                                    } else {
                                      const err836 = { instancePath, schemaPath: "#/anyOf/15/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                      if (vErrors === null) {
                                        vErrors = [err836];
                                      } else {
                                        vErrors.push(err836);
                                      }
                                      errors++;
                                    }
                                    var _valid0 = _errs791 === errors;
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
        const err837 = { instancePath, schemaPath: "#/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
        if (vErrors === null) {
          vErrors = [err837];
        } else {
          vErrors.push(err837);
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
