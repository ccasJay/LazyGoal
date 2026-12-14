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

// BrowserControlIntentCommand-validator.cjs
var require_BrowserControlIntentCommand_validator = __commonJS({
  "BrowserControlIntentCommand-validator.cjs"(exports, module) {
    module.exports = validate10;
    module.exports.default = validate10;
    var schema12 = { "anyOf": [{ "type": "object", "properties": { "kind": { "type": "string", "const": "create_session" }, "textAttachments": { "type": "array", "items": { "$ref": "#/definitions/BrowserTextAttachment" }, "maxItems": 4 }, "skillSelection": { "anyOf": [{ "$ref": "#/definitions/BrowserSkillSelection" }, { "type": "null" }], "description": "\u4E0E\u76F4\u63A5\u521B\u5EFA\u7AEF\u70B9\u76F8\u540C\uFF1B\u4E0D\u5F97\u901A\u8FC7\u63A7\u5236\u547D\u4EE4\u6388\u4E88\u6587\u4EF6\u8BBF\u95EE\u6743\u9650\u3002" }, "reasoningEffort": { "$ref": "#/definitions/BrowserReasoningEffort" }, "intentId": { "type": "string", "pattern": "\\S" }, "goalId": { "type": "string", "pattern": "\\S" }, "inputId": { "type": "string", "pattern": "\\S" }, "intent": { "type": "string" }, "modelId": { "type": "string", "pattern": "\\S" }, "name": { "type": "string", "description": "\u9996\u4E2A Run \u7684\u8FDE\u63A5\u540D\uFF1B\u63D0\u4F9B\u65F6\u987B\u540C\u65F6\u6307\u5B9A `modelId`\u3002", "pattern": "\\S", "maxLength": 128 } }, "required": ["kind", "intentId", "goalId", "inputId", "intent"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "session_input" }, "intentId": { "type": "string", "pattern": "\\S" }, "goalId": { "type": "string", "pattern": "\\S" }, "input": { "$ref": "#/definitions/BrowserSessionInputCommand" } }, "required": ["kind", "intentId", "goalId", "input"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "model_selection" }, "intentId": { "type": "string", "pattern": "\\S" }, "goalId": { "type": "string", "pattern": "\\S" }, "runId": { "type": "string", "pattern": "\\S" }, "commitRevision": { "type": "integer", "maximum": 9007199254740991, "minimum": 0 }, "modelId": { "type": "string", "pattern": "\\S" }, "name": { "type": "string", "description": "\u8FDE\u63A5\u5B9E\u4F8B\u540D\uFF0C\u5373 `providers.<family>.<name>` \u4E2D\u7684 `name`\u3002", "pattern": "\\S" }, "persistAsDefault": { "type": "boolean", "description": "Desktop \u7684 blocked \u7B49\u5F85\u70B9\u9009\u6A21\u5FFD\u7565\u6B64\u9ED8\u8BA4\u503C\u5199\u5165\u8BF7\u6C42\u3002" } }, "required": ["kind", "intentId", "goalId", "runId", "modelId", "persistAsDefault"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "permission_profile" }, "intentId": { "type": "string", "pattern": "\\S" }, "profile": { "$ref": "#/definitions/BrowserPermissionProfile" }, "expectedRevision": { "type": "integer", "maximum": 9007199254740991, "minimum": 0 } }, "required": ["kind", "intentId", "profile", "expectedRevision"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "exemption_revoke" }, "intentId": { "type": "string", "pattern": "\\S" }, "goalId": { "type": "string", "pattern": "\\S" }, "runId": { "type": "string", "pattern": "\\S" }, "exemptionId": { "type": "string", "pattern": "\\S" } }, "required": ["kind", "intentId", "goalId", "runId", "exemptionId"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "goal_archive" }, "intentId": { "type": "string", "pattern": "\\S" }, "goalId": { "type": "string", "pattern": "\\S" }, "archived": { "type": "boolean" } }, "required": ["kind", "intentId", "goalId", "archived"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "goal_delete" }, "intentId": { "type": "string", "pattern": "\\S" }, "goalId": { "type": "string", "pattern": "\\S" } }, "required": ["kind", "intentId", "goalId"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "action_review" }, "intentId": { "type": "string", "pattern": "\\S" }, "goalId": { "type": "string", "pattern": "\\S" }, "runId": { "type": "string", "pattern": "\\S" }, "actionId": { "type": "string", "pattern": "\\S" }, "input": { "$ref": "#/definitions/BrowserJsonValue" }, "scope": { "$ref": "#/definitions/BrowserActionReviewScope" } }, "required": ["kind", "intentId", "goalId", "runId", "actionId"], "additionalProperties": false }], "description": "Goal/Workspace \u4F5C\u7528\u57DF\u7684\u7EDF\u4E00\u63A7\u5236\u547D\u4EE4\u3002" };
    var schema15 = { "type": "string", "enum": ["none", "low", "medium", "high", "xhigh", "max"], "description": "\u5355\u6B21 Run \u7684\u663E\u5F0F\u6A21\u578B\u63A8\u7406\u6863\u4F4D\uFF0C\u7701\u7565\u65F6\u7531\u8FDE\u63A5\u91C7\u7528\u4F9B\u5E94\u5546\u9ED8\u8BA4\u503C\u3002" };
    var schema24 = { "type": "object", "properties": { "sandbox": { "type": "string", "enum": ["read-only", "workspace-write", "danger-full-access"] }, "approvals": { "type": "string", "enum": ["on-request", "never"] }, "reviewer": { "type": "string", "enum": ["user", "auto_review"] }, "writableRoots": { "type": "array", "items": { "type": "string" }, "description": "\u5DE5\u4F5C\u533A\u6811\u4E4B\u5916\u989D\u5916\u5141\u8BB8\u8BFB\u5199\u7684\u5DE5\u4F5C\u533A\u5916\u6839\u76EE\u5F55\uFF0C\u5143\u7D20\u4E3A\u7EDD\u5BF9\u8DEF\u5F84\u3002" } }, "required": ["sandbox", "approvals", "reviewer", "writableRoots"], "additionalProperties": false, "description": "\u5DE5\u4F5C\u533A\u6743\u9650\u6863\u4F4D\u7684 wire \u5F62\u72B6\u3002" };
    var schema26 = { "type": "string", "enum": ["action", "goal", "workspace"], "description": "Action \u5BA1\u9605\u53EF\u7533\u8BF7\u7684\u6388\u6743\u671F\u9650\u3002" };
    var func2 = Object.prototype.hasOwnProperty;
    var func3 = require_ucs2length().default;
    var pattern0 = new RegExp("\\S", "u");
    var pattern4 = new RegExp("^[0-9a-f]{64}$", "u");
    var pattern5 = new RegExp("^(?:global|project):(?=[a-z0-9-]{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$", "u");
    var schema16 = { "anyOf": [{ "type": "object", "properties": { "kind": { "type": "string", "const": "message" }, "skillSelection": { "anyOf": [{ "$ref": "#/definitions/BrowserSkillSelection" }, { "type": "null" }] }, "reasoningEffort": { "$ref": "#/definitions/BrowserReasoningEffort" }, "delivery": { "type": "string", "const": "queue", "description": "Desktop \u5C06\u6B63\u6587\u53D7\u7406\u4E3A\u540E\u7EE7 Run \u7684\u5F85\u5904\u7406\u6D88\u606F\uFF1B\u7701\u7565\u65F6\u6CBF\u7528\u7EC8\u6001\u7EED\u63A5\u3002" }, "inputId": { "type": "string", "pattern": "\\S" }, "content": { "type": "string", "pattern": "\\S" }, "textAttachments": { "type": "array", "items": { "$ref": "#/definitions/BrowserTextAttachment" }, "description": "\u5DF2\u663E\u5F0F\u9644\u52A0\u7684\u6587\u672C\uFF1B\u53EA\u5141\u8BB8\u666E\u901A\u7EED\u804A\uFF0C\u4E0D\u53EF\u4E0E\u6392\u961F\u8F93\u5165\u7EC4\u5408\u3002", "maxItems": 4 }, "runId": { "type": "string", "pattern": "\\S" } }, "required": ["kind", "inputId", "content", "runId"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "spec" }, "inputId": { "type": "string", "pattern": "\\S" }, "content": { "type": "string", "pattern": "\\S" } }, "required": ["kind", "inputId", "content"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "steer" }, "inputId": { "type": "string", "pattern": "\\S" }, "runId": { "type": "string", "pattern": "\\S" }, "content": { "type": "string", "pattern": "\\S" }, "queueBinding": { "$ref": "#/definitions/BrowserQueueBinding" } }, "required": ["kind", "inputId", "runId", "content"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "interrupt" }, "inputId": { "type": "string", "pattern": "\\S" }, "runId": { "type": "string", "pattern": "\\S" } }, "required": ["kind", "inputId", "runId"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "respond" }, "inputId": { "type": "string", "pattern": "\\S" }, "runId": { "type": "string", "pattern": "\\S" }, "requestId": { "type": "string", "pattern": "\\S" }, "response": { "$ref": "#/definitions/BrowserSessionInteractionResponse" } }, "required": ["kind", "inputId", "runId", "requestId", "response"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "resume" }, "inputId": { "type": "string", "pattern": "\\S" }, "runId": { "type": "string", "pattern": "\\S" }, "commitRevision": { "type": "integer", "maximum": 9007199254740991, "minimum": 0 }, "content": { "type": "string", "pattern": "\\S" }, "acknowledgeUnknownEffects": { "type": "boolean", "description": "\u5DF2\u786E\u8BA4 Worker \u9000\u51FA\u540E\u6062\u590D\u8FD0\u884C\u4E2D\u68C0\u67E5\u70B9\u65F6\uFF0C\u627F\u8BA4\u539F\u52A8\u4F5C\u7684\u5916\u90E8\u526F\u4F5C\u7528\u53EF\u80FD\u672A\u77E5\u3002" } }, "required": ["kind", "inputId", "runId", "commitRevision"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "retry", "description": "\u624B\u52A8\u91CD\u8BD5\u5931\u8D25 Run \u4E2D\u672A\u5B8C\u6210\u7684\u6A21\u578B\u9636\u6BB5\u3002" }, "inputId": { "type": "string", "pattern": "\\S" }, "runId": { "type": "string", "pattern": "\\S" }, "commitRevision": { "type": "integer", "maximum": 9007199254740991, "minimum": 0 } }, "required": ["kind", "inputId", "runId", "commitRevision"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "queue_control" }, "inputId": { "type": "string", "pattern": "\\S" }, "action": { "type": "string", "enum": ["continue", "clear", "remove"] }, "queueRevision": { "type": "integer", "maximum": 9007199254740991, "minimum": 0 }, "messageId": { "type": "string", "pattern": "\\S" } }, "required": ["kind", "inputId", "action", "queueRevision"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "compact" }, "inputId": { "type": "string", "pattern": "\\S" }, "runId": { "type": "string", "pattern": "\\S" } }, "required": ["kind", "inputId", "runId"], "additionalProperties": false }], "description": "`POST /api/goals/:goalId/inputs` \u7684\u4E25\u683C wire \u547D\u4EE4\u3002" };
    var schema22 = { "type": "string", "enum": ["action", "goal", "workspace"], "description": "wire \u4E0A\u53EF\u7528\u7684\u6388\u6743\u671F\u9650\u3002" };
    function validate13(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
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
        if (data.answers === void 0) {
          const err1 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "answers" }, message: "must have required property 'answers'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "kind" || key0 === "answers")) {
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
          if ("answer_ask_user" !== data0) {
            const err4 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/0/properties/kind/const", keyword: "const", params: { allowedValue: "answer_ask_user" }, message: "must be equal to constant" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
        }
        if (data.answers !== void 0) {
          let data1 = data.answers;
          if (Array.isArray(data1)) {
            if (data1.length > 4) {
              const err5 = { instancePath: instancePath + "/answers", schemaPath: "#/anyOf/0/properties/answers/maxItems", keyword: "maxItems", params: { limit: 4 }, message: "must NOT have more than 4 items" };
              if (vErrors === null) {
                vErrors = [err5];
              } else {
                vErrors.push(err5);
              }
              errors++;
            }
            const len0 = data1.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data2 = data1[i0];
              if (data2 && typeof data2 == "object" && !Array.isArray(data2)) {
                if (data2.questionId === void 0) {
                  const err6 = { instancePath: instancePath + "/answers/" + i0, schemaPath: "#/anyOf/0/properties/answers/items/required", keyword: "required", params: { missingProperty: "questionId" }, message: "must have required property 'questionId'" };
                  if (vErrors === null) {
                    vErrors = [err6];
                  } else {
                    vErrors.push(err6);
                  }
                  errors++;
                }
                if (data2.optionIds === void 0) {
                  const err7 = { instancePath: instancePath + "/answers/" + i0, schemaPath: "#/anyOf/0/properties/answers/items/required", keyword: "required", params: { missingProperty: "optionIds" }, message: "must have required property 'optionIds'" };
                  if (vErrors === null) {
                    vErrors = [err7];
                  } else {
                    vErrors.push(err7);
                  }
                  errors++;
                }
                for (const key1 in data2) {
                  if (!(key1 === "questionId" || key1 === "optionIds" || key1 === "otherText")) {
                    const err8 = { instancePath: instancePath + "/answers/" + i0, schemaPath: "#/anyOf/0/properties/answers/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err8];
                    } else {
                      vErrors.push(err8);
                    }
                    errors++;
                  }
                }
                if (data2.questionId !== void 0) {
                  let data3 = data2.questionId;
                  if (typeof data3 === "string") {
                    if (!pattern0.test(data3)) {
                      const err9 = { instancePath: instancePath + "/answers/" + i0 + "/questionId", schemaPath: "#/anyOf/0/properties/answers/items/properties/questionId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err9];
                      } else {
                        vErrors.push(err9);
                      }
                      errors++;
                    }
                  } else {
                    const err10 = { instancePath: instancePath + "/answers/" + i0 + "/questionId", schemaPath: "#/anyOf/0/properties/answers/items/properties/questionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err10];
                    } else {
                      vErrors.push(err10);
                    }
                    errors++;
                  }
                }
                if (data2.optionIds !== void 0) {
                  let data4 = data2.optionIds;
                  if (Array.isArray(data4)) {
                    if (data4.length > 3) {
                      const err11 = { instancePath: instancePath + "/answers/" + i0 + "/optionIds", schemaPath: "#/anyOf/0/properties/answers/items/properties/optionIds/maxItems", keyword: "maxItems", params: { limit: 3 }, message: "must NOT have more than 3 items" };
                      if (vErrors === null) {
                        vErrors = [err11];
                      } else {
                        vErrors.push(err11);
                      }
                      errors++;
                    }
                    const len1 = data4.length;
                    for (let i1 = 0; i1 < len1; i1++) {
                      if (typeof data4[i1] !== "string") {
                        const err12 = { instancePath: instancePath + "/answers/" + i0 + "/optionIds/" + i1, schemaPath: "#/anyOf/0/properties/answers/items/properties/optionIds/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err12];
                        } else {
                          vErrors.push(err12);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err13 = { instancePath: instancePath + "/answers/" + i0 + "/optionIds", schemaPath: "#/anyOf/0/properties/answers/items/properties/optionIds/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err13];
                    } else {
                      vErrors.push(err13);
                    }
                    errors++;
                  }
                }
                if (data2.otherText !== void 0) {
                  let data6 = data2.otherText;
                  if (typeof data6 === "string") {
                    if (!pattern0.test(data6)) {
                      const err14 = { instancePath: instancePath + "/answers/" + i0 + "/otherText", schemaPath: "#/anyOf/0/properties/answers/items/properties/otherText/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err14];
                      } else {
                        vErrors.push(err14);
                      }
                      errors++;
                    }
                  } else {
                    const err15 = { instancePath: instancePath + "/answers/" + i0 + "/otherText", schemaPath: "#/anyOf/0/properties/answers/items/properties/otherText/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err15];
                    } else {
                      vErrors.push(err15);
                    }
                    errors++;
                  }
                }
              } else {
                const err16 = { instancePath: instancePath + "/answers/" + i0, schemaPath: "#/anyOf/0/properties/answers/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err16];
                } else {
                  vErrors.push(err16);
                }
                errors++;
              }
            }
          } else {
            const err17 = { instancePath: instancePath + "/answers", schemaPath: "#/anyOf/0/properties/answers/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err17];
            } else {
              vErrors.push(err17);
            }
            errors++;
          }
        }
      } else {
        const err18 = { instancePath, schemaPath: "#/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err18];
        } else {
          vErrors.push(err18);
        }
        errors++;
      }
      var _valid0 = _errs1 === errors;
      valid0 = valid0 || _valid0;
      if (!valid0) {
        const _errs19 = errors;
        if (data && typeof data == "object" && !Array.isArray(data)) {
          if (data.kind === void 0) {
            const err19 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
            if (vErrors === null) {
              vErrors = [err19];
            } else {
              vErrors.push(err19);
            }
            errors++;
          }
          if (data.content === void 0) {
            const err20 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "content" }, message: "must have required property 'content'" };
            if (vErrors === null) {
              vErrors = [err20];
            } else {
              vErrors.push(err20);
            }
            errors++;
          }
          for (const key2 in data) {
            if (!(key2 === "kind" || key2 === "content")) {
              const err21 = { instancePath, schemaPath: "#/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
              if (vErrors === null) {
                vErrors = [err21];
              } else {
                vErrors.push(err21);
              }
              errors++;
            }
          }
          if (data.kind !== void 0) {
            let data7 = data.kind;
            if (typeof data7 !== "string") {
              const err22 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/1/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err22];
              } else {
                vErrors.push(err22);
              }
              errors++;
            }
            if ("reply_to_question" !== data7) {
              const err23 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/1/properties/kind/const", keyword: "const", params: { allowedValue: "reply_to_question" }, message: "must be equal to constant" };
              if (vErrors === null) {
                vErrors = [err23];
              } else {
                vErrors.push(err23);
              }
              errors++;
            }
          }
          if (data.content !== void 0) {
            let data8 = data.content;
            if (typeof data8 === "string") {
              if (!pattern0.test(data8)) {
                const err24 = { instancePath: instancePath + "/content", schemaPath: "#/anyOf/1/properties/content/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                if (vErrors === null) {
                  vErrors = [err24];
                } else {
                  vErrors.push(err24);
                }
                errors++;
              }
            } else {
              const err25 = { instancePath: instancePath + "/content", schemaPath: "#/anyOf/1/properties/content/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err25];
              } else {
                vErrors.push(err25);
              }
              errors++;
            }
          }
        } else {
          const err26 = { instancePath, schemaPath: "#/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err26];
          } else {
            vErrors.push(err26);
          }
          errors++;
        }
        var _valid0 = _errs19 === errors;
        valid0 = valid0 || _valid0;
        if (!valid0) {
          const _errs26 = errors;
          if (data && typeof data == "object" && !Array.isArray(data)) {
            if (data.kind === void 0) {
              const err27 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
              if (vErrors === null) {
                vErrors = [err27];
              } else {
                vErrors.push(err27);
              }
              errors++;
            }
            for (const key3 in data) {
              if (!(key3 === "kind")) {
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
              let data9 = data.kind;
              if (typeof data9 !== "string") {
                const err29 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/2/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err29];
                } else {
                  vErrors.push(err29);
                }
                errors++;
              }
              if ("skip_question" !== data9) {
                const err30 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/2/properties/kind/const", keyword: "const", params: { allowedValue: "skip_question" }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err30];
                } else {
                  vErrors.push(err30);
                }
                errors++;
              }
            }
          } else {
            const err31 = { instancePath, schemaPath: "#/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err31];
            } else {
              vErrors.push(err31);
            }
            errors++;
          }
          var _valid0 = _errs26 === errors;
          valid0 = valid0 || _valid0;
          if (!valid0) {
            const _errs31 = errors;
            if (data && typeof data == "object" && !Array.isArray(data)) {
              if (data.kind === void 0) {
                const err32 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                if (vErrors === null) {
                  vErrors = [err32];
                } else {
                  vErrors.push(err32);
                }
                errors++;
              }
              if (data.actionId === void 0) {
                const err33 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "actionId" }, message: "must have required property 'actionId'" };
                if (vErrors === null) {
                  vErrors = [err33];
                } else {
                  vErrors.push(err33);
                }
                errors++;
              }
              for (const key4 in data) {
                if (!(key4 === "kind" || key4 === "actionId" || key4 === "scope")) {
                  const err34 = { instancePath, schemaPath: "#/anyOf/3/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key4 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err34];
                  } else {
                    vErrors.push(err34);
                  }
                  errors++;
                }
              }
              if (data.kind !== void 0) {
                let data10 = data.kind;
                if (typeof data10 !== "string") {
                  const err35 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/3/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err35];
                  } else {
                    vErrors.push(err35);
                  }
                  errors++;
                }
                if ("approve_action" !== data10) {
                  const err36 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/3/properties/kind/const", keyword: "const", params: { allowedValue: "approve_action" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err36];
                  } else {
                    vErrors.push(err36);
                  }
                  errors++;
                }
              }
              if (data.actionId !== void 0) {
                let data11 = data.actionId;
                if (typeof data11 === "string") {
                  if (!pattern0.test(data11)) {
                    const err37 = { instancePath: instancePath + "/actionId", schemaPath: "#/anyOf/3/properties/actionId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                    if (vErrors === null) {
                      vErrors = [err37];
                    } else {
                      vErrors.push(err37);
                    }
                    errors++;
                  }
                } else {
                  const err38 = { instancePath: instancePath + "/actionId", schemaPath: "#/anyOf/3/properties/actionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err38];
                  } else {
                    vErrors.push(err38);
                  }
                  errors++;
                }
              }
              if (data.scope !== void 0) {
                let data12 = data.scope;
                if (typeof data12 !== "string") {
                  const err39 = { instancePath: instancePath + "/scope", schemaPath: "#/definitions/BrowserGrantScope/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err39];
                  } else {
                    vErrors.push(err39);
                  }
                  errors++;
                }
                if (!(data12 === "action" || data12 === "goal" || data12 === "workspace")) {
                  const err40 = { instancePath: instancePath + "/scope", schemaPath: "#/definitions/BrowserGrantScope/enum", keyword: "enum", params: { allowedValues: schema22.enum }, message: "must be equal to one of the allowed values" };
                  if (vErrors === null) {
                    vErrors = [err40];
                  } else {
                    vErrors.push(err40);
                  }
                  errors++;
                }
              }
            } else {
              const err41 = { instancePath, schemaPath: "#/anyOf/3/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err41];
              } else {
                vErrors.push(err41);
              }
              errors++;
            }
            var _valid0 = _errs31 === errors;
            valid0 = valid0 || _valid0;
            if (!valid0) {
              const _errs41 = errors;
              if (data && typeof data == "object" && !Array.isArray(data)) {
                if (data.kind === void 0) {
                  const err42 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                  if (vErrors === null) {
                    vErrors = [err42];
                  } else {
                    vErrors.push(err42);
                  }
                  errors++;
                }
                if (data.actionId === void 0) {
                  const err43 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "actionId" }, message: "must have required property 'actionId'" };
                  if (vErrors === null) {
                    vErrors = [err43];
                  } else {
                    vErrors.push(err43);
                  }
                  errors++;
                }
                if (data.input === void 0) {
                  const err44 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "input" }, message: "must have required property 'input'" };
                  if (vErrors === null) {
                    vErrors = [err44];
                  } else {
                    vErrors.push(err44);
                  }
                  errors++;
                }
                if (data.reviewRef === void 0) {
                  const err45 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "reviewRef" }, message: "must have required property 'reviewRef'" };
                  if (vErrors === null) {
                    vErrors = [err45];
                  } else {
                    vErrors.push(err45);
                  }
                  errors++;
                }
                for (const key5 in data) {
                  if (!(key5 === "kind" || key5 === "actionId" || key5 === "input" || key5 === "reviewRef" || key5 === "scope")) {
                    const err46 = { instancePath, schemaPath: "#/anyOf/4/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key5 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err46];
                    } else {
                      vErrors.push(err46);
                    }
                    errors++;
                  }
                }
                if (data.kind !== void 0) {
                  let data13 = data.kind;
                  if (typeof data13 !== "string") {
                    const err47 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/4/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err47];
                    } else {
                      vErrors.push(err47);
                    }
                    errors++;
                  }
                  if ("approve_action_revision" !== data13) {
                    const err48 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/4/properties/kind/const", keyword: "const", params: { allowedValue: "approve_action_revision" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err48];
                    } else {
                      vErrors.push(err48);
                    }
                    errors++;
                  }
                }
                if (data.actionId !== void 0) {
                  let data14 = data.actionId;
                  if (typeof data14 === "string") {
                    if (!pattern0.test(data14)) {
                      const err49 = { instancePath: instancePath + "/actionId", schemaPath: "#/anyOf/4/properties/actionId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err49];
                      } else {
                        vErrors.push(err49);
                      }
                      errors++;
                    }
                  } else {
                    const err50 = { instancePath: instancePath + "/actionId", schemaPath: "#/anyOf/4/properties/actionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err50];
                    } else {
                      vErrors.push(err50);
                    }
                    errors++;
                  }
                }
                if (data.reviewRef !== void 0) {
                  let data15 = data.reviewRef;
                  if (typeof data15 === "string") {
                    if (!pattern0.test(data15)) {
                      const err51 = { instancePath: instancePath + "/reviewRef", schemaPath: "#/anyOf/4/properties/reviewRef/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err51];
                      } else {
                        vErrors.push(err51);
                      }
                      errors++;
                    }
                  } else {
                    const err52 = { instancePath: instancePath + "/reviewRef", schemaPath: "#/anyOf/4/properties/reviewRef/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err52];
                    } else {
                      vErrors.push(err52);
                    }
                    errors++;
                  }
                }
                if (data.scope !== void 0) {
                  let data16 = data.scope;
                  if (typeof data16 !== "string") {
                    const err53 = { instancePath: instancePath + "/scope", schemaPath: "#/definitions/BrowserGrantScope/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err53];
                    } else {
                      vErrors.push(err53);
                    }
                    errors++;
                  }
                  if (!(data16 === "action" || data16 === "goal" || data16 === "workspace")) {
                    const err54 = { instancePath: instancePath + "/scope", schemaPath: "#/definitions/BrowserGrantScope/enum", keyword: "enum", params: { allowedValues: schema22.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err54];
                    } else {
                      vErrors.push(err54);
                    }
                    errors++;
                  }
                }
              } else {
                const err55 = { instancePath, schemaPath: "#/anyOf/4/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err55];
                } else {
                  vErrors.push(err55);
                }
                errors++;
              }
              var _valid0 = _errs41 === errors;
              valid0 = valid0 || _valid0;
              if (!valid0) {
                const _errs53 = errors;
                if (data && typeof data == "object" && !Array.isArray(data)) {
                  if (data.kind === void 0) {
                    const err56 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                    if (vErrors === null) {
                      vErrors = [err56];
                    } else {
                      vErrors.push(err56);
                    }
                    errors++;
                  }
                  if (data.actionId === void 0) {
                    const err57 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "actionId" }, message: "must have required property 'actionId'" };
                    if (vErrors === null) {
                      vErrors = [err57];
                    } else {
                      vErrors.push(err57);
                    }
                    errors++;
                  }
                  if (data.recoveryRef === void 0) {
                    const err58 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "recoveryRef" }, message: "must have required property 'recoveryRef'" };
                    if (vErrors === null) {
                      vErrors = [err58];
                    } else {
                      vErrors.push(err58);
                    }
                    errors++;
                  }
                  for (const key6 in data) {
                    if (!(key6 === "kind" || key6 === "actionId" || key6 === "recoveryRef")) {
                      const err59 = { instancePath, schemaPath: "#/anyOf/5/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key6 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err59];
                      } else {
                        vErrors.push(err59);
                      }
                      errors++;
                    }
                  }
                  if (data.kind !== void 0) {
                    let data17 = data.kind;
                    if (typeof data17 !== "string") {
                      const err60 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/5/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err60];
                      } else {
                        vErrors.push(err60);
                      }
                      errors++;
                    }
                    if ("retry_unknown_action" !== data17) {
                      const err61 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/5/properties/kind/const", keyword: "const", params: { allowedValue: "retry_unknown_action" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err61];
                      } else {
                        vErrors.push(err61);
                      }
                      errors++;
                    }
                  }
                  if (data.actionId !== void 0) {
                    let data18 = data.actionId;
                    if (typeof data18 === "string") {
                      if (!pattern0.test(data18)) {
                        const err62 = { instancePath: instancePath + "/actionId", schemaPath: "#/anyOf/5/properties/actionId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                        if (vErrors === null) {
                          vErrors = [err62];
                        } else {
                          vErrors.push(err62);
                        }
                        errors++;
                      }
                    } else {
                      const err63 = { instancePath: instancePath + "/actionId", schemaPath: "#/anyOf/5/properties/actionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err63];
                      } else {
                        vErrors.push(err63);
                      }
                      errors++;
                    }
                  }
                  if (data.recoveryRef !== void 0) {
                    let data19 = data.recoveryRef;
                    if (typeof data19 === "string") {
                      if (!pattern0.test(data19)) {
                        const err64 = { instancePath: instancePath + "/recoveryRef", schemaPath: "#/anyOf/5/properties/recoveryRef/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                        if (vErrors === null) {
                          vErrors = [err64];
                        } else {
                          vErrors.push(err64);
                        }
                        errors++;
                      }
                    } else {
                      const err65 = { instancePath: instancePath + "/recoveryRef", schemaPath: "#/anyOf/5/properties/recoveryRef/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err65];
                      } else {
                        vErrors.push(err65);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err66 = { instancePath, schemaPath: "#/anyOf/5/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err66];
                  } else {
                    vErrors.push(err66);
                  }
                  errors++;
                }
                var _valid0 = _errs53 === errors;
                valid0 = valid0 || _valid0;
                if (!valid0) {
                  const _errs62 = errors;
                  if (data && typeof data == "object" && !Array.isArray(data)) {
                    if (data.kind === void 0) {
                      const err67 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                      if (vErrors === null) {
                        vErrors = [err67];
                      } else {
                        vErrors.push(err67);
                      }
                      errors++;
                    }
                    if (data.actionId === void 0) {
                      const err68 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "actionId" }, message: "must have required property 'actionId'" };
                      if (vErrors === null) {
                        vErrors = [err68];
                      } else {
                        vErrors.push(err68);
                      }
                      errors++;
                    }
                    if (data.recoveryRef === void 0) {
                      const err69 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "recoveryRef" }, message: "must have required property 'recoveryRef'" };
                      if (vErrors === null) {
                        vErrors = [err69];
                      } else {
                        vErrors.push(err69);
                      }
                      errors++;
                    }
                    if (data.reason === void 0) {
                      const err70 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "reason" }, message: "must have required property 'reason'" };
                      if (vErrors === null) {
                        vErrors = [err70];
                      } else {
                        vErrors.push(err70);
                      }
                      errors++;
                    }
                    for (const key7 in data) {
                      if (!(key7 === "kind" || key7 === "actionId" || key7 === "recoveryRef" || key7 === "reason")) {
                        const err71 = { instancePath, schemaPath: "#/anyOf/6/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key7 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err71];
                        } else {
                          vErrors.push(err71);
                        }
                        errors++;
                      }
                    }
                    if (data.kind !== void 0) {
                      let data20 = data.kind;
                      if (typeof data20 !== "string") {
                        const err72 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/6/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err72];
                        } else {
                          vErrors.push(err72);
                        }
                        errors++;
                      }
                      if ("decline_unknown_action_retry" !== data20) {
                        const err73 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/6/properties/kind/const", keyword: "const", params: { allowedValue: "decline_unknown_action_retry" }, message: "must be equal to constant" };
                        if (vErrors === null) {
                          vErrors = [err73];
                        } else {
                          vErrors.push(err73);
                        }
                        errors++;
                      }
                    }
                    if (data.actionId !== void 0) {
                      let data21 = data.actionId;
                      if (typeof data21 === "string") {
                        if (!pattern0.test(data21)) {
                          const err74 = { instancePath: instancePath + "/actionId", schemaPath: "#/anyOf/6/properties/actionId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                          if (vErrors === null) {
                            vErrors = [err74];
                          } else {
                            vErrors.push(err74);
                          }
                          errors++;
                        }
                      } else {
                        const err75 = { instancePath: instancePath + "/actionId", schemaPath: "#/anyOf/6/properties/actionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err75];
                        } else {
                          vErrors.push(err75);
                        }
                        errors++;
                      }
                    }
                    if (data.recoveryRef !== void 0) {
                      let data22 = data.recoveryRef;
                      if (typeof data22 === "string") {
                        if (!pattern0.test(data22)) {
                          const err76 = { instancePath: instancePath + "/recoveryRef", schemaPath: "#/anyOf/6/properties/recoveryRef/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                          if (vErrors === null) {
                            vErrors = [err76];
                          } else {
                            vErrors.push(err76);
                          }
                          errors++;
                        }
                      } else {
                        const err77 = { instancePath: instancePath + "/recoveryRef", schemaPath: "#/anyOf/6/properties/recoveryRef/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err77];
                        } else {
                          vErrors.push(err77);
                        }
                        errors++;
                      }
                    }
                    if (data.reason !== void 0) {
                      let data23 = data.reason;
                      if (typeof data23 === "string") {
                        if (!pattern0.test(data23)) {
                          const err78 = { instancePath: instancePath + "/reason", schemaPath: "#/anyOf/6/properties/reason/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                          if (vErrors === null) {
                            vErrors = [err78];
                          } else {
                            vErrors.push(err78);
                          }
                          errors++;
                        }
                      } else {
                        const err79 = { instancePath: instancePath + "/reason", schemaPath: "#/anyOf/6/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err79];
                        } else {
                          vErrors.push(err79);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err80 = { instancePath, schemaPath: "#/anyOf/6/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err80];
                    } else {
                      vErrors.push(err80);
                    }
                    errors++;
                  }
                  var _valid0 = _errs62 === errors;
                  valid0 = valid0 || _valid0;
                  if (!valid0) {
                    const _errs73 = errors;
                    if (data && typeof data == "object" && !Array.isArray(data)) {
                      if (data.kind === void 0) {
                        const err81 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                        if (vErrors === null) {
                          vErrors = [err81];
                        } else {
                          vErrors.push(err81);
                        }
                        errors++;
                      }
                      if (data.actionId === void 0) {
                        const err82 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "actionId" }, message: "must have required property 'actionId'" };
                        if (vErrors === null) {
                          vErrors = [err82];
                        } else {
                          vErrors.push(err82);
                        }
                        errors++;
                      }
                      if (data.reason === void 0) {
                        const err83 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "reason" }, message: "must have required property 'reason'" };
                        if (vErrors === null) {
                          vErrors = [err83];
                        } else {
                          vErrors.push(err83);
                        }
                        errors++;
                      }
                      for (const key8 in data) {
                        if (!(key8 === "kind" || key8 === "actionId" || key8 === "reason")) {
                          const err84 = { instancePath, schemaPath: "#/anyOf/7/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key8 }, message: "must NOT have additional properties" };
                          if (vErrors === null) {
                            vErrors = [err84];
                          } else {
                            vErrors.push(err84);
                          }
                          errors++;
                        }
                      }
                      if (data.kind !== void 0) {
                        let data24 = data.kind;
                        if (typeof data24 !== "string") {
                          const err85 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/7/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err85];
                          } else {
                            vErrors.push(err85);
                          }
                          errors++;
                        }
                        if ("reject_action" !== data24) {
                          const err86 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/7/properties/kind/const", keyword: "const", params: { allowedValue: "reject_action" }, message: "must be equal to constant" };
                          if (vErrors === null) {
                            vErrors = [err86];
                          } else {
                            vErrors.push(err86);
                          }
                          errors++;
                        }
                      }
                      if (data.actionId !== void 0) {
                        let data25 = data.actionId;
                        if (typeof data25 === "string") {
                          if (!pattern0.test(data25)) {
                            const err87 = { instancePath: instancePath + "/actionId", schemaPath: "#/anyOf/7/properties/actionId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                            if (vErrors === null) {
                              vErrors = [err87];
                            } else {
                              vErrors.push(err87);
                            }
                            errors++;
                          }
                        } else {
                          const err88 = { instancePath: instancePath + "/actionId", schemaPath: "#/anyOf/7/properties/actionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err88];
                          } else {
                            vErrors.push(err88);
                          }
                          errors++;
                        }
                      }
                      if (data.reason !== void 0) {
                        let data26 = data.reason;
                        if (typeof data26 === "string") {
                          if (!pattern0.test(data26)) {
                            const err89 = { instancePath: instancePath + "/reason", schemaPath: "#/anyOf/7/properties/reason/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                            if (vErrors === null) {
                              vErrors = [err89];
                            } else {
                              vErrors.push(err89);
                            }
                            errors++;
                          }
                        } else {
                          const err90 = { instancePath: instancePath + "/reason", schemaPath: "#/anyOf/7/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err90];
                          } else {
                            vErrors.push(err90);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err91 = { instancePath, schemaPath: "#/anyOf/7/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                      if (vErrors === null) {
                        vErrors = [err91];
                      } else {
                        vErrors.push(err91);
                      }
                      errors++;
                    }
                    var _valid0 = _errs73 === errors;
                    valid0 = valid0 || _valid0;
                  }
                }
              }
            }
          }
        }
      }
      if (!valid0) {
        const err92 = { instancePath, schemaPath: "#/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
        if (vErrors === null) {
          vErrors = [err92];
        } else {
          vErrors.push(err92);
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
        if (data.inputId === void 0) {
          const err1 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "inputId" }, message: "must have required property 'inputId'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.content === void 0) {
          const err2 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "content" }, message: "must have required property 'content'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.runId === void 0) {
          const err3 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "kind" || key0 === "skillSelection" || key0 === "reasoningEffort" || key0 === "delivery" || key0 === "inputId" || key0 === "content" || key0 === "textAttachments" || key0 === "runId")) {
            const err4 = { instancePath, schemaPath: "#/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
        }
        if (data.kind !== void 0) {
          let data0 = data.kind;
          if (typeof data0 !== "string") {
            const err5 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/0/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
          if ("message" !== data0) {
            const err6 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/0/properties/kind/const", keyword: "const", params: { allowedValue: "message" }, message: "must be equal to constant" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
        }
        if (data.skillSelection !== void 0) {
          let data1 = data.skillSelection;
          const _errs7 = errors;
          let valid2 = false;
          const _errs8 = errors;
          if (data1 && typeof data1 == "object" && !Array.isArray(data1)) {
            if (data1.id === void 0) {
              const err7 = { instancePath: instancePath + "/skillSelection", schemaPath: "#/definitions/BrowserSkillSelection/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
              if (vErrors === null) {
                vErrors = [err7];
              } else {
                vErrors.push(err7);
              }
              errors++;
            }
            if (data1.version === void 0) {
              const err8 = { instancePath: instancePath + "/skillSelection", schemaPath: "#/definitions/BrowserSkillSelection/required", keyword: "required", params: { missingProperty: "version" }, message: "must have required property 'version'" };
              if (vErrors === null) {
                vErrors = [err8];
              } else {
                vErrors.push(err8);
              }
              errors++;
            }
            for (const key1 in data1) {
              if (!(key1 === "id" || key1 === "version")) {
                const err9 = { instancePath: instancePath + "/skillSelection", schemaPath: "#/definitions/BrowserSkillSelection/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err9];
                } else {
                  vErrors.push(err9);
                }
                errors++;
              }
            }
            if (data1.id !== void 0) {
              let data2 = data1.id;
              if (typeof data2 === "string") {
                if (!pattern5.test(data2)) {
                  const err10 = { instancePath: instancePath + "/skillSelection/id", schemaPath: "#/definitions/BrowserSkillSelection/properties/id/pattern", keyword: "pattern", params: { pattern: "^(?:global|project):(?=[a-z0-9-]{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$" }, message: 'must match pattern "^(?:global|project):(?=[a-z0-9-]{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$"' };
                  if (vErrors === null) {
                    vErrors = [err10];
                  } else {
                    vErrors.push(err10);
                  }
                  errors++;
                }
              } else {
                const err11 = { instancePath: instancePath + "/skillSelection/id", schemaPath: "#/definitions/BrowserSkillSelection/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err11];
                } else {
                  vErrors.push(err11);
                }
                errors++;
              }
            }
            if (data1.version !== void 0) {
              let data3 = data1.version;
              if (typeof data3 === "string") {
                if (!pattern4.test(data3)) {
                  const err12 = { instancePath: instancePath + "/skillSelection/version", schemaPath: "#/definitions/BrowserSkillSelection/properties/version/pattern", keyword: "pattern", params: { pattern: "^[0-9a-f]{64}$" }, message: 'must match pattern "^[0-9a-f]{64}$"' };
                  if (vErrors === null) {
                    vErrors = [err12];
                  } else {
                    vErrors.push(err12);
                  }
                  errors++;
                }
              } else {
                const err13 = { instancePath: instancePath + "/skillSelection/version", schemaPath: "#/definitions/BrowserSkillSelection/properties/version/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err13];
                } else {
                  vErrors.push(err13);
                }
                errors++;
              }
            }
          } else {
            const err14 = { instancePath: instancePath + "/skillSelection", schemaPath: "#/definitions/BrowserSkillSelection/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err14];
            } else {
              vErrors.push(err14);
            }
            errors++;
          }
          var _valid1 = _errs8 === errors;
          valid2 = valid2 || _valid1;
          if (!valid2) {
            const _errs16 = errors;
            if (data1 !== null) {
              const err15 = { instancePath: instancePath + "/skillSelection", schemaPath: "#/anyOf/0/properties/skillSelection/anyOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
              if (vErrors === null) {
                vErrors = [err15];
              } else {
                vErrors.push(err15);
              }
              errors++;
            }
            var _valid1 = _errs16 === errors;
            valid2 = valid2 || _valid1;
          }
          if (!valid2) {
            const err16 = { instancePath: instancePath + "/skillSelection", schemaPath: "#/anyOf/0/properties/skillSelection/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
            if (vErrors === null) {
              vErrors = [err16];
            } else {
              vErrors.push(err16);
            }
            errors++;
          } else {
            errors = _errs7;
            if (vErrors !== null) {
              if (_errs7) {
                vErrors.length = _errs7;
              } else {
                vErrors = null;
              }
            }
          }
        }
        if (data.reasoningEffort !== void 0) {
          let data4 = data.reasoningEffort;
          if (typeof data4 !== "string") {
            const err17 = { instancePath: instancePath + "/reasoningEffort", schemaPath: "#/definitions/BrowserReasoningEffort/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err17];
            } else {
              vErrors.push(err17);
            }
            errors++;
          }
          if (!(data4 === "none" || data4 === "low" || data4 === "medium" || data4 === "high" || data4 === "xhigh" || data4 === "max")) {
            const err18 = { instancePath: instancePath + "/reasoningEffort", schemaPath: "#/definitions/BrowserReasoningEffort/enum", keyword: "enum", params: { allowedValues: schema15.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err18];
            } else {
              vErrors.push(err18);
            }
            errors++;
          }
        }
        if (data.delivery !== void 0) {
          let data5 = data.delivery;
          if (typeof data5 !== "string") {
            const err19 = { instancePath: instancePath + "/delivery", schemaPath: "#/anyOf/0/properties/delivery/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err19];
            } else {
              vErrors.push(err19);
            }
            errors++;
          }
          if ("queue" !== data5) {
            const err20 = { instancePath: instancePath + "/delivery", schemaPath: "#/anyOf/0/properties/delivery/const", keyword: "const", params: { allowedValue: "queue" }, message: "must be equal to constant" };
            if (vErrors === null) {
              vErrors = [err20];
            } else {
              vErrors.push(err20);
            }
            errors++;
          }
        }
        if (data.inputId !== void 0) {
          let data6 = data.inputId;
          if (typeof data6 === "string") {
            if (!pattern0.test(data6)) {
              const err21 = { instancePath: instancePath + "/inputId", schemaPath: "#/anyOf/0/properties/inputId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err21];
              } else {
                vErrors.push(err21);
              }
              errors++;
            }
          } else {
            const err22 = { instancePath: instancePath + "/inputId", schemaPath: "#/anyOf/0/properties/inputId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err22];
            } else {
              vErrors.push(err22);
            }
            errors++;
          }
        }
        if (data.content !== void 0) {
          let data7 = data.content;
          if (typeof data7 === "string") {
            if (!pattern0.test(data7)) {
              const err23 = { instancePath: instancePath + "/content", schemaPath: "#/anyOf/0/properties/content/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err23];
              } else {
                vErrors.push(err23);
              }
              errors++;
            }
          } else {
            const err24 = { instancePath: instancePath + "/content", schemaPath: "#/anyOf/0/properties/content/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err24];
            } else {
              vErrors.push(err24);
            }
            errors++;
          }
        }
        if (data.textAttachments !== void 0) {
          let data8 = data.textAttachments;
          if (Array.isArray(data8)) {
            if (data8.length > 4) {
              const err25 = { instancePath: instancePath + "/textAttachments", schemaPath: "#/anyOf/0/properties/textAttachments/maxItems", keyword: "maxItems", params: { limit: 4 }, message: "must NOT have more than 4 items" };
              if (vErrors === null) {
                vErrors = [err25];
              } else {
                vErrors.push(err25);
              }
              errors++;
            }
            const len0 = data8.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data9 = data8[i0];
              const _errs31 = errors;
              let valid9 = false;
              const _errs32 = errors;
              if (data9 && typeof data9 == "object" && !Array.isArray(data9)) {
                if (data9.kind === void 0) {
                  const err26 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                  if (vErrors === null) {
                    vErrors = [err26];
                  } else {
                    vErrors.push(err26);
                  }
                  errors++;
                }
                if (data9.name === void 0) {
                  const err27 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                  if (vErrors === null) {
                    vErrors = [err27];
                  } else {
                    vErrors.push(err27);
                  }
                  errors++;
                }
                if (data9.text === void 0) {
                  const err28 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/required", keyword: "required", params: { missingProperty: "text" }, message: "must have required property 'text'" };
                  if (vErrors === null) {
                    vErrors = [err28];
                  } else {
                    vErrors.push(err28);
                  }
                  errors++;
                }
                for (const key2 in data9) {
                  if (!(key2 === "kind" || key2 === "name" || key2 === "text")) {
                    const err29 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err29];
                    } else {
                      vErrors.push(err29);
                    }
                    errors++;
                  }
                }
                if (data9.kind !== void 0) {
                  let data10 = data9.kind;
                  if (typeof data10 !== "string") {
                    const err30 = { instancePath: instancePath + "/textAttachments/" + i0 + "/kind", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err30];
                    } else {
                      vErrors.push(err30);
                    }
                    errors++;
                  }
                  if ("upload" !== data10) {
                    const err31 = { instancePath: instancePath + "/textAttachments/" + i0 + "/kind", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/properties/kind/const", keyword: "const", params: { allowedValue: "upload" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err31];
                    } else {
                      vErrors.push(err31);
                    }
                    errors++;
                  }
                }
                if (data9.name !== void 0) {
                  let data11 = data9.name;
                  if (typeof data11 === "string") {
                    if (func3(data11) > 255) {
                      const err32 = { instancePath: instancePath + "/textAttachments/" + i0 + "/name", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/properties/name/maxLength", keyword: "maxLength", params: { limit: 255 }, message: "must NOT have more than 255 characters" };
                      if (vErrors === null) {
                        vErrors = [err32];
                      } else {
                        vErrors.push(err32);
                      }
                      errors++;
                    }
                    if (!pattern0.test(data11)) {
                      const err33 = { instancePath: instancePath + "/textAttachments/" + i0 + "/name", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/properties/name/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err33];
                      } else {
                        vErrors.push(err33);
                      }
                      errors++;
                    }
                  } else {
                    const err34 = { instancePath: instancePath + "/textAttachments/" + i0 + "/name", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err34];
                    } else {
                      vErrors.push(err34);
                    }
                    errors++;
                  }
                }
                if (data9.text !== void 0) {
                  let data12 = data9.text;
                  if (typeof data12 === "string") {
                    if (func3(data12) > 32768) {
                      const err35 = { instancePath: instancePath + "/textAttachments/" + i0 + "/text", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/properties/text/maxLength", keyword: "maxLength", params: { limit: 32768 }, message: "must NOT have more than 32768 characters" };
                      if (vErrors === null) {
                        vErrors = [err35];
                      } else {
                        vErrors.push(err35);
                      }
                      errors++;
                    }
                  } else {
                    const err36 = { instancePath: instancePath + "/textAttachments/" + i0 + "/text", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/properties/text/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err36];
                    } else {
                      vErrors.push(err36);
                    }
                    errors++;
                  }
                }
              } else {
                const err37 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err37];
                } else {
                  vErrors.push(err37);
                }
                errors++;
              }
              var _valid2 = _errs32 === errors;
              valid9 = valid9 || _valid2;
              if (!valid9) {
                const _errs41 = errors;
                if (data9 && typeof data9 == "object" && !Array.isArray(data9)) {
                  if (data9.kind === void 0) {
                    const err38 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                    if (vErrors === null) {
                      vErrors = [err38];
                    } else {
                      vErrors.push(err38);
                    }
                    errors++;
                  }
                  if (data9.name === void 0) {
                    const err39 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                    if (vErrors === null) {
                      vErrors = [err39];
                    } else {
                      vErrors.push(err39);
                    }
                    errors++;
                  }
                  if (data9.path === void 0) {
                    const err40 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/required", keyword: "required", params: { missingProperty: "path" }, message: "must have required property 'path'" };
                    if (vErrors === null) {
                      vErrors = [err40];
                    } else {
                      vErrors.push(err40);
                    }
                    errors++;
                  }
                  if (data9.startLine === void 0) {
                    const err41 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/required", keyword: "required", params: { missingProperty: "startLine" }, message: "must have required property 'startLine'" };
                    if (vErrors === null) {
                      vErrors = [err41];
                    } else {
                      vErrors.push(err41);
                    }
                    errors++;
                  }
                  if (data9.endLine === void 0) {
                    const err42 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/required", keyword: "required", params: { missingProperty: "endLine" }, message: "must have required property 'endLine'" };
                    if (vErrors === null) {
                      vErrors = [err42];
                    } else {
                      vErrors.push(err42);
                    }
                    errors++;
                  }
                  if (data9.text === void 0) {
                    const err43 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/required", keyword: "required", params: { missingProperty: "text" }, message: "must have required property 'text'" };
                    if (vErrors === null) {
                      vErrors = [err43];
                    } else {
                      vErrors.push(err43);
                    }
                    errors++;
                  }
                  for (const key3 in data9) {
                    if (!(key3 === "kind" || key3 === "name" || key3 === "path" || key3 === "startLine" || key3 === "endLine" || key3 === "text")) {
                      const err44 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err44];
                      } else {
                        vErrors.push(err44);
                      }
                      errors++;
                    }
                  }
                  if (data9.kind !== void 0) {
                    let data13 = data9.kind;
                    if (typeof data13 !== "string") {
                      const err45 = { instancePath: instancePath + "/textAttachments/" + i0 + "/kind", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err45];
                      } else {
                        vErrors.push(err45);
                      }
                      errors++;
                    }
                    if ("selection" !== data13) {
                      const err46 = { instancePath: instancePath + "/textAttachments/" + i0 + "/kind", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/kind/const", keyword: "const", params: { allowedValue: "selection" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err46];
                      } else {
                        vErrors.push(err46);
                      }
                      errors++;
                    }
                  }
                  if (data9.name !== void 0) {
                    let data14 = data9.name;
                    if (typeof data14 === "string") {
                      if (func3(data14) > 255) {
                        const err47 = { instancePath: instancePath + "/textAttachments/" + i0 + "/name", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/name/maxLength", keyword: "maxLength", params: { limit: 255 }, message: "must NOT have more than 255 characters" };
                        if (vErrors === null) {
                          vErrors = [err47];
                        } else {
                          vErrors.push(err47);
                        }
                        errors++;
                      }
                      if (!pattern0.test(data14)) {
                        const err48 = { instancePath: instancePath + "/textAttachments/" + i0 + "/name", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/name/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                        if (vErrors === null) {
                          vErrors = [err48];
                        } else {
                          vErrors.push(err48);
                        }
                        errors++;
                      }
                    } else {
                      const err49 = { instancePath: instancePath + "/textAttachments/" + i0 + "/name", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err49];
                      } else {
                        vErrors.push(err49);
                      }
                      errors++;
                    }
                  }
                  if (data9.path !== void 0) {
                    let data15 = data9.path;
                    if (typeof data15 === "string") {
                      if (func3(data15) > 1024) {
                        const err50 = { instancePath: instancePath + "/textAttachments/" + i0 + "/path", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/path/maxLength", keyword: "maxLength", params: { limit: 1024 }, message: "must NOT have more than 1024 characters" };
                        if (vErrors === null) {
                          vErrors = [err50];
                        } else {
                          vErrors.push(err50);
                        }
                        errors++;
                      }
                      if (!pattern0.test(data15)) {
                        const err51 = { instancePath: instancePath + "/textAttachments/" + i0 + "/path", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/path/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                        if (vErrors === null) {
                          vErrors = [err51];
                        } else {
                          vErrors.push(err51);
                        }
                        errors++;
                      }
                    } else {
                      const err52 = { instancePath: instancePath + "/textAttachments/" + i0 + "/path", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/path/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err52];
                      } else {
                        vErrors.push(err52);
                      }
                      errors++;
                    }
                  }
                  if (data9.startLine !== void 0) {
                    let data16 = data9.startLine;
                    if (typeof data16 == "number" && isFinite(data16)) {
                      if (data16 > 1e7 || isNaN(data16)) {
                        const err53 = { instancePath: instancePath + "/textAttachments/" + i0 + "/startLine", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/startLine/maximum", keyword: "maximum", params: { comparison: "<=", limit: 1e7 }, message: "must be <= 10000000" };
                        if (vErrors === null) {
                          vErrors = [err53];
                        } else {
                          vErrors.push(err53);
                        }
                        errors++;
                      }
                      if (data16 < 1 || isNaN(data16)) {
                        const err54 = { instancePath: instancePath + "/textAttachments/" + i0 + "/startLine", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/startLine/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
                        if (vErrors === null) {
                          vErrors = [err54];
                        } else {
                          vErrors.push(err54);
                        }
                        errors++;
                      }
                    } else {
                      const err55 = { instancePath: instancePath + "/textAttachments/" + i0 + "/startLine", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/startLine/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                      if (vErrors === null) {
                        vErrors = [err55];
                      } else {
                        vErrors.push(err55);
                      }
                      errors++;
                    }
                  }
                  if (data9.endLine !== void 0) {
                    let data17 = data9.endLine;
                    if (typeof data17 == "number" && isFinite(data17)) {
                      if (data17 > 1e7 || isNaN(data17)) {
                        const err56 = { instancePath: instancePath + "/textAttachments/" + i0 + "/endLine", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/endLine/maximum", keyword: "maximum", params: { comparison: "<=", limit: 1e7 }, message: "must be <= 10000000" };
                        if (vErrors === null) {
                          vErrors = [err56];
                        } else {
                          vErrors.push(err56);
                        }
                        errors++;
                      }
                      if (data17 < 1 || isNaN(data17)) {
                        const err57 = { instancePath: instancePath + "/textAttachments/" + i0 + "/endLine", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/endLine/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
                        if (vErrors === null) {
                          vErrors = [err57];
                        } else {
                          vErrors.push(err57);
                        }
                        errors++;
                      }
                    } else {
                      const err58 = { instancePath: instancePath + "/textAttachments/" + i0 + "/endLine", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/endLine/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                      if (vErrors === null) {
                        vErrors = [err58];
                      } else {
                        vErrors.push(err58);
                      }
                      errors++;
                    }
                  }
                  if (data9.text !== void 0) {
                    let data18 = data9.text;
                    if (typeof data18 === "string") {
                      if (func3(data18) > 32768) {
                        const err59 = { instancePath: instancePath + "/textAttachments/" + i0 + "/text", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/text/maxLength", keyword: "maxLength", params: { limit: 32768 }, message: "must NOT have more than 32768 characters" };
                        if (vErrors === null) {
                          vErrors = [err59];
                        } else {
                          vErrors.push(err59);
                        }
                        errors++;
                      }
                    } else {
                      const err60 = { instancePath: instancePath + "/textAttachments/" + i0 + "/text", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/text/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err60];
                      } else {
                        vErrors.push(err60);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err61 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err61];
                  } else {
                    vErrors.push(err61);
                  }
                  errors++;
                }
                var _valid2 = _errs41 === errors;
                valid9 = valid9 || _valid2;
                if (!valid9) {
                  const _errs56 = errors;
                  if (data9 && typeof data9 == "object" && !Array.isArray(data9)) {
                    if (data9.kind === void 0) {
                      const err62 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                      if (vErrors === null) {
                        vErrors = [err62];
                      } else {
                        vErrors.push(err62);
                      }
                      errors++;
                    }
                    if (data9.path === void 0) {
                      const err63 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/required", keyword: "required", params: { missingProperty: "path" }, message: "must have required property 'path'" };
                      if (vErrors === null) {
                        vErrors = [err63];
                      } else {
                        vErrors.push(err63);
                      }
                      errors++;
                    }
                    if (data9.digest === void 0) {
                      const err64 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/required", keyword: "required", params: { missingProperty: "digest" }, message: "must have required property 'digest'" };
                      if (vErrors === null) {
                        vErrors = [err64];
                      } else {
                        vErrors.push(err64);
                      }
                      errors++;
                    }
                    for (const key4 in data9) {
                      if (!(key4 === "kind" || key4 === "path" || key4 === "digest")) {
                        const err65 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key4 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err65];
                        } else {
                          vErrors.push(err65);
                        }
                        errors++;
                      }
                    }
                    if (data9.kind !== void 0) {
                      let data19 = data9.kind;
                      if (typeof data19 !== "string") {
                        const err66 = { instancePath: instancePath + "/textAttachments/" + i0 + "/kind", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err66];
                        } else {
                          vErrors.push(err66);
                        }
                        errors++;
                      }
                      if ("workspace-file" !== data19) {
                        const err67 = { instancePath: instancePath + "/textAttachments/" + i0 + "/kind", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/properties/kind/const", keyword: "const", params: { allowedValue: "workspace-file" }, message: "must be equal to constant" };
                        if (vErrors === null) {
                          vErrors = [err67];
                        } else {
                          vErrors.push(err67);
                        }
                        errors++;
                      }
                    }
                    if (data9.path !== void 0) {
                      let data20 = data9.path;
                      if (typeof data20 === "string") {
                        if (func3(data20) > 1024) {
                          const err68 = { instancePath: instancePath + "/textAttachments/" + i0 + "/path", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/properties/path/maxLength", keyword: "maxLength", params: { limit: 1024 }, message: "must NOT have more than 1024 characters" };
                          if (vErrors === null) {
                            vErrors = [err68];
                          } else {
                            vErrors.push(err68);
                          }
                          errors++;
                        }
                        if (!pattern0.test(data20)) {
                          const err69 = { instancePath: instancePath + "/textAttachments/" + i0 + "/path", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/properties/path/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                          if (vErrors === null) {
                            vErrors = [err69];
                          } else {
                            vErrors.push(err69);
                          }
                          errors++;
                        }
                      } else {
                        const err70 = { instancePath: instancePath + "/textAttachments/" + i0 + "/path", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/properties/path/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err70];
                        } else {
                          vErrors.push(err70);
                        }
                        errors++;
                      }
                    }
                    if (data9.digest !== void 0) {
                      let data21 = data9.digest;
                      if (typeof data21 === "string") {
                        if (!pattern4.test(data21)) {
                          const err71 = { instancePath: instancePath + "/textAttachments/" + i0 + "/digest", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/properties/digest/pattern", keyword: "pattern", params: { pattern: "^[0-9a-f]{64}$" }, message: 'must match pattern "^[0-9a-f]{64}$"' };
                          if (vErrors === null) {
                            vErrors = [err71];
                          } else {
                            vErrors.push(err71);
                          }
                          errors++;
                        }
                      } else {
                        const err72 = { instancePath: instancePath + "/textAttachments/" + i0 + "/digest", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/properties/digest/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err72];
                        } else {
                          vErrors.push(err72);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err73 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err73];
                    } else {
                      vErrors.push(err73);
                    }
                    errors++;
                  }
                  var _valid2 = _errs56 === errors;
                  valid9 = valid9 || _valid2;
                }
              }
              if (!valid9) {
                const err74 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                if (vErrors === null) {
                  vErrors = [err74];
                } else {
                  vErrors.push(err74);
                }
                errors++;
              } else {
                errors = _errs31;
                if (vErrors !== null) {
                  if (_errs31) {
                    vErrors.length = _errs31;
                  } else {
                    vErrors = null;
                  }
                }
              }
            }
          } else {
            const err75 = { instancePath: instancePath + "/textAttachments", schemaPath: "#/anyOf/0/properties/textAttachments/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err75];
            } else {
              vErrors.push(err75);
            }
            errors++;
          }
        }
        if (data.runId !== void 0) {
          let data22 = data.runId;
          if (typeof data22 === "string") {
            if (!pattern0.test(data22)) {
              const err76 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/0/properties/runId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err76];
              } else {
                vErrors.push(err76);
              }
              errors++;
            }
          } else {
            const err77 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/0/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err77];
            } else {
              vErrors.push(err77);
            }
            errors++;
          }
        }
      } else {
        const err78 = { instancePath, schemaPath: "#/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err78];
        } else {
          vErrors.push(err78);
        }
        errors++;
      }
      var _valid0 = _errs1 === errors;
      valid0 = valid0 || _valid0;
      if (!valid0) {
        const _errs67 = errors;
        if (data && typeof data == "object" && !Array.isArray(data)) {
          if (data.kind === void 0) {
            const err79 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
            if (vErrors === null) {
              vErrors = [err79];
            } else {
              vErrors.push(err79);
            }
            errors++;
          }
          if (data.inputId === void 0) {
            const err80 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "inputId" }, message: "must have required property 'inputId'" };
            if (vErrors === null) {
              vErrors = [err80];
            } else {
              vErrors.push(err80);
            }
            errors++;
          }
          if (data.content === void 0) {
            const err81 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "content" }, message: "must have required property 'content'" };
            if (vErrors === null) {
              vErrors = [err81];
            } else {
              vErrors.push(err81);
            }
            errors++;
          }
          for (const key5 in data) {
            if (!(key5 === "kind" || key5 === "inputId" || key5 === "content")) {
              const err82 = { instancePath, schemaPath: "#/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key5 }, message: "must NOT have additional properties" };
              if (vErrors === null) {
                vErrors = [err82];
              } else {
                vErrors.push(err82);
              }
              errors++;
            }
          }
          if (data.kind !== void 0) {
            let data23 = data.kind;
            if (typeof data23 !== "string") {
              const err83 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/1/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err83];
              } else {
                vErrors.push(err83);
              }
              errors++;
            }
            if ("spec" !== data23) {
              const err84 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/1/properties/kind/const", keyword: "const", params: { allowedValue: "spec" }, message: "must be equal to constant" };
              if (vErrors === null) {
                vErrors = [err84];
              } else {
                vErrors.push(err84);
              }
              errors++;
            }
          }
          if (data.inputId !== void 0) {
            let data24 = data.inputId;
            if (typeof data24 === "string") {
              if (!pattern0.test(data24)) {
                const err85 = { instancePath: instancePath + "/inputId", schemaPath: "#/anyOf/1/properties/inputId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                if (vErrors === null) {
                  vErrors = [err85];
                } else {
                  vErrors.push(err85);
                }
                errors++;
              }
            } else {
              const err86 = { instancePath: instancePath + "/inputId", schemaPath: "#/anyOf/1/properties/inputId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err86];
              } else {
                vErrors.push(err86);
              }
              errors++;
            }
          }
          if (data.content !== void 0) {
            let data25 = data.content;
            if (typeof data25 === "string") {
              if (!pattern0.test(data25)) {
                const err87 = { instancePath: instancePath + "/content", schemaPath: "#/anyOf/1/properties/content/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                if (vErrors === null) {
                  vErrors = [err87];
                } else {
                  vErrors.push(err87);
                }
                errors++;
              }
            } else {
              const err88 = { instancePath: instancePath + "/content", schemaPath: "#/anyOf/1/properties/content/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err88];
              } else {
                vErrors.push(err88);
              }
              errors++;
            }
          }
        } else {
          const err89 = { instancePath, schemaPath: "#/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err89];
          } else {
            vErrors.push(err89);
          }
          errors++;
        }
        var _valid0 = _errs67 === errors;
        valid0 = valid0 || _valid0;
        if (!valid0) {
          const _errs76 = errors;
          if (data && typeof data == "object" && !Array.isArray(data)) {
            if (data.kind === void 0) {
              const err90 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
              if (vErrors === null) {
                vErrors = [err90];
              } else {
                vErrors.push(err90);
              }
              errors++;
            }
            if (data.inputId === void 0) {
              const err91 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "inputId" }, message: "must have required property 'inputId'" };
              if (vErrors === null) {
                vErrors = [err91];
              } else {
                vErrors.push(err91);
              }
              errors++;
            }
            if (data.runId === void 0) {
              const err92 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
              if (vErrors === null) {
                vErrors = [err92];
              } else {
                vErrors.push(err92);
              }
              errors++;
            }
            if (data.content === void 0) {
              const err93 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "content" }, message: "must have required property 'content'" };
              if (vErrors === null) {
                vErrors = [err93];
              } else {
                vErrors.push(err93);
              }
              errors++;
            }
            for (const key6 in data) {
              if (!(key6 === "kind" || key6 === "inputId" || key6 === "runId" || key6 === "content" || key6 === "queueBinding")) {
                const err94 = { instancePath, schemaPath: "#/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key6 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err94];
                } else {
                  vErrors.push(err94);
                }
                errors++;
              }
            }
            if (data.kind !== void 0) {
              let data26 = data.kind;
              if (typeof data26 !== "string") {
                const err95 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/2/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err95];
                } else {
                  vErrors.push(err95);
                }
                errors++;
              }
              if ("steer" !== data26) {
                const err96 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/2/properties/kind/const", keyword: "const", params: { allowedValue: "steer" }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err96];
                } else {
                  vErrors.push(err96);
                }
                errors++;
              }
            }
            if (data.inputId !== void 0) {
              let data27 = data.inputId;
              if (typeof data27 === "string") {
                if (!pattern0.test(data27)) {
                  const err97 = { instancePath: instancePath + "/inputId", schemaPath: "#/anyOf/2/properties/inputId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                  if (vErrors === null) {
                    vErrors = [err97];
                  } else {
                    vErrors.push(err97);
                  }
                  errors++;
                }
              } else {
                const err98 = { instancePath: instancePath + "/inputId", schemaPath: "#/anyOf/2/properties/inputId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err98];
                } else {
                  vErrors.push(err98);
                }
                errors++;
              }
            }
            if (data.runId !== void 0) {
              let data28 = data.runId;
              if (typeof data28 === "string") {
                if (!pattern0.test(data28)) {
                  const err99 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/2/properties/runId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                  if (vErrors === null) {
                    vErrors = [err99];
                  } else {
                    vErrors.push(err99);
                  }
                  errors++;
                }
              } else {
                const err100 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/2/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err100];
                } else {
                  vErrors.push(err100);
                }
                errors++;
              }
            }
            if (data.content !== void 0) {
              let data29 = data.content;
              if (typeof data29 === "string") {
                if (!pattern0.test(data29)) {
                  const err101 = { instancePath: instancePath + "/content", schemaPath: "#/anyOf/2/properties/content/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                  if (vErrors === null) {
                    vErrors = [err101];
                  } else {
                    vErrors.push(err101);
                  }
                  errors++;
                }
              } else {
                const err102 = { instancePath: instancePath + "/content", schemaPath: "#/anyOf/2/properties/content/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err102];
                } else {
                  vErrors.push(err102);
                }
                errors++;
              }
            }
            if (data.queueBinding !== void 0) {
              let data30 = data.queueBinding;
              if (data30 && typeof data30 == "object" && !Array.isArray(data30)) {
                if (data30.messageId === void 0) {
                  const err103 = { instancePath: instancePath + "/queueBinding", schemaPath: "#/definitions/BrowserQueueBinding/required", keyword: "required", params: { missingProperty: "messageId" }, message: "must have required property 'messageId'" };
                  if (vErrors === null) {
                    vErrors = [err103];
                  } else {
                    vErrors.push(err103);
                  }
                  errors++;
                }
                if (data30.queueRevision === void 0) {
                  const err104 = { instancePath: instancePath + "/queueBinding", schemaPath: "#/definitions/BrowserQueueBinding/required", keyword: "required", params: { missingProperty: "queueRevision" }, message: "must have required property 'queueRevision'" };
                  if (vErrors === null) {
                    vErrors = [err104];
                  } else {
                    vErrors.push(err104);
                  }
                  errors++;
                }
                for (const key7 in data30) {
                  if (!(key7 === "messageId" || key7 === "queueRevision")) {
                    const err105 = { instancePath: instancePath + "/queueBinding", schemaPath: "#/definitions/BrowserQueueBinding/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key7 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err105];
                    } else {
                      vErrors.push(err105);
                    }
                    errors++;
                  }
                }
                if (data30.messageId !== void 0) {
                  let data31 = data30.messageId;
                  if (typeof data31 === "string") {
                    if (!pattern0.test(data31)) {
                      const err106 = { instancePath: instancePath + "/queueBinding/messageId", schemaPath: "#/definitions/BrowserQueueBinding/properties/messageId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err106];
                      } else {
                        vErrors.push(err106);
                      }
                      errors++;
                    }
                  } else {
                    const err107 = { instancePath: instancePath + "/queueBinding/messageId", schemaPath: "#/definitions/BrowserQueueBinding/properties/messageId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err107];
                    } else {
                      vErrors.push(err107);
                    }
                    errors++;
                  }
                }
                if (data30.queueRevision !== void 0) {
                  let data32 = data30.queueRevision;
                  if (!(typeof data32 == "number" && (!(data32 % 1) && !isNaN(data32)) && isFinite(data32))) {
                    const err108 = { instancePath: instancePath + "/queueBinding/queueRevision", schemaPath: "#/definitions/BrowserQueueBinding/properties/queueRevision/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                    if (vErrors === null) {
                      vErrors = [err108];
                    } else {
                      vErrors.push(err108);
                    }
                    errors++;
                  }
                  if (typeof data32 == "number" && isFinite(data32)) {
                    if (data32 > 9007199254740991 || isNaN(data32)) {
                      const err109 = { instancePath: instancePath + "/queueBinding/queueRevision", schemaPath: "#/definitions/BrowserQueueBinding/properties/queueRevision/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                      if (vErrors === null) {
                        vErrors = [err109];
                      } else {
                        vErrors.push(err109);
                      }
                      errors++;
                    }
                    if (data32 < 0 || isNaN(data32)) {
                      const err110 = { instancePath: instancePath + "/queueBinding/queueRevision", schemaPath: "#/definitions/BrowserQueueBinding/properties/queueRevision/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
                      if (vErrors === null) {
                        vErrors = [err110];
                      } else {
                        vErrors.push(err110);
                      }
                      errors++;
                    }
                  }
                }
              } else {
                const err111 = { instancePath: instancePath + "/queueBinding", schemaPath: "#/definitions/BrowserQueueBinding/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err111];
                } else {
                  vErrors.push(err111);
                }
                errors++;
              }
            }
          } else {
            const err112 = { instancePath, schemaPath: "#/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err112];
            } else {
              vErrors.push(err112);
            }
            errors++;
          }
          var _valid0 = _errs76 === errors;
          valid0 = valid0 || _valid0;
          if (!valid0) {
            const _errs95 = errors;
            if (data && typeof data == "object" && !Array.isArray(data)) {
              if (data.kind === void 0) {
                const err113 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                if (vErrors === null) {
                  vErrors = [err113];
                } else {
                  vErrors.push(err113);
                }
                errors++;
              }
              if (data.inputId === void 0) {
                const err114 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "inputId" }, message: "must have required property 'inputId'" };
                if (vErrors === null) {
                  vErrors = [err114];
                } else {
                  vErrors.push(err114);
                }
                errors++;
              }
              if (data.runId === void 0) {
                const err115 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                if (vErrors === null) {
                  vErrors = [err115];
                } else {
                  vErrors.push(err115);
                }
                errors++;
              }
              for (const key8 in data) {
                if (!(key8 === "kind" || key8 === "inputId" || key8 === "runId")) {
                  const err116 = { instancePath, schemaPath: "#/anyOf/3/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key8 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err116];
                  } else {
                    vErrors.push(err116);
                  }
                  errors++;
                }
              }
              if (data.kind !== void 0) {
                let data33 = data.kind;
                if (typeof data33 !== "string") {
                  const err117 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/3/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err117];
                  } else {
                    vErrors.push(err117);
                  }
                  errors++;
                }
                if ("interrupt" !== data33) {
                  const err118 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/3/properties/kind/const", keyword: "const", params: { allowedValue: "interrupt" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err118];
                  } else {
                    vErrors.push(err118);
                  }
                  errors++;
                }
              }
              if (data.inputId !== void 0) {
                let data34 = data.inputId;
                if (typeof data34 === "string") {
                  if (!pattern0.test(data34)) {
                    const err119 = { instancePath: instancePath + "/inputId", schemaPath: "#/anyOf/3/properties/inputId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                    if (vErrors === null) {
                      vErrors = [err119];
                    } else {
                      vErrors.push(err119);
                    }
                    errors++;
                  }
                } else {
                  const err120 = { instancePath: instancePath + "/inputId", schemaPath: "#/anyOf/3/properties/inputId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err120];
                  } else {
                    vErrors.push(err120);
                  }
                  errors++;
                }
              }
              if (data.runId !== void 0) {
                let data35 = data.runId;
                if (typeof data35 === "string") {
                  if (!pattern0.test(data35)) {
                    const err121 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/3/properties/runId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                    if (vErrors === null) {
                      vErrors = [err121];
                    } else {
                      vErrors.push(err121);
                    }
                    errors++;
                  }
                } else {
                  const err122 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/3/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err122];
                  } else {
                    vErrors.push(err122);
                  }
                  errors++;
                }
              }
            } else {
              const err123 = { instancePath, schemaPath: "#/anyOf/3/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err123];
              } else {
                vErrors.push(err123);
              }
              errors++;
            }
            var _valid0 = _errs95 === errors;
            valid0 = valid0 || _valid0;
            if (!valid0) {
              const _errs104 = errors;
              if (data && typeof data == "object" && !Array.isArray(data)) {
                if (data.kind === void 0) {
                  const err124 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                  if (vErrors === null) {
                    vErrors = [err124];
                  } else {
                    vErrors.push(err124);
                  }
                  errors++;
                }
                if (data.inputId === void 0) {
                  const err125 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "inputId" }, message: "must have required property 'inputId'" };
                  if (vErrors === null) {
                    vErrors = [err125];
                  } else {
                    vErrors.push(err125);
                  }
                  errors++;
                }
                if (data.runId === void 0) {
                  const err126 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                  if (vErrors === null) {
                    vErrors = [err126];
                  } else {
                    vErrors.push(err126);
                  }
                  errors++;
                }
                if (data.requestId === void 0) {
                  const err127 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "requestId" }, message: "must have required property 'requestId'" };
                  if (vErrors === null) {
                    vErrors = [err127];
                  } else {
                    vErrors.push(err127);
                  }
                  errors++;
                }
                if (data.response === void 0) {
                  const err128 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "response" }, message: "must have required property 'response'" };
                  if (vErrors === null) {
                    vErrors = [err128];
                  } else {
                    vErrors.push(err128);
                  }
                  errors++;
                }
                for (const key9 in data) {
                  if (!(key9 === "kind" || key9 === "inputId" || key9 === "runId" || key9 === "requestId" || key9 === "response")) {
                    const err129 = { instancePath, schemaPath: "#/anyOf/4/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key9 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err129];
                    } else {
                      vErrors.push(err129);
                    }
                    errors++;
                  }
                }
                if (data.kind !== void 0) {
                  let data36 = data.kind;
                  if (typeof data36 !== "string") {
                    const err130 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/4/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err130];
                    } else {
                      vErrors.push(err130);
                    }
                    errors++;
                  }
                  if ("respond" !== data36) {
                    const err131 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/4/properties/kind/const", keyword: "const", params: { allowedValue: "respond" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err131];
                    } else {
                      vErrors.push(err131);
                    }
                    errors++;
                  }
                }
                if (data.inputId !== void 0) {
                  let data37 = data.inputId;
                  if (typeof data37 === "string") {
                    if (!pattern0.test(data37)) {
                      const err132 = { instancePath: instancePath + "/inputId", schemaPath: "#/anyOf/4/properties/inputId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err132];
                      } else {
                        vErrors.push(err132);
                      }
                      errors++;
                    }
                  } else {
                    const err133 = { instancePath: instancePath + "/inputId", schemaPath: "#/anyOf/4/properties/inputId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err133];
                    } else {
                      vErrors.push(err133);
                    }
                    errors++;
                  }
                }
                if (data.runId !== void 0) {
                  let data38 = data.runId;
                  if (typeof data38 === "string") {
                    if (!pattern0.test(data38)) {
                      const err134 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/4/properties/runId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err134];
                      } else {
                        vErrors.push(err134);
                      }
                      errors++;
                    }
                  } else {
                    const err135 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/4/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err135];
                    } else {
                      vErrors.push(err135);
                    }
                    errors++;
                  }
                }
                if (data.requestId !== void 0) {
                  let data39 = data.requestId;
                  if (typeof data39 === "string") {
                    if (!pattern0.test(data39)) {
                      const err136 = { instancePath: instancePath + "/requestId", schemaPath: "#/anyOf/4/properties/requestId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err136];
                      } else {
                        vErrors.push(err136);
                      }
                      errors++;
                    }
                  } else {
                    const err137 = { instancePath: instancePath + "/requestId", schemaPath: "#/anyOf/4/properties/requestId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err137];
                    } else {
                      vErrors.push(err137);
                    }
                    errors++;
                  }
                }
                if (data.response !== void 0) {
                  if (!validate13(data.response, { instancePath: instancePath + "/response", parentData: data, parentDataProperty: "response", rootData })) {
                    vErrors = vErrors === null ? validate13.errors : vErrors.concat(validate13.errors);
                    errors = vErrors.length;
                  }
                }
              } else {
                const err138 = { instancePath, schemaPath: "#/anyOf/4/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err138];
                } else {
                  vErrors.push(err138);
                }
                errors++;
              }
              var _valid0 = _errs104 === errors;
              valid0 = valid0 || _valid0;
              if (!valid0) {
                const _errs116 = errors;
                if (data && typeof data == "object" && !Array.isArray(data)) {
                  if (data.kind === void 0) {
                    const err139 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                    if (vErrors === null) {
                      vErrors = [err139];
                    } else {
                      vErrors.push(err139);
                    }
                    errors++;
                  }
                  if (data.inputId === void 0) {
                    const err140 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "inputId" }, message: "must have required property 'inputId'" };
                    if (vErrors === null) {
                      vErrors = [err140];
                    } else {
                      vErrors.push(err140);
                    }
                    errors++;
                  }
                  if (data.runId === void 0) {
                    const err141 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                    if (vErrors === null) {
                      vErrors = [err141];
                    } else {
                      vErrors.push(err141);
                    }
                    errors++;
                  }
                  if (data.commitRevision === void 0) {
                    const err142 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "commitRevision" }, message: "must have required property 'commitRevision'" };
                    if (vErrors === null) {
                      vErrors = [err142];
                    } else {
                      vErrors.push(err142);
                    }
                    errors++;
                  }
                  for (const key10 in data) {
                    if (!(key10 === "kind" || key10 === "inputId" || key10 === "runId" || key10 === "commitRevision" || key10 === "content" || key10 === "acknowledgeUnknownEffects")) {
                      const err143 = { instancePath, schemaPath: "#/anyOf/5/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key10 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err143];
                      } else {
                        vErrors.push(err143);
                      }
                      errors++;
                    }
                  }
                  if (data.kind !== void 0) {
                    let data41 = data.kind;
                    if (typeof data41 !== "string") {
                      const err144 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/5/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err144];
                      } else {
                        vErrors.push(err144);
                      }
                      errors++;
                    }
                    if ("resume" !== data41) {
                      const err145 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/5/properties/kind/const", keyword: "const", params: { allowedValue: "resume" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err145];
                      } else {
                        vErrors.push(err145);
                      }
                      errors++;
                    }
                  }
                  if (data.inputId !== void 0) {
                    let data42 = data.inputId;
                    if (typeof data42 === "string") {
                      if (!pattern0.test(data42)) {
                        const err146 = { instancePath: instancePath + "/inputId", schemaPath: "#/anyOf/5/properties/inputId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                        if (vErrors === null) {
                          vErrors = [err146];
                        } else {
                          vErrors.push(err146);
                        }
                        errors++;
                      }
                    } else {
                      const err147 = { instancePath: instancePath + "/inputId", schemaPath: "#/anyOf/5/properties/inputId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err147];
                      } else {
                        vErrors.push(err147);
                      }
                      errors++;
                    }
                  }
                  if (data.runId !== void 0) {
                    let data43 = data.runId;
                    if (typeof data43 === "string") {
                      if (!pattern0.test(data43)) {
                        const err148 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/5/properties/runId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                        if (vErrors === null) {
                          vErrors = [err148];
                        } else {
                          vErrors.push(err148);
                        }
                        errors++;
                      }
                    } else {
                      const err149 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/5/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err149];
                      } else {
                        vErrors.push(err149);
                      }
                      errors++;
                    }
                  }
                  if (data.commitRevision !== void 0) {
                    let data44 = data.commitRevision;
                    if (!(typeof data44 == "number" && (!(data44 % 1) && !isNaN(data44)) && isFinite(data44))) {
                      const err150 = { instancePath: instancePath + "/commitRevision", schemaPath: "#/anyOf/5/properties/commitRevision/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                      if (vErrors === null) {
                        vErrors = [err150];
                      } else {
                        vErrors.push(err150);
                      }
                      errors++;
                    }
                    if (typeof data44 == "number" && isFinite(data44)) {
                      if (data44 > 9007199254740991 || isNaN(data44)) {
                        const err151 = { instancePath: instancePath + "/commitRevision", schemaPath: "#/anyOf/5/properties/commitRevision/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                        if (vErrors === null) {
                          vErrors = [err151];
                        } else {
                          vErrors.push(err151);
                        }
                        errors++;
                      }
                      if (data44 < 0 || isNaN(data44)) {
                        const err152 = { instancePath: instancePath + "/commitRevision", schemaPath: "#/anyOf/5/properties/commitRevision/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
                        if (vErrors === null) {
                          vErrors = [err152];
                        } else {
                          vErrors.push(err152);
                        }
                        errors++;
                      }
                    }
                  }
                  if (data.content !== void 0) {
                    let data45 = data.content;
                    if (typeof data45 === "string") {
                      if (!pattern0.test(data45)) {
                        const err153 = { instancePath: instancePath + "/content", schemaPath: "#/anyOf/5/properties/content/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                        if (vErrors === null) {
                          vErrors = [err153];
                        } else {
                          vErrors.push(err153);
                        }
                        errors++;
                      }
                    } else {
                      const err154 = { instancePath: instancePath + "/content", schemaPath: "#/anyOf/5/properties/content/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err154];
                      } else {
                        vErrors.push(err154);
                      }
                      errors++;
                    }
                  }
                  if (data.acknowledgeUnknownEffects !== void 0) {
                    if (typeof data.acknowledgeUnknownEffects !== "boolean") {
                      const err155 = { instancePath: instancePath + "/acknowledgeUnknownEffects", schemaPath: "#/anyOf/5/properties/acknowledgeUnknownEffects/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                      if (vErrors === null) {
                        vErrors = [err155];
                      } else {
                        vErrors.push(err155);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err156 = { instancePath, schemaPath: "#/anyOf/5/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err156];
                  } else {
                    vErrors.push(err156);
                  }
                  errors++;
                }
                var _valid0 = _errs116 === errors;
                valid0 = valid0 || _valid0;
                if (!valid0) {
                  const _errs131 = errors;
                  if (data && typeof data == "object" && !Array.isArray(data)) {
                    if (data.kind === void 0) {
                      const err157 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                      if (vErrors === null) {
                        vErrors = [err157];
                      } else {
                        vErrors.push(err157);
                      }
                      errors++;
                    }
                    if (data.inputId === void 0) {
                      const err158 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "inputId" }, message: "must have required property 'inputId'" };
                      if (vErrors === null) {
                        vErrors = [err158];
                      } else {
                        vErrors.push(err158);
                      }
                      errors++;
                    }
                    if (data.runId === void 0) {
                      const err159 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                      if (vErrors === null) {
                        vErrors = [err159];
                      } else {
                        vErrors.push(err159);
                      }
                      errors++;
                    }
                    if (data.commitRevision === void 0) {
                      const err160 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "commitRevision" }, message: "must have required property 'commitRevision'" };
                      if (vErrors === null) {
                        vErrors = [err160];
                      } else {
                        vErrors.push(err160);
                      }
                      errors++;
                    }
                    for (const key11 in data) {
                      if (!(key11 === "kind" || key11 === "inputId" || key11 === "runId" || key11 === "commitRevision")) {
                        const err161 = { instancePath, schemaPath: "#/anyOf/6/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key11 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err161];
                        } else {
                          vErrors.push(err161);
                        }
                        errors++;
                      }
                    }
                    if (data.kind !== void 0) {
                      let data47 = data.kind;
                      if (typeof data47 !== "string") {
                        const err162 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/6/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err162];
                        } else {
                          vErrors.push(err162);
                        }
                        errors++;
                      }
                      if ("retry" !== data47) {
                        const err163 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/6/properties/kind/const", keyword: "const", params: { allowedValue: "retry" }, message: "must be equal to constant" };
                        if (vErrors === null) {
                          vErrors = [err163];
                        } else {
                          vErrors.push(err163);
                        }
                        errors++;
                      }
                    }
                    if (data.inputId !== void 0) {
                      let data48 = data.inputId;
                      if (typeof data48 === "string") {
                        if (!pattern0.test(data48)) {
                          const err164 = { instancePath: instancePath + "/inputId", schemaPath: "#/anyOf/6/properties/inputId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                          if (vErrors === null) {
                            vErrors = [err164];
                          } else {
                            vErrors.push(err164);
                          }
                          errors++;
                        }
                      } else {
                        const err165 = { instancePath: instancePath + "/inputId", schemaPath: "#/anyOf/6/properties/inputId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err165];
                        } else {
                          vErrors.push(err165);
                        }
                        errors++;
                      }
                    }
                    if (data.runId !== void 0) {
                      let data49 = data.runId;
                      if (typeof data49 === "string") {
                        if (!pattern0.test(data49)) {
                          const err166 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/6/properties/runId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                          if (vErrors === null) {
                            vErrors = [err166];
                          } else {
                            vErrors.push(err166);
                          }
                          errors++;
                        }
                      } else {
                        const err167 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/6/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err167];
                        } else {
                          vErrors.push(err167);
                        }
                        errors++;
                      }
                    }
                    if (data.commitRevision !== void 0) {
                      let data50 = data.commitRevision;
                      if (!(typeof data50 == "number" && (!(data50 % 1) && !isNaN(data50)) && isFinite(data50))) {
                        const err168 = { instancePath: instancePath + "/commitRevision", schemaPath: "#/anyOf/6/properties/commitRevision/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                        if (vErrors === null) {
                          vErrors = [err168];
                        } else {
                          vErrors.push(err168);
                        }
                        errors++;
                      }
                      if (typeof data50 == "number" && isFinite(data50)) {
                        if (data50 > 9007199254740991 || isNaN(data50)) {
                          const err169 = { instancePath: instancePath + "/commitRevision", schemaPath: "#/anyOf/6/properties/commitRevision/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                          if (vErrors === null) {
                            vErrors = [err169];
                          } else {
                            vErrors.push(err169);
                          }
                          errors++;
                        }
                        if (data50 < 0 || isNaN(data50)) {
                          const err170 = { instancePath: instancePath + "/commitRevision", schemaPath: "#/anyOf/6/properties/commitRevision/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
                          if (vErrors === null) {
                            vErrors = [err170];
                          } else {
                            vErrors.push(err170);
                          }
                          errors++;
                        }
                      }
                    }
                  } else {
                    const err171 = { instancePath, schemaPath: "#/anyOf/6/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err171];
                    } else {
                      vErrors.push(err171);
                    }
                    errors++;
                  }
                  var _valid0 = _errs131 === errors;
                  valid0 = valid0 || _valid0;
                  if (!valid0) {
                    const _errs142 = errors;
                    if (data && typeof data == "object" && !Array.isArray(data)) {
                      if (data.kind === void 0) {
                        const err172 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                        if (vErrors === null) {
                          vErrors = [err172];
                        } else {
                          vErrors.push(err172);
                        }
                        errors++;
                      }
                      if (data.inputId === void 0) {
                        const err173 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "inputId" }, message: "must have required property 'inputId'" };
                        if (vErrors === null) {
                          vErrors = [err173];
                        } else {
                          vErrors.push(err173);
                        }
                        errors++;
                      }
                      if (data.action === void 0) {
                        const err174 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                        if (vErrors === null) {
                          vErrors = [err174];
                        } else {
                          vErrors.push(err174);
                        }
                        errors++;
                      }
                      if (data.queueRevision === void 0) {
                        const err175 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "queueRevision" }, message: "must have required property 'queueRevision'" };
                        if (vErrors === null) {
                          vErrors = [err175];
                        } else {
                          vErrors.push(err175);
                        }
                        errors++;
                      }
                      for (const key12 in data) {
                        if (!(key12 === "kind" || key12 === "inputId" || key12 === "action" || key12 === "queueRevision" || key12 === "messageId")) {
                          const err176 = { instancePath, schemaPath: "#/anyOf/7/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key12 }, message: "must NOT have additional properties" };
                          if (vErrors === null) {
                            vErrors = [err176];
                          } else {
                            vErrors.push(err176);
                          }
                          errors++;
                        }
                      }
                      if (data.kind !== void 0) {
                        let data51 = data.kind;
                        if (typeof data51 !== "string") {
                          const err177 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/7/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err177];
                          } else {
                            vErrors.push(err177);
                          }
                          errors++;
                        }
                        if ("queue_control" !== data51) {
                          const err178 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/7/properties/kind/const", keyword: "const", params: { allowedValue: "queue_control" }, message: "must be equal to constant" };
                          if (vErrors === null) {
                            vErrors = [err178];
                          } else {
                            vErrors.push(err178);
                          }
                          errors++;
                        }
                      }
                      if (data.inputId !== void 0) {
                        let data52 = data.inputId;
                        if (typeof data52 === "string") {
                          if (!pattern0.test(data52)) {
                            const err179 = { instancePath: instancePath + "/inputId", schemaPath: "#/anyOf/7/properties/inputId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                            if (vErrors === null) {
                              vErrors = [err179];
                            } else {
                              vErrors.push(err179);
                            }
                            errors++;
                          }
                        } else {
                          const err180 = { instancePath: instancePath + "/inputId", schemaPath: "#/anyOf/7/properties/inputId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err180];
                          } else {
                            vErrors.push(err180);
                          }
                          errors++;
                        }
                      }
                      if (data.action !== void 0) {
                        let data53 = data.action;
                        if (typeof data53 !== "string") {
                          const err181 = { instancePath: instancePath + "/action", schemaPath: "#/anyOf/7/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err181];
                          } else {
                            vErrors.push(err181);
                          }
                          errors++;
                        }
                        if (!(data53 === "continue" || data53 === "clear" || data53 === "remove")) {
                          const err182 = { instancePath: instancePath + "/action", schemaPath: "#/anyOf/7/properties/action/enum", keyword: "enum", params: { allowedValues: schema16.anyOf[7].properties.action.enum }, message: "must be equal to one of the allowed values" };
                          if (vErrors === null) {
                            vErrors = [err182];
                          } else {
                            vErrors.push(err182);
                          }
                          errors++;
                        }
                      }
                      if (data.queueRevision !== void 0) {
                        let data54 = data.queueRevision;
                        if (!(typeof data54 == "number" && (!(data54 % 1) && !isNaN(data54)) && isFinite(data54))) {
                          const err183 = { instancePath: instancePath + "/queueRevision", schemaPath: "#/anyOf/7/properties/queueRevision/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                          if (vErrors === null) {
                            vErrors = [err183];
                          } else {
                            vErrors.push(err183);
                          }
                          errors++;
                        }
                        if (typeof data54 == "number" && isFinite(data54)) {
                          if (data54 > 9007199254740991 || isNaN(data54)) {
                            const err184 = { instancePath: instancePath + "/queueRevision", schemaPath: "#/anyOf/7/properties/queueRevision/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                            if (vErrors === null) {
                              vErrors = [err184];
                            } else {
                              vErrors.push(err184);
                            }
                            errors++;
                          }
                          if (data54 < 0 || isNaN(data54)) {
                            const err185 = { instancePath: instancePath + "/queueRevision", schemaPath: "#/anyOf/7/properties/queueRevision/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
                            if (vErrors === null) {
                              vErrors = [err185];
                            } else {
                              vErrors.push(err185);
                            }
                            errors++;
                          }
                        }
                      }
                      if (data.messageId !== void 0) {
                        let data55 = data.messageId;
                        if (typeof data55 === "string") {
                          if (!pattern0.test(data55)) {
                            const err186 = { instancePath: instancePath + "/messageId", schemaPath: "#/anyOf/7/properties/messageId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                            if (vErrors === null) {
                              vErrors = [err186];
                            } else {
                              vErrors.push(err186);
                            }
                            errors++;
                          }
                        } else {
                          const err187 = { instancePath: instancePath + "/messageId", schemaPath: "#/anyOf/7/properties/messageId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err187];
                          } else {
                            vErrors.push(err187);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err188 = { instancePath, schemaPath: "#/anyOf/7/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                      if (vErrors === null) {
                        vErrors = [err188];
                      } else {
                        vErrors.push(err188);
                      }
                      errors++;
                    }
                    var _valid0 = _errs142 === errors;
                    valid0 = valid0 || _valid0;
                    if (!valid0) {
                      const _errs155 = errors;
                      if (data && typeof data == "object" && !Array.isArray(data)) {
                        if (data.kind === void 0) {
                          const err189 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                          if (vErrors === null) {
                            vErrors = [err189];
                          } else {
                            vErrors.push(err189);
                          }
                          errors++;
                        }
                        if (data.inputId === void 0) {
                          const err190 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "inputId" }, message: "must have required property 'inputId'" };
                          if (vErrors === null) {
                            vErrors = [err190];
                          } else {
                            vErrors.push(err190);
                          }
                          errors++;
                        }
                        if (data.runId === void 0) {
                          const err191 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                          if (vErrors === null) {
                            vErrors = [err191];
                          } else {
                            vErrors.push(err191);
                          }
                          errors++;
                        }
                        for (const key13 in data) {
                          if (!(key13 === "kind" || key13 === "inputId" || key13 === "runId")) {
                            const err192 = { instancePath, schemaPath: "#/anyOf/8/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key13 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err192];
                            } else {
                              vErrors.push(err192);
                            }
                            errors++;
                          }
                        }
                        if (data.kind !== void 0) {
                          let data56 = data.kind;
                          if (typeof data56 !== "string") {
                            const err193 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/8/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err193];
                            } else {
                              vErrors.push(err193);
                            }
                            errors++;
                          }
                          if ("compact" !== data56) {
                            const err194 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/8/properties/kind/const", keyword: "const", params: { allowedValue: "compact" }, message: "must be equal to constant" };
                            if (vErrors === null) {
                              vErrors = [err194];
                            } else {
                              vErrors.push(err194);
                            }
                            errors++;
                          }
                        }
                        if (data.inputId !== void 0) {
                          let data57 = data.inputId;
                          if (typeof data57 === "string") {
                            if (!pattern0.test(data57)) {
                              const err195 = { instancePath: instancePath + "/inputId", schemaPath: "#/anyOf/8/properties/inputId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                              if (vErrors === null) {
                                vErrors = [err195];
                              } else {
                                vErrors.push(err195);
                              }
                              errors++;
                            }
                          } else {
                            const err196 = { instancePath: instancePath + "/inputId", schemaPath: "#/anyOf/8/properties/inputId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err196];
                            } else {
                              vErrors.push(err196);
                            }
                            errors++;
                          }
                        }
                        if (data.runId !== void 0) {
                          let data58 = data.runId;
                          if (typeof data58 === "string") {
                            if (!pattern0.test(data58)) {
                              const err197 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/8/properties/runId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                              if (vErrors === null) {
                                vErrors = [err197];
                              } else {
                                vErrors.push(err197);
                              }
                              errors++;
                            }
                          } else {
                            const err198 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/8/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err198];
                            } else {
                              vErrors.push(err198);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err199 = { instancePath, schemaPath: "#/anyOf/8/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err199];
                        } else {
                          vErrors.push(err199);
                        }
                        errors++;
                      }
                      var _valid0 = _errs155 === errors;
                      valid0 = valid0 || _valid0;
                    }
                  }
                }
              }
            }
          }
        }
      }
      if (!valid0) {
        const err200 = { instancePath, schemaPath: "#/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
        if (vErrors === null) {
          vErrors = [err200];
        } else {
          vErrors.push(err200);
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
    var wrapper0 = { validate: validate16 };
    function validate16(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      const _errs0 = errors;
      let valid0 = false;
      const _errs1 = errors;
      if (data !== null) {
        const err0 = { instancePath, schemaPath: "#/anyOf/0/type", keyword: "type", params: { type: "null" }, message: "must be null" };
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
        if (typeof data !== "boolean") {
          const err1 = { instancePath, schemaPath: "#/anyOf/1/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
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
          if (!(typeof data == "number" && isFinite(data))) {
            const err2 = { instancePath, schemaPath: "#/anyOf/2/type", keyword: "type", params: { type: "number" }, message: "must be number" };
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
            if (typeof data !== "string") {
              const err3 = { instancePath, schemaPath: "#/anyOf/3/type", keyword: "type", params: { type: "string" }, message: "must be string" };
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
        if (data.kind === void 0) {
          const err0 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.intentId === void 0) {
          const err1 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "intentId" }, message: "must have required property 'intentId'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.goalId === void 0) {
          const err2 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.inputId === void 0) {
          const err3 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "inputId" }, message: "must have required property 'inputId'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        if (data.intent === void 0) {
          const err4 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "intent" }, message: "must have required property 'intent'" };
          if (vErrors === null) {
            vErrors = [err4];
          } else {
            vErrors.push(err4);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!func2.call(schema12.anyOf[0].properties, key0)) {
            const err5 = { instancePath, schemaPath: "#/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
        if (data.kind !== void 0) {
          let data0 = data.kind;
          if (typeof data0 !== "string") {
            const err6 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/0/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
          if ("create_session" !== data0) {
            const err7 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/0/properties/kind/const", keyword: "const", params: { allowedValue: "create_session" }, message: "must be equal to constant" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
        }
        if (data.textAttachments !== void 0) {
          let data1 = data.textAttachments;
          if (Array.isArray(data1)) {
            if (data1.length > 4) {
              const err8 = { instancePath: instancePath + "/textAttachments", schemaPath: "#/anyOf/0/properties/textAttachments/maxItems", keyword: "maxItems", params: { limit: 4 }, message: "must NOT have more than 4 items" };
              if (vErrors === null) {
                vErrors = [err8];
              } else {
                vErrors.push(err8);
              }
              errors++;
            }
            const len0 = data1.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data2 = data1[i0];
              const _errs10 = errors;
              let valid5 = false;
              const _errs11 = errors;
              if (data2 && typeof data2 == "object" && !Array.isArray(data2)) {
                if (data2.kind === void 0) {
                  const err9 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                  if (vErrors === null) {
                    vErrors = [err9];
                  } else {
                    vErrors.push(err9);
                  }
                  errors++;
                }
                if (data2.name === void 0) {
                  const err10 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                  if (vErrors === null) {
                    vErrors = [err10];
                  } else {
                    vErrors.push(err10);
                  }
                  errors++;
                }
                if (data2.text === void 0) {
                  const err11 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/required", keyword: "required", params: { missingProperty: "text" }, message: "must have required property 'text'" };
                  if (vErrors === null) {
                    vErrors = [err11];
                  } else {
                    vErrors.push(err11);
                  }
                  errors++;
                }
                for (const key1 in data2) {
                  if (!(key1 === "kind" || key1 === "name" || key1 === "text")) {
                    const err12 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err12];
                    } else {
                      vErrors.push(err12);
                    }
                    errors++;
                  }
                }
                if (data2.kind !== void 0) {
                  let data3 = data2.kind;
                  if (typeof data3 !== "string") {
                    const err13 = { instancePath: instancePath + "/textAttachments/" + i0 + "/kind", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err13];
                    } else {
                      vErrors.push(err13);
                    }
                    errors++;
                  }
                  if ("upload" !== data3) {
                    const err14 = { instancePath: instancePath + "/textAttachments/" + i0 + "/kind", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/properties/kind/const", keyword: "const", params: { allowedValue: "upload" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err14];
                    } else {
                      vErrors.push(err14);
                    }
                    errors++;
                  }
                }
                if (data2.name !== void 0) {
                  let data4 = data2.name;
                  if (typeof data4 === "string") {
                    if (func3(data4) > 255) {
                      const err15 = { instancePath: instancePath + "/textAttachments/" + i0 + "/name", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/properties/name/maxLength", keyword: "maxLength", params: { limit: 255 }, message: "must NOT have more than 255 characters" };
                      if (vErrors === null) {
                        vErrors = [err15];
                      } else {
                        vErrors.push(err15);
                      }
                      errors++;
                    }
                    if (!pattern0.test(data4)) {
                      const err16 = { instancePath: instancePath + "/textAttachments/" + i0 + "/name", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/properties/name/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err16];
                      } else {
                        vErrors.push(err16);
                      }
                      errors++;
                    }
                  } else {
                    const err17 = { instancePath: instancePath + "/textAttachments/" + i0 + "/name", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err17];
                    } else {
                      vErrors.push(err17);
                    }
                    errors++;
                  }
                }
                if (data2.text !== void 0) {
                  let data5 = data2.text;
                  if (typeof data5 === "string") {
                    if (func3(data5) > 32768) {
                      const err18 = { instancePath: instancePath + "/textAttachments/" + i0 + "/text", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/properties/text/maxLength", keyword: "maxLength", params: { limit: 32768 }, message: "must NOT have more than 32768 characters" };
                      if (vErrors === null) {
                        vErrors = [err18];
                      } else {
                        vErrors.push(err18);
                      }
                      errors++;
                    }
                  } else {
                    const err19 = { instancePath: instancePath + "/textAttachments/" + i0 + "/text", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/properties/text/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err19];
                    } else {
                      vErrors.push(err19);
                    }
                    errors++;
                  }
                }
              } else {
                const err20 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err20];
                } else {
                  vErrors.push(err20);
                }
                errors++;
              }
              var _valid1 = _errs11 === errors;
              valid5 = valid5 || _valid1;
              if (!valid5) {
                const _errs20 = errors;
                if (data2 && typeof data2 == "object" && !Array.isArray(data2)) {
                  if (data2.kind === void 0) {
                    const err21 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                    if (vErrors === null) {
                      vErrors = [err21];
                    } else {
                      vErrors.push(err21);
                    }
                    errors++;
                  }
                  if (data2.name === void 0) {
                    const err22 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                    if (vErrors === null) {
                      vErrors = [err22];
                    } else {
                      vErrors.push(err22);
                    }
                    errors++;
                  }
                  if (data2.path === void 0) {
                    const err23 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/required", keyword: "required", params: { missingProperty: "path" }, message: "must have required property 'path'" };
                    if (vErrors === null) {
                      vErrors = [err23];
                    } else {
                      vErrors.push(err23);
                    }
                    errors++;
                  }
                  if (data2.startLine === void 0) {
                    const err24 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/required", keyword: "required", params: { missingProperty: "startLine" }, message: "must have required property 'startLine'" };
                    if (vErrors === null) {
                      vErrors = [err24];
                    } else {
                      vErrors.push(err24);
                    }
                    errors++;
                  }
                  if (data2.endLine === void 0) {
                    const err25 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/required", keyword: "required", params: { missingProperty: "endLine" }, message: "must have required property 'endLine'" };
                    if (vErrors === null) {
                      vErrors = [err25];
                    } else {
                      vErrors.push(err25);
                    }
                    errors++;
                  }
                  if (data2.text === void 0) {
                    const err26 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/required", keyword: "required", params: { missingProperty: "text" }, message: "must have required property 'text'" };
                    if (vErrors === null) {
                      vErrors = [err26];
                    } else {
                      vErrors.push(err26);
                    }
                    errors++;
                  }
                  for (const key2 in data2) {
                    if (!(key2 === "kind" || key2 === "name" || key2 === "path" || key2 === "startLine" || key2 === "endLine" || key2 === "text")) {
                      const err27 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err27];
                      } else {
                        vErrors.push(err27);
                      }
                      errors++;
                    }
                  }
                  if (data2.kind !== void 0) {
                    let data6 = data2.kind;
                    if (typeof data6 !== "string") {
                      const err28 = { instancePath: instancePath + "/textAttachments/" + i0 + "/kind", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err28];
                      } else {
                        vErrors.push(err28);
                      }
                      errors++;
                    }
                    if ("selection" !== data6) {
                      const err29 = { instancePath: instancePath + "/textAttachments/" + i0 + "/kind", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/kind/const", keyword: "const", params: { allowedValue: "selection" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err29];
                      } else {
                        vErrors.push(err29);
                      }
                      errors++;
                    }
                  }
                  if (data2.name !== void 0) {
                    let data7 = data2.name;
                    if (typeof data7 === "string") {
                      if (func3(data7) > 255) {
                        const err30 = { instancePath: instancePath + "/textAttachments/" + i0 + "/name", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/name/maxLength", keyword: "maxLength", params: { limit: 255 }, message: "must NOT have more than 255 characters" };
                        if (vErrors === null) {
                          vErrors = [err30];
                        } else {
                          vErrors.push(err30);
                        }
                        errors++;
                      }
                      if (!pattern0.test(data7)) {
                        const err31 = { instancePath: instancePath + "/textAttachments/" + i0 + "/name", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/name/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                        if (vErrors === null) {
                          vErrors = [err31];
                        } else {
                          vErrors.push(err31);
                        }
                        errors++;
                      }
                    } else {
                      const err32 = { instancePath: instancePath + "/textAttachments/" + i0 + "/name", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err32];
                      } else {
                        vErrors.push(err32);
                      }
                      errors++;
                    }
                  }
                  if (data2.path !== void 0) {
                    let data8 = data2.path;
                    if (typeof data8 === "string") {
                      if (func3(data8) > 1024) {
                        const err33 = { instancePath: instancePath + "/textAttachments/" + i0 + "/path", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/path/maxLength", keyword: "maxLength", params: { limit: 1024 }, message: "must NOT have more than 1024 characters" };
                        if (vErrors === null) {
                          vErrors = [err33];
                        } else {
                          vErrors.push(err33);
                        }
                        errors++;
                      }
                      if (!pattern0.test(data8)) {
                        const err34 = { instancePath: instancePath + "/textAttachments/" + i0 + "/path", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/path/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                        if (vErrors === null) {
                          vErrors = [err34];
                        } else {
                          vErrors.push(err34);
                        }
                        errors++;
                      }
                    } else {
                      const err35 = { instancePath: instancePath + "/textAttachments/" + i0 + "/path", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/path/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err35];
                      } else {
                        vErrors.push(err35);
                      }
                      errors++;
                    }
                  }
                  if (data2.startLine !== void 0) {
                    let data9 = data2.startLine;
                    if (typeof data9 == "number" && isFinite(data9)) {
                      if (data9 > 1e7 || isNaN(data9)) {
                        const err36 = { instancePath: instancePath + "/textAttachments/" + i0 + "/startLine", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/startLine/maximum", keyword: "maximum", params: { comparison: "<=", limit: 1e7 }, message: "must be <= 10000000" };
                        if (vErrors === null) {
                          vErrors = [err36];
                        } else {
                          vErrors.push(err36);
                        }
                        errors++;
                      }
                      if (data9 < 1 || isNaN(data9)) {
                        const err37 = { instancePath: instancePath + "/textAttachments/" + i0 + "/startLine", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/startLine/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
                        if (vErrors === null) {
                          vErrors = [err37];
                        } else {
                          vErrors.push(err37);
                        }
                        errors++;
                      }
                    } else {
                      const err38 = { instancePath: instancePath + "/textAttachments/" + i0 + "/startLine", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/startLine/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                      if (vErrors === null) {
                        vErrors = [err38];
                      } else {
                        vErrors.push(err38);
                      }
                      errors++;
                    }
                  }
                  if (data2.endLine !== void 0) {
                    let data10 = data2.endLine;
                    if (typeof data10 == "number" && isFinite(data10)) {
                      if (data10 > 1e7 || isNaN(data10)) {
                        const err39 = { instancePath: instancePath + "/textAttachments/" + i0 + "/endLine", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/endLine/maximum", keyword: "maximum", params: { comparison: "<=", limit: 1e7 }, message: "must be <= 10000000" };
                        if (vErrors === null) {
                          vErrors = [err39];
                        } else {
                          vErrors.push(err39);
                        }
                        errors++;
                      }
                      if (data10 < 1 || isNaN(data10)) {
                        const err40 = { instancePath: instancePath + "/textAttachments/" + i0 + "/endLine", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/endLine/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
                        if (vErrors === null) {
                          vErrors = [err40];
                        } else {
                          vErrors.push(err40);
                        }
                        errors++;
                      }
                    } else {
                      const err41 = { instancePath: instancePath + "/textAttachments/" + i0 + "/endLine", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/endLine/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                      if (vErrors === null) {
                        vErrors = [err41];
                      } else {
                        vErrors.push(err41);
                      }
                      errors++;
                    }
                  }
                  if (data2.text !== void 0) {
                    let data11 = data2.text;
                    if (typeof data11 === "string") {
                      if (func3(data11) > 32768) {
                        const err42 = { instancePath: instancePath + "/textAttachments/" + i0 + "/text", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/text/maxLength", keyword: "maxLength", params: { limit: 32768 }, message: "must NOT have more than 32768 characters" };
                        if (vErrors === null) {
                          vErrors = [err42];
                        } else {
                          vErrors.push(err42);
                        }
                        errors++;
                      }
                    } else {
                      const err43 = { instancePath: instancePath + "/textAttachments/" + i0 + "/text", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/text/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err43];
                      } else {
                        vErrors.push(err43);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err44 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err44];
                  } else {
                    vErrors.push(err44);
                  }
                  errors++;
                }
                var _valid1 = _errs20 === errors;
                valid5 = valid5 || _valid1;
                if (!valid5) {
                  const _errs35 = errors;
                  if (data2 && typeof data2 == "object" && !Array.isArray(data2)) {
                    if (data2.kind === void 0) {
                      const err45 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                      if (vErrors === null) {
                        vErrors = [err45];
                      } else {
                        vErrors.push(err45);
                      }
                      errors++;
                    }
                    if (data2.path === void 0) {
                      const err46 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/required", keyword: "required", params: { missingProperty: "path" }, message: "must have required property 'path'" };
                      if (vErrors === null) {
                        vErrors = [err46];
                      } else {
                        vErrors.push(err46);
                      }
                      errors++;
                    }
                    if (data2.digest === void 0) {
                      const err47 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/required", keyword: "required", params: { missingProperty: "digest" }, message: "must have required property 'digest'" };
                      if (vErrors === null) {
                        vErrors = [err47];
                      } else {
                        vErrors.push(err47);
                      }
                      errors++;
                    }
                    for (const key3 in data2) {
                      if (!(key3 === "kind" || key3 === "path" || key3 === "digest")) {
                        const err48 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err48];
                        } else {
                          vErrors.push(err48);
                        }
                        errors++;
                      }
                    }
                    if (data2.kind !== void 0) {
                      let data12 = data2.kind;
                      if (typeof data12 !== "string") {
                        const err49 = { instancePath: instancePath + "/textAttachments/" + i0 + "/kind", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err49];
                        } else {
                          vErrors.push(err49);
                        }
                        errors++;
                      }
                      if ("workspace-file" !== data12) {
                        const err50 = { instancePath: instancePath + "/textAttachments/" + i0 + "/kind", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/properties/kind/const", keyword: "const", params: { allowedValue: "workspace-file" }, message: "must be equal to constant" };
                        if (vErrors === null) {
                          vErrors = [err50];
                        } else {
                          vErrors.push(err50);
                        }
                        errors++;
                      }
                    }
                    if (data2.path !== void 0) {
                      let data13 = data2.path;
                      if (typeof data13 === "string") {
                        if (func3(data13) > 1024) {
                          const err51 = { instancePath: instancePath + "/textAttachments/" + i0 + "/path", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/properties/path/maxLength", keyword: "maxLength", params: { limit: 1024 }, message: "must NOT have more than 1024 characters" };
                          if (vErrors === null) {
                            vErrors = [err51];
                          } else {
                            vErrors.push(err51);
                          }
                          errors++;
                        }
                        if (!pattern0.test(data13)) {
                          const err52 = { instancePath: instancePath + "/textAttachments/" + i0 + "/path", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/properties/path/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                          if (vErrors === null) {
                            vErrors = [err52];
                          } else {
                            vErrors.push(err52);
                          }
                          errors++;
                        }
                      } else {
                        const err53 = { instancePath: instancePath + "/textAttachments/" + i0 + "/path", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/properties/path/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err53];
                        } else {
                          vErrors.push(err53);
                        }
                        errors++;
                      }
                    }
                    if (data2.digest !== void 0) {
                      let data14 = data2.digest;
                      if (typeof data14 === "string") {
                        if (!pattern4.test(data14)) {
                          const err54 = { instancePath: instancePath + "/textAttachments/" + i0 + "/digest", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/properties/digest/pattern", keyword: "pattern", params: { pattern: "^[0-9a-f]{64}$" }, message: 'must match pattern "^[0-9a-f]{64}$"' };
                          if (vErrors === null) {
                            vErrors = [err54];
                          } else {
                            vErrors.push(err54);
                          }
                          errors++;
                        }
                      } else {
                        const err55 = { instancePath: instancePath + "/textAttachments/" + i0 + "/digest", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/properties/digest/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err55];
                        } else {
                          vErrors.push(err55);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err56 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err56];
                    } else {
                      vErrors.push(err56);
                    }
                    errors++;
                  }
                  var _valid1 = _errs35 === errors;
                  valid5 = valid5 || _valid1;
                }
              }
              if (!valid5) {
                const err57 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                if (vErrors === null) {
                  vErrors = [err57];
                } else {
                  vErrors.push(err57);
                }
                errors++;
              } else {
                errors = _errs10;
                if (vErrors !== null) {
                  if (_errs10) {
                    vErrors.length = _errs10;
                  } else {
                    vErrors = null;
                  }
                }
              }
            }
          } else {
            const err58 = { instancePath: instancePath + "/textAttachments", schemaPath: "#/anyOf/0/properties/textAttachments/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err58];
            } else {
              vErrors.push(err58);
            }
            errors++;
          }
        }
        if (data.skillSelection !== void 0) {
          let data15 = data.skillSelection;
          const _errs45 = errors;
          let valid9 = false;
          const _errs46 = errors;
          if (data15 && typeof data15 == "object" && !Array.isArray(data15)) {
            if (data15.id === void 0) {
              const err59 = { instancePath: instancePath + "/skillSelection", schemaPath: "#/definitions/BrowserSkillSelection/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
              if (vErrors === null) {
                vErrors = [err59];
              } else {
                vErrors.push(err59);
              }
              errors++;
            }
            if (data15.version === void 0) {
              const err60 = { instancePath: instancePath + "/skillSelection", schemaPath: "#/definitions/BrowserSkillSelection/required", keyword: "required", params: { missingProperty: "version" }, message: "must have required property 'version'" };
              if (vErrors === null) {
                vErrors = [err60];
              } else {
                vErrors.push(err60);
              }
              errors++;
            }
            for (const key4 in data15) {
              if (!(key4 === "id" || key4 === "version")) {
                const err61 = { instancePath: instancePath + "/skillSelection", schemaPath: "#/definitions/BrowserSkillSelection/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key4 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err61];
                } else {
                  vErrors.push(err61);
                }
                errors++;
              }
            }
            if (data15.id !== void 0) {
              let data16 = data15.id;
              if (typeof data16 === "string") {
                if (!pattern5.test(data16)) {
                  const err62 = { instancePath: instancePath + "/skillSelection/id", schemaPath: "#/definitions/BrowserSkillSelection/properties/id/pattern", keyword: "pattern", params: { pattern: "^(?:global|project):(?=[a-z0-9-]{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$" }, message: 'must match pattern "^(?:global|project):(?=[a-z0-9-]{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$"' };
                  if (vErrors === null) {
                    vErrors = [err62];
                  } else {
                    vErrors.push(err62);
                  }
                  errors++;
                }
              } else {
                const err63 = { instancePath: instancePath + "/skillSelection/id", schemaPath: "#/definitions/BrowserSkillSelection/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err63];
                } else {
                  vErrors.push(err63);
                }
                errors++;
              }
            }
            if (data15.version !== void 0) {
              let data17 = data15.version;
              if (typeof data17 === "string") {
                if (!pattern4.test(data17)) {
                  const err64 = { instancePath: instancePath + "/skillSelection/version", schemaPath: "#/definitions/BrowserSkillSelection/properties/version/pattern", keyword: "pattern", params: { pattern: "^[0-9a-f]{64}$" }, message: 'must match pattern "^[0-9a-f]{64}$"' };
                  if (vErrors === null) {
                    vErrors = [err64];
                  } else {
                    vErrors.push(err64);
                  }
                  errors++;
                }
              } else {
                const err65 = { instancePath: instancePath + "/skillSelection/version", schemaPath: "#/definitions/BrowserSkillSelection/properties/version/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err65];
                } else {
                  vErrors.push(err65);
                }
                errors++;
              }
            }
          } else {
            const err66 = { instancePath: instancePath + "/skillSelection", schemaPath: "#/definitions/BrowserSkillSelection/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err66];
            } else {
              vErrors.push(err66);
            }
            errors++;
          }
          var _valid2 = _errs46 === errors;
          valid9 = valid9 || _valid2;
          if (!valid9) {
            const _errs54 = errors;
            if (data15 !== null) {
              const err67 = { instancePath: instancePath + "/skillSelection", schemaPath: "#/anyOf/0/properties/skillSelection/anyOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
              if (vErrors === null) {
                vErrors = [err67];
              } else {
                vErrors.push(err67);
              }
              errors++;
            }
            var _valid2 = _errs54 === errors;
            valid9 = valid9 || _valid2;
          }
          if (!valid9) {
            const err68 = { instancePath: instancePath + "/skillSelection", schemaPath: "#/anyOf/0/properties/skillSelection/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
            if (vErrors === null) {
              vErrors = [err68];
            } else {
              vErrors.push(err68);
            }
            errors++;
          } else {
            errors = _errs45;
            if (vErrors !== null) {
              if (_errs45) {
                vErrors.length = _errs45;
              } else {
                vErrors = null;
              }
            }
          }
        }
        if (data.reasoningEffort !== void 0) {
          let data18 = data.reasoningEffort;
          if (typeof data18 !== "string") {
            const err69 = { instancePath: instancePath + "/reasoningEffort", schemaPath: "#/definitions/BrowserReasoningEffort/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err69];
            } else {
              vErrors.push(err69);
            }
            errors++;
          }
          if (!(data18 === "none" || data18 === "low" || data18 === "medium" || data18 === "high" || data18 === "xhigh" || data18 === "max")) {
            const err70 = { instancePath: instancePath + "/reasoningEffort", schemaPath: "#/definitions/BrowserReasoningEffort/enum", keyword: "enum", params: { allowedValues: schema15.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err70];
            } else {
              vErrors.push(err70);
            }
            errors++;
          }
        }
        if (data.intentId !== void 0) {
          let data19 = data.intentId;
          if (typeof data19 === "string") {
            if (!pattern0.test(data19)) {
              const err71 = { instancePath: instancePath + "/intentId", schemaPath: "#/anyOf/0/properties/intentId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err71];
              } else {
                vErrors.push(err71);
              }
              errors++;
            }
          } else {
            const err72 = { instancePath: instancePath + "/intentId", schemaPath: "#/anyOf/0/properties/intentId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err72];
            } else {
              vErrors.push(err72);
            }
            errors++;
          }
        }
        if (data.goalId !== void 0) {
          let data20 = data.goalId;
          if (typeof data20 === "string") {
            if (!pattern0.test(data20)) {
              const err73 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/0/properties/goalId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err73];
              } else {
                vErrors.push(err73);
              }
              errors++;
            }
          } else {
            const err74 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/0/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err74];
            } else {
              vErrors.push(err74);
            }
            errors++;
          }
        }
        if (data.inputId !== void 0) {
          let data21 = data.inputId;
          if (typeof data21 === "string") {
            if (!pattern0.test(data21)) {
              const err75 = { instancePath: instancePath + "/inputId", schemaPath: "#/anyOf/0/properties/inputId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err75];
              } else {
                vErrors.push(err75);
              }
              errors++;
            }
          } else {
            const err76 = { instancePath: instancePath + "/inputId", schemaPath: "#/anyOf/0/properties/inputId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err76];
            } else {
              vErrors.push(err76);
            }
            errors++;
          }
        }
        if (data.intent !== void 0) {
          if (typeof data.intent !== "string") {
            const err77 = { instancePath: instancePath + "/intent", schemaPath: "#/anyOf/0/properties/intent/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err77];
            } else {
              vErrors.push(err77);
            }
            errors++;
          }
        }
        if (data.modelId !== void 0) {
          let data23 = data.modelId;
          if (typeof data23 === "string") {
            if (!pattern0.test(data23)) {
              const err78 = { instancePath: instancePath + "/modelId", schemaPath: "#/anyOf/0/properties/modelId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err78];
              } else {
                vErrors.push(err78);
              }
              errors++;
            }
          } else {
            const err79 = { instancePath: instancePath + "/modelId", schemaPath: "#/anyOf/0/properties/modelId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err79];
            } else {
              vErrors.push(err79);
            }
            errors++;
          }
        }
        if (data.name !== void 0) {
          let data24 = data.name;
          if (typeof data24 === "string") {
            if (func3(data24) > 128) {
              const err80 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/0/properties/name/maxLength", keyword: "maxLength", params: { limit: 128 }, message: "must NOT have more than 128 characters" };
              if (vErrors === null) {
                vErrors = [err80];
              } else {
                vErrors.push(err80);
              }
              errors++;
            }
            if (!pattern0.test(data24)) {
              const err81 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/0/properties/name/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err81];
              } else {
                vErrors.push(err81);
              }
              errors++;
            }
          } else {
            const err82 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/0/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err82];
            } else {
              vErrors.push(err82);
            }
            errors++;
          }
        }
      } else {
        const err83 = { instancePath, schemaPath: "#/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err83];
        } else {
          vErrors.push(err83);
        }
        errors++;
      }
      var _valid0 = _errs1 === errors;
      valid0 = valid0 || _valid0;
      if (!valid0) {
        const _errs71 = errors;
        if (data && typeof data == "object" && !Array.isArray(data)) {
          if (data.kind === void 0) {
            const err84 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
            if (vErrors === null) {
              vErrors = [err84];
            } else {
              vErrors.push(err84);
            }
            errors++;
          }
          if (data.intentId === void 0) {
            const err85 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "intentId" }, message: "must have required property 'intentId'" };
            if (vErrors === null) {
              vErrors = [err85];
            } else {
              vErrors.push(err85);
            }
            errors++;
          }
          if (data.goalId === void 0) {
            const err86 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
            if (vErrors === null) {
              vErrors = [err86];
            } else {
              vErrors.push(err86);
            }
            errors++;
          }
          if (data.input === void 0) {
            const err87 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "input" }, message: "must have required property 'input'" };
            if (vErrors === null) {
              vErrors = [err87];
            } else {
              vErrors.push(err87);
            }
            errors++;
          }
          for (const key5 in data) {
            if (!(key5 === "kind" || key5 === "intentId" || key5 === "goalId" || key5 === "input")) {
              const err88 = { instancePath, schemaPath: "#/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key5 }, message: "must NOT have additional properties" };
              if (vErrors === null) {
                vErrors = [err88];
              } else {
                vErrors.push(err88);
              }
              errors++;
            }
          }
          if (data.kind !== void 0) {
            let data25 = data.kind;
            if (typeof data25 !== "string") {
              const err89 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/1/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err89];
              } else {
                vErrors.push(err89);
              }
              errors++;
            }
            if ("session_input" !== data25) {
              const err90 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/1/properties/kind/const", keyword: "const", params: { allowedValue: "session_input" }, message: "must be equal to constant" };
              if (vErrors === null) {
                vErrors = [err90];
              } else {
                vErrors.push(err90);
              }
              errors++;
            }
          }
          if (data.intentId !== void 0) {
            let data26 = data.intentId;
            if (typeof data26 === "string") {
              if (!pattern0.test(data26)) {
                const err91 = { instancePath: instancePath + "/intentId", schemaPath: "#/anyOf/1/properties/intentId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                if (vErrors === null) {
                  vErrors = [err91];
                } else {
                  vErrors.push(err91);
                }
                errors++;
              }
            } else {
              const err92 = { instancePath: instancePath + "/intentId", schemaPath: "#/anyOf/1/properties/intentId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err92];
              } else {
                vErrors.push(err92);
              }
              errors++;
            }
          }
          if (data.goalId !== void 0) {
            let data27 = data.goalId;
            if (typeof data27 === "string") {
              if (!pattern0.test(data27)) {
                const err93 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/1/properties/goalId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                if (vErrors === null) {
                  vErrors = [err93];
                } else {
                  vErrors.push(err93);
                }
                errors++;
              }
            } else {
              const err94 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/1/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err94];
              } else {
                vErrors.push(err94);
              }
              errors++;
            }
          }
          if (data.input !== void 0) {
            if (!validate12(data.input, { instancePath: instancePath + "/input", parentData: data, parentDataProperty: "input", rootData })) {
              vErrors = vErrors === null ? validate12.errors : vErrors.concat(validate12.errors);
              errors = vErrors.length;
            }
          }
        } else {
          const err95 = { instancePath, schemaPath: "#/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err95];
          } else {
            vErrors.push(err95);
          }
          errors++;
        }
        var _valid0 = _errs71 === errors;
        valid0 = valid0 || _valid0;
        if (!valid0) {
          const _errs81 = errors;
          if (data && typeof data == "object" && !Array.isArray(data)) {
            if (data.kind === void 0) {
              const err96 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
              if (vErrors === null) {
                vErrors = [err96];
              } else {
                vErrors.push(err96);
              }
              errors++;
            }
            if (data.intentId === void 0) {
              const err97 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "intentId" }, message: "must have required property 'intentId'" };
              if (vErrors === null) {
                vErrors = [err97];
              } else {
                vErrors.push(err97);
              }
              errors++;
            }
            if (data.goalId === void 0) {
              const err98 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
              if (vErrors === null) {
                vErrors = [err98];
              } else {
                vErrors.push(err98);
              }
              errors++;
            }
            if (data.runId === void 0) {
              const err99 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
              if (vErrors === null) {
                vErrors = [err99];
              } else {
                vErrors.push(err99);
              }
              errors++;
            }
            if (data.modelId === void 0) {
              const err100 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "modelId" }, message: "must have required property 'modelId'" };
              if (vErrors === null) {
                vErrors = [err100];
              } else {
                vErrors.push(err100);
              }
              errors++;
            }
            if (data.persistAsDefault === void 0) {
              const err101 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "persistAsDefault" }, message: "must have required property 'persistAsDefault'" };
              if (vErrors === null) {
                vErrors = [err101];
              } else {
                vErrors.push(err101);
              }
              errors++;
            }
            for (const key6 in data) {
              if (!(key6 === "kind" || key6 === "intentId" || key6 === "goalId" || key6 === "runId" || key6 === "commitRevision" || key6 === "modelId" || key6 === "name" || key6 === "persistAsDefault")) {
                const err102 = { instancePath, schemaPath: "#/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key6 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err102];
                } else {
                  vErrors.push(err102);
                }
                errors++;
              }
            }
            if (data.kind !== void 0) {
              let data29 = data.kind;
              if (typeof data29 !== "string") {
                const err103 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/2/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err103];
                } else {
                  vErrors.push(err103);
                }
                errors++;
              }
              if ("model_selection" !== data29) {
                const err104 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/2/properties/kind/const", keyword: "const", params: { allowedValue: "model_selection" }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err104];
                } else {
                  vErrors.push(err104);
                }
                errors++;
              }
            }
            if (data.intentId !== void 0) {
              let data30 = data.intentId;
              if (typeof data30 === "string") {
                if (!pattern0.test(data30)) {
                  const err105 = { instancePath: instancePath + "/intentId", schemaPath: "#/anyOf/2/properties/intentId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                  if (vErrors === null) {
                    vErrors = [err105];
                  } else {
                    vErrors.push(err105);
                  }
                  errors++;
                }
              } else {
                const err106 = { instancePath: instancePath + "/intentId", schemaPath: "#/anyOf/2/properties/intentId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err106];
                } else {
                  vErrors.push(err106);
                }
                errors++;
              }
            }
            if (data.goalId !== void 0) {
              let data31 = data.goalId;
              if (typeof data31 === "string") {
                if (!pattern0.test(data31)) {
                  const err107 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/2/properties/goalId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                  if (vErrors === null) {
                    vErrors = [err107];
                  } else {
                    vErrors.push(err107);
                  }
                  errors++;
                }
              } else {
                const err108 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/2/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err108];
                } else {
                  vErrors.push(err108);
                }
                errors++;
              }
            }
            if (data.runId !== void 0) {
              let data32 = data.runId;
              if (typeof data32 === "string") {
                if (!pattern0.test(data32)) {
                  const err109 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/2/properties/runId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                  if (vErrors === null) {
                    vErrors = [err109];
                  } else {
                    vErrors.push(err109);
                  }
                  errors++;
                }
              } else {
                const err110 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/2/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err110];
                } else {
                  vErrors.push(err110);
                }
                errors++;
              }
            }
            if (data.commitRevision !== void 0) {
              let data33 = data.commitRevision;
              if (!(typeof data33 == "number" && (!(data33 % 1) && !isNaN(data33)) && isFinite(data33))) {
                const err111 = { instancePath: instancePath + "/commitRevision", schemaPath: "#/anyOf/2/properties/commitRevision/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                if (vErrors === null) {
                  vErrors = [err111];
                } else {
                  vErrors.push(err111);
                }
                errors++;
              }
              if (typeof data33 == "number" && isFinite(data33)) {
                if (data33 > 9007199254740991 || isNaN(data33)) {
                  const err112 = { instancePath: instancePath + "/commitRevision", schemaPath: "#/anyOf/2/properties/commitRevision/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                  if (vErrors === null) {
                    vErrors = [err112];
                  } else {
                    vErrors.push(err112);
                  }
                  errors++;
                }
                if (data33 < 0 || isNaN(data33)) {
                  const err113 = { instancePath: instancePath + "/commitRevision", schemaPath: "#/anyOf/2/properties/commitRevision/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
                  if (vErrors === null) {
                    vErrors = [err113];
                  } else {
                    vErrors.push(err113);
                  }
                  errors++;
                }
              }
            }
            if (data.modelId !== void 0) {
              let data34 = data.modelId;
              if (typeof data34 === "string") {
                if (!pattern0.test(data34)) {
                  const err114 = { instancePath: instancePath + "/modelId", schemaPath: "#/anyOf/2/properties/modelId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                  if (vErrors === null) {
                    vErrors = [err114];
                  } else {
                    vErrors.push(err114);
                  }
                  errors++;
                }
              } else {
                const err115 = { instancePath: instancePath + "/modelId", schemaPath: "#/anyOf/2/properties/modelId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err115];
                } else {
                  vErrors.push(err115);
                }
                errors++;
              }
            }
            if (data.name !== void 0) {
              let data35 = data.name;
              if (typeof data35 === "string") {
                if (!pattern0.test(data35)) {
                  const err116 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/2/properties/name/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                  if (vErrors === null) {
                    vErrors = [err116];
                  } else {
                    vErrors.push(err116);
                  }
                  errors++;
                }
              } else {
                const err117 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/2/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err117];
                } else {
                  vErrors.push(err117);
                }
                errors++;
              }
            }
            if (data.persistAsDefault !== void 0) {
              if (typeof data.persistAsDefault !== "boolean") {
                const err118 = { instancePath: instancePath + "/persistAsDefault", schemaPath: "#/anyOf/2/properties/persistAsDefault/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                if (vErrors === null) {
                  vErrors = [err118];
                } else {
                  vErrors.push(err118);
                }
                errors++;
              }
            }
          } else {
            const err119 = { instancePath, schemaPath: "#/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err119];
            } else {
              vErrors.push(err119);
            }
            errors++;
          }
          var _valid0 = _errs81 === errors;
          valid0 = valid0 || _valid0;
          if (!valid0) {
            const _errs100 = errors;
            if (data && typeof data == "object" && !Array.isArray(data)) {
              if (data.kind === void 0) {
                const err120 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                if (vErrors === null) {
                  vErrors = [err120];
                } else {
                  vErrors.push(err120);
                }
                errors++;
              }
              if (data.intentId === void 0) {
                const err121 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "intentId" }, message: "must have required property 'intentId'" };
                if (vErrors === null) {
                  vErrors = [err121];
                } else {
                  vErrors.push(err121);
                }
                errors++;
              }
              if (data.profile === void 0) {
                const err122 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "profile" }, message: "must have required property 'profile'" };
                if (vErrors === null) {
                  vErrors = [err122];
                } else {
                  vErrors.push(err122);
                }
                errors++;
              }
              if (data.expectedRevision === void 0) {
                const err123 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "expectedRevision" }, message: "must have required property 'expectedRevision'" };
                if (vErrors === null) {
                  vErrors = [err123];
                } else {
                  vErrors.push(err123);
                }
                errors++;
              }
              for (const key7 in data) {
                if (!(key7 === "kind" || key7 === "intentId" || key7 === "profile" || key7 === "expectedRevision")) {
                  const err124 = { instancePath, schemaPath: "#/anyOf/3/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key7 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err124];
                  } else {
                    vErrors.push(err124);
                  }
                  errors++;
                }
              }
              if (data.kind !== void 0) {
                let data37 = data.kind;
                if (typeof data37 !== "string") {
                  const err125 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/3/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err125];
                  } else {
                    vErrors.push(err125);
                  }
                  errors++;
                }
                if ("permission_profile" !== data37) {
                  const err126 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/3/properties/kind/const", keyword: "const", params: { allowedValue: "permission_profile" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err126];
                  } else {
                    vErrors.push(err126);
                  }
                  errors++;
                }
              }
              if (data.intentId !== void 0) {
                let data38 = data.intentId;
                if (typeof data38 === "string") {
                  if (!pattern0.test(data38)) {
                    const err127 = { instancePath: instancePath + "/intentId", schemaPath: "#/anyOf/3/properties/intentId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                    if (vErrors === null) {
                      vErrors = [err127];
                    } else {
                      vErrors.push(err127);
                    }
                    errors++;
                  }
                } else {
                  const err128 = { instancePath: instancePath + "/intentId", schemaPath: "#/anyOf/3/properties/intentId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err128];
                  } else {
                    vErrors.push(err128);
                  }
                  errors++;
                }
              }
              if (data.profile !== void 0) {
                let data39 = data.profile;
                if (data39 && typeof data39 == "object" && !Array.isArray(data39)) {
                  if (data39.sandbox === void 0) {
                    const err129 = { instancePath: instancePath + "/profile", schemaPath: "#/definitions/BrowserPermissionProfile/required", keyword: "required", params: { missingProperty: "sandbox" }, message: "must have required property 'sandbox'" };
                    if (vErrors === null) {
                      vErrors = [err129];
                    } else {
                      vErrors.push(err129);
                    }
                    errors++;
                  }
                  if (data39.approvals === void 0) {
                    const err130 = { instancePath: instancePath + "/profile", schemaPath: "#/definitions/BrowserPermissionProfile/required", keyword: "required", params: { missingProperty: "approvals" }, message: "must have required property 'approvals'" };
                    if (vErrors === null) {
                      vErrors = [err130];
                    } else {
                      vErrors.push(err130);
                    }
                    errors++;
                  }
                  if (data39.reviewer === void 0) {
                    const err131 = { instancePath: instancePath + "/profile", schemaPath: "#/definitions/BrowserPermissionProfile/required", keyword: "required", params: { missingProperty: "reviewer" }, message: "must have required property 'reviewer'" };
                    if (vErrors === null) {
                      vErrors = [err131];
                    } else {
                      vErrors.push(err131);
                    }
                    errors++;
                  }
                  if (data39.writableRoots === void 0) {
                    const err132 = { instancePath: instancePath + "/profile", schemaPath: "#/definitions/BrowserPermissionProfile/required", keyword: "required", params: { missingProperty: "writableRoots" }, message: "must have required property 'writableRoots'" };
                    if (vErrors === null) {
                      vErrors = [err132];
                    } else {
                      vErrors.push(err132);
                    }
                    errors++;
                  }
                  for (const key8 in data39) {
                    if (!(key8 === "sandbox" || key8 === "approvals" || key8 === "reviewer" || key8 === "writableRoots")) {
                      const err133 = { instancePath: instancePath + "/profile", schemaPath: "#/definitions/BrowserPermissionProfile/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key8 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err133];
                      } else {
                        vErrors.push(err133);
                      }
                      errors++;
                    }
                  }
                  if (data39.sandbox !== void 0) {
                    let data40 = data39.sandbox;
                    if (typeof data40 !== "string") {
                      const err134 = { instancePath: instancePath + "/profile/sandbox", schemaPath: "#/definitions/BrowserPermissionProfile/properties/sandbox/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err134];
                      } else {
                        vErrors.push(err134);
                      }
                      errors++;
                    }
                    if (!(data40 === "read-only" || data40 === "workspace-write" || data40 === "danger-full-access")) {
                      const err135 = { instancePath: instancePath + "/profile/sandbox", schemaPath: "#/definitions/BrowserPermissionProfile/properties/sandbox/enum", keyword: "enum", params: { allowedValues: schema24.properties.sandbox.enum }, message: "must be equal to one of the allowed values" };
                      if (vErrors === null) {
                        vErrors = [err135];
                      } else {
                        vErrors.push(err135);
                      }
                      errors++;
                    }
                  }
                  if (data39.approvals !== void 0) {
                    let data41 = data39.approvals;
                    if (typeof data41 !== "string") {
                      const err136 = { instancePath: instancePath + "/profile/approvals", schemaPath: "#/definitions/BrowserPermissionProfile/properties/approvals/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err136];
                      } else {
                        vErrors.push(err136);
                      }
                      errors++;
                    }
                    if (!(data41 === "on-request" || data41 === "never")) {
                      const err137 = { instancePath: instancePath + "/profile/approvals", schemaPath: "#/definitions/BrowserPermissionProfile/properties/approvals/enum", keyword: "enum", params: { allowedValues: schema24.properties.approvals.enum }, message: "must be equal to one of the allowed values" };
                      if (vErrors === null) {
                        vErrors = [err137];
                      } else {
                        vErrors.push(err137);
                      }
                      errors++;
                    }
                  }
                  if (data39.reviewer !== void 0) {
                    let data42 = data39.reviewer;
                    if (typeof data42 !== "string") {
                      const err138 = { instancePath: instancePath + "/profile/reviewer", schemaPath: "#/definitions/BrowserPermissionProfile/properties/reviewer/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err138];
                      } else {
                        vErrors.push(err138);
                      }
                      errors++;
                    }
                    if (!(data42 === "user" || data42 === "auto_review")) {
                      const err139 = { instancePath: instancePath + "/profile/reviewer", schemaPath: "#/definitions/BrowserPermissionProfile/properties/reviewer/enum", keyword: "enum", params: { allowedValues: schema24.properties.reviewer.enum }, message: "must be equal to one of the allowed values" };
                      if (vErrors === null) {
                        vErrors = [err139];
                      } else {
                        vErrors.push(err139);
                      }
                      errors++;
                    }
                  }
                  if (data39.writableRoots !== void 0) {
                    let data43 = data39.writableRoots;
                    if (Array.isArray(data43)) {
                      const len1 = data43.length;
                      for (let i1 = 0; i1 < len1; i1++) {
                        if (typeof data43[i1] !== "string") {
                          const err140 = { instancePath: instancePath + "/profile/writableRoots/" + i1, schemaPath: "#/definitions/BrowserPermissionProfile/properties/writableRoots/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err140];
                          } else {
                            vErrors.push(err140);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err141 = { instancePath: instancePath + "/profile/writableRoots", schemaPath: "#/definitions/BrowserPermissionProfile/properties/writableRoots/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                      if (vErrors === null) {
                        vErrors = [err141];
                      } else {
                        vErrors.push(err141);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err142 = { instancePath: instancePath + "/profile", schemaPath: "#/definitions/BrowserPermissionProfile/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err142];
                  } else {
                    vErrors.push(err142);
                  }
                  errors++;
                }
              }
              if (data.expectedRevision !== void 0) {
                let data45 = data.expectedRevision;
                if (!(typeof data45 == "number" && (!(data45 % 1) && !isNaN(data45)) && isFinite(data45))) {
                  const err143 = { instancePath: instancePath + "/expectedRevision", schemaPath: "#/anyOf/3/properties/expectedRevision/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                  if (vErrors === null) {
                    vErrors = [err143];
                  } else {
                    vErrors.push(err143);
                  }
                  errors++;
                }
                if (typeof data45 == "number" && isFinite(data45)) {
                  if (data45 > 9007199254740991 || isNaN(data45)) {
                    const err144 = { instancePath: instancePath + "/expectedRevision", schemaPath: "#/anyOf/3/properties/expectedRevision/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                    if (vErrors === null) {
                      vErrors = [err144];
                    } else {
                      vErrors.push(err144);
                    }
                    errors++;
                  }
                  if (data45 < 0 || isNaN(data45)) {
                    const err145 = { instancePath: instancePath + "/expectedRevision", schemaPath: "#/anyOf/3/properties/expectedRevision/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
                    if (vErrors === null) {
                      vErrors = [err145];
                    } else {
                      vErrors.push(err145);
                    }
                    errors++;
                  }
                }
              }
            } else {
              const err146 = { instancePath, schemaPath: "#/anyOf/3/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err146];
              } else {
                vErrors.push(err146);
              }
              errors++;
            }
            var _valid0 = _errs100 === errors;
            valid0 = valid0 || _valid0;
            if (!valid0) {
              const _errs123 = errors;
              if (data && typeof data == "object" && !Array.isArray(data)) {
                if (data.kind === void 0) {
                  const err147 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                  if (vErrors === null) {
                    vErrors = [err147];
                  } else {
                    vErrors.push(err147);
                  }
                  errors++;
                }
                if (data.intentId === void 0) {
                  const err148 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "intentId" }, message: "must have required property 'intentId'" };
                  if (vErrors === null) {
                    vErrors = [err148];
                  } else {
                    vErrors.push(err148);
                  }
                  errors++;
                }
                if (data.goalId === void 0) {
                  const err149 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                  if (vErrors === null) {
                    vErrors = [err149];
                  } else {
                    vErrors.push(err149);
                  }
                  errors++;
                }
                if (data.runId === void 0) {
                  const err150 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                  if (vErrors === null) {
                    vErrors = [err150];
                  } else {
                    vErrors.push(err150);
                  }
                  errors++;
                }
                if (data.exemptionId === void 0) {
                  const err151 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "exemptionId" }, message: "must have required property 'exemptionId'" };
                  if (vErrors === null) {
                    vErrors = [err151];
                  } else {
                    vErrors.push(err151);
                  }
                  errors++;
                }
                for (const key9 in data) {
                  if (!(key9 === "kind" || key9 === "intentId" || key9 === "goalId" || key9 === "runId" || key9 === "exemptionId")) {
                    const err152 = { instancePath, schemaPath: "#/anyOf/4/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key9 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err152];
                    } else {
                      vErrors.push(err152);
                    }
                    errors++;
                  }
                }
                if (data.kind !== void 0) {
                  let data46 = data.kind;
                  if (typeof data46 !== "string") {
                    const err153 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/4/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err153];
                    } else {
                      vErrors.push(err153);
                    }
                    errors++;
                  }
                  if ("exemption_revoke" !== data46) {
                    const err154 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/4/properties/kind/const", keyword: "const", params: { allowedValue: "exemption_revoke" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err154];
                    } else {
                      vErrors.push(err154);
                    }
                    errors++;
                  }
                }
                if (data.intentId !== void 0) {
                  let data47 = data.intentId;
                  if (typeof data47 === "string") {
                    if (!pattern0.test(data47)) {
                      const err155 = { instancePath: instancePath + "/intentId", schemaPath: "#/anyOf/4/properties/intentId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err155];
                      } else {
                        vErrors.push(err155);
                      }
                      errors++;
                    }
                  } else {
                    const err156 = { instancePath: instancePath + "/intentId", schemaPath: "#/anyOf/4/properties/intentId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err156];
                    } else {
                      vErrors.push(err156);
                    }
                    errors++;
                  }
                }
                if (data.goalId !== void 0) {
                  let data48 = data.goalId;
                  if (typeof data48 === "string") {
                    if (!pattern0.test(data48)) {
                      const err157 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/4/properties/goalId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err157];
                      } else {
                        vErrors.push(err157);
                      }
                      errors++;
                    }
                  } else {
                    const err158 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/4/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err158];
                    } else {
                      vErrors.push(err158);
                    }
                    errors++;
                  }
                }
                if (data.runId !== void 0) {
                  let data49 = data.runId;
                  if (typeof data49 === "string") {
                    if (!pattern0.test(data49)) {
                      const err159 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/4/properties/runId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err159];
                      } else {
                        vErrors.push(err159);
                      }
                      errors++;
                    }
                  } else {
                    const err160 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/4/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err160];
                    } else {
                      vErrors.push(err160);
                    }
                    errors++;
                  }
                }
                if (data.exemptionId !== void 0) {
                  let data50 = data.exemptionId;
                  if (typeof data50 === "string") {
                    if (!pattern0.test(data50)) {
                      const err161 = { instancePath: instancePath + "/exemptionId", schemaPath: "#/anyOf/4/properties/exemptionId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err161];
                      } else {
                        vErrors.push(err161);
                      }
                      errors++;
                    }
                  } else {
                    const err162 = { instancePath: instancePath + "/exemptionId", schemaPath: "#/anyOf/4/properties/exemptionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err162];
                    } else {
                      vErrors.push(err162);
                    }
                    errors++;
                  }
                }
              } else {
                const err163 = { instancePath, schemaPath: "#/anyOf/4/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err163];
                } else {
                  vErrors.push(err163);
                }
                errors++;
              }
              var _valid0 = _errs123 === errors;
              valid0 = valid0 || _valid0;
              if (!valid0) {
                const _errs136 = errors;
                if (data && typeof data == "object" && !Array.isArray(data)) {
                  if (data.kind === void 0) {
                    const err164 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                    if (vErrors === null) {
                      vErrors = [err164];
                    } else {
                      vErrors.push(err164);
                    }
                    errors++;
                  }
                  if (data.intentId === void 0) {
                    const err165 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "intentId" }, message: "must have required property 'intentId'" };
                    if (vErrors === null) {
                      vErrors = [err165];
                    } else {
                      vErrors.push(err165);
                    }
                    errors++;
                  }
                  if (data.goalId === void 0) {
                    const err166 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                    if (vErrors === null) {
                      vErrors = [err166];
                    } else {
                      vErrors.push(err166);
                    }
                    errors++;
                  }
                  if (data.archived === void 0) {
                    const err167 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "archived" }, message: "must have required property 'archived'" };
                    if (vErrors === null) {
                      vErrors = [err167];
                    } else {
                      vErrors.push(err167);
                    }
                    errors++;
                  }
                  for (const key10 in data) {
                    if (!(key10 === "kind" || key10 === "intentId" || key10 === "goalId" || key10 === "archived")) {
                      const err168 = { instancePath, schemaPath: "#/anyOf/5/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key10 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err168];
                      } else {
                        vErrors.push(err168);
                      }
                      errors++;
                    }
                  }
                  if (data.kind !== void 0) {
                    let data51 = data.kind;
                    if (typeof data51 !== "string") {
                      const err169 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/5/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err169];
                      } else {
                        vErrors.push(err169);
                      }
                      errors++;
                    }
                    if ("goal_archive" !== data51) {
                      const err170 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/5/properties/kind/const", keyword: "const", params: { allowedValue: "goal_archive" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err170];
                      } else {
                        vErrors.push(err170);
                      }
                      errors++;
                    }
                  }
                  if (data.intentId !== void 0) {
                    let data52 = data.intentId;
                    if (typeof data52 === "string") {
                      if (!pattern0.test(data52)) {
                        const err171 = { instancePath: instancePath + "/intentId", schemaPath: "#/anyOf/5/properties/intentId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                        if (vErrors === null) {
                          vErrors = [err171];
                        } else {
                          vErrors.push(err171);
                        }
                        errors++;
                      }
                    } else {
                      const err172 = { instancePath: instancePath + "/intentId", schemaPath: "#/anyOf/5/properties/intentId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err172];
                      } else {
                        vErrors.push(err172);
                      }
                      errors++;
                    }
                  }
                  if (data.goalId !== void 0) {
                    let data53 = data.goalId;
                    if (typeof data53 === "string") {
                      if (!pattern0.test(data53)) {
                        const err173 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/5/properties/goalId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                        if (vErrors === null) {
                          vErrors = [err173];
                        } else {
                          vErrors.push(err173);
                        }
                        errors++;
                      }
                    } else {
                      const err174 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/5/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err174];
                      } else {
                        vErrors.push(err174);
                      }
                      errors++;
                    }
                  }
                  if (data.archived !== void 0) {
                    if (typeof data.archived !== "boolean") {
                      const err175 = { instancePath: instancePath + "/archived", schemaPath: "#/anyOf/5/properties/archived/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                      if (vErrors === null) {
                        vErrors = [err175];
                      } else {
                        vErrors.push(err175);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err176 = { instancePath, schemaPath: "#/anyOf/5/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err176];
                  } else {
                    vErrors.push(err176);
                  }
                  errors++;
                }
                var _valid0 = _errs136 === errors;
                valid0 = valid0 || _valid0;
                if (!valid0) {
                  const _errs147 = errors;
                  if (data && typeof data == "object" && !Array.isArray(data)) {
                    if (data.kind === void 0) {
                      const err177 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                      if (vErrors === null) {
                        vErrors = [err177];
                      } else {
                        vErrors.push(err177);
                      }
                      errors++;
                    }
                    if (data.intentId === void 0) {
                      const err178 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "intentId" }, message: "must have required property 'intentId'" };
                      if (vErrors === null) {
                        vErrors = [err178];
                      } else {
                        vErrors.push(err178);
                      }
                      errors++;
                    }
                    if (data.goalId === void 0) {
                      const err179 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                      if (vErrors === null) {
                        vErrors = [err179];
                      } else {
                        vErrors.push(err179);
                      }
                      errors++;
                    }
                    for (const key11 in data) {
                      if (!(key11 === "kind" || key11 === "intentId" || key11 === "goalId")) {
                        const err180 = { instancePath, schemaPath: "#/anyOf/6/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key11 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err180];
                        } else {
                          vErrors.push(err180);
                        }
                        errors++;
                      }
                    }
                    if (data.kind !== void 0) {
                      let data55 = data.kind;
                      if (typeof data55 !== "string") {
                        const err181 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/6/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err181];
                        } else {
                          vErrors.push(err181);
                        }
                        errors++;
                      }
                      if ("goal_delete" !== data55) {
                        const err182 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/6/properties/kind/const", keyword: "const", params: { allowedValue: "goal_delete" }, message: "must be equal to constant" };
                        if (vErrors === null) {
                          vErrors = [err182];
                        } else {
                          vErrors.push(err182);
                        }
                        errors++;
                      }
                    }
                    if (data.intentId !== void 0) {
                      let data56 = data.intentId;
                      if (typeof data56 === "string") {
                        if (!pattern0.test(data56)) {
                          const err183 = { instancePath: instancePath + "/intentId", schemaPath: "#/anyOf/6/properties/intentId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                          if (vErrors === null) {
                            vErrors = [err183];
                          } else {
                            vErrors.push(err183);
                          }
                          errors++;
                        }
                      } else {
                        const err184 = { instancePath: instancePath + "/intentId", schemaPath: "#/anyOf/6/properties/intentId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err184];
                        } else {
                          vErrors.push(err184);
                        }
                        errors++;
                      }
                    }
                    if (data.goalId !== void 0) {
                      let data57 = data.goalId;
                      if (typeof data57 === "string") {
                        if (!pattern0.test(data57)) {
                          const err185 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/6/properties/goalId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                          if (vErrors === null) {
                            vErrors = [err185];
                          } else {
                            vErrors.push(err185);
                          }
                          errors++;
                        }
                      } else {
                        const err186 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/6/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err186];
                        } else {
                          vErrors.push(err186);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err187 = { instancePath, schemaPath: "#/anyOf/6/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err187];
                    } else {
                      vErrors.push(err187);
                    }
                    errors++;
                  }
                  var _valid0 = _errs147 === errors;
                  valid0 = valid0 || _valid0;
                  if (!valid0) {
                    const _errs156 = errors;
                    if (data && typeof data == "object" && !Array.isArray(data)) {
                      if (data.kind === void 0) {
                        const err188 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                        if (vErrors === null) {
                          vErrors = [err188];
                        } else {
                          vErrors.push(err188);
                        }
                        errors++;
                      }
                      if (data.intentId === void 0) {
                        const err189 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "intentId" }, message: "must have required property 'intentId'" };
                        if (vErrors === null) {
                          vErrors = [err189];
                        } else {
                          vErrors.push(err189);
                        }
                        errors++;
                      }
                      if (data.goalId === void 0) {
                        const err190 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                        if (vErrors === null) {
                          vErrors = [err190];
                        } else {
                          vErrors.push(err190);
                        }
                        errors++;
                      }
                      if (data.runId === void 0) {
                        const err191 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                        if (vErrors === null) {
                          vErrors = [err191];
                        } else {
                          vErrors.push(err191);
                        }
                        errors++;
                      }
                      if (data.actionId === void 0) {
                        const err192 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "actionId" }, message: "must have required property 'actionId'" };
                        if (vErrors === null) {
                          vErrors = [err192];
                        } else {
                          vErrors.push(err192);
                        }
                        errors++;
                      }
                      for (const key12 in data) {
                        if (!(key12 === "kind" || key12 === "intentId" || key12 === "goalId" || key12 === "runId" || key12 === "actionId" || key12 === "input" || key12 === "scope")) {
                          const err193 = { instancePath, schemaPath: "#/anyOf/7/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key12 }, message: "must NOT have additional properties" };
                          if (vErrors === null) {
                            vErrors = [err193];
                          } else {
                            vErrors.push(err193);
                          }
                          errors++;
                        }
                      }
                      if (data.kind !== void 0) {
                        let data58 = data.kind;
                        if (typeof data58 !== "string") {
                          const err194 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/7/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err194];
                          } else {
                            vErrors.push(err194);
                          }
                          errors++;
                        }
                        if ("action_review" !== data58) {
                          const err195 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/7/properties/kind/const", keyword: "const", params: { allowedValue: "action_review" }, message: "must be equal to constant" };
                          if (vErrors === null) {
                            vErrors = [err195];
                          } else {
                            vErrors.push(err195);
                          }
                          errors++;
                        }
                      }
                      if (data.intentId !== void 0) {
                        let data59 = data.intentId;
                        if (typeof data59 === "string") {
                          if (!pattern0.test(data59)) {
                            const err196 = { instancePath: instancePath + "/intentId", schemaPath: "#/anyOf/7/properties/intentId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                            if (vErrors === null) {
                              vErrors = [err196];
                            } else {
                              vErrors.push(err196);
                            }
                            errors++;
                          }
                        } else {
                          const err197 = { instancePath: instancePath + "/intentId", schemaPath: "#/anyOf/7/properties/intentId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err197];
                          } else {
                            vErrors.push(err197);
                          }
                          errors++;
                        }
                      }
                      if (data.goalId !== void 0) {
                        let data60 = data.goalId;
                        if (typeof data60 === "string") {
                          if (!pattern0.test(data60)) {
                            const err198 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/7/properties/goalId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                            if (vErrors === null) {
                              vErrors = [err198];
                            } else {
                              vErrors.push(err198);
                            }
                            errors++;
                          }
                        } else {
                          const err199 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/7/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err199];
                          } else {
                            vErrors.push(err199);
                          }
                          errors++;
                        }
                      }
                      if (data.runId !== void 0) {
                        let data61 = data.runId;
                        if (typeof data61 === "string") {
                          if (!pattern0.test(data61)) {
                            const err200 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/7/properties/runId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                            if (vErrors === null) {
                              vErrors = [err200];
                            } else {
                              vErrors.push(err200);
                            }
                            errors++;
                          }
                        } else {
                          const err201 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/7/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err201];
                          } else {
                            vErrors.push(err201);
                          }
                          errors++;
                        }
                      }
                      if (data.actionId !== void 0) {
                        let data62 = data.actionId;
                        if (typeof data62 === "string") {
                          if (!pattern0.test(data62)) {
                            const err202 = { instancePath: instancePath + "/actionId", schemaPath: "#/anyOf/7/properties/actionId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                            if (vErrors === null) {
                              vErrors = [err202];
                            } else {
                              vErrors.push(err202);
                            }
                            errors++;
                          }
                        } else {
                          const err203 = { instancePath: instancePath + "/actionId", schemaPath: "#/anyOf/7/properties/actionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err203];
                          } else {
                            vErrors.push(err203);
                          }
                          errors++;
                        }
                      }
                      if (data.input !== void 0) {
                        if (!validate16(data.input, { instancePath: instancePath + "/input", parentData: data, parentDataProperty: "input", rootData })) {
                          vErrors = vErrors === null ? validate16.errors : vErrors.concat(validate16.errors);
                          errors = vErrors.length;
                        }
                      }
                      if (data.scope !== void 0) {
                        let data64 = data.scope;
                        if (typeof data64 !== "string") {
                          const err204 = { instancePath: instancePath + "/scope", schemaPath: "#/definitions/BrowserActionReviewScope/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err204];
                          } else {
                            vErrors.push(err204);
                          }
                          errors++;
                        }
                        if (!(data64 === "action" || data64 === "goal" || data64 === "workspace")) {
                          const err205 = { instancePath: instancePath + "/scope", schemaPath: "#/definitions/BrowserActionReviewScope/enum", keyword: "enum", params: { allowedValues: schema26.enum }, message: "must be equal to one of the allowed values" };
                          if (vErrors === null) {
                            vErrors = [err205];
                          } else {
                            vErrors.push(err205);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err206 = { instancePath, schemaPath: "#/anyOf/7/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                      if (vErrors === null) {
                        vErrors = [err206];
                      } else {
                        vErrors.push(err206);
                      }
                      errors++;
                    }
                    var _valid0 = _errs156 === errors;
                    valid0 = valid0 || _valid0;
                  }
                }
              }
            }
          }
        }
      }
      if (!valid0) {
        const err207 = { instancePath, schemaPath: "#/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
        if (vErrors === null) {
          vErrors = [err207];
        } else {
          vErrors.push(err207);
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
export default require_BrowserControlIntentCommand_validator();
