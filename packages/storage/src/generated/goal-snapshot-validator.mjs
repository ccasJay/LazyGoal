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

// GoalSnapshotV1-validator.cjs
var require_GoalSnapshotV1_validator = __commonJS({
  "GoalSnapshotV1-validator.cjs"(exports, module) {
    module.exports = validate10;
    module.exports.default = validate10;
    var schema14 = { "type": "object", "properties": { "supergoal": { "type": "object", "properties": { "workerModel": { "$ref": "#/definitions/GoalSnapshotModelSelectionV1" } }, "required": ["workerModel"], "additionalProperties": false, "description": "\u5185\u7F6E\u7236\u89D2\u8272\u53CA\u521B\u5EFA\u65F6\u51BB\u7ED3\u7684\u5B50\u4EFB\u52A1\u6A21\u578B\u3002" }, "parentGoalId": { "type": "string", "description": "\u540C\u9879\u76EE\u5BBF\u4E3B\u6838\u9A8C\u540E\u7ED1\u5B9A\u7684\u7236 Goal ID\u3002" }, "triggerContext": { "type": "object", "properties": { "triggerId": { "type": "string" }, "authorization": { "type": "object", "properties": { "workspace": { "type": "object", "properties": { "mode": { "type": "string", "enum": ["shared", "worktree"] }, "projectRoot": { "type": "string" }, "executionRoot": { "type": "string" }, "branch": { "type": "string" }, "baseBranch": { "type": "string" }, "baseCommit": { "type": "string" } }, "required": ["mode", "projectRoot", "executionRoot"], "additionalProperties": false }, "toolIds": { "type": "array", "items": { "type": "string" } } }, "required": ["workspace", "toolIds"], "additionalProperties": false } }, "required": ["triggerId", "authorization"], "additionalProperties": false, "description": "Snapshot \u4E2D\u521B\u5EFA Goal \u7684 Trigger \u5173\u8054\u4E0E\u51BB\u7ED3\u7684 Tool \u66B4\u9732\u8303\u56F4\u3002" }, "title": { "type": "string" }, "intent": { "type": "string" }, "promptBundleVersion": { "type": "number", "const": 1 }, "memoryProtocol": { "type": "object", "properties": { "kind": { "type": "string", "const": "structured" }, "version": { "type": "number", "const": 1 } }, "required": ["kind", "version"], "additionalProperties": false }, "modelContextProtocol": { "type": "object", "properties": { "kind": { "type": "string", "const": "trajectory-layered" }, "version": { "type": "number", "const": 1 } }, "required": ["kind", "version"], "additionalProperties": false }, "contextRetrievalProtocol": { "type": "object", "properties": { "kind": { "type": "string", "const": "bm25-lite" }, "version": { "type": "number", "const": 1 } }, "required": ["kind", "version"], "additionalProperties": false }, "profile": { "$ref": "#/definitions/GoalSnapshotProfileV1" }, "supervisor": { "$ref": "#/definitions/GoalSnapshotSupervisorV1", "description": "supervisor \u8EAB\u4EFD\u7ED1\u5B9A\uFF1B\u5B58\u5728\u5373\u8868\u793A\u8BE5 Goal \u5F53\u524D\u6301\u6709 workspace \u7684 supervisor \u8EAB\u4EFD\u3002" }, "executionPolicy": { "type": "object", "properties": { "maxSteps": { "type": "number" } }, "required": ["maxSteps"], "additionalProperties": false } }, "required": ["intent", "promptBundleVersion", "memoryProtocol", "modelContextProtocol", "contextRetrievalProtocol", "profile", "executionPolicy"], "additionalProperties": false, "description": "Snapshot \u4E2D\u51BB\u7ED3\u7684 Goal \u534F\u8BAE\u7EC4\u5408\u4E0E\u6267\u884C\u7B56\u7565\u3002" };
    var schema15 = { "type": "object", "properties": { "reasoningEffort": { "type": "string", "enum": ["none", "low", "medium", "high", "xhigh", "max"], "description": "\u968F\u5FEB\u7167\u6062\u590D\u5F53\u524D Run \u7684\u663E\u5F0F\u63A8\u7406\u6863\u4F4D\u3002" }, "reasoningEfforts": { "type": "array", "items": { "type": "string", "enum": ["none", "low", "medium", "high", "xhigh", "max"] }, "description": "\u5DF2\u786E\u8BA4\u53EF\u5199\u5165\u8BF7\u6C42\u7684\u6A21\u578B\u6863\u4F4D\u80FD\u529B\u3002" }, "provider": { "type": "string" }, "name": { "type": "string" }, "modelId": { "type": "string" }, "protocol": { "type": "string", "description": "\u670D\u52A1\u7AEF\u76EE\u5F55\u89E3\u6790\u7684\u7EBF\u683C\u5F0F\u534F\u8BAE\uFF1B\u6062\u590D\u540E\u6309\u6CE8\u518C\u8868\u5206\u53D1\u3002" }, "contextWindowTokens": { "type": "number" }, "maxOutputTokens": { "type": "number" }, "reasoning": { "type": "boolean", "description": "\u6A21\u578B\u662F\u5426\u652F\u6301\u63A8\u7406\u5185\u5BB9\u3002" }, "vision": { "type": "boolean", "description": "\u6A21\u578B\u662F\u5426\u63A5\u53D7\u56FE\u50CF\u7B49\u89C6\u89C9\u8F93\u5165\u3002" }, "supportsRequiredToolChoice": { "type": "boolean", "description": "Chat Completions \u8DEF\u5F84\u662F\u5426\u63A5\u53D7 `tool_choice: required`\u3002" }, "inputEstimator": { "anyOf": [{ "type": "object", "properties": { "kind": { "type": "string", "const": "character-v1" } }, "required": ["kind"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "token-encoding" }, "encoding": { "type": "string", "enum": ["cl100k_base", "o200k_base"] } }, "required": ["kind", "encoding"], "additionalProperties": false }] } }, "required": ["provider", "modelId", "inputEstimator"], "additionalProperties": false, "description": "Snapshot v1 \u4E2D\u6301\u4E45\u5316\u7684\u6A21\u578B\u9009\u62E9\u4E0E\u7EBF\u683C\u5F0F\u534F\u8BAE\u3002" };
    var func2 = Object.prototype.hasOwnProperty;
    function validate13(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.promotedAt === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "promotedAt" }, message: "must have required property 'promotedAt'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.promotedBy === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "promotedBy" }, message: "must have required property 'promotedBy'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.baseProfile === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "baseProfile" }, message: "must have required property 'baseProfile'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "promotedAt" || key0 === "promotedBy" || key0 === "baseProfile")) {
            const err3 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
        }
        if (data.promotedAt !== void 0) {
          if (typeof data.promotedAt !== "string") {
            const err4 = { instancePath: instancePath + "/promotedAt", schemaPath: "#/properties/promotedAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
        }
        if (data.promotedBy !== void 0) {
          if (typeof data.promotedBy !== "string") {
            const err5 = { instancePath: instancePath + "/promotedBy", schemaPath: "#/properties/promotedBy/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
        if (data.baseProfile !== void 0) {
          let data2 = data.baseProfile;
          if (data2 && typeof data2 == "object" && !Array.isArray(data2)) {
            if (data2.id === void 0) {
              const err6 = { instancePath: instancePath + "/baseProfile", schemaPath: "#/definitions/GoalSnapshotProfileV1/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
              if (vErrors === null) {
                vErrors = [err6];
              } else {
                vErrors.push(err6);
              }
              errors++;
            }
            if (data2.systemPrompt === void 0) {
              const err7 = { instancePath: instancePath + "/baseProfile", schemaPath: "#/definitions/GoalSnapshotProfileV1/required", keyword: "required", params: { missingProperty: "systemPrompt" }, message: "must have required property 'systemPrompt'" };
              if (vErrors === null) {
                vErrors = [err7];
              } else {
                vErrors.push(err7);
              }
              errors++;
            }
            if (data2.instructions === void 0) {
              const err8 = { instancePath: instancePath + "/baseProfile", schemaPath: "#/definitions/GoalSnapshotProfileV1/required", keyword: "required", params: { missingProperty: "instructions" }, message: "must have required property 'instructions'" };
              if (vErrors === null) {
                vErrors = [err8];
              } else {
                vErrors.push(err8);
              }
              errors++;
            }
            if (data2.toolIds === void 0) {
              const err9 = { instancePath: instancePath + "/baseProfile", schemaPath: "#/definitions/GoalSnapshotProfileV1/required", keyword: "required", params: { missingProperty: "toolIds" }, message: "must have required property 'toolIds'" };
              if (vErrors === null) {
                vErrors = [err9];
              } else {
                vErrors.push(err9);
              }
              errors++;
            }
            for (const key1 in data2) {
              if (!(key1 === "id" || key1 === "name" || key1 === "description" || key1 === "systemPrompt" || key1 === "instructions" || key1 === "toolIds")) {
                const err10 = { instancePath: instancePath + "/baseProfile", schemaPath: "#/definitions/GoalSnapshotProfileV1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err10];
                } else {
                  vErrors.push(err10);
                }
                errors++;
              }
            }
            if (data2.id !== void 0) {
              if (typeof data2.id !== "string") {
                const err11 = { instancePath: instancePath + "/baseProfile/id", schemaPath: "#/definitions/GoalSnapshotProfileV1/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err11];
                } else {
                  vErrors.push(err11);
                }
                errors++;
              }
            }
            if (data2.name !== void 0) {
              if (typeof data2.name !== "string") {
                const err12 = { instancePath: instancePath + "/baseProfile/name", schemaPath: "#/definitions/GoalSnapshotProfileV1/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err12];
                } else {
                  vErrors.push(err12);
                }
                errors++;
              }
            }
            if (data2.description !== void 0) {
              if (typeof data2.description !== "string") {
                const err13 = { instancePath: instancePath + "/baseProfile/description", schemaPath: "#/definitions/GoalSnapshotProfileV1/properties/description/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err13];
                } else {
                  vErrors.push(err13);
                }
                errors++;
              }
            }
            if (data2.systemPrompt !== void 0) {
              if (typeof data2.systemPrompt !== "string") {
                const err14 = { instancePath: instancePath + "/baseProfile/systemPrompt", schemaPath: "#/definitions/GoalSnapshotProfileV1/properties/systemPrompt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err14];
                } else {
                  vErrors.push(err14);
                }
                errors++;
              }
            }
            if (data2.instructions !== void 0) {
              let data7 = data2.instructions;
              if (Array.isArray(data7)) {
                const len0 = data7.length;
                for (let i0 = 0; i0 < len0; i0++) {
                  if (typeof data7[i0] !== "string") {
                    const err15 = { instancePath: instancePath + "/baseProfile/instructions/" + i0, schemaPath: "#/definitions/GoalSnapshotProfileV1/properties/instructions/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err15];
                    } else {
                      vErrors.push(err15);
                    }
                    errors++;
                  }
                }
              } else {
                const err16 = { instancePath: instancePath + "/baseProfile/instructions", schemaPath: "#/definitions/GoalSnapshotProfileV1/properties/instructions/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                if (vErrors === null) {
                  vErrors = [err16];
                } else {
                  vErrors.push(err16);
                }
                errors++;
              }
            }
            if (data2.toolIds !== void 0) {
              let data9 = data2.toolIds;
              if (Array.isArray(data9)) {
                const len1 = data9.length;
                for (let i1 = 0; i1 < len1; i1++) {
                  if (typeof data9[i1] !== "string") {
                    const err17 = { instancePath: instancePath + "/baseProfile/toolIds/" + i1, schemaPath: "#/definitions/GoalSnapshotProfileV1/properties/toolIds/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err17];
                    } else {
                      vErrors.push(err17);
                    }
                    errors++;
                  }
                }
              } else {
                const err18 = { instancePath: instancePath + "/baseProfile/toolIds", schemaPath: "#/definitions/GoalSnapshotProfileV1/properties/toolIds/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                if (vErrors === null) {
                  vErrors = [err18];
                } else {
                  vErrors.push(err18);
                }
                errors++;
              }
            }
          } else {
            const err19 = { instancePath: instancePath + "/baseProfile", schemaPath: "#/definitions/GoalSnapshotProfileV1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err19];
            } else {
              vErrors.push(err19);
            }
            errors++;
          }
        }
      } else {
        const err20 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err20];
        } else {
          vErrors.push(err20);
        }
        errors++;
      }
      validate13.errors = vErrors;
      return errors === 0;
    }
    function validate12(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.intent === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "intent" }, message: "must have required property 'intent'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.promptBundleVersion === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "promptBundleVersion" }, message: "must have required property 'promptBundleVersion'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.memoryProtocol === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "memoryProtocol" }, message: "must have required property 'memoryProtocol'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.modelContextProtocol === void 0) {
          const err3 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "modelContextProtocol" }, message: "must have required property 'modelContextProtocol'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        if (data.contextRetrievalProtocol === void 0) {
          const err4 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "contextRetrievalProtocol" }, message: "must have required property 'contextRetrievalProtocol'" };
          if (vErrors === null) {
            vErrors = [err4];
          } else {
            vErrors.push(err4);
          }
          errors++;
        }
        if (data.profile === void 0) {
          const err5 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "profile" }, message: "must have required property 'profile'" };
          if (vErrors === null) {
            vErrors = [err5];
          } else {
            vErrors.push(err5);
          }
          errors++;
        }
        if (data.executionPolicy === void 0) {
          const err6 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "executionPolicy" }, message: "must have required property 'executionPolicy'" };
          if (vErrors === null) {
            vErrors = [err6];
          } else {
            vErrors.push(err6);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!func2.call(schema14.properties, key0)) {
            const err7 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
        }
        if (data.supergoal !== void 0) {
          let data0 = data.supergoal;
          if (data0 && typeof data0 == "object" && !Array.isArray(data0)) {
            if (data0.workerModel === void 0) {
              const err8 = { instancePath: instancePath + "/supergoal", schemaPath: "#/properties/supergoal/required", keyword: "required", params: { missingProperty: "workerModel" }, message: "must have required property 'workerModel'" };
              if (vErrors === null) {
                vErrors = [err8];
              } else {
                vErrors.push(err8);
              }
              errors++;
            }
            for (const key1 in data0) {
              if (!(key1 === "workerModel")) {
                const err9 = { instancePath: instancePath + "/supergoal", schemaPath: "#/properties/supergoal/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err9];
                } else {
                  vErrors.push(err9);
                }
                errors++;
              }
            }
            if (data0.workerModel !== void 0) {
              let data1 = data0.workerModel;
              if (data1 && typeof data1 == "object" && !Array.isArray(data1)) {
                if (data1.provider === void 0) {
                  const err10 = { instancePath: instancePath + "/supergoal/workerModel", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/required", keyword: "required", params: { missingProperty: "provider" }, message: "must have required property 'provider'" };
                  if (vErrors === null) {
                    vErrors = [err10];
                  } else {
                    vErrors.push(err10);
                  }
                  errors++;
                }
                if (data1.modelId === void 0) {
                  const err11 = { instancePath: instancePath + "/supergoal/workerModel", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/required", keyword: "required", params: { missingProperty: "modelId" }, message: "must have required property 'modelId'" };
                  if (vErrors === null) {
                    vErrors = [err11];
                  } else {
                    vErrors.push(err11);
                  }
                  errors++;
                }
                if (data1.inputEstimator === void 0) {
                  const err12 = { instancePath: instancePath + "/supergoal/workerModel", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/required", keyword: "required", params: { missingProperty: "inputEstimator" }, message: "must have required property 'inputEstimator'" };
                  if (vErrors === null) {
                    vErrors = [err12];
                  } else {
                    vErrors.push(err12);
                  }
                  errors++;
                }
                for (const key2 in data1) {
                  if (!func2.call(schema15.properties, key2)) {
                    const err13 = { instancePath: instancePath + "/supergoal/workerModel", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err13];
                    } else {
                      vErrors.push(err13);
                    }
                    errors++;
                  }
                }
                if (data1.reasoningEffort !== void 0) {
                  let data2 = data1.reasoningEffort;
                  if (typeof data2 !== "string") {
                    const err14 = { instancePath: instancePath + "/supergoal/workerModel/reasoningEffort", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/reasoningEffort/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err14];
                    } else {
                      vErrors.push(err14);
                    }
                    errors++;
                  }
                  if (!(data2 === "none" || data2 === "low" || data2 === "medium" || data2 === "high" || data2 === "xhigh" || data2 === "max")) {
                    const err15 = { instancePath: instancePath + "/supergoal/workerModel/reasoningEffort", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/reasoningEffort/enum", keyword: "enum", params: { allowedValues: schema15.properties.reasoningEffort.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err15];
                    } else {
                      vErrors.push(err15);
                    }
                    errors++;
                  }
                }
                if (data1.reasoningEfforts !== void 0) {
                  let data3 = data1.reasoningEfforts;
                  if (Array.isArray(data3)) {
                    const len0 = data3.length;
                    for (let i0 = 0; i0 < len0; i0++) {
                      let data4 = data3[i0];
                      if (typeof data4 !== "string") {
                        const err16 = { instancePath: instancePath + "/supergoal/workerModel/reasoningEfforts/" + i0, schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/reasoningEfforts/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err16];
                        } else {
                          vErrors.push(err16);
                        }
                        errors++;
                      }
                      if (!(data4 === "none" || data4 === "low" || data4 === "medium" || data4 === "high" || data4 === "xhigh" || data4 === "max")) {
                        const err17 = { instancePath: instancePath + "/supergoal/workerModel/reasoningEfforts/" + i0, schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/reasoningEfforts/items/enum", keyword: "enum", params: { allowedValues: schema15.properties.reasoningEfforts.items.enum }, message: "must be equal to one of the allowed values" };
                        if (vErrors === null) {
                          vErrors = [err17];
                        } else {
                          vErrors.push(err17);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err18 = { instancePath: instancePath + "/supergoal/workerModel/reasoningEfforts", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/reasoningEfforts/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err18];
                    } else {
                      vErrors.push(err18);
                    }
                    errors++;
                  }
                }
                if (data1.provider !== void 0) {
                  if (typeof data1.provider !== "string") {
                    const err19 = { instancePath: instancePath + "/supergoal/workerModel/provider", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/provider/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err19];
                    } else {
                      vErrors.push(err19);
                    }
                    errors++;
                  }
                }
                if (data1.name !== void 0) {
                  if (typeof data1.name !== "string") {
                    const err20 = { instancePath: instancePath + "/supergoal/workerModel/name", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err20];
                    } else {
                      vErrors.push(err20);
                    }
                    errors++;
                  }
                }
                if (data1.modelId !== void 0) {
                  if (typeof data1.modelId !== "string") {
                    const err21 = { instancePath: instancePath + "/supergoal/workerModel/modelId", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/modelId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err21];
                    } else {
                      vErrors.push(err21);
                    }
                    errors++;
                  }
                }
                if (data1.protocol !== void 0) {
                  if (typeof data1.protocol !== "string") {
                    const err22 = { instancePath: instancePath + "/supergoal/workerModel/protocol", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/protocol/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err22];
                    } else {
                      vErrors.push(err22);
                    }
                    errors++;
                  }
                }
                if (data1.contextWindowTokens !== void 0) {
                  let data9 = data1.contextWindowTokens;
                  if (!(typeof data9 == "number" && isFinite(data9))) {
                    const err23 = { instancePath: instancePath + "/supergoal/workerModel/contextWindowTokens", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/contextWindowTokens/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err23];
                    } else {
                      vErrors.push(err23);
                    }
                    errors++;
                  }
                }
                if (data1.maxOutputTokens !== void 0) {
                  let data10 = data1.maxOutputTokens;
                  if (!(typeof data10 == "number" && isFinite(data10))) {
                    const err24 = { instancePath: instancePath + "/supergoal/workerModel/maxOutputTokens", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/maxOutputTokens/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err24];
                    } else {
                      vErrors.push(err24);
                    }
                    errors++;
                  }
                }
                if (data1.reasoning !== void 0) {
                  if (typeof data1.reasoning !== "boolean") {
                    const err25 = { instancePath: instancePath + "/supergoal/workerModel/reasoning", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/reasoning/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                    if (vErrors === null) {
                      vErrors = [err25];
                    } else {
                      vErrors.push(err25);
                    }
                    errors++;
                  }
                }
                if (data1.vision !== void 0) {
                  if (typeof data1.vision !== "boolean") {
                    const err26 = { instancePath: instancePath + "/supergoal/workerModel/vision", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/vision/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                    if (vErrors === null) {
                      vErrors = [err26];
                    } else {
                      vErrors.push(err26);
                    }
                    errors++;
                  }
                }
                if (data1.supportsRequiredToolChoice !== void 0) {
                  if (typeof data1.supportsRequiredToolChoice !== "boolean") {
                    const err27 = { instancePath: instancePath + "/supergoal/workerModel/supportsRequiredToolChoice", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/supportsRequiredToolChoice/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                    if (vErrors === null) {
                      vErrors = [err27];
                    } else {
                      vErrors.push(err27);
                    }
                    errors++;
                  }
                }
                if (data1.inputEstimator !== void 0) {
                  let data14 = data1.inputEstimator;
                  const _errs34 = errors;
                  let valid6 = false;
                  const _errs35 = errors;
                  if (data14 && typeof data14 == "object" && !Array.isArray(data14)) {
                    if (data14.kind === void 0) {
                      const err28 = { instancePath: instancePath + "/supergoal/workerModel/inputEstimator", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/inputEstimator/anyOf/0/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                      if (vErrors === null) {
                        vErrors = [err28];
                      } else {
                        vErrors.push(err28);
                      }
                      errors++;
                    }
                    for (const key3 in data14) {
                      if (!(key3 === "kind")) {
                        const err29 = { instancePath: instancePath + "/supergoal/workerModel/inputEstimator", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/inputEstimator/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err29];
                        } else {
                          vErrors.push(err29);
                        }
                        errors++;
                      }
                    }
                    if (data14.kind !== void 0) {
                      let data15 = data14.kind;
                      if (typeof data15 !== "string") {
                        const err30 = { instancePath: instancePath + "/supergoal/workerModel/inputEstimator/kind", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/inputEstimator/anyOf/0/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err30];
                        } else {
                          vErrors.push(err30);
                        }
                        errors++;
                      }
                      if ("character-v1" !== data15) {
                        const err31 = { instancePath: instancePath + "/supergoal/workerModel/inputEstimator/kind", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/inputEstimator/anyOf/0/properties/kind/const", keyword: "const", params: { allowedValue: "character-v1" }, message: "must be equal to constant" };
                        if (vErrors === null) {
                          vErrors = [err31];
                        } else {
                          vErrors.push(err31);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err32 = { instancePath: instancePath + "/supergoal/workerModel/inputEstimator", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/inputEstimator/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err32];
                    } else {
                      vErrors.push(err32);
                    }
                    errors++;
                  }
                  var _valid0 = _errs35 === errors;
                  valid6 = valid6 || _valid0;
                  if (!valid6) {
                    const _errs40 = errors;
                    if (data14 && typeof data14 == "object" && !Array.isArray(data14)) {
                      if (data14.kind === void 0) {
                        const err33 = { instancePath: instancePath + "/supergoal/workerModel/inputEstimator", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/inputEstimator/anyOf/1/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                        if (vErrors === null) {
                          vErrors = [err33];
                        } else {
                          vErrors.push(err33);
                        }
                        errors++;
                      }
                      if (data14.encoding === void 0) {
                        const err34 = { instancePath: instancePath + "/supergoal/workerModel/inputEstimator", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/inputEstimator/anyOf/1/required", keyword: "required", params: { missingProperty: "encoding" }, message: "must have required property 'encoding'" };
                        if (vErrors === null) {
                          vErrors = [err34];
                        } else {
                          vErrors.push(err34);
                        }
                        errors++;
                      }
                      for (const key4 in data14) {
                        if (!(key4 === "kind" || key4 === "encoding")) {
                          const err35 = { instancePath: instancePath + "/supergoal/workerModel/inputEstimator", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/inputEstimator/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key4 }, message: "must NOT have additional properties" };
                          if (vErrors === null) {
                            vErrors = [err35];
                          } else {
                            vErrors.push(err35);
                          }
                          errors++;
                        }
                      }
                      if (data14.kind !== void 0) {
                        let data16 = data14.kind;
                        if (typeof data16 !== "string") {
                          const err36 = { instancePath: instancePath + "/supergoal/workerModel/inputEstimator/kind", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/inputEstimator/anyOf/1/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err36];
                          } else {
                            vErrors.push(err36);
                          }
                          errors++;
                        }
                        if ("token-encoding" !== data16) {
                          const err37 = { instancePath: instancePath + "/supergoal/workerModel/inputEstimator/kind", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/inputEstimator/anyOf/1/properties/kind/const", keyword: "const", params: { allowedValue: "token-encoding" }, message: "must be equal to constant" };
                          if (vErrors === null) {
                            vErrors = [err37];
                          } else {
                            vErrors.push(err37);
                          }
                          errors++;
                        }
                      }
                      if (data14.encoding !== void 0) {
                        let data17 = data14.encoding;
                        if (typeof data17 !== "string") {
                          const err38 = { instancePath: instancePath + "/supergoal/workerModel/inputEstimator/encoding", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/inputEstimator/anyOf/1/properties/encoding/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err38];
                          } else {
                            vErrors.push(err38);
                          }
                          errors++;
                        }
                        if (!(data17 === "cl100k_base" || data17 === "o200k_base")) {
                          const err39 = { instancePath: instancePath + "/supergoal/workerModel/inputEstimator/encoding", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/inputEstimator/anyOf/1/properties/encoding/enum", keyword: "enum", params: { allowedValues: schema15.properties.inputEstimator.anyOf[1].properties.encoding.enum }, message: "must be equal to one of the allowed values" };
                          if (vErrors === null) {
                            vErrors = [err39];
                          } else {
                            vErrors.push(err39);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err40 = { instancePath: instancePath + "/supergoal/workerModel/inputEstimator", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/inputEstimator/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                      if (vErrors === null) {
                        vErrors = [err40];
                      } else {
                        vErrors.push(err40);
                      }
                      errors++;
                    }
                    var _valid0 = _errs40 === errors;
                    valid6 = valid6 || _valid0;
                  }
                  if (!valid6) {
                    const err41 = { instancePath: instancePath + "/supergoal/workerModel/inputEstimator", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/inputEstimator/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                    if (vErrors === null) {
                      vErrors = [err41];
                    } else {
                      vErrors.push(err41);
                    }
                    errors++;
                  } else {
                    errors = _errs34;
                    if (vErrors !== null) {
                      if (_errs34) {
                        vErrors.length = _errs34;
                      } else {
                        vErrors = null;
                      }
                    }
                  }
                }
              } else {
                const err42 = { instancePath: instancePath + "/supergoal/workerModel", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err42];
                } else {
                  vErrors.push(err42);
                }
                errors++;
              }
            }
          } else {
            const err43 = { instancePath: instancePath + "/supergoal", schemaPath: "#/properties/supergoal/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err43];
            } else {
              vErrors.push(err43);
            }
            errors++;
          }
        }
        if (data.parentGoalId !== void 0) {
          if (typeof data.parentGoalId !== "string") {
            const err44 = { instancePath: instancePath + "/parentGoalId", schemaPath: "#/properties/parentGoalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err44];
            } else {
              vErrors.push(err44);
            }
            errors++;
          }
        }
        if (data.triggerContext !== void 0) {
          let data19 = data.triggerContext;
          if (data19 && typeof data19 == "object" && !Array.isArray(data19)) {
            if (data19.triggerId === void 0) {
              const err45 = { instancePath: instancePath + "/triggerContext", schemaPath: "#/properties/triggerContext/required", keyword: "required", params: { missingProperty: "triggerId" }, message: "must have required property 'triggerId'" };
              if (vErrors === null) {
                vErrors = [err45];
              } else {
                vErrors.push(err45);
              }
              errors++;
            }
            if (data19.authorization === void 0) {
              const err46 = { instancePath: instancePath + "/triggerContext", schemaPath: "#/properties/triggerContext/required", keyword: "required", params: { missingProperty: "authorization" }, message: "must have required property 'authorization'" };
              if (vErrors === null) {
                vErrors = [err46];
              } else {
                vErrors.push(err46);
              }
              errors++;
            }
            for (const key5 in data19) {
              if (!(key5 === "triggerId" || key5 === "authorization")) {
                const err47 = { instancePath: instancePath + "/triggerContext", schemaPath: "#/properties/triggerContext/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key5 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err47];
                } else {
                  vErrors.push(err47);
                }
                errors++;
              }
            }
            if (data19.triggerId !== void 0) {
              if (typeof data19.triggerId !== "string") {
                const err48 = { instancePath: instancePath + "/triggerContext/triggerId", schemaPath: "#/properties/triggerContext/properties/triggerId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err48];
                } else {
                  vErrors.push(err48);
                }
                errors++;
              }
            }
            if (data19.authorization !== void 0) {
              let data21 = data19.authorization;
              if (data21 && typeof data21 == "object" && !Array.isArray(data21)) {
                if (data21.workspace === void 0) {
                  const err49 = { instancePath: instancePath + "/triggerContext/authorization", schemaPath: "#/properties/triggerContext/properties/authorization/required", keyword: "required", params: { missingProperty: "workspace" }, message: "must have required property 'workspace'" };
                  if (vErrors === null) {
                    vErrors = [err49];
                  } else {
                    vErrors.push(err49);
                  }
                  errors++;
                }
                if (data21.toolIds === void 0) {
                  const err50 = { instancePath: instancePath + "/triggerContext/authorization", schemaPath: "#/properties/triggerContext/properties/authorization/required", keyword: "required", params: { missingProperty: "toolIds" }, message: "must have required property 'toolIds'" };
                  if (vErrors === null) {
                    vErrors = [err50];
                  } else {
                    vErrors.push(err50);
                  }
                  errors++;
                }
                for (const key6 in data21) {
                  if (!(key6 === "workspace" || key6 === "toolIds")) {
                    const err51 = { instancePath: instancePath + "/triggerContext/authorization", schemaPath: "#/properties/triggerContext/properties/authorization/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key6 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err51];
                    } else {
                      vErrors.push(err51);
                    }
                    errors++;
                  }
                }
                if (data21.workspace !== void 0) {
                  let data22 = data21.workspace;
                  if (data22 && typeof data22 == "object" && !Array.isArray(data22)) {
                    if (data22.mode === void 0) {
                      const err52 = { instancePath: instancePath + "/triggerContext/authorization/workspace", schemaPath: "#/properties/triggerContext/properties/authorization/properties/workspace/required", keyword: "required", params: { missingProperty: "mode" }, message: "must have required property 'mode'" };
                      if (vErrors === null) {
                        vErrors = [err52];
                      } else {
                        vErrors.push(err52);
                      }
                      errors++;
                    }
                    if (data22.projectRoot === void 0) {
                      const err53 = { instancePath: instancePath + "/triggerContext/authorization/workspace", schemaPath: "#/properties/triggerContext/properties/authorization/properties/workspace/required", keyword: "required", params: { missingProperty: "projectRoot" }, message: "must have required property 'projectRoot'" };
                      if (vErrors === null) {
                        vErrors = [err53];
                      } else {
                        vErrors.push(err53);
                      }
                      errors++;
                    }
                    if (data22.executionRoot === void 0) {
                      const err54 = { instancePath: instancePath + "/triggerContext/authorization/workspace", schemaPath: "#/properties/triggerContext/properties/authorization/properties/workspace/required", keyword: "required", params: { missingProperty: "executionRoot" }, message: "must have required property 'executionRoot'" };
                      if (vErrors === null) {
                        vErrors = [err54];
                      } else {
                        vErrors.push(err54);
                      }
                      errors++;
                    }
                    for (const key7 in data22) {
                      if (!(key7 === "mode" || key7 === "projectRoot" || key7 === "executionRoot" || key7 === "branch" || key7 === "baseBranch" || key7 === "baseCommit")) {
                        const err55 = { instancePath: instancePath + "/triggerContext/authorization/workspace", schemaPath: "#/properties/triggerContext/properties/authorization/properties/workspace/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key7 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err55];
                        } else {
                          vErrors.push(err55);
                        }
                        errors++;
                      }
                    }
                    if (data22.mode !== void 0) {
                      let data23 = data22.mode;
                      if (typeof data23 !== "string") {
                        const err56 = { instancePath: instancePath + "/triggerContext/authorization/workspace/mode", schemaPath: "#/properties/triggerContext/properties/authorization/properties/workspace/properties/mode/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err56];
                        } else {
                          vErrors.push(err56);
                        }
                        errors++;
                      }
                      if (!(data23 === "shared" || data23 === "worktree")) {
                        const err57 = { instancePath: instancePath + "/triggerContext/authorization/workspace/mode", schemaPath: "#/properties/triggerContext/properties/authorization/properties/workspace/properties/mode/enum", keyword: "enum", params: { allowedValues: schema14.properties.triggerContext.properties.authorization.properties.workspace.properties.mode.enum }, message: "must be equal to one of the allowed values" };
                        if (vErrors === null) {
                          vErrors = [err57];
                        } else {
                          vErrors.push(err57);
                        }
                        errors++;
                      }
                    }
                    if (data22.projectRoot !== void 0) {
                      if (typeof data22.projectRoot !== "string") {
                        const err58 = { instancePath: instancePath + "/triggerContext/authorization/workspace/projectRoot", schemaPath: "#/properties/triggerContext/properties/authorization/properties/workspace/properties/projectRoot/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err58];
                        } else {
                          vErrors.push(err58);
                        }
                        errors++;
                      }
                    }
                    if (data22.executionRoot !== void 0) {
                      if (typeof data22.executionRoot !== "string") {
                        const err59 = { instancePath: instancePath + "/triggerContext/authorization/workspace/executionRoot", schemaPath: "#/properties/triggerContext/properties/authorization/properties/workspace/properties/executionRoot/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err59];
                        } else {
                          vErrors.push(err59);
                        }
                        errors++;
                      }
                    }
                    if (data22.branch !== void 0) {
                      if (typeof data22.branch !== "string") {
                        const err60 = { instancePath: instancePath + "/triggerContext/authorization/workspace/branch", schemaPath: "#/properties/triggerContext/properties/authorization/properties/workspace/properties/branch/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err60];
                        } else {
                          vErrors.push(err60);
                        }
                        errors++;
                      }
                    }
                    if (data22.baseBranch !== void 0) {
                      if (typeof data22.baseBranch !== "string") {
                        const err61 = { instancePath: instancePath + "/triggerContext/authorization/workspace/baseBranch", schemaPath: "#/properties/triggerContext/properties/authorization/properties/workspace/properties/baseBranch/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err61];
                        } else {
                          vErrors.push(err61);
                        }
                        errors++;
                      }
                    }
                    if (data22.baseCommit !== void 0) {
                      if (typeof data22.baseCommit !== "string") {
                        const err62 = { instancePath: instancePath + "/triggerContext/authorization/workspace/baseCommit", schemaPath: "#/properties/triggerContext/properties/authorization/properties/workspace/properties/baseCommit/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err62];
                        } else {
                          vErrors.push(err62);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err63 = { instancePath: instancePath + "/triggerContext/authorization/workspace", schemaPath: "#/properties/triggerContext/properties/authorization/properties/workspace/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err63];
                    } else {
                      vErrors.push(err63);
                    }
                    errors++;
                  }
                }
                if (data21.toolIds !== void 0) {
                  let data29 = data21.toolIds;
                  if (Array.isArray(data29)) {
                    const len1 = data29.length;
                    for (let i1 = 0; i1 < len1; i1++) {
                      if (typeof data29[i1] !== "string") {
                        const err64 = { instancePath: instancePath + "/triggerContext/authorization/toolIds/" + i1, schemaPath: "#/properties/triggerContext/properties/authorization/properties/toolIds/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err64];
                        } else {
                          vErrors.push(err64);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err65 = { instancePath: instancePath + "/triggerContext/authorization/toolIds", schemaPath: "#/properties/triggerContext/properties/authorization/properties/toolIds/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err65];
                    } else {
                      vErrors.push(err65);
                    }
                    errors++;
                  }
                }
              } else {
                const err66 = { instancePath: instancePath + "/triggerContext/authorization", schemaPath: "#/properties/triggerContext/properties/authorization/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err66];
                } else {
                  vErrors.push(err66);
                }
                errors++;
              }
            }
          } else {
            const err67 = { instancePath: instancePath + "/triggerContext", schemaPath: "#/properties/triggerContext/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err67];
            } else {
              vErrors.push(err67);
            }
            errors++;
          }
        }
        if (data.title !== void 0) {
          if (typeof data.title !== "string") {
            const err68 = { instancePath: instancePath + "/title", schemaPath: "#/properties/title/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err68];
            } else {
              vErrors.push(err68);
            }
            errors++;
          }
        }
        if (data.intent !== void 0) {
          if (typeof data.intent !== "string") {
            const err69 = { instancePath: instancePath + "/intent", schemaPath: "#/properties/intent/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err69];
            } else {
              vErrors.push(err69);
            }
            errors++;
          }
        }
        if (data.promptBundleVersion !== void 0) {
          let data33 = data.promptBundleVersion;
          if (!(typeof data33 == "number" && isFinite(data33))) {
            const err70 = { instancePath: instancePath + "/promptBundleVersion", schemaPath: "#/properties/promptBundleVersion/type", keyword: "type", params: { type: "number" }, message: "must be number" };
            if (vErrors === null) {
              vErrors = [err70];
            } else {
              vErrors.push(err70);
            }
            errors++;
          }
          if (1 !== data33) {
            const err71 = { instancePath: instancePath + "/promptBundleVersion", schemaPath: "#/properties/promptBundleVersion/const", keyword: "const", params: { allowedValue: 1 }, message: "must be equal to constant" };
            if (vErrors === null) {
              vErrors = [err71];
            } else {
              vErrors.push(err71);
            }
            errors++;
          }
        }
        if (data.memoryProtocol !== void 0) {
          let data34 = data.memoryProtocol;
          if (data34 && typeof data34 == "object" && !Array.isArray(data34)) {
            if (data34.kind === void 0) {
              const err72 = { instancePath: instancePath + "/memoryProtocol", schemaPath: "#/properties/memoryProtocol/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
              if (vErrors === null) {
                vErrors = [err72];
              } else {
                vErrors.push(err72);
              }
              errors++;
            }
            if (data34.version === void 0) {
              const err73 = { instancePath: instancePath + "/memoryProtocol", schemaPath: "#/properties/memoryProtocol/required", keyword: "required", params: { missingProperty: "version" }, message: "must have required property 'version'" };
              if (vErrors === null) {
                vErrors = [err73];
              } else {
                vErrors.push(err73);
              }
              errors++;
            }
            for (const key8 in data34) {
              if (!(key8 === "kind" || key8 === "version")) {
                const err74 = { instancePath: instancePath + "/memoryProtocol", schemaPath: "#/properties/memoryProtocol/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key8 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err74];
                } else {
                  vErrors.push(err74);
                }
                errors++;
              }
            }
            if (data34.kind !== void 0) {
              let data35 = data34.kind;
              if (typeof data35 !== "string") {
                const err75 = { instancePath: instancePath + "/memoryProtocol/kind", schemaPath: "#/properties/memoryProtocol/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err75];
                } else {
                  vErrors.push(err75);
                }
                errors++;
              }
              if ("structured" !== data35) {
                const err76 = { instancePath: instancePath + "/memoryProtocol/kind", schemaPath: "#/properties/memoryProtocol/properties/kind/const", keyword: "const", params: { allowedValue: "structured" }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err76];
                } else {
                  vErrors.push(err76);
                }
                errors++;
              }
            }
            if (data34.version !== void 0) {
              let data36 = data34.version;
              if (!(typeof data36 == "number" && isFinite(data36))) {
                const err77 = { instancePath: instancePath + "/memoryProtocol/version", schemaPath: "#/properties/memoryProtocol/properties/version/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err77];
                } else {
                  vErrors.push(err77);
                }
                errors++;
              }
              if (1 !== data36) {
                const err78 = { instancePath: instancePath + "/memoryProtocol/version", schemaPath: "#/properties/memoryProtocol/properties/version/const", keyword: "const", params: { allowedValue: 1 }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err78];
                } else {
                  vErrors.push(err78);
                }
                errors++;
              }
            }
          } else {
            const err79 = { instancePath: instancePath + "/memoryProtocol", schemaPath: "#/properties/memoryProtocol/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err79];
            } else {
              vErrors.push(err79);
            }
            errors++;
          }
        }
        if (data.modelContextProtocol !== void 0) {
          let data37 = data.modelContextProtocol;
          if (data37 && typeof data37 == "object" && !Array.isArray(data37)) {
            if (data37.kind === void 0) {
              const err80 = { instancePath: instancePath + "/modelContextProtocol", schemaPath: "#/properties/modelContextProtocol/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
              if (vErrors === null) {
                vErrors = [err80];
              } else {
                vErrors.push(err80);
              }
              errors++;
            }
            if (data37.version === void 0) {
              const err81 = { instancePath: instancePath + "/modelContextProtocol", schemaPath: "#/properties/modelContextProtocol/required", keyword: "required", params: { missingProperty: "version" }, message: "must have required property 'version'" };
              if (vErrors === null) {
                vErrors = [err81];
              } else {
                vErrors.push(err81);
              }
              errors++;
            }
            for (const key9 in data37) {
              if (!(key9 === "kind" || key9 === "version")) {
                const err82 = { instancePath: instancePath + "/modelContextProtocol", schemaPath: "#/properties/modelContextProtocol/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key9 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err82];
                } else {
                  vErrors.push(err82);
                }
                errors++;
              }
            }
            if (data37.kind !== void 0) {
              let data38 = data37.kind;
              if (typeof data38 !== "string") {
                const err83 = { instancePath: instancePath + "/modelContextProtocol/kind", schemaPath: "#/properties/modelContextProtocol/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err83];
                } else {
                  vErrors.push(err83);
                }
                errors++;
              }
              if ("trajectory-layered" !== data38) {
                const err84 = { instancePath: instancePath + "/modelContextProtocol/kind", schemaPath: "#/properties/modelContextProtocol/properties/kind/const", keyword: "const", params: { allowedValue: "trajectory-layered" }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err84];
                } else {
                  vErrors.push(err84);
                }
                errors++;
              }
            }
            if (data37.version !== void 0) {
              let data39 = data37.version;
              if (!(typeof data39 == "number" && isFinite(data39))) {
                const err85 = { instancePath: instancePath + "/modelContextProtocol/version", schemaPath: "#/properties/modelContextProtocol/properties/version/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err85];
                } else {
                  vErrors.push(err85);
                }
                errors++;
              }
              if (1 !== data39) {
                const err86 = { instancePath: instancePath + "/modelContextProtocol/version", schemaPath: "#/properties/modelContextProtocol/properties/version/const", keyword: "const", params: { allowedValue: 1 }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err86];
                } else {
                  vErrors.push(err86);
                }
                errors++;
              }
            }
          } else {
            const err87 = { instancePath: instancePath + "/modelContextProtocol", schemaPath: "#/properties/modelContextProtocol/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err87];
            } else {
              vErrors.push(err87);
            }
            errors++;
          }
        }
        if (data.contextRetrievalProtocol !== void 0) {
          let data40 = data.contextRetrievalProtocol;
          if (data40 && typeof data40 == "object" && !Array.isArray(data40)) {
            if (data40.kind === void 0) {
              const err88 = { instancePath: instancePath + "/contextRetrievalProtocol", schemaPath: "#/properties/contextRetrievalProtocol/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
              if (vErrors === null) {
                vErrors = [err88];
              } else {
                vErrors.push(err88);
              }
              errors++;
            }
            if (data40.version === void 0) {
              const err89 = { instancePath: instancePath + "/contextRetrievalProtocol", schemaPath: "#/properties/contextRetrievalProtocol/required", keyword: "required", params: { missingProperty: "version" }, message: "must have required property 'version'" };
              if (vErrors === null) {
                vErrors = [err89];
              } else {
                vErrors.push(err89);
              }
              errors++;
            }
            for (const key10 in data40) {
              if (!(key10 === "kind" || key10 === "version")) {
                const err90 = { instancePath: instancePath + "/contextRetrievalProtocol", schemaPath: "#/properties/contextRetrievalProtocol/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key10 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err90];
                } else {
                  vErrors.push(err90);
                }
                errors++;
              }
            }
            if (data40.kind !== void 0) {
              let data41 = data40.kind;
              if (typeof data41 !== "string") {
                const err91 = { instancePath: instancePath + "/contextRetrievalProtocol/kind", schemaPath: "#/properties/contextRetrievalProtocol/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err91];
                } else {
                  vErrors.push(err91);
                }
                errors++;
              }
              if ("bm25-lite" !== data41) {
                const err92 = { instancePath: instancePath + "/contextRetrievalProtocol/kind", schemaPath: "#/properties/contextRetrievalProtocol/properties/kind/const", keyword: "const", params: { allowedValue: "bm25-lite" }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err92];
                } else {
                  vErrors.push(err92);
                }
                errors++;
              }
            }
            if (data40.version !== void 0) {
              let data42 = data40.version;
              if (!(typeof data42 == "number" && isFinite(data42))) {
                const err93 = { instancePath: instancePath + "/contextRetrievalProtocol/version", schemaPath: "#/properties/contextRetrievalProtocol/properties/version/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err93];
                } else {
                  vErrors.push(err93);
                }
                errors++;
              }
              if (1 !== data42) {
                const err94 = { instancePath: instancePath + "/contextRetrievalProtocol/version", schemaPath: "#/properties/contextRetrievalProtocol/properties/version/const", keyword: "const", params: { allowedValue: 1 }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err94];
                } else {
                  vErrors.push(err94);
                }
                errors++;
              }
            }
          } else {
            const err95 = { instancePath: instancePath + "/contextRetrievalProtocol", schemaPath: "#/properties/contextRetrievalProtocol/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err95];
            } else {
              vErrors.push(err95);
            }
            errors++;
          }
        }
        if (data.profile !== void 0) {
          let data43 = data.profile;
          if (data43 && typeof data43 == "object" && !Array.isArray(data43)) {
            if (data43.id === void 0) {
              const err96 = { instancePath: instancePath + "/profile", schemaPath: "#/definitions/GoalSnapshotProfileV1/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
              if (vErrors === null) {
                vErrors = [err96];
              } else {
                vErrors.push(err96);
              }
              errors++;
            }
            if (data43.systemPrompt === void 0) {
              const err97 = { instancePath: instancePath + "/profile", schemaPath: "#/definitions/GoalSnapshotProfileV1/required", keyword: "required", params: { missingProperty: "systemPrompt" }, message: "must have required property 'systemPrompt'" };
              if (vErrors === null) {
                vErrors = [err97];
              } else {
                vErrors.push(err97);
              }
              errors++;
            }
            if (data43.instructions === void 0) {
              const err98 = { instancePath: instancePath + "/profile", schemaPath: "#/definitions/GoalSnapshotProfileV1/required", keyword: "required", params: { missingProperty: "instructions" }, message: "must have required property 'instructions'" };
              if (vErrors === null) {
                vErrors = [err98];
              } else {
                vErrors.push(err98);
              }
              errors++;
            }
            if (data43.toolIds === void 0) {
              const err99 = { instancePath: instancePath + "/profile", schemaPath: "#/definitions/GoalSnapshotProfileV1/required", keyword: "required", params: { missingProperty: "toolIds" }, message: "must have required property 'toolIds'" };
              if (vErrors === null) {
                vErrors = [err99];
              } else {
                vErrors.push(err99);
              }
              errors++;
            }
            for (const key11 in data43) {
              if (!(key11 === "id" || key11 === "name" || key11 === "description" || key11 === "systemPrompt" || key11 === "instructions" || key11 === "toolIds")) {
                const err100 = { instancePath: instancePath + "/profile", schemaPath: "#/definitions/GoalSnapshotProfileV1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key11 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err100];
                } else {
                  vErrors.push(err100);
                }
                errors++;
              }
            }
            if (data43.id !== void 0) {
              if (typeof data43.id !== "string") {
                const err101 = { instancePath: instancePath + "/profile/id", schemaPath: "#/definitions/GoalSnapshotProfileV1/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err101];
                } else {
                  vErrors.push(err101);
                }
                errors++;
              }
            }
            if (data43.name !== void 0) {
              if (typeof data43.name !== "string") {
                const err102 = { instancePath: instancePath + "/profile/name", schemaPath: "#/definitions/GoalSnapshotProfileV1/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err102];
                } else {
                  vErrors.push(err102);
                }
                errors++;
              }
            }
            if (data43.description !== void 0) {
              if (typeof data43.description !== "string") {
                const err103 = { instancePath: instancePath + "/profile/description", schemaPath: "#/definitions/GoalSnapshotProfileV1/properties/description/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err103];
                } else {
                  vErrors.push(err103);
                }
                errors++;
              }
            }
            if (data43.systemPrompt !== void 0) {
              if (typeof data43.systemPrompt !== "string") {
                const err104 = { instancePath: instancePath + "/profile/systemPrompt", schemaPath: "#/definitions/GoalSnapshotProfileV1/properties/systemPrompt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err104];
                } else {
                  vErrors.push(err104);
                }
                errors++;
              }
            }
            if (data43.instructions !== void 0) {
              let data48 = data43.instructions;
              if (Array.isArray(data48)) {
                const len2 = data48.length;
                for (let i2 = 0; i2 < len2; i2++) {
                  if (typeof data48[i2] !== "string") {
                    const err105 = { instancePath: instancePath + "/profile/instructions/" + i2, schemaPath: "#/definitions/GoalSnapshotProfileV1/properties/instructions/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err105];
                    } else {
                      vErrors.push(err105);
                    }
                    errors++;
                  }
                }
              } else {
                const err106 = { instancePath: instancePath + "/profile/instructions", schemaPath: "#/definitions/GoalSnapshotProfileV1/properties/instructions/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                if (vErrors === null) {
                  vErrors = [err106];
                } else {
                  vErrors.push(err106);
                }
                errors++;
              }
            }
            if (data43.toolIds !== void 0) {
              let data50 = data43.toolIds;
              if (Array.isArray(data50)) {
                const len3 = data50.length;
                for (let i3 = 0; i3 < len3; i3++) {
                  if (typeof data50[i3] !== "string") {
                    const err107 = { instancePath: instancePath + "/profile/toolIds/" + i3, schemaPath: "#/definitions/GoalSnapshotProfileV1/properties/toolIds/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err107];
                    } else {
                      vErrors.push(err107);
                    }
                    errors++;
                  }
                }
              } else {
                const err108 = { instancePath: instancePath + "/profile/toolIds", schemaPath: "#/definitions/GoalSnapshotProfileV1/properties/toolIds/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                if (vErrors === null) {
                  vErrors = [err108];
                } else {
                  vErrors.push(err108);
                }
                errors++;
              }
            }
          } else {
            const err109 = { instancePath: instancePath + "/profile", schemaPath: "#/definitions/GoalSnapshotProfileV1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err109];
            } else {
              vErrors.push(err109);
            }
            errors++;
          }
        }
        if (data.supervisor !== void 0) {
          if (!validate13(data.supervisor, { instancePath: instancePath + "/supervisor", parentData: data, parentDataProperty: "supervisor", rootData })) {
            vErrors = vErrors === null ? validate13.errors : vErrors.concat(validate13.errors);
            errors = vErrors.length;
          }
        }
        if (data.executionPolicy !== void 0) {
          let data53 = data.executionPolicy;
          if (data53 && typeof data53 == "object" && !Array.isArray(data53)) {
            if (data53.maxSteps === void 0) {
              const err110 = { instancePath: instancePath + "/executionPolicy", schemaPath: "#/properties/executionPolicy/required", keyword: "required", params: { missingProperty: "maxSteps" }, message: "must have required property 'maxSteps'" };
              if (vErrors === null) {
                vErrors = [err110];
              } else {
                vErrors.push(err110);
              }
              errors++;
            }
            for (const key12 in data53) {
              if (!(key12 === "maxSteps")) {
                const err111 = { instancePath: instancePath + "/executionPolicy", schemaPath: "#/properties/executionPolicy/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key12 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err111];
                } else {
                  vErrors.push(err111);
                }
                errors++;
              }
            }
            if (data53.maxSteps !== void 0) {
              let data54 = data53.maxSteps;
              if (!(typeof data54 == "number" && isFinite(data54))) {
                const err112 = { instancePath: instancePath + "/executionPolicy/maxSteps", schemaPath: "#/properties/executionPolicy/properties/maxSteps/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err112];
                } else {
                  vErrors.push(err112);
                }
                errors++;
              }
            }
          } else {
            const err113 = { instancePath: instancePath + "/executionPolicy", schemaPath: "#/properties/executionPolicy/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err113];
            } else {
              vErrors.push(err113);
            }
            errors++;
          }
        }
      } else {
        const err114 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err114];
        } else {
          vErrors.push(err114);
        }
        errors++;
      }
      validate12.errors = vErrors;
      return errors === 0;
    }
    var schema19 = { "type": "object", "properties": { "supergoalDelegation": { "type": "object", "properties": { "runId": { "type": "string" }, "actionId": { "type": "string" }, "task": { "type": "string", "minLength": 1, "maxLength": 4e3 } }, "required": ["runId", "actionId", "task"], "additionalProperties": false, "description": "\u7236\u7EA7\u63D0\u4EA4\u7684\u4E1A\u52A1\u59D4\u6D3E\uFF0C\u4E0D\u5305\u542B\u5DE5\u5177\u6743\u9650\u6216\u53EF\u6307\u5B9A\u7684\u5DE5\u4F5C\u533A\u3002" }, "activeSkill": { "type": "object", "properties": { "id": { "type": "string", "pattern": "^(?:global|project):(?=[a-z0-9-]{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$" }, "version": { "type": "string", "pattern": "^[0-9a-f]{64}$" }, "source": { "type": "string", "enum": ["user", "agent"] } }, "required": ["id", "version", "source"], "additionalProperties": false, "description": "\u53EA\u6301\u4E45\u5316\u6A21\u578B\u8BF7\u6C42\u53EF\u91CD\u65B0\u6838\u9A8C\u7684\u5F15\u7528\uFF0C\u4E0D\u4FDD\u5B58\u6B63\u6587\u3002" }, "commitRevision": { "type": "number", "description": "Goal \u7EA7\u5355\u8C03\u63D0\u4EA4\u4FEE\u8BA2\uFF1B\u7701\u7565\u7B49\u540C 0\u3002" }, "inputLedger": { "type": "array", "items": { "$ref": "#/definitions/GoalSnapshotSessionInputV1" }, "description": "\u5DF2\u53D7\u7406\u8F93\u5165\u8D26\u672C\uFF1B\u7701\u7565\u8868\u793A\u5C1A\u672A\u53D7\u7406\u8F93\u5165\u3002" }, "messageQueue": { "$ref": "#/definitions/GoalSnapshotMessageQueueV1", "description": "\u5F85\u5904\u7406\u666E\u901A\u6D88\u606F\u961F\u5217\uFF1B\u7701\u7565\u8868\u793A\u7A7A\u961F\u5217\u3002" }, "workflow": { "$ref": "#/definitions/GoalSnapshotWorkflowV1" }, "messages": { "type": "array", "items": { "$ref": "#/definitions/GoalSnapshotMessageV1" } }, "run": { "$ref": "#/definitions/GoalSnapshotRunStateV1" }, "modelSelection": { "$ref": "#/definitions/GoalSnapshotModelSelectionV1", "description": "\u5F53\u524D\u5DE5\u4F5C\u6A21\u578B\u9009\u62E9\uFF1B\u7701\u7565\u8868\u793A Goal \u5C1A\u672A\u786E\u5B9A\u5DE5\u4F5C\u6A21\u578B\u3002" }, "goalPlan": { "$ref": "#/definitions/GoalSnapshotGoalPlanV1" }, "completedRuns": { "type": "array", "items": { "$ref": "#/definitions/GoalSnapshotCompletedRunV1" } } }, "required": ["workflow", "messages", "run", "completedRuns"], "additionalProperties": false, "description": "Snapshot \u4E2D\u7684 Goal \u72B6\u6001\u3002" };
    var schema20 = { "type": "object", "properties": { "inputId": { "type": "string" }, "kind": { "type": "string", "enum": ["message", "spec", "steer", "interrupt", "respond", "resume", "retry", "queue_control", "compact"] }, "digest": { "type": "string" }, "sequence": { "type": "number" }, "status": { "type": "string", "enum": ["pending", "applied", "cleared"] }, "admittedAtRevision": { "type": "number" }, "targetRunId": { "type": "string" }, "appliedRunId": { "type": "string" }, "messageIndex": { "type": "number" } }, "required": ["inputId", "kind", "digest", "sequence", "status", "admittedAtRevision"], "additionalProperties": false, "description": "Snapshot \u4E2D\u4E00\u6761\u5DF2\u53D7\u7406\u8F93\u5165\u7684\u8D26\u672C\u8BB0\u5F55\u3002" };
    var func5 = require_ucs2length().default;
    var pattern0 = new RegExp("^(?:global|project):(?=[a-z0-9-]{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$", "u");
    var pattern1 = new RegExp("^[0-9a-f]{64}$", "u");
    var schema21 = { "type": "object", "properties": { "revision": { "type": "number" }, "items": { "type": "array", "items": { "$ref": "#/definitions/GoalSnapshotSessionQueueItemV1" } }, "pause": { "type": "object", "properties": { "reason": { "type": "string", "enum": ["run_failed", "user_interrupt"] }, "runId": { "type": "string" } }, "required": ["reason", "runId"], "additionalProperties": false } }, "required": ["revision", "items"], "additionalProperties": false, "description": "Snapshot \u4E2D\u7684\u5F85\u5904\u7406\u6D88\u606F\u961F\u5217\u3001\u4FEE\u8BA2\u4E0E\u6682\u505C\u72B6\u6001\u3002" };
    function validate17(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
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
          if (!(key0 === "revision" || key0 === "items" || key0 === "pause")) {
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
          if (!(typeof data0 == "number" && isFinite(data0))) {
            const err3 = { instancePath: instancePath + "/revision", schemaPath: "#/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
        }
        if (data.items !== void 0) {
          let data1 = data.items;
          if (Array.isArray(data1)) {
            const len0 = data1.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data2 = data1[i0];
              if (data2 && typeof data2 == "object" && !Array.isArray(data2)) {
                if (data2.inputId === void 0) {
                  const err4 = { instancePath: instancePath + "/items/" + i0, schemaPath: "#/definitions/GoalSnapshotSessionQueueItemV1/required", keyword: "required", params: { missingProperty: "inputId" }, message: "must have required property 'inputId'" };
                  if (vErrors === null) {
                    vErrors = [err4];
                  } else {
                    vErrors.push(err4);
                  }
                  errors++;
                }
                if (data2.content === void 0) {
                  const err5 = { instancePath: instancePath + "/items/" + i0, schemaPath: "#/definitions/GoalSnapshotSessionQueueItemV1/required", keyword: "required", params: { missingProperty: "content" }, message: "must have required property 'content'" };
                  if (vErrors === null) {
                    vErrors = [err5];
                  } else {
                    vErrors.push(err5);
                  }
                  errors++;
                }
                if (data2.sequence === void 0) {
                  const err6 = { instancePath: instancePath + "/items/" + i0, schemaPath: "#/definitions/GoalSnapshotSessionQueueItemV1/required", keyword: "required", params: { missingProperty: "sequence" }, message: "must have required property 'sequence'" };
                  if (vErrors === null) {
                    vErrors = [err6];
                  } else {
                    vErrors.push(err6);
                  }
                  errors++;
                }
                for (const key1 in data2) {
                  if (!(key1 === "skillSelection" || key1 === "inputId" || key1 === "content" || key1 === "sequence")) {
                    const err7 = { instancePath: instancePath + "/items/" + i0, schemaPath: "#/definitions/GoalSnapshotSessionQueueItemV1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err7];
                    } else {
                      vErrors.push(err7);
                    }
                    errors++;
                  }
                }
                if (data2.skillSelection !== void 0) {
                  let data3 = data2.skillSelection;
                  const _errs11 = errors;
                  let valid5 = false;
                  const _errs12 = errors;
                  if (data3 && typeof data3 == "object" && !Array.isArray(data3)) {
                    if (data3.id === void 0) {
                      const err8 = { instancePath: instancePath + "/items/" + i0 + "/skillSelection", schemaPath: "#/definitions/GoalSnapshotSessionQueueItemV1/properties/skillSelection/anyOf/0/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                      if (vErrors === null) {
                        vErrors = [err8];
                      } else {
                        vErrors.push(err8);
                      }
                      errors++;
                    }
                    if (data3.version === void 0) {
                      const err9 = { instancePath: instancePath + "/items/" + i0 + "/skillSelection", schemaPath: "#/definitions/GoalSnapshotSessionQueueItemV1/properties/skillSelection/anyOf/0/required", keyword: "required", params: { missingProperty: "version" }, message: "must have required property 'version'" };
                      if (vErrors === null) {
                        vErrors = [err9];
                      } else {
                        vErrors.push(err9);
                      }
                      errors++;
                    }
                    for (const key2 in data3) {
                      if (!(key2 === "id" || key2 === "version")) {
                        const err10 = { instancePath: instancePath + "/items/" + i0 + "/skillSelection", schemaPath: "#/definitions/GoalSnapshotSessionQueueItemV1/properties/skillSelection/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err10];
                        } else {
                          vErrors.push(err10);
                        }
                        errors++;
                      }
                    }
                    if (data3.id !== void 0) {
                      let data4 = data3.id;
                      if (typeof data4 === "string") {
                        if (!pattern0.test(data4)) {
                          const err11 = { instancePath: instancePath + "/items/" + i0 + "/skillSelection/id", schemaPath: "#/definitions/GoalSnapshotSessionQueueItemV1/properties/skillSelection/anyOf/0/properties/id/pattern", keyword: "pattern", params: { pattern: "^(?:global|project):(?=[a-z0-9-]{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$" }, message: 'must match pattern "^(?:global|project):(?=[a-z0-9-]{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$"' };
                          if (vErrors === null) {
                            vErrors = [err11];
                          } else {
                            vErrors.push(err11);
                          }
                          errors++;
                        }
                      } else {
                        const err12 = { instancePath: instancePath + "/items/" + i0 + "/skillSelection/id", schemaPath: "#/definitions/GoalSnapshotSessionQueueItemV1/properties/skillSelection/anyOf/0/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err12];
                        } else {
                          vErrors.push(err12);
                        }
                        errors++;
                      }
                    }
                    if (data3.version !== void 0) {
                      let data5 = data3.version;
                      if (typeof data5 === "string") {
                        if (!pattern1.test(data5)) {
                          const err13 = { instancePath: instancePath + "/items/" + i0 + "/skillSelection/version", schemaPath: "#/definitions/GoalSnapshotSessionQueueItemV1/properties/skillSelection/anyOf/0/properties/version/pattern", keyword: "pattern", params: { pattern: "^[0-9a-f]{64}$" }, message: 'must match pattern "^[0-9a-f]{64}$"' };
                          if (vErrors === null) {
                            vErrors = [err13];
                          } else {
                            vErrors.push(err13);
                          }
                          errors++;
                        }
                      } else {
                        const err14 = { instancePath: instancePath + "/items/" + i0 + "/skillSelection/version", schemaPath: "#/definitions/GoalSnapshotSessionQueueItemV1/properties/skillSelection/anyOf/0/properties/version/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err14];
                        } else {
                          vErrors.push(err14);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err15 = { instancePath: instancePath + "/items/" + i0 + "/skillSelection", schemaPath: "#/definitions/GoalSnapshotSessionQueueItemV1/properties/skillSelection/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err15];
                    } else {
                      vErrors.push(err15);
                    }
                    errors++;
                  }
                  var _valid0 = _errs12 === errors;
                  valid5 = valid5 || _valid0;
                  if (!valid5) {
                    const _errs19 = errors;
                    if (data3 !== null) {
                      const err16 = { instancePath: instancePath + "/items/" + i0 + "/skillSelection", schemaPath: "#/definitions/GoalSnapshotSessionQueueItemV1/properties/skillSelection/anyOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
                      if (vErrors === null) {
                        vErrors = [err16];
                      } else {
                        vErrors.push(err16);
                      }
                      errors++;
                    }
                    var _valid0 = _errs19 === errors;
                    valid5 = valid5 || _valid0;
                  }
                  if (!valid5) {
                    const err17 = { instancePath: instancePath + "/items/" + i0 + "/skillSelection", schemaPath: "#/definitions/GoalSnapshotSessionQueueItemV1/properties/skillSelection/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                    if (vErrors === null) {
                      vErrors = [err17];
                    } else {
                      vErrors.push(err17);
                    }
                    errors++;
                  } else {
                    errors = _errs11;
                    if (vErrors !== null) {
                      if (_errs11) {
                        vErrors.length = _errs11;
                      } else {
                        vErrors = null;
                      }
                    }
                  }
                }
                if (data2.inputId !== void 0) {
                  if (typeof data2.inputId !== "string") {
                    const err18 = { instancePath: instancePath + "/items/" + i0 + "/inputId", schemaPath: "#/definitions/GoalSnapshotSessionQueueItemV1/properties/inputId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err18];
                    } else {
                      vErrors.push(err18);
                    }
                    errors++;
                  }
                }
                if (data2.content !== void 0) {
                  if (typeof data2.content !== "string") {
                    const err19 = { instancePath: instancePath + "/items/" + i0 + "/content", schemaPath: "#/definitions/GoalSnapshotSessionQueueItemV1/properties/content/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err19];
                    } else {
                      vErrors.push(err19);
                    }
                    errors++;
                  }
                }
                if (data2.sequence !== void 0) {
                  let data8 = data2.sequence;
                  if (!(typeof data8 == "number" && isFinite(data8))) {
                    const err20 = { instancePath: instancePath + "/items/" + i0 + "/sequence", schemaPath: "#/definitions/GoalSnapshotSessionQueueItemV1/properties/sequence/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err20];
                    } else {
                      vErrors.push(err20);
                    }
                    errors++;
                  }
                }
              } else {
                const err21 = { instancePath: instancePath + "/items/" + i0, schemaPath: "#/definitions/GoalSnapshotSessionQueueItemV1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err21];
                } else {
                  vErrors.push(err21);
                }
                errors++;
              }
            }
          } else {
            const err22 = { instancePath: instancePath + "/items", schemaPath: "#/properties/items/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err22];
            } else {
              vErrors.push(err22);
            }
            errors++;
          }
        }
        if (data.pause !== void 0) {
          let data9 = data.pause;
          if (data9 && typeof data9 == "object" && !Array.isArray(data9)) {
            if (data9.reason === void 0) {
              const err23 = { instancePath: instancePath + "/pause", schemaPath: "#/properties/pause/required", keyword: "required", params: { missingProperty: "reason" }, message: "must have required property 'reason'" };
              if (vErrors === null) {
                vErrors = [err23];
              } else {
                vErrors.push(err23);
              }
              errors++;
            }
            if (data9.runId === void 0) {
              const err24 = { instancePath: instancePath + "/pause", schemaPath: "#/properties/pause/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
              if (vErrors === null) {
                vErrors = [err24];
              } else {
                vErrors.push(err24);
              }
              errors++;
            }
            for (const key3 in data9) {
              if (!(key3 === "reason" || key3 === "runId")) {
                const err25 = { instancePath: instancePath + "/pause", schemaPath: "#/properties/pause/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err25];
                } else {
                  vErrors.push(err25);
                }
                errors++;
              }
            }
            if (data9.reason !== void 0) {
              let data10 = data9.reason;
              if (typeof data10 !== "string") {
                const err26 = { instancePath: instancePath + "/pause/reason", schemaPath: "#/properties/pause/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err26];
                } else {
                  vErrors.push(err26);
                }
                errors++;
              }
              if (!(data10 === "run_failed" || data10 === "user_interrupt")) {
                const err27 = { instancePath: instancePath + "/pause/reason", schemaPath: "#/properties/pause/properties/reason/enum", keyword: "enum", params: { allowedValues: schema21.properties.pause.properties.reason.enum }, message: "must be equal to one of the allowed values" };
                if (vErrors === null) {
                  vErrors = [err27];
                } else {
                  vErrors.push(err27);
                }
                errors++;
              }
            }
            if (data9.runId !== void 0) {
              if (typeof data9.runId !== "string") {
                const err28 = { instancePath: instancePath + "/pause/runId", schemaPath: "#/properties/pause/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err28];
                } else {
                  vErrors.push(err28);
                }
                errors++;
              }
            }
          } else {
            const err29 = { instancePath: instancePath + "/pause", schemaPath: "#/properties/pause/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err29];
            } else {
              vErrors.push(err29);
            }
            errors++;
          }
        }
      } else {
        const err30 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err30];
        } else {
          vErrors.push(err30);
        }
        errors++;
      }
      validate17.errors = vErrors;
      return errors === 0;
    }
    var schema24 = { "anyOf": [{ "type": "object", "properties": { "role": { "type": "string", "const": "user" }, "textAttachments": { "type": "array", "items": { "type": "object", "properties": { "name": { "type": "string" }, "text": { "type": "string" }, "architectureReference": { "type": "string", "description": "\u540C\u4E00 Scope \u4E2D\u53EF\u6062\u590D\u7684\u56FE\u5B9A\u4F4D\uFF0C\u4E0D\u53C2\u4E0E\u6A21\u578B\u8BF7\u6C42\u3002", "minLength": 1, "maxLength": 2048 }, "architectureImplementation": { "type": "object", "properties": { "runId": { "type": "string", "pattern": "^[A-Za-z0-9_-]{1,256}$" }, "sequence": { "type": "integer", "minimum": 1, "maximum": 9007199254740991 }, "revision": { "type": "string", "pattern": "^[0-9a-f]{64}$" } }, "required": ["runId", "sequence", "revision"], "additionalProperties": false } }, "required": ["name", "text"], "additionalProperties": false }, "description": "\u5F53\u524D Run \u4F7F\u7528\u7684\u4E0D\u53EF\u53D8\u8F93\u5165\u8D44\u6599\uFF1B\u4E0D\u5305\u542B\u8BFB\u53D6\u6587\u4EF6\u6240\u9700\u7684\u6388\u6743\u3002", "minItems": 1, "maxItems": 4 }, "content": { "type": "string" }, "messageId": { "type": "string" }, "runId": { "type": "string" }, "position": { "$ref": "#/definitions/GoalSnapshotMessagePositionV1", "description": "\u6D88\u606F\u4E4B\u524D\u6700\u540E\u4E00\u6761\u5DF2\u63D0\u4EA4 Run \u4E8B\u5B9E\u53CA\u540C\u951A\u70B9 Snapshot \u6B21\u5E8F\u3002" }, "source": { "$ref": "#/definitions/GoalSnapshotMessageSourceV1" } }, "required": ["role", "content", "messageId", "runId", "position", "source"], "additionalProperties": false }, { "type": "object", "properties": { "role": { "type": "string", "const": "assistant" }, "assistant": { "type": "object", "properties": { "profileId": { "type": "string" } }, "required": ["profileId"], "additionalProperties": false }, "content": { "type": "string" }, "messageId": { "type": "string" }, "runId": { "type": "string" }, "position": { "$ref": "#/definitions/GoalSnapshotMessagePositionV1", "description": "\u6D88\u606F\u4E4B\u524D\u6700\u540E\u4E00\u6761\u5DF2\u63D0\u4EA4 Run \u4E8B\u5B9E\u53CA\u540C\u951A\u70B9 Snapshot \u6B21\u5E8F\u3002" }, "purpose": { "type": "string", "enum": ["process", "answer", "notice"] }, "source": { "$ref": "#/definitions/GoalSnapshotMessageSourceV1" } }, "required": ["role", "assistant", "content", "messageId", "runId", "position", "purpose", "source"], "additionalProperties": false }], "description": "Snapshot \u4E2D\u6309\u65F6\u95F4\u987A\u5E8F\u4FDD\u5B58\u7684\u771F\u5B9E\u4F1A\u8BDD\u6D88\u606F\u3002" };
    var pattern4 = new RegExp("^[A-Za-z0-9_-]{1,256}$", "u");
    function validate19(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      const _errs0 = errors;
      let valid0 = false;
      const _errs1 = errors;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.role === void 0) {
          const err0 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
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
        if (data.messageId === void 0) {
          const err2 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "messageId" }, message: "must have required property 'messageId'" };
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
        if (data.position === void 0) {
          const err4 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "position" }, message: "must have required property 'position'" };
          if (vErrors === null) {
            vErrors = [err4];
          } else {
            vErrors.push(err4);
          }
          errors++;
        }
        if (data.source === void 0) {
          const err5 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
          if (vErrors === null) {
            vErrors = [err5];
          } else {
            vErrors.push(err5);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "role" || key0 === "textAttachments" || key0 === "content" || key0 === "messageId" || key0 === "runId" || key0 === "position" || key0 === "source")) {
            const err6 = { instancePath, schemaPath: "#/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
        }
        if (data.role !== void 0) {
          let data0 = data.role;
          if (typeof data0 !== "string") {
            const err7 = { instancePath: instancePath + "/role", schemaPath: "#/anyOf/0/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
          if ("user" !== data0) {
            const err8 = { instancePath: instancePath + "/role", schemaPath: "#/anyOf/0/properties/role/const", keyword: "const", params: { allowedValue: "user" }, message: "must be equal to constant" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
        }
        if (data.textAttachments !== void 0) {
          let data1 = data.textAttachments;
          if (Array.isArray(data1)) {
            if (data1.length > 4) {
              const err9 = { instancePath: instancePath + "/textAttachments", schemaPath: "#/anyOf/0/properties/textAttachments/maxItems", keyword: "maxItems", params: { limit: 4 }, message: "must NOT have more than 4 items" };
              if (vErrors === null) {
                vErrors = [err9];
              } else {
                vErrors.push(err9);
              }
              errors++;
            }
            if (data1.length < 1) {
              const err10 = { instancePath: instancePath + "/textAttachments", schemaPath: "#/anyOf/0/properties/textAttachments/minItems", keyword: "minItems", params: { limit: 1 }, message: "must NOT have fewer than 1 items" };
              if (vErrors === null) {
                vErrors = [err10];
              } else {
                vErrors.push(err10);
              }
              errors++;
            }
            const len0 = data1.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data2 = data1[i0];
              if (data2 && typeof data2 == "object" && !Array.isArray(data2)) {
                if (data2.name === void 0) {
                  const err11 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/anyOf/0/properties/textAttachments/items/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                  if (vErrors === null) {
                    vErrors = [err11];
                  } else {
                    vErrors.push(err11);
                  }
                  errors++;
                }
                if (data2.text === void 0) {
                  const err12 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/anyOf/0/properties/textAttachments/items/required", keyword: "required", params: { missingProperty: "text" }, message: "must have required property 'text'" };
                  if (vErrors === null) {
                    vErrors = [err12];
                  } else {
                    vErrors.push(err12);
                  }
                  errors++;
                }
                for (const key1 in data2) {
                  if (!(key1 === "name" || key1 === "text" || key1 === "architectureReference" || key1 === "architectureImplementation")) {
                    const err13 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/anyOf/0/properties/textAttachments/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err13];
                    } else {
                      vErrors.push(err13);
                    }
                    errors++;
                  }
                }
                if (data2.name !== void 0) {
                  if (typeof data2.name !== "string") {
                    const err14 = { instancePath: instancePath + "/textAttachments/" + i0 + "/name", schemaPath: "#/anyOf/0/properties/textAttachments/items/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err14];
                    } else {
                      vErrors.push(err14);
                    }
                    errors++;
                  }
                }
                if (data2.text !== void 0) {
                  if (typeof data2.text !== "string") {
                    const err15 = { instancePath: instancePath + "/textAttachments/" + i0 + "/text", schemaPath: "#/anyOf/0/properties/textAttachments/items/properties/text/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err15];
                    } else {
                      vErrors.push(err15);
                    }
                    errors++;
                  }
                }
                if (data2.architectureReference !== void 0) {
                  let data5 = data2.architectureReference;
                  if (typeof data5 === "string") {
                    if (func5(data5) > 2048) {
                      const err16 = { instancePath: instancePath + "/textAttachments/" + i0 + "/architectureReference", schemaPath: "#/anyOf/0/properties/textAttachments/items/properties/architectureReference/maxLength", keyword: "maxLength", params: { limit: 2048 }, message: "must NOT have more than 2048 characters" };
                      if (vErrors === null) {
                        vErrors = [err16];
                      } else {
                        vErrors.push(err16);
                      }
                      errors++;
                    }
                    if (func5(data5) < 1) {
                      const err17 = { instancePath: instancePath + "/textAttachments/" + i0 + "/architectureReference", schemaPath: "#/anyOf/0/properties/textAttachments/items/properties/architectureReference/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                      if (vErrors === null) {
                        vErrors = [err17];
                      } else {
                        vErrors.push(err17);
                      }
                      errors++;
                    }
                  } else {
                    const err18 = { instancePath: instancePath + "/textAttachments/" + i0 + "/architectureReference", schemaPath: "#/anyOf/0/properties/textAttachments/items/properties/architectureReference/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err18];
                    } else {
                      vErrors.push(err18);
                    }
                    errors++;
                  }
                }
                if (data2.architectureImplementation !== void 0) {
                  let data6 = data2.architectureImplementation;
                  if (data6 && typeof data6 == "object" && !Array.isArray(data6)) {
                    if (data6.runId === void 0) {
                      const err19 = { instancePath: instancePath + "/textAttachments/" + i0 + "/architectureImplementation", schemaPath: "#/anyOf/0/properties/textAttachments/items/properties/architectureImplementation/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                      if (vErrors === null) {
                        vErrors = [err19];
                      } else {
                        vErrors.push(err19);
                      }
                      errors++;
                    }
                    if (data6.sequence === void 0) {
                      const err20 = { instancePath: instancePath + "/textAttachments/" + i0 + "/architectureImplementation", schemaPath: "#/anyOf/0/properties/textAttachments/items/properties/architectureImplementation/required", keyword: "required", params: { missingProperty: "sequence" }, message: "must have required property 'sequence'" };
                      if (vErrors === null) {
                        vErrors = [err20];
                      } else {
                        vErrors.push(err20);
                      }
                      errors++;
                    }
                    if (data6.revision === void 0) {
                      const err21 = { instancePath: instancePath + "/textAttachments/" + i0 + "/architectureImplementation", schemaPath: "#/anyOf/0/properties/textAttachments/items/properties/architectureImplementation/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
                      if (vErrors === null) {
                        vErrors = [err21];
                      } else {
                        vErrors.push(err21);
                      }
                      errors++;
                    }
                    for (const key2 in data6) {
                      if (!(key2 === "runId" || key2 === "sequence" || key2 === "revision")) {
                        const err22 = { instancePath: instancePath + "/textAttachments/" + i0 + "/architectureImplementation", schemaPath: "#/anyOf/0/properties/textAttachments/items/properties/architectureImplementation/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err22];
                        } else {
                          vErrors.push(err22);
                        }
                        errors++;
                      }
                    }
                    if (data6.runId !== void 0) {
                      let data7 = data6.runId;
                      if (typeof data7 === "string") {
                        if (!pattern4.test(data7)) {
                          const err23 = { instancePath: instancePath + "/textAttachments/" + i0 + "/architectureImplementation/runId", schemaPath: "#/anyOf/0/properties/textAttachments/items/properties/architectureImplementation/properties/runId/pattern", keyword: "pattern", params: { pattern: "^[A-Za-z0-9_-]{1,256}$" }, message: 'must match pattern "^[A-Za-z0-9_-]{1,256}$"' };
                          if (vErrors === null) {
                            vErrors = [err23];
                          } else {
                            vErrors.push(err23);
                          }
                          errors++;
                        }
                      } else {
                        const err24 = { instancePath: instancePath + "/textAttachments/" + i0 + "/architectureImplementation/runId", schemaPath: "#/anyOf/0/properties/textAttachments/items/properties/architectureImplementation/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err24];
                        } else {
                          vErrors.push(err24);
                        }
                        errors++;
                      }
                    }
                    if (data6.sequence !== void 0) {
                      let data8 = data6.sequence;
                      if (!(typeof data8 == "number" && (!(data8 % 1) && !isNaN(data8)) && isFinite(data8))) {
                        const err25 = { instancePath: instancePath + "/textAttachments/" + i0 + "/architectureImplementation/sequence", schemaPath: "#/anyOf/0/properties/textAttachments/items/properties/architectureImplementation/properties/sequence/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                        if (vErrors === null) {
                          vErrors = [err25];
                        } else {
                          vErrors.push(err25);
                        }
                        errors++;
                      }
                      if (typeof data8 == "number" && isFinite(data8)) {
                        if (data8 > 9007199254740991 || isNaN(data8)) {
                          const err26 = { instancePath: instancePath + "/textAttachments/" + i0 + "/architectureImplementation/sequence", schemaPath: "#/anyOf/0/properties/textAttachments/items/properties/architectureImplementation/properties/sequence/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                          if (vErrors === null) {
                            vErrors = [err26];
                          } else {
                            vErrors.push(err26);
                          }
                          errors++;
                        }
                        if (data8 < 1 || isNaN(data8)) {
                          const err27 = { instancePath: instancePath + "/textAttachments/" + i0 + "/architectureImplementation/sequence", schemaPath: "#/anyOf/0/properties/textAttachments/items/properties/architectureImplementation/properties/sequence/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
                          if (vErrors === null) {
                            vErrors = [err27];
                          } else {
                            vErrors.push(err27);
                          }
                          errors++;
                        }
                      }
                    }
                    if (data6.revision !== void 0) {
                      let data9 = data6.revision;
                      if (typeof data9 === "string") {
                        if (!pattern1.test(data9)) {
                          const err28 = { instancePath: instancePath + "/textAttachments/" + i0 + "/architectureImplementation/revision", schemaPath: "#/anyOf/0/properties/textAttachments/items/properties/architectureImplementation/properties/revision/pattern", keyword: "pattern", params: { pattern: "^[0-9a-f]{64}$" }, message: 'must match pattern "^[0-9a-f]{64}$"' };
                          if (vErrors === null) {
                            vErrors = [err28];
                          } else {
                            vErrors.push(err28);
                          }
                          errors++;
                        }
                      } else {
                        const err29 = { instancePath: instancePath + "/textAttachments/" + i0 + "/architectureImplementation/revision", schemaPath: "#/anyOf/0/properties/textAttachments/items/properties/architectureImplementation/properties/revision/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err29];
                        } else {
                          vErrors.push(err29);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err30 = { instancePath: instancePath + "/textAttachments/" + i0 + "/architectureImplementation", schemaPath: "#/anyOf/0/properties/textAttachments/items/properties/architectureImplementation/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err30];
                    } else {
                      vErrors.push(err30);
                    }
                    errors++;
                  }
                }
              } else {
                const err31 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/anyOf/0/properties/textAttachments/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err31];
                } else {
                  vErrors.push(err31);
                }
                errors++;
              }
            }
          } else {
            const err32 = { instancePath: instancePath + "/textAttachments", schemaPath: "#/anyOf/0/properties/textAttachments/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err32];
            } else {
              vErrors.push(err32);
            }
            errors++;
          }
        }
        if (data.content !== void 0) {
          if (typeof data.content !== "string") {
            const err33 = { instancePath: instancePath + "/content", schemaPath: "#/anyOf/0/properties/content/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err33];
            } else {
              vErrors.push(err33);
            }
            errors++;
          }
        }
        if (data.messageId !== void 0) {
          if (typeof data.messageId !== "string") {
            const err34 = { instancePath: instancePath + "/messageId", schemaPath: "#/anyOf/0/properties/messageId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err34];
            } else {
              vErrors.push(err34);
            }
            errors++;
          }
        }
        if (data.runId !== void 0) {
          if (typeof data.runId !== "string") {
            const err35 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/0/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err35];
            } else {
              vErrors.push(err35);
            }
            errors++;
          }
        }
        if (data.position !== void 0) {
          let data13 = data.position;
          if (data13 && typeof data13 == "object" && !Array.isArray(data13)) {
            if (data13.afterSequence === void 0) {
              const err36 = { instancePath: instancePath + "/position", schemaPath: "#/definitions/GoalSnapshotMessagePositionV1/required", keyword: "required", params: { missingProperty: "afterSequence" }, message: "must have required property 'afterSequence'" };
              if (vErrors === null) {
                vErrors = [err36];
              } else {
                vErrors.push(err36);
              }
              errors++;
            }
            if (data13.order === void 0) {
              const err37 = { instancePath: instancePath + "/position", schemaPath: "#/definitions/GoalSnapshotMessagePositionV1/required", keyword: "required", params: { missingProperty: "order" }, message: "must have required property 'order'" };
              if (vErrors === null) {
                vErrors = [err37];
              } else {
                vErrors.push(err37);
              }
              errors++;
            }
            for (const key3 in data13) {
              if (!(key3 === "afterSequence" || key3 === "order")) {
                const err38 = { instancePath: instancePath + "/position", schemaPath: "#/definitions/GoalSnapshotMessagePositionV1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err38];
                } else {
                  vErrors.push(err38);
                }
                errors++;
              }
            }
            if (data13.afterSequence !== void 0) {
              let data14 = data13.afterSequence;
              if (!(typeof data14 == "number" && isFinite(data14))) {
                const err39 = { instancePath: instancePath + "/position/afterSequence", schemaPath: "#/definitions/GoalSnapshotMessagePositionV1/properties/afterSequence/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err39];
                } else {
                  vErrors.push(err39);
                }
                errors++;
              }
            }
            if (data13.order !== void 0) {
              let data15 = data13.order;
              if (!(typeof data15 == "number" && isFinite(data15))) {
                const err40 = { instancePath: instancePath + "/position/order", schemaPath: "#/definitions/GoalSnapshotMessagePositionV1/properties/order/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err40];
                } else {
                  vErrors.push(err40);
                }
                errors++;
              }
            }
          } else {
            const err41 = { instancePath: instancePath + "/position", schemaPath: "#/definitions/GoalSnapshotMessagePositionV1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err41];
            } else {
              vErrors.push(err41);
            }
            errors++;
          }
        }
        if (data.source !== void 0) {
          let data16 = data.source;
          const _errs42 = errors;
          let valid9 = false;
          const _errs43 = errors;
          if (data16 && typeof data16 == "object" && !Array.isArray(data16)) {
            if (data16.kind === void 0) {
              const err42 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/0/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
              if (vErrors === null) {
                vErrors = [err42];
              } else {
                vErrors.push(err42);
              }
              errors++;
            }
            if (data16.goalId === void 0) {
              const err43 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/0/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
              if (vErrors === null) {
                vErrors = [err43];
              } else {
                vErrors.push(err43);
              }
              errors++;
            }
            for (const key4 in data16) {
              if (!(key4 === "kind" || key4 === "goalId")) {
                const err44 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key4 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err44];
                } else {
                  vErrors.push(err44);
                }
                errors++;
              }
            }
            if (data16.kind !== void 0) {
              let data17 = data16.kind;
              if (typeof data17 !== "string") {
                const err45 = { instancePath: instancePath + "/source/kind", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/0/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err45];
                } else {
                  vErrors.push(err45);
                }
                errors++;
              }
              if ("goal_intent" !== data17) {
                const err46 = { instancePath: instancePath + "/source/kind", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/0/properties/kind/const", keyword: "const", params: { allowedValue: "goal_intent" }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err46];
                } else {
                  vErrors.push(err46);
                }
                errors++;
              }
            }
            if (data16.goalId !== void 0) {
              if (typeof data16.goalId !== "string") {
                const err47 = { instancePath: instancePath + "/source/goalId", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/0/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err47];
                } else {
                  vErrors.push(err47);
                }
                errors++;
              }
            }
          } else {
            const err48 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err48];
            } else {
              vErrors.push(err48);
            }
            errors++;
          }
          var _valid1 = _errs43 === errors;
          valid9 = valid9 || _valid1;
          if (!valid9) {
            const _errs50 = errors;
            if (data16 && typeof data16 == "object" && !Array.isArray(data16)) {
              if (data16.kind === void 0) {
                const err49 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/1/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                if (vErrors === null) {
                  vErrors = [err49];
                } else {
                  vErrors.push(err49);
                }
                errors++;
              }
              if (data16.inputId === void 0) {
                const err50 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/1/required", keyword: "required", params: { missingProperty: "inputId" }, message: "must have required property 'inputId'" };
                if (vErrors === null) {
                  vErrors = [err50];
                } else {
                  vErrors.push(err50);
                }
                errors++;
              }
              for (const key5 in data16) {
                if (!(key5 === "kind" || key5 === "inputId")) {
                  const err51 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key5 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err51];
                  } else {
                    vErrors.push(err51);
                  }
                  errors++;
                }
              }
              if (data16.kind !== void 0) {
                let data19 = data16.kind;
                if (typeof data19 !== "string") {
                  const err52 = { instancePath: instancePath + "/source/kind", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/1/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err52];
                  } else {
                    vErrors.push(err52);
                  }
                  errors++;
                }
                if ("user_input" !== data19) {
                  const err53 = { instancePath: instancePath + "/source/kind", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/1/properties/kind/const", keyword: "const", params: { allowedValue: "user_input" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err53];
                  } else {
                    vErrors.push(err53);
                  }
                  errors++;
                }
              }
              if (data16.inputId !== void 0) {
                if (typeof data16.inputId !== "string") {
                  const err54 = { instancePath: instancePath + "/source/inputId", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/1/properties/inputId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err54];
                  } else {
                    vErrors.push(err54);
                  }
                  errors++;
                }
              }
            } else {
              const err55 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err55];
              } else {
                vErrors.push(err55);
              }
              errors++;
            }
            var _valid1 = _errs50 === errors;
            valid9 = valid9 || _valid1;
            if (!valid9) {
              const _errs57 = errors;
              if (data16 && typeof data16 == "object" && !Array.isArray(data16)) {
                if (data16.kind === void 0) {
                  const err56 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/2/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                  if (vErrors === null) {
                    vErrors = [err56];
                  } else {
                    vErrors.push(err56);
                  }
                  errors++;
                }
                if (data16.requestId === void 0) {
                  const err57 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/2/required", keyword: "required", params: { missingProperty: "requestId" }, message: "must have required property 'requestId'" };
                  if (vErrors === null) {
                    vErrors = [err57];
                  } else {
                    vErrors.push(err57);
                  }
                  errors++;
                }
                for (const key6 in data16) {
                  if (!(key6 === "kind" || key6 === "requestId")) {
                    const err58 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key6 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err58];
                    } else {
                      vErrors.push(err58);
                    }
                    errors++;
                  }
                }
                if (data16.kind !== void 0) {
                  let data21 = data16.kind;
                  if (typeof data21 !== "string") {
                    const err59 = { instancePath: instancePath + "/source/kind", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/2/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err59];
                    } else {
                      vErrors.push(err59);
                    }
                    errors++;
                  }
                  if ("interaction_response" !== data21) {
                    const err60 = { instancePath: instancePath + "/source/kind", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/2/properties/kind/const", keyword: "const", params: { allowedValue: "interaction_response" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err60];
                    } else {
                      vErrors.push(err60);
                    }
                    errors++;
                  }
                }
                if (data16.requestId !== void 0) {
                  if (typeof data16.requestId !== "string") {
                    const err61 = { instancePath: instancePath + "/source/requestId", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/2/properties/requestId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err61];
                    } else {
                      vErrors.push(err61);
                    }
                    errors++;
                  }
                }
              } else {
                const err62 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err62];
                } else {
                  vErrors.push(err62);
                }
                errors++;
              }
              var _valid1 = _errs57 === errors;
              valid9 = valid9 || _valid1;
              if (!valid9) {
                const _errs64 = errors;
                if (data16 && typeof data16 == "object" && !Array.isArray(data16)) {
                  if (data16.kind === void 0) {
                    const err63 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/3/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                    if (vErrors === null) {
                      vErrors = [err63];
                    } else {
                      vErrors.push(err63);
                    }
                    errors++;
                  }
                  if (data16.modelCallId === void 0) {
                    const err64 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/3/required", keyword: "required", params: { missingProperty: "modelCallId" }, message: "must have required property 'modelCallId'" };
                    if (vErrors === null) {
                      vErrors = [err64];
                    } else {
                      vErrors.push(err64);
                    }
                    errors++;
                  }
                  if (data16.blockIndex === void 0) {
                    const err65 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/3/required", keyword: "required", params: { missingProperty: "blockIndex" }, message: "must have required property 'blockIndex'" };
                    if (vErrors === null) {
                      vErrors = [err65];
                    } else {
                      vErrors.push(err65);
                    }
                    errors++;
                  }
                  for (const key7 in data16) {
                    if (!(key7 === "kind" || key7 === "modelCallId" || key7 === "blockIndex")) {
                      const err66 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/3/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key7 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err66];
                      } else {
                        vErrors.push(err66);
                      }
                      errors++;
                    }
                  }
                  if (data16.kind !== void 0) {
                    let data23 = data16.kind;
                    if (typeof data23 !== "string") {
                      const err67 = { instancePath: instancePath + "/source/kind", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/3/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err67];
                      } else {
                        vErrors.push(err67);
                      }
                      errors++;
                    }
                    if ("model_text" !== data23) {
                      const err68 = { instancePath: instancePath + "/source/kind", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/3/properties/kind/const", keyword: "const", params: { allowedValue: "model_text" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err68];
                      } else {
                        vErrors.push(err68);
                      }
                      errors++;
                    }
                  }
                  if (data16.modelCallId !== void 0) {
                    if (typeof data16.modelCallId !== "string") {
                      const err69 = { instancePath: instancePath + "/source/modelCallId", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/3/properties/modelCallId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err69];
                      } else {
                        vErrors.push(err69);
                      }
                      errors++;
                    }
                  }
                  if (data16.blockIndex !== void 0) {
                    let data25 = data16.blockIndex;
                    if (!(typeof data25 == "number" && isFinite(data25))) {
                      const err70 = { instancePath: instancePath + "/source/blockIndex", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/3/properties/blockIndex/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                      if (vErrors === null) {
                        vErrors = [err70];
                      } else {
                        vErrors.push(err70);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err71 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/3/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err71];
                  } else {
                    vErrors.push(err71);
                  }
                  errors++;
                }
                var _valid1 = _errs64 === errors;
                valid9 = valid9 || _valid1;
                if (!valid9) {
                  const _errs73 = errors;
                  if (data16 && typeof data16 == "object" && !Array.isArray(data16)) {
                    if (data16.kind === void 0) {
                      const err72 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/4/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                      if (vErrors === null) {
                        vErrors = [err72];
                      } else {
                        vErrors.push(err72);
                      }
                      errors++;
                    }
                    if (data16.executionUnitId === void 0) {
                      const err73 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/4/required", keyword: "required", params: { missingProperty: "executionUnitId" }, message: "must have required property 'executionUnitId'" };
                      if (vErrors === null) {
                        vErrors = [err73];
                      } else {
                        vErrors.push(err73);
                      }
                      errors++;
                    }
                    if (data16.blockIndex === void 0) {
                      const err74 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/4/required", keyword: "required", params: { missingProperty: "blockIndex" }, message: "must have required property 'blockIndex'" };
                      if (vErrors === null) {
                        vErrors = [err74];
                      } else {
                        vErrors.push(err74);
                      }
                      errors++;
                    }
                    for (const key8 in data16) {
                      if (!(key8 === "kind" || key8 === "executionUnitId" || key8 === "blockIndex")) {
                        const err75 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/4/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key8 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err75];
                        } else {
                          vErrors.push(err75);
                        }
                        errors++;
                      }
                    }
                    if (data16.kind !== void 0) {
                      let data26 = data16.kind;
                      if (typeof data26 !== "string") {
                        const err76 = { instancePath: instancePath + "/source/kind", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/4/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err76];
                        } else {
                          vErrors.push(err76);
                        }
                        errors++;
                      }
                      if ("stage_output" !== data26) {
                        const err77 = { instancePath: instancePath + "/source/kind", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/4/properties/kind/const", keyword: "const", params: { allowedValue: "stage_output" }, message: "must be equal to constant" };
                        if (vErrors === null) {
                          vErrors = [err77];
                        } else {
                          vErrors.push(err77);
                        }
                        errors++;
                      }
                    }
                    if (data16.executionUnitId !== void 0) {
                      if (typeof data16.executionUnitId !== "string") {
                        const err78 = { instancePath: instancePath + "/source/executionUnitId", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/4/properties/executionUnitId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err78];
                        } else {
                          vErrors.push(err78);
                        }
                        errors++;
                      }
                    }
                    if (data16.blockIndex !== void 0) {
                      let data28 = data16.blockIndex;
                      if (!(typeof data28 == "number" && isFinite(data28))) {
                        const err79 = { instancePath: instancePath + "/source/blockIndex", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/4/properties/blockIndex/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                        if (vErrors === null) {
                          vErrors = [err79];
                        } else {
                          vErrors.push(err79);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err80 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/4/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err80];
                    } else {
                      vErrors.push(err80);
                    }
                    errors++;
                  }
                  var _valid1 = _errs73 === errors;
                  valid9 = valid9 || _valid1;
                  if (!valid9) {
                    const _errs82 = errors;
                    if (data16 && typeof data16 == "object" && !Array.isArray(data16)) {
                      if (data16.kind === void 0) {
                        const err81 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/5/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                        if (vErrors === null) {
                          vErrors = [err81];
                        } else {
                          vErrors.push(err81);
                        }
                        errors++;
                      }
                      if (data16.candidateId === void 0) {
                        const err82 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/5/required", keyword: "required", params: { missingProperty: "candidateId" }, message: "must have required property 'candidateId'" };
                        if (vErrors === null) {
                          vErrors = [err82];
                        } else {
                          vErrors.push(err82);
                        }
                        errors++;
                      }
                      for (const key9 in data16) {
                        if (!(key9 === "kind" || key9 === "candidateId")) {
                          const err83 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/5/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key9 }, message: "must NOT have additional properties" };
                          if (vErrors === null) {
                            vErrors = [err83];
                          } else {
                            vErrors.push(err83);
                          }
                          errors++;
                        }
                      }
                      if (data16.kind !== void 0) {
                        let data29 = data16.kind;
                        if (typeof data29 !== "string") {
                          const err84 = { instancePath: instancePath + "/source/kind", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/5/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err84];
                          } else {
                            vErrors.push(err84);
                          }
                          errors++;
                        }
                        if ("completion_candidate" !== data29) {
                          const err85 = { instancePath: instancePath + "/source/kind", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/5/properties/kind/const", keyword: "const", params: { allowedValue: "completion_candidate" }, message: "must be equal to constant" };
                          if (vErrors === null) {
                            vErrors = [err85];
                          } else {
                            vErrors.push(err85);
                          }
                          errors++;
                        }
                      }
                      if (data16.candidateId !== void 0) {
                        if (typeof data16.candidateId !== "string") {
                          const err86 = { instancePath: instancePath + "/source/candidateId", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/5/properties/candidateId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err86];
                          } else {
                            vErrors.push(err86);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err87 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/5/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                      if (vErrors === null) {
                        vErrors = [err87];
                      } else {
                        vErrors.push(err87);
                      }
                      errors++;
                    }
                    var _valid1 = _errs82 === errors;
                    valid9 = valid9 || _valid1;
                    if (!valid9) {
                      const _errs89 = errors;
                      if (data16 && typeof data16 == "object" && !Array.isArray(data16)) {
                        if (data16.kind === void 0) {
                          const err88 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/6/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                          if (vErrors === null) {
                            vErrors = [err88];
                          } else {
                            vErrors.push(err88);
                          }
                          errors++;
                        }
                        if (data16.actionId === void 0) {
                          const err89 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/6/required", keyword: "required", params: { missingProperty: "actionId" }, message: "must have required property 'actionId'" };
                          if (vErrors === null) {
                            vErrors = [err89];
                          } else {
                            vErrors.push(err89);
                          }
                          errors++;
                        }
                        for (const key10 in data16) {
                          if (!(key10 === "kind" || key10 === "actionId")) {
                            const err90 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/6/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key10 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err90];
                            } else {
                              vErrors.push(err90);
                            }
                            errors++;
                          }
                        }
                        if (data16.kind !== void 0) {
                          let data31 = data16.kind;
                          if (typeof data31 !== "string") {
                            const err91 = { instancePath: instancePath + "/source/kind", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/6/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err91];
                            } else {
                              vErrors.push(err91);
                            }
                            errors++;
                          }
                          if ("host_execution" !== data31) {
                            const err92 = { instancePath: instancePath + "/source/kind", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/6/properties/kind/const", keyword: "const", params: { allowedValue: "host_execution" }, message: "must be equal to constant" };
                            if (vErrors === null) {
                              vErrors = [err92];
                            } else {
                              vErrors.push(err92);
                            }
                            errors++;
                          }
                        }
                        if (data16.actionId !== void 0) {
                          if (typeof data16.actionId !== "string") {
                            const err93 = { instancePath: instancePath + "/source/actionId", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/6/properties/actionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err93];
                            } else {
                              vErrors.push(err93);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err94 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/6/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err94];
                        } else {
                          vErrors.push(err94);
                        }
                        errors++;
                      }
                      var _valid1 = _errs89 === errors;
                      valid9 = valid9 || _valid1;
                      if (!valid9) {
                        const _errs96 = errors;
                        if (data16 && typeof data16 == "object" && !Array.isArray(data16)) {
                          if (data16.kind === void 0) {
                            const err95 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/7/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                            if (vErrors === null) {
                              vErrors = [err95];
                            } else {
                              vErrors.push(err95);
                            }
                            errors++;
                          }
                          if (data16.noticeId === void 0) {
                            const err96 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/7/required", keyword: "required", params: { missingProperty: "noticeId" }, message: "must have required property 'noticeId'" };
                            if (vErrors === null) {
                              vErrors = [err96];
                            } else {
                              vErrors.push(err96);
                            }
                            errors++;
                          }
                          for (const key11 in data16) {
                            if (!(key11 === "kind" || key11 === "noticeId")) {
                              const err97 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/7/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key11 }, message: "must NOT have additional properties" };
                              if (vErrors === null) {
                                vErrors = [err97];
                              } else {
                                vErrors.push(err97);
                              }
                              errors++;
                            }
                          }
                          if (data16.kind !== void 0) {
                            let data33 = data16.kind;
                            if (typeof data33 !== "string") {
                              const err98 = { instancePath: instancePath + "/source/kind", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/7/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err98];
                              } else {
                                vErrors.push(err98);
                              }
                              errors++;
                            }
                            if ("runtime_notice" !== data33) {
                              const err99 = { instancePath: instancePath + "/source/kind", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/7/properties/kind/const", keyword: "const", params: { allowedValue: "runtime_notice" }, message: "must be equal to constant" };
                              if (vErrors === null) {
                                vErrors = [err99];
                              } else {
                                vErrors.push(err99);
                              }
                              errors++;
                            }
                          }
                          if (data16.noticeId !== void 0) {
                            if (typeof data16.noticeId !== "string") {
                              const err100 = { instancePath: instancePath + "/source/noticeId", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/7/properties/noticeId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err100];
                              } else {
                                vErrors.push(err100);
                              }
                              errors++;
                            }
                          }
                        } else {
                          const err101 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/7/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                          if (vErrors === null) {
                            vErrors = [err101];
                          } else {
                            vErrors.push(err101);
                          }
                          errors++;
                        }
                        var _valid1 = _errs96 === errors;
                        valid9 = valid9 || _valid1;
                      }
                    }
                  }
                }
              }
            }
          }
          if (!valid9) {
            const err102 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
            if (vErrors === null) {
              vErrors = [err102];
            } else {
              vErrors.push(err102);
            }
            errors++;
          } else {
            errors = _errs42;
            if (vErrors !== null) {
              if (_errs42) {
                vErrors.length = _errs42;
              } else {
                vErrors = null;
              }
            }
          }
        }
      } else {
        const err103 = { instancePath, schemaPath: "#/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err103];
        } else {
          vErrors.push(err103);
        }
        errors++;
      }
      var _valid0 = _errs1 === errors;
      valid0 = valid0 || _valid0;
      if (!valid0) {
        const _errs103 = errors;
        if (data && typeof data == "object" && !Array.isArray(data)) {
          if (data.role === void 0) {
            const err104 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
            if (vErrors === null) {
              vErrors = [err104];
            } else {
              vErrors.push(err104);
            }
            errors++;
          }
          if (data.assistant === void 0) {
            const err105 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "assistant" }, message: "must have required property 'assistant'" };
            if (vErrors === null) {
              vErrors = [err105];
            } else {
              vErrors.push(err105);
            }
            errors++;
          }
          if (data.content === void 0) {
            const err106 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "content" }, message: "must have required property 'content'" };
            if (vErrors === null) {
              vErrors = [err106];
            } else {
              vErrors.push(err106);
            }
            errors++;
          }
          if (data.messageId === void 0) {
            const err107 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "messageId" }, message: "must have required property 'messageId'" };
            if (vErrors === null) {
              vErrors = [err107];
            } else {
              vErrors.push(err107);
            }
            errors++;
          }
          if (data.runId === void 0) {
            const err108 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
            if (vErrors === null) {
              vErrors = [err108];
            } else {
              vErrors.push(err108);
            }
            errors++;
          }
          if (data.position === void 0) {
            const err109 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "position" }, message: "must have required property 'position'" };
            if (vErrors === null) {
              vErrors = [err109];
            } else {
              vErrors.push(err109);
            }
            errors++;
          }
          if (data.purpose === void 0) {
            const err110 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "purpose" }, message: "must have required property 'purpose'" };
            if (vErrors === null) {
              vErrors = [err110];
            } else {
              vErrors.push(err110);
            }
            errors++;
          }
          if (data.source === void 0) {
            const err111 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
            if (vErrors === null) {
              vErrors = [err111];
            } else {
              vErrors.push(err111);
            }
            errors++;
          }
          for (const key12 in data) {
            if (!(key12 === "role" || key12 === "assistant" || key12 === "content" || key12 === "messageId" || key12 === "runId" || key12 === "position" || key12 === "purpose" || key12 === "source")) {
              const err112 = { instancePath, schemaPath: "#/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key12 }, message: "must NOT have additional properties" };
              if (vErrors === null) {
                vErrors = [err112];
              } else {
                vErrors.push(err112);
              }
              errors++;
            }
          }
          if (data.role !== void 0) {
            let data35 = data.role;
            if (typeof data35 !== "string") {
              const err113 = { instancePath: instancePath + "/role", schemaPath: "#/anyOf/1/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err113];
              } else {
                vErrors.push(err113);
              }
              errors++;
            }
            if ("assistant" !== data35) {
              const err114 = { instancePath: instancePath + "/role", schemaPath: "#/anyOf/1/properties/role/const", keyword: "const", params: { allowedValue: "assistant" }, message: "must be equal to constant" };
              if (vErrors === null) {
                vErrors = [err114];
              } else {
                vErrors.push(err114);
              }
              errors++;
            }
          }
          if (data.assistant !== void 0) {
            let data36 = data.assistant;
            if (data36 && typeof data36 == "object" && !Array.isArray(data36)) {
              if (data36.profileId === void 0) {
                const err115 = { instancePath: instancePath + "/assistant", schemaPath: "#/anyOf/1/properties/assistant/required", keyword: "required", params: { missingProperty: "profileId" }, message: "must have required property 'profileId'" };
                if (vErrors === null) {
                  vErrors = [err115];
                } else {
                  vErrors.push(err115);
                }
                errors++;
              }
              for (const key13 in data36) {
                if (!(key13 === "profileId")) {
                  const err116 = { instancePath: instancePath + "/assistant", schemaPath: "#/anyOf/1/properties/assistant/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key13 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err116];
                  } else {
                    vErrors.push(err116);
                  }
                  errors++;
                }
              }
              if (data36.profileId !== void 0) {
                if (typeof data36.profileId !== "string") {
                  const err117 = { instancePath: instancePath + "/assistant/profileId", schemaPath: "#/anyOf/1/properties/assistant/properties/profileId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err117];
                  } else {
                    vErrors.push(err117);
                  }
                  errors++;
                }
              }
            } else {
              const err118 = { instancePath: instancePath + "/assistant", schemaPath: "#/anyOf/1/properties/assistant/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err118];
              } else {
                vErrors.push(err118);
              }
              errors++;
            }
          }
          if (data.content !== void 0) {
            if (typeof data.content !== "string") {
              const err119 = { instancePath: instancePath + "/content", schemaPath: "#/anyOf/1/properties/content/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err119];
              } else {
                vErrors.push(err119);
              }
              errors++;
            }
          }
          if (data.messageId !== void 0) {
            if (typeof data.messageId !== "string") {
              const err120 = { instancePath: instancePath + "/messageId", schemaPath: "#/anyOf/1/properties/messageId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err120];
              } else {
                vErrors.push(err120);
              }
              errors++;
            }
          }
          if (data.runId !== void 0) {
            if (typeof data.runId !== "string") {
              const err121 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/1/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err121];
              } else {
                vErrors.push(err121);
              }
              errors++;
            }
          }
          if (data.position !== void 0) {
            let data41 = data.position;
            if (data41 && typeof data41 == "object" && !Array.isArray(data41)) {
              if (data41.afterSequence === void 0) {
                const err122 = { instancePath: instancePath + "/position", schemaPath: "#/definitions/GoalSnapshotMessagePositionV1/required", keyword: "required", params: { missingProperty: "afterSequence" }, message: "must have required property 'afterSequence'" };
                if (vErrors === null) {
                  vErrors = [err122];
                } else {
                  vErrors.push(err122);
                }
                errors++;
              }
              if (data41.order === void 0) {
                const err123 = { instancePath: instancePath + "/position", schemaPath: "#/definitions/GoalSnapshotMessagePositionV1/required", keyword: "required", params: { missingProperty: "order" }, message: "must have required property 'order'" };
                if (vErrors === null) {
                  vErrors = [err123];
                } else {
                  vErrors.push(err123);
                }
                errors++;
              }
              for (const key14 in data41) {
                if (!(key14 === "afterSequence" || key14 === "order")) {
                  const err124 = { instancePath: instancePath + "/position", schemaPath: "#/definitions/GoalSnapshotMessagePositionV1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key14 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err124];
                  } else {
                    vErrors.push(err124);
                  }
                  errors++;
                }
              }
              if (data41.afterSequence !== void 0) {
                let data42 = data41.afterSequence;
                if (!(typeof data42 == "number" && isFinite(data42))) {
                  const err125 = { instancePath: instancePath + "/position/afterSequence", schemaPath: "#/definitions/GoalSnapshotMessagePositionV1/properties/afterSequence/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                  if (vErrors === null) {
                    vErrors = [err125];
                  } else {
                    vErrors.push(err125);
                  }
                  errors++;
                }
              }
              if (data41.order !== void 0) {
                let data43 = data41.order;
                if (!(typeof data43 == "number" && isFinite(data43))) {
                  const err126 = { instancePath: instancePath + "/position/order", schemaPath: "#/definitions/GoalSnapshotMessagePositionV1/properties/order/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                  if (vErrors === null) {
                    vErrors = [err126];
                  } else {
                    vErrors.push(err126);
                  }
                  errors++;
                }
              }
            } else {
              const err127 = { instancePath: instancePath + "/position", schemaPath: "#/definitions/GoalSnapshotMessagePositionV1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err127];
              } else {
                vErrors.push(err127);
              }
              errors++;
            }
          }
          if (data.purpose !== void 0) {
            let data44 = data.purpose;
            if (typeof data44 !== "string") {
              const err128 = { instancePath: instancePath + "/purpose", schemaPath: "#/anyOf/1/properties/purpose/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err128];
              } else {
                vErrors.push(err128);
              }
              errors++;
            }
            if (!(data44 === "process" || data44 === "answer" || data44 === "notice")) {
              const err129 = { instancePath: instancePath + "/purpose", schemaPath: "#/anyOf/1/properties/purpose/enum", keyword: "enum", params: { allowedValues: schema24.anyOf[1].properties.purpose.enum }, message: "must be equal to one of the allowed values" };
              if (vErrors === null) {
                vErrors = [err129];
              } else {
                vErrors.push(err129);
              }
              errors++;
            }
          }
          if (data.source !== void 0) {
            let data45 = data.source;
            const _errs131 = errors;
            let valid23 = false;
            const _errs132 = errors;
            if (data45 && typeof data45 == "object" && !Array.isArray(data45)) {
              if (data45.kind === void 0) {
                const err130 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/0/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                if (vErrors === null) {
                  vErrors = [err130];
                } else {
                  vErrors.push(err130);
                }
                errors++;
              }
              if (data45.goalId === void 0) {
                const err131 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/0/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                if (vErrors === null) {
                  vErrors = [err131];
                } else {
                  vErrors.push(err131);
                }
                errors++;
              }
              for (const key15 in data45) {
                if (!(key15 === "kind" || key15 === "goalId")) {
                  const err132 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key15 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err132];
                  } else {
                    vErrors.push(err132);
                  }
                  errors++;
                }
              }
              if (data45.kind !== void 0) {
                let data46 = data45.kind;
                if (typeof data46 !== "string") {
                  const err133 = { instancePath: instancePath + "/source/kind", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/0/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err133];
                  } else {
                    vErrors.push(err133);
                  }
                  errors++;
                }
                if ("goal_intent" !== data46) {
                  const err134 = { instancePath: instancePath + "/source/kind", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/0/properties/kind/const", keyword: "const", params: { allowedValue: "goal_intent" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err134];
                  } else {
                    vErrors.push(err134);
                  }
                  errors++;
                }
              }
              if (data45.goalId !== void 0) {
                if (typeof data45.goalId !== "string") {
                  const err135 = { instancePath: instancePath + "/source/goalId", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/0/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err135];
                  } else {
                    vErrors.push(err135);
                  }
                  errors++;
                }
              }
            } else {
              const err136 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err136];
              } else {
                vErrors.push(err136);
              }
              errors++;
            }
            var _valid2 = _errs132 === errors;
            valid23 = valid23 || _valid2;
            if (!valid23) {
              const _errs139 = errors;
              if (data45 && typeof data45 == "object" && !Array.isArray(data45)) {
                if (data45.kind === void 0) {
                  const err137 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/1/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                  if (vErrors === null) {
                    vErrors = [err137];
                  } else {
                    vErrors.push(err137);
                  }
                  errors++;
                }
                if (data45.inputId === void 0) {
                  const err138 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/1/required", keyword: "required", params: { missingProperty: "inputId" }, message: "must have required property 'inputId'" };
                  if (vErrors === null) {
                    vErrors = [err138];
                  } else {
                    vErrors.push(err138);
                  }
                  errors++;
                }
                for (const key16 in data45) {
                  if (!(key16 === "kind" || key16 === "inputId")) {
                    const err139 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key16 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err139];
                    } else {
                      vErrors.push(err139);
                    }
                    errors++;
                  }
                }
                if (data45.kind !== void 0) {
                  let data48 = data45.kind;
                  if (typeof data48 !== "string") {
                    const err140 = { instancePath: instancePath + "/source/kind", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/1/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err140];
                    } else {
                      vErrors.push(err140);
                    }
                    errors++;
                  }
                  if ("user_input" !== data48) {
                    const err141 = { instancePath: instancePath + "/source/kind", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/1/properties/kind/const", keyword: "const", params: { allowedValue: "user_input" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err141];
                    } else {
                      vErrors.push(err141);
                    }
                    errors++;
                  }
                }
                if (data45.inputId !== void 0) {
                  if (typeof data45.inputId !== "string") {
                    const err142 = { instancePath: instancePath + "/source/inputId", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/1/properties/inputId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err142];
                    } else {
                      vErrors.push(err142);
                    }
                    errors++;
                  }
                }
              } else {
                const err143 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err143];
                } else {
                  vErrors.push(err143);
                }
                errors++;
              }
              var _valid2 = _errs139 === errors;
              valid23 = valid23 || _valid2;
              if (!valid23) {
                const _errs146 = errors;
                if (data45 && typeof data45 == "object" && !Array.isArray(data45)) {
                  if (data45.kind === void 0) {
                    const err144 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/2/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                    if (vErrors === null) {
                      vErrors = [err144];
                    } else {
                      vErrors.push(err144);
                    }
                    errors++;
                  }
                  if (data45.requestId === void 0) {
                    const err145 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/2/required", keyword: "required", params: { missingProperty: "requestId" }, message: "must have required property 'requestId'" };
                    if (vErrors === null) {
                      vErrors = [err145];
                    } else {
                      vErrors.push(err145);
                    }
                    errors++;
                  }
                  for (const key17 in data45) {
                    if (!(key17 === "kind" || key17 === "requestId")) {
                      const err146 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key17 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err146];
                      } else {
                        vErrors.push(err146);
                      }
                      errors++;
                    }
                  }
                  if (data45.kind !== void 0) {
                    let data50 = data45.kind;
                    if (typeof data50 !== "string") {
                      const err147 = { instancePath: instancePath + "/source/kind", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/2/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err147];
                      } else {
                        vErrors.push(err147);
                      }
                      errors++;
                    }
                    if ("interaction_response" !== data50) {
                      const err148 = { instancePath: instancePath + "/source/kind", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/2/properties/kind/const", keyword: "const", params: { allowedValue: "interaction_response" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err148];
                      } else {
                        vErrors.push(err148);
                      }
                      errors++;
                    }
                  }
                  if (data45.requestId !== void 0) {
                    if (typeof data45.requestId !== "string") {
                      const err149 = { instancePath: instancePath + "/source/requestId", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/2/properties/requestId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err149];
                      } else {
                        vErrors.push(err149);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err150 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err150];
                  } else {
                    vErrors.push(err150);
                  }
                  errors++;
                }
                var _valid2 = _errs146 === errors;
                valid23 = valid23 || _valid2;
                if (!valid23) {
                  const _errs153 = errors;
                  if (data45 && typeof data45 == "object" && !Array.isArray(data45)) {
                    if (data45.kind === void 0) {
                      const err151 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/3/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                      if (vErrors === null) {
                        vErrors = [err151];
                      } else {
                        vErrors.push(err151);
                      }
                      errors++;
                    }
                    if (data45.modelCallId === void 0) {
                      const err152 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/3/required", keyword: "required", params: { missingProperty: "modelCallId" }, message: "must have required property 'modelCallId'" };
                      if (vErrors === null) {
                        vErrors = [err152];
                      } else {
                        vErrors.push(err152);
                      }
                      errors++;
                    }
                    if (data45.blockIndex === void 0) {
                      const err153 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/3/required", keyword: "required", params: { missingProperty: "blockIndex" }, message: "must have required property 'blockIndex'" };
                      if (vErrors === null) {
                        vErrors = [err153];
                      } else {
                        vErrors.push(err153);
                      }
                      errors++;
                    }
                    for (const key18 in data45) {
                      if (!(key18 === "kind" || key18 === "modelCallId" || key18 === "blockIndex")) {
                        const err154 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/3/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key18 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err154];
                        } else {
                          vErrors.push(err154);
                        }
                        errors++;
                      }
                    }
                    if (data45.kind !== void 0) {
                      let data52 = data45.kind;
                      if (typeof data52 !== "string") {
                        const err155 = { instancePath: instancePath + "/source/kind", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/3/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err155];
                        } else {
                          vErrors.push(err155);
                        }
                        errors++;
                      }
                      if ("model_text" !== data52) {
                        const err156 = { instancePath: instancePath + "/source/kind", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/3/properties/kind/const", keyword: "const", params: { allowedValue: "model_text" }, message: "must be equal to constant" };
                        if (vErrors === null) {
                          vErrors = [err156];
                        } else {
                          vErrors.push(err156);
                        }
                        errors++;
                      }
                    }
                    if (data45.modelCallId !== void 0) {
                      if (typeof data45.modelCallId !== "string") {
                        const err157 = { instancePath: instancePath + "/source/modelCallId", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/3/properties/modelCallId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err157];
                        } else {
                          vErrors.push(err157);
                        }
                        errors++;
                      }
                    }
                    if (data45.blockIndex !== void 0) {
                      let data54 = data45.blockIndex;
                      if (!(typeof data54 == "number" && isFinite(data54))) {
                        const err158 = { instancePath: instancePath + "/source/blockIndex", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/3/properties/blockIndex/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                        if (vErrors === null) {
                          vErrors = [err158];
                        } else {
                          vErrors.push(err158);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err159 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/3/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err159];
                    } else {
                      vErrors.push(err159);
                    }
                    errors++;
                  }
                  var _valid2 = _errs153 === errors;
                  valid23 = valid23 || _valid2;
                  if (!valid23) {
                    const _errs162 = errors;
                    if (data45 && typeof data45 == "object" && !Array.isArray(data45)) {
                      if (data45.kind === void 0) {
                        const err160 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/4/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                        if (vErrors === null) {
                          vErrors = [err160];
                        } else {
                          vErrors.push(err160);
                        }
                        errors++;
                      }
                      if (data45.executionUnitId === void 0) {
                        const err161 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/4/required", keyword: "required", params: { missingProperty: "executionUnitId" }, message: "must have required property 'executionUnitId'" };
                        if (vErrors === null) {
                          vErrors = [err161];
                        } else {
                          vErrors.push(err161);
                        }
                        errors++;
                      }
                      if (data45.blockIndex === void 0) {
                        const err162 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/4/required", keyword: "required", params: { missingProperty: "blockIndex" }, message: "must have required property 'blockIndex'" };
                        if (vErrors === null) {
                          vErrors = [err162];
                        } else {
                          vErrors.push(err162);
                        }
                        errors++;
                      }
                      for (const key19 in data45) {
                        if (!(key19 === "kind" || key19 === "executionUnitId" || key19 === "blockIndex")) {
                          const err163 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/4/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key19 }, message: "must NOT have additional properties" };
                          if (vErrors === null) {
                            vErrors = [err163];
                          } else {
                            vErrors.push(err163);
                          }
                          errors++;
                        }
                      }
                      if (data45.kind !== void 0) {
                        let data55 = data45.kind;
                        if (typeof data55 !== "string") {
                          const err164 = { instancePath: instancePath + "/source/kind", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/4/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err164];
                          } else {
                            vErrors.push(err164);
                          }
                          errors++;
                        }
                        if ("stage_output" !== data55) {
                          const err165 = { instancePath: instancePath + "/source/kind", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/4/properties/kind/const", keyword: "const", params: { allowedValue: "stage_output" }, message: "must be equal to constant" };
                          if (vErrors === null) {
                            vErrors = [err165];
                          } else {
                            vErrors.push(err165);
                          }
                          errors++;
                        }
                      }
                      if (data45.executionUnitId !== void 0) {
                        if (typeof data45.executionUnitId !== "string") {
                          const err166 = { instancePath: instancePath + "/source/executionUnitId", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/4/properties/executionUnitId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err166];
                          } else {
                            vErrors.push(err166);
                          }
                          errors++;
                        }
                      }
                      if (data45.blockIndex !== void 0) {
                        let data57 = data45.blockIndex;
                        if (!(typeof data57 == "number" && isFinite(data57))) {
                          const err167 = { instancePath: instancePath + "/source/blockIndex", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/4/properties/blockIndex/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                          if (vErrors === null) {
                            vErrors = [err167];
                          } else {
                            vErrors.push(err167);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err168 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/4/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                      if (vErrors === null) {
                        vErrors = [err168];
                      } else {
                        vErrors.push(err168);
                      }
                      errors++;
                    }
                    var _valid2 = _errs162 === errors;
                    valid23 = valid23 || _valid2;
                    if (!valid23) {
                      const _errs171 = errors;
                      if (data45 && typeof data45 == "object" && !Array.isArray(data45)) {
                        if (data45.kind === void 0) {
                          const err169 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/5/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                          if (vErrors === null) {
                            vErrors = [err169];
                          } else {
                            vErrors.push(err169);
                          }
                          errors++;
                        }
                        if (data45.candidateId === void 0) {
                          const err170 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/5/required", keyword: "required", params: { missingProperty: "candidateId" }, message: "must have required property 'candidateId'" };
                          if (vErrors === null) {
                            vErrors = [err170];
                          } else {
                            vErrors.push(err170);
                          }
                          errors++;
                        }
                        for (const key20 in data45) {
                          if (!(key20 === "kind" || key20 === "candidateId")) {
                            const err171 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/5/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key20 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err171];
                            } else {
                              vErrors.push(err171);
                            }
                            errors++;
                          }
                        }
                        if (data45.kind !== void 0) {
                          let data58 = data45.kind;
                          if (typeof data58 !== "string") {
                            const err172 = { instancePath: instancePath + "/source/kind", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/5/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err172];
                            } else {
                              vErrors.push(err172);
                            }
                            errors++;
                          }
                          if ("completion_candidate" !== data58) {
                            const err173 = { instancePath: instancePath + "/source/kind", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/5/properties/kind/const", keyword: "const", params: { allowedValue: "completion_candidate" }, message: "must be equal to constant" };
                            if (vErrors === null) {
                              vErrors = [err173];
                            } else {
                              vErrors.push(err173);
                            }
                            errors++;
                          }
                        }
                        if (data45.candidateId !== void 0) {
                          if (typeof data45.candidateId !== "string") {
                            const err174 = { instancePath: instancePath + "/source/candidateId", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/5/properties/candidateId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err174];
                            } else {
                              vErrors.push(err174);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err175 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/5/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err175];
                        } else {
                          vErrors.push(err175);
                        }
                        errors++;
                      }
                      var _valid2 = _errs171 === errors;
                      valid23 = valid23 || _valid2;
                      if (!valid23) {
                        const _errs178 = errors;
                        if (data45 && typeof data45 == "object" && !Array.isArray(data45)) {
                          if (data45.kind === void 0) {
                            const err176 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/6/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                            if (vErrors === null) {
                              vErrors = [err176];
                            } else {
                              vErrors.push(err176);
                            }
                            errors++;
                          }
                          if (data45.actionId === void 0) {
                            const err177 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/6/required", keyword: "required", params: { missingProperty: "actionId" }, message: "must have required property 'actionId'" };
                            if (vErrors === null) {
                              vErrors = [err177];
                            } else {
                              vErrors.push(err177);
                            }
                            errors++;
                          }
                          for (const key21 in data45) {
                            if (!(key21 === "kind" || key21 === "actionId")) {
                              const err178 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/6/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key21 }, message: "must NOT have additional properties" };
                              if (vErrors === null) {
                                vErrors = [err178];
                              } else {
                                vErrors.push(err178);
                              }
                              errors++;
                            }
                          }
                          if (data45.kind !== void 0) {
                            let data60 = data45.kind;
                            if (typeof data60 !== "string") {
                              const err179 = { instancePath: instancePath + "/source/kind", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/6/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err179];
                              } else {
                                vErrors.push(err179);
                              }
                              errors++;
                            }
                            if ("host_execution" !== data60) {
                              const err180 = { instancePath: instancePath + "/source/kind", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/6/properties/kind/const", keyword: "const", params: { allowedValue: "host_execution" }, message: "must be equal to constant" };
                              if (vErrors === null) {
                                vErrors = [err180];
                              } else {
                                vErrors.push(err180);
                              }
                              errors++;
                            }
                          }
                          if (data45.actionId !== void 0) {
                            if (typeof data45.actionId !== "string") {
                              const err181 = { instancePath: instancePath + "/source/actionId", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/6/properties/actionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err181];
                              } else {
                                vErrors.push(err181);
                              }
                              errors++;
                            }
                          }
                        } else {
                          const err182 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/6/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                          if (vErrors === null) {
                            vErrors = [err182];
                          } else {
                            vErrors.push(err182);
                          }
                          errors++;
                        }
                        var _valid2 = _errs178 === errors;
                        valid23 = valid23 || _valid2;
                        if (!valid23) {
                          const _errs185 = errors;
                          if (data45 && typeof data45 == "object" && !Array.isArray(data45)) {
                            if (data45.kind === void 0) {
                              const err183 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/7/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                              if (vErrors === null) {
                                vErrors = [err183];
                              } else {
                                vErrors.push(err183);
                              }
                              errors++;
                            }
                            if (data45.noticeId === void 0) {
                              const err184 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/7/required", keyword: "required", params: { missingProperty: "noticeId" }, message: "must have required property 'noticeId'" };
                              if (vErrors === null) {
                                vErrors = [err184];
                              } else {
                                vErrors.push(err184);
                              }
                              errors++;
                            }
                            for (const key22 in data45) {
                              if (!(key22 === "kind" || key22 === "noticeId")) {
                                const err185 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/7/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key22 }, message: "must NOT have additional properties" };
                                if (vErrors === null) {
                                  vErrors = [err185];
                                } else {
                                  vErrors.push(err185);
                                }
                                errors++;
                              }
                            }
                            if (data45.kind !== void 0) {
                              let data62 = data45.kind;
                              if (typeof data62 !== "string") {
                                const err186 = { instancePath: instancePath + "/source/kind", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/7/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err186];
                                } else {
                                  vErrors.push(err186);
                                }
                                errors++;
                              }
                              if ("runtime_notice" !== data62) {
                                const err187 = { instancePath: instancePath + "/source/kind", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/7/properties/kind/const", keyword: "const", params: { allowedValue: "runtime_notice" }, message: "must be equal to constant" };
                                if (vErrors === null) {
                                  vErrors = [err187];
                                } else {
                                  vErrors.push(err187);
                                }
                                errors++;
                              }
                            }
                            if (data45.noticeId !== void 0) {
                              if (typeof data45.noticeId !== "string") {
                                const err188 = { instancePath: instancePath + "/source/noticeId", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/7/properties/noticeId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err188];
                                } else {
                                  vErrors.push(err188);
                                }
                                errors++;
                              }
                            }
                          } else {
                            const err189 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf/7/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                            if (vErrors === null) {
                              vErrors = [err189];
                            } else {
                              vErrors.push(err189);
                            }
                            errors++;
                          }
                          var _valid2 = _errs185 === errors;
                          valid23 = valid23 || _valid2;
                        }
                      }
                    }
                  }
                }
              }
            }
            if (!valid23) {
              const err190 = { instancePath: instancePath + "/source", schemaPath: "#/definitions/GoalSnapshotMessageSourceV1/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
              if (vErrors === null) {
                vErrors = [err190];
              } else {
                vErrors.push(err190);
              }
              errors++;
            } else {
              errors = _errs131;
              if (vErrors !== null) {
                if (_errs131) {
                  vErrors.length = _errs131;
                } else {
                  vErrors = null;
                }
              }
            }
          }
        } else {
          const err191 = { instancePath, schemaPath: "#/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err191];
          } else {
            vErrors.push(err191);
          }
          errors++;
        }
        var _valid0 = _errs103 === errors;
        valid0 = valid0 || _valid0;
      }
      if (!valid0) {
        const err192 = { instancePath, schemaPath: "#/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
        if (vErrors === null) {
          vErrors = [err192];
        } else {
          vErrors.push(err192);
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
      validate19.errors = vErrors;
      return errors === 0;
    }
    var schema29 = { "type": "object", "properties": { "supergoalResult": { "type": "object", "properties": { "id": { "type": "string" }, "status": { "type": "string", "enum": ["completed", "failed", "cancelled", "dispatch_failed"] }, "childGoalId": { "type": "string" }, "answer": { "type": "string", "maxLength": 8e3 } }, "required": ["id", "status"], "additionalProperties": false, "description": "\u4EC5\u7ED3\u679C\u6C47\u603B Run \u5B58\u5728\uFF0C\u4E0D\u4F5C\u4E3A\u7528\u6237\u6D88\u606F\u3002" }, "id": { "type": "string" }, "status": { "type": "string", "enum": ["created", "running", "waiting", "completed", "failed", "cancelled"] }, "purpose": { "type": "string", "enum": ["spec", "architecture-proposal"], "description": "\u4EC5 Spec Run \u5B58\u5728\u7684\u5199\u4F5C\u76EE\u7684\u3002" }, "architectureProposalDismissed": { "type": "boolean", "const": true }, "pendingSpecSubmission": { "$ref": "#/definitions/GoalSnapshotPendingSpecSubmissionV1", "description": "\u5DF2\u8BB0\u5F55\u4F46\u5C1A\u672A\u786E\u8BA4\u843D\u76D8\u7684\u8349\u6848\u63D0\u4EA4\u3002" }, "specArtifact": { "$ref": "#/definitions/GoalSnapshotSpecArtifactV1", "description": "\u5DF2\u63D0\u4EA4\u7684\u8349\u6848\u4EA7\u7269\u5F15\u7528\uFF1B\u4EC5\u5728\u5B8C\u6210\u7684 Spec Run \u4E0A\u5B58\u5728\u3002" }, "stepCount": { "type": "number" }, "exposedToolIds": { "type": "array", "items": { "type": "string" }, "description": "\u5F53\u524D Run \u5DF2\u5411\u6A21\u578B\u66B4\u9732\u5B8C\u6574 Schema \u7684\u5DE5\u5177 ID\u3002" }, "committedThroughSequence": { "type": "number", "description": "Trajectory \u53EF\u89C1\u9AD8\u6C34\u4F4D\uFF1B\u5305\u542B\u5DF2\u63D0\u4EA4\u7684\u6A21\u578B\u4E0A\u4E0B\u6587 frame\u3002" }, "excludedFactSequences": { "type": "array", "items": { "type": "number" }, "description": "\u5DF2\u5199\u5165 Trajectory \u4F46\u88AB\u66F4\u665A\u51B3\u5B9A\u653E\u5F03\u7684\u4E8B\u5B9E\u5E8F\u53F7\uFF1B\u8BFB\u53D6\u89C6\u56FE\u5FC5\u987B\u7EE7\u7EED\u5FFD\u7565\u3002" }, "memoryRevision": { "$ref": "#/definitions/GoalSnapshotMemoryRevisionV1" }, "currentStage": { "$ref": "#/definitions/GoalSnapshotRunStageV1", "description": "Snapshot \u4E2D\u5F53\u524D\u6D3B\u52A8\u6216\u6700\u65B0\u5DF2\u63A5\u53D7\u7684 Run \u5185\u90E8\u9636\u6BB5\u3002" }, "lastStep": { "$ref": "#/definitions/GoalSnapshotStepRecordV1" }, "pendingAction": { "$ref": "#/definitions/GoalSnapshotPendingActionV1" }, "pendingActionBatch": { "$ref": "#/definitions/GoalSnapshotPendingActionBatchV1", "description": "\u591A\u8C03\u7528\u6279\u6B21\u4E2D\u5C1A\u672A\u6682\u5B58\u7684\u540E\u7EED\u51B3\u7B56\uFF1B\u4E0E `pendingAction` \u5171\u540C\u6784\u6210\u6062\u590D\u70B9\u3002" }, "pendingProgram": { "$ref": "#/definitions/GoalSnapshotPendingProgramV1" }, "pendingInteraction": { "$ref": "#/definitions/GoalSnapshotPendingInteractionV1" }, "pendingThink": { "$ref": "#/definitions/GoalSnapshotPendingThinkV1" }, "pendingModelRepair": { "$ref": "#/definitions/GoalSnapshotPendingModelRepairV1" }, "steerInputs": { "type": "array", "items": { "$ref": "#/definitions/GoalSnapshotSteerInputV1" } }, "interruption": { "$ref": "#/definitions/GoalSnapshotRunInterruptionV1" }, "stopReason": { "$ref": "#/definitions/GoalSnapshotStopReasonV1" }, "contextEpoch": { "$ref": "#/definitions/GoalSnapshotContextEpochV1" } }, "required": ["id", "status", "stepCount", "exposedToolIds", "committedThroughSequence", "contextEpoch"], "additionalProperties": false, "description": "Snapshot \u4E2D\u7684 Run \u72B6\u6001\u3002" };
    var schema53 = { "type": "object", "properties": { "goalId": { "type": "string" }, "runId": { "type": "string" }, "stepOrdinal": { "type": "number" }, "executionUnitId": { "type": "string" }, "stage": { "type": "string", "enum": ["decide", "think"] }, "inputBoundary": { "type": "string" }, "attemptsStarted": { "type": "number" }, "continuationsStarted": { "type": "number", "description": "\u4E0D\u63A8\u8FDB\u7C7B\u8C03\u7528\u6570\uFF1B\u4E0E `attemptsStarted` \u72EC\u7ACB\u8BA1\u6570\u3002" }, "latestFailureClass": { "type": "string", "enum": ["non_advancing", "protocol"], "description": "\u6700\u8FD1\u4E00\u6B21\u5931\u8D25\u7684\u7C7B\u522B\uFF1B\u51B3\u5B9A\u4E0B\u4E00\u6B21\u8C03\u7528\u8BA1\u5165\u54EA\u4E2A\u9884\u7B97\u3002" }, "latestAttemptEventId": { "type": "string" }, "latestFeedbackEventId": { "type": "string" }, "thinkRequestId": { "type": "string" } }, "required": ["goalId", "runId", "stepOrdinal", "executionUnitId", "stage", "inputBoundary", "attemptsStarted", "latestAttemptEventId"], "additionalProperties": false, "description": "Snapshot \u4E2D\u53EF\u6062\u590D\u7684\u6A21\u578B\u8F93\u51FA\u4FEE\u590D\u5C1D\u8BD5\u6307\u9488\u3002" };
    var schema56 = { "anyOf": [{ "type": "object", "properties": { "kind": { "type": "string", "const": "max_steps_exceeded" } }, "required": ["kind"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "execution_error" }, "code": { "type": "string", "enum": ["TOOL_NOT_AUTHORIZED", "TOOL_NOT_FOUND", "INVALID_TOOL_INPUT", "INVALID_MEMORY_PATCH", "INVALID_AGENT_DECISION", "MODEL_REQUEST_FAILED", "CONTEXT_WINDOW_EXCEEDED", "CONTEXT_WINDOW_RECOVERY_FAILED", "CONTEXT_ASSEMBLY_FAILED", "TOOL_EXECUTION_ERROR", "SPEC_WRITING_UNAVAILABLE", "SPEC_ARTIFACT_CONFLICT"] }, "message": { "type": "string" } }, "required": ["kind", "code", "message"], "additionalProperties": false }], "description": "Snapshot \u4E2D\u975E Step \u81EA\u8EAB\u5BFC\u81F4\u7684 Run \u7EC8\u6B62\u539F\u56E0\u3002" };
    var schema33 = { "type": "object", "properties": { "stageId": { "type": "string" }, "revision": { "type": "number" }, "status": { "type": "string", "enum": ["executing", "accepted"] }, "target": { "type": "string" }, "acceptanceCriteria": { "type": "array", "items": { "type": "string" } }, "previousStageResultRef": { "$ref": "#/definitions/GoalSnapshotPreviousStageResultRefV1" }, "latestReviewRejection": { "$ref": "#/definitions/GoalSnapshotStageRejectionV1" }, "acceptedSequence": { "type": "number" } }, "required": ["stageId", "revision", "status", "target", "acceptanceCriteria"], "additionalProperties": false, "description": "Snapshot \u4E2D\u5F53\u524D\u6D3B\u52A8\u9636\u6BB5\u7684\u72B6\u6001\u3002" };
    function validate22(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.stageId === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "stageId" }, message: "must have required property 'stageId'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.revision === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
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
        if (data.target === void 0) {
          const err3 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        if (data.acceptanceCriteria === void 0) {
          const err4 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "acceptanceCriteria" }, message: "must have required property 'acceptanceCriteria'" };
          if (vErrors === null) {
            vErrors = [err4];
          } else {
            vErrors.push(err4);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "stageId" || key0 === "revision" || key0 === "status" || key0 === "target" || key0 === "acceptanceCriteria" || key0 === "previousStageResultRef" || key0 === "latestReviewRejection" || key0 === "acceptedSequence")) {
            const err5 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
        if (data.stageId !== void 0) {
          if (typeof data.stageId !== "string") {
            const err6 = { instancePath: instancePath + "/stageId", schemaPath: "#/properties/stageId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
        }
        if (data.revision !== void 0) {
          let data1 = data.revision;
          if (!(typeof data1 == "number" && isFinite(data1))) {
            const err7 = { instancePath: instancePath + "/revision", schemaPath: "#/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
        }
        if (data.status !== void 0) {
          let data2 = data.status;
          if (typeof data2 !== "string") {
            const err8 = { instancePath: instancePath + "/status", schemaPath: "#/properties/status/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
          if (!(data2 === "executing" || data2 === "accepted")) {
            const err9 = { instancePath: instancePath + "/status", schemaPath: "#/properties/status/enum", keyword: "enum", params: { allowedValues: schema33.properties.status.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err9];
            } else {
              vErrors.push(err9);
            }
            errors++;
          }
        }
        if (data.target !== void 0) {
          if (typeof data.target !== "string") {
            const err10 = { instancePath: instancePath + "/target", schemaPath: "#/properties/target/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err10];
            } else {
              vErrors.push(err10);
            }
            errors++;
          }
        }
        if (data.acceptanceCriteria !== void 0) {
          let data4 = data.acceptanceCriteria;
          if (Array.isArray(data4)) {
            const len0 = data4.length;
            for (let i0 = 0; i0 < len0; i0++) {
              if (typeof data4[i0] !== "string") {
                const err11 = { instancePath: instancePath + "/acceptanceCriteria/" + i0, schemaPath: "#/properties/acceptanceCriteria/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err11];
                } else {
                  vErrors.push(err11);
                }
                errors++;
              }
            }
          } else {
            const err12 = { instancePath: instancePath + "/acceptanceCriteria", schemaPath: "#/properties/acceptanceCriteria/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err12];
            } else {
              vErrors.push(err12);
            }
            errors++;
          }
        }
        if (data.previousStageResultRef !== void 0) {
          let data6 = data.previousStageResultRef;
          if (data6 && typeof data6 == "object" && !Array.isArray(data6)) {
            if (data6.stageId === void 0) {
              const err13 = { instancePath: instancePath + "/previousStageResultRef", schemaPath: "#/definitions/GoalSnapshotPreviousStageResultRefV1/required", keyword: "required", params: { missingProperty: "stageId" }, message: "must have required property 'stageId'" };
              if (vErrors === null) {
                vErrors = [err13];
              } else {
                vErrors.push(err13);
              }
              errors++;
            }
            if (data6.sequence === void 0) {
              const err14 = { instancePath: instancePath + "/previousStageResultRef", schemaPath: "#/definitions/GoalSnapshotPreviousStageResultRefV1/required", keyword: "required", params: { missingProperty: "sequence" }, message: "must have required property 'sequence'" };
              if (vErrors === null) {
                vErrors = [err14];
              } else {
                vErrors.push(err14);
              }
              errors++;
            }
            for (const key1 in data6) {
              if (!(key1 === "stageId" || key1 === "sequence")) {
                const err15 = { instancePath: instancePath + "/previousStageResultRef", schemaPath: "#/definitions/GoalSnapshotPreviousStageResultRefV1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err15];
                } else {
                  vErrors.push(err15);
                }
                errors++;
              }
            }
            if (data6.stageId !== void 0) {
              if (typeof data6.stageId !== "string") {
                const err16 = { instancePath: instancePath + "/previousStageResultRef/stageId", schemaPath: "#/definitions/GoalSnapshotPreviousStageResultRefV1/properties/stageId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err16];
                } else {
                  vErrors.push(err16);
                }
                errors++;
              }
            }
            if (data6.sequence !== void 0) {
              let data8 = data6.sequence;
              if (!(typeof data8 == "number" && isFinite(data8))) {
                const err17 = { instancePath: instancePath + "/previousStageResultRef/sequence", schemaPath: "#/definitions/GoalSnapshotPreviousStageResultRefV1/properties/sequence/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err17];
                } else {
                  vErrors.push(err17);
                }
                errors++;
              }
            }
          } else {
            const err18 = { instancePath: instancePath + "/previousStageResultRef", schemaPath: "#/definitions/GoalSnapshotPreviousStageResultRefV1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err18];
            } else {
              vErrors.push(err18);
            }
            errors++;
          }
        }
        if (data.latestReviewRejection !== void 0) {
          let data9 = data.latestReviewRejection;
          if (data9 && typeof data9 == "object" && !Array.isArray(data9)) {
            if (data9.feedback === void 0) {
              const err19 = { instancePath: instancePath + "/latestReviewRejection", schemaPath: "#/definitions/GoalSnapshotStageRejectionV1/required", keyword: "required", params: { missingProperty: "feedback" }, message: "must have required property 'feedback'" };
              if (vErrors === null) {
                vErrors = [err19];
              } else {
                vErrors.push(err19);
              }
              errors++;
            }
            for (const key2 in data9) {
              if (!(key2 === "feedback" || key2 === "rejectedAtSequence")) {
                const err20 = { instancePath: instancePath + "/latestReviewRejection", schemaPath: "#/definitions/GoalSnapshotStageRejectionV1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err20];
                } else {
                  vErrors.push(err20);
                }
                errors++;
              }
            }
            if (data9.feedback !== void 0) {
              if (typeof data9.feedback !== "string") {
                const err21 = { instancePath: instancePath + "/latestReviewRejection/feedback", schemaPath: "#/definitions/GoalSnapshotStageRejectionV1/properties/feedback/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err21];
                } else {
                  vErrors.push(err21);
                }
                errors++;
              }
            }
            if (data9.rejectedAtSequence !== void 0) {
              let data11 = data9.rejectedAtSequence;
              if (!(typeof data11 == "number" && isFinite(data11))) {
                const err22 = { instancePath: instancePath + "/latestReviewRejection/rejectedAtSequence", schemaPath: "#/definitions/GoalSnapshotStageRejectionV1/properties/rejectedAtSequence/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err22];
                } else {
                  vErrors.push(err22);
                }
                errors++;
              }
            }
          } else {
            const err23 = { instancePath: instancePath + "/latestReviewRejection", schemaPath: "#/definitions/GoalSnapshotStageRejectionV1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err23];
            } else {
              vErrors.push(err23);
            }
            errors++;
          }
        }
        if (data.acceptedSequence !== void 0) {
          let data12 = data.acceptedSequence;
          if (!(typeof data12 == "number" && isFinite(data12))) {
            const err24 = { instancePath: instancePath + "/acceptedSequence", schemaPath: "#/properties/acceptedSequence/type", keyword: "type", params: { type: "number" }, message: "must be number" };
            if (vErrors === null) {
              vErrors = [err24];
            } else {
              vErrors.push(err24);
            }
            errors++;
          }
        }
      } else {
        const err25 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err25];
        } else {
          vErrors.push(err25);
        }
        errors++;
      }
      validate22.errors = vErrors;
      return errors === 0;
    }
    var wrapper0 = { validate: validate26 };
    function validate26(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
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
      validate26.errors = vErrors;
      return errors === 0;
    }
    function validate25(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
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
        if (data.input === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "input" }, message: "must have required property 'input'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "actionId" || key0 === "toolId" || key0 === "input")) {
            const err3 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
        }
        if (data.actionId !== void 0) {
          if (typeof data.actionId !== "string") {
            const err4 = { instancePath: instancePath + "/actionId", schemaPath: "#/properties/actionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
        }
        if (data.toolId !== void 0) {
          if (typeof data.toolId !== "string") {
            const err5 = { instancePath: instancePath + "/toolId", schemaPath: "#/properties/toolId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
        if (data.input !== void 0) {
          if (!validate26(data.input, { instancePath: instancePath + "/input", parentData: data, parentDataProperty: "input", rootData })) {
            vErrors = vErrors === null ? validate26.errors : vErrors.concat(validate26.errors);
            errors = vErrors.length;
          }
        }
      } else {
        const err6 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err6];
        } else {
          vErrors.push(err6);
        }
        errors++;
      }
      validate25.errors = vErrors;
      return errors === 0;
    }
    function validate29(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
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
        if (data.output === void 0) {
          const err1 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "output" }, message: "must have required property 'output'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.summary === void 0) {
          const err2 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "summary" }, message: "must have required property 'summary'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "kind" || key0 === "output" || key0 === "summary")) {
            const err3 = { instancePath, schemaPath: "#/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
        }
        if (data.kind !== void 0) {
          let data0 = data.kind;
          if (typeof data0 !== "string") {
            const err4 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/0/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
          if ("success" !== data0) {
            const err5 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/0/properties/kind/const", keyword: "const", params: { allowedValue: "success" }, message: "must be equal to constant" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
        if (data.output !== void 0) {
          if (!validate26(data.output, { instancePath: instancePath + "/output", parentData: data, parentDataProperty: "output", rootData })) {
            vErrors = vErrors === null ? validate26.errors : vErrors.concat(validate26.errors);
            errors = vErrors.length;
          }
        }
        if (data.summary !== void 0) {
          if (typeof data.summary !== "string") {
            const err6 = { instancePath: instancePath + "/summary", schemaPath: "#/anyOf/0/properties/summary/type", keyword: "type", params: { type: "string" }, message: "must be string" };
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
        const _errs9 = errors;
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
          if (data.code === void 0) {
            const err9 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "code" }, message: "must have required property 'code'" };
            if (vErrors === null) {
              vErrors = [err9];
            } else {
              vErrors.push(err9);
            }
            errors++;
          }
          if (data.message === void 0) {
            const err10 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "message" }, message: "must have required property 'message'" };
            if (vErrors === null) {
              vErrors = [err10];
            } else {
              vErrors.push(err10);
            }
            errors++;
          }
          if (data.retryable === void 0) {
            const err11 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "retryable" }, message: "must have required property 'retryable'" };
            if (vErrors === null) {
              vErrors = [err11];
            } else {
              vErrors.push(err11);
            }
            errors++;
          }
          for (const key1 in data) {
            if (!(key1 === "kind" || key1 === "code" || key1 === "message" || key1 === "retryable" || key1 === "details")) {
              const err12 = { instancePath, schemaPath: "#/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
              if (vErrors === null) {
                vErrors = [err12];
              } else {
                vErrors.push(err12);
              }
              errors++;
            }
          }
          if (data.kind !== void 0) {
            let data3 = data.kind;
            if (typeof data3 !== "string") {
              const err13 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/1/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err13];
              } else {
                vErrors.push(err13);
              }
              errors++;
            }
            if ("failure" !== data3) {
              const err14 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/1/properties/kind/const", keyword: "const", params: { allowedValue: "failure" }, message: "must be equal to constant" };
              if (vErrors === null) {
                vErrors = [err14];
              } else {
                vErrors.push(err14);
              }
              errors++;
            }
          }
          if (data.code !== void 0) {
            if (typeof data.code !== "string") {
              const err15 = { instancePath: instancePath + "/code", schemaPath: "#/anyOf/1/properties/code/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err15];
              } else {
                vErrors.push(err15);
              }
              errors++;
            }
          }
          if (data.message !== void 0) {
            if (typeof data.message !== "string") {
              const err16 = { instancePath: instancePath + "/message", schemaPath: "#/anyOf/1/properties/message/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err16];
              } else {
                vErrors.push(err16);
              }
              errors++;
            }
          }
          if (data.retryable !== void 0) {
            if (typeof data.retryable !== "boolean") {
              const err17 = { instancePath: instancePath + "/retryable", schemaPath: "#/anyOf/1/properties/retryable/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
              if (vErrors === null) {
                vErrors = [err17];
              } else {
                vErrors.push(err17);
              }
              errors++;
            }
          }
          if (data.details !== void 0) {
            if (!validate26(data.details, { instancePath: instancePath + "/details", parentData: data, parentDataProperty: "details", rootData })) {
              vErrors = vErrors === null ? validate26.errors : vErrors.concat(validate26.errors);
              errors = vErrors.length;
            }
          }
        } else {
          const err18 = { instancePath, schemaPath: "#/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err18];
          } else {
            vErrors.push(err18);
          }
          errors++;
        }
        var _valid0 = _errs9 === errors;
        valid0 = valid0 || _valid0;
        if (!valid0) {
          const _errs21 = errors;
          if (data && typeof data == "object" && !Array.isArray(data)) {
            if (data.kind === void 0) {
              const err19 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
              if (vErrors === null) {
                vErrors = [err19];
              } else {
                vErrors.push(err19);
              }
              errors++;
            }
            if (data.reason === void 0) {
              const err20 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "reason" }, message: "must have required property 'reason'" };
              if (vErrors === null) {
                vErrors = [err20];
              } else {
                vErrors.push(err20);
              }
              errors++;
            }
            for (const key2 in data) {
              if (!(key2 === "kind" || key2 === "reason")) {
                const err21 = { instancePath, schemaPath: "#/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err21];
                } else {
                  vErrors.push(err21);
                }
                errors++;
              }
            }
            if (data.kind !== void 0) {
              let data8 = data.kind;
              if (typeof data8 !== "string") {
                const err22 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/2/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err22];
                } else {
                  vErrors.push(err22);
                }
                errors++;
              }
              if ("rejected" !== data8) {
                const err23 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/2/properties/kind/const", keyword: "const", params: { allowedValue: "rejected" }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err23];
                } else {
                  vErrors.push(err23);
                }
                errors++;
              }
            }
            if (data.reason !== void 0) {
              if (typeof data.reason !== "string") {
                const err24 = { instancePath: instancePath + "/reason", schemaPath: "#/anyOf/2/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err24];
                } else {
                  vErrors.push(err24);
                }
                errors++;
              }
            }
          } else {
            const err25 = { instancePath, schemaPath: "#/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err25];
            } else {
              vErrors.push(err25);
            }
            errors++;
          }
          var _valid0 = _errs21 === errors;
          valid0 = valid0 || _valid0;
        }
      }
      if (!valid0) {
        const err26 = { instancePath, schemaPath: "#/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
        if (vErrors === null) {
          vErrors = [err26];
        } else {
          vErrors.push(err26);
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
      validate29.errors = vErrors;
      return errors === 0;
    }
    var schema40 = { "anyOf": [{ "type": "object", "properties": { "kind": { "type": "string", "const": "complete" }, "summary": { "type": "string" }, "evidenceSequences": { "type": "array", "items": { "type": "number" } }, "memoryPatch": { "$ref": "#/definitions/GoalSnapshotMemoryPatchV1" } }, "required": ["kind", "summary", "evidenceSequences"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "wait" }, "reason": { "type": "string" }, "memoryPatch": { "$ref": "#/definitions/GoalSnapshotMemoryPatchV1" } }, "required": ["kind", "reason"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "fail" }, "error": { "type": "string" }, "memoryPatch": { "$ref": "#/definitions/GoalSnapshotMemoryPatchV1" } }, "required": ["kind", "error"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "context_lookup" }, "operation": { "type": "string", "enum": ["history_search", "directory_browse", "directory_search", "source_expand"] }, "need": { "type": "string", "enum": ["conversation_history", "historical_execution", "decision_rationale"] }, "question": { "type": "string" }, "filters": { "$ref": "#/definitions/GoalSnapshotContextLookupFiltersV1" }, "query": { "type": "string" }, "cursor": { "type": "string" }, "limit": { "type": "number" }, "category": { "type": "string" }, "sourceRef": { "type": "string" }, "offset": { "type": "number" } }, "required": ["kind"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "tool_discovery" }, "query": { "type": "string" } }, "required": ["kind", "query"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "goal_plan_update" }, "baseRevision": { "type": "number" }, "operations": { "type": "array", "items": { "$ref": "#/definitions/GoalSnapshotGoalPlanPatchOperationV1" } }, "memoryPatch": { "$ref": "#/definitions/GoalSnapshotMemoryPatchV1" } }, "required": ["kind", "baseRevision", "operations"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "run_stage_update" }, "stageId": { "type": "string" }, "baseRevision": { "type": "number" }, "reason": { "type": "string" }, "target": { "type": "string" }, "acceptanceCriteria": { "type": "array", "items": { "type": "string" } }, "memoryPatch": { "$ref": "#/definitions/GoalSnapshotMemoryPatchV1" } }, "required": ["kind", "target", "acceptanceCriteria"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "run_stage_complete" }, "stageId": { "type": "string" }, "summary": { "type": "string" }, "evidenceSequences": { "type": "array", "items": { "type": "number" } }, "memoryPatch": { "$ref": "#/definitions/GoalSnapshotMemoryPatchV1" } }, "required": ["kind", "stageId", "summary"], "additionalProperties": false }], "description": "Snapshot \u4E2D\u7684\u7ED3\u6784\u5316 Agent Decision \u7ED3\u679C\u3002" };
    var schema44 = { "anyOf": [{ "type": "object", "properties": { "type": { "type": "string", "const": "add" }, "content": { "type": "string" }, "position": { "type": "number" } }, "required": ["type", "content"], "additionalProperties": false }, { "type": "object", "properties": { "type": { "type": "string", "const": "update" }, "id": { "type": "string" }, "content": { "type": "string" }, "status": { "type": "string", "enum": ["pending", "in_progress", "completed", "cancelled"] }, "evidenceSequences": { "type": "array", "items": { "type": "number" } } }, "required": ["type", "id"], "additionalProperties": false }, { "type": "object", "properties": { "type": { "type": "string", "const": "reorder" }, "id": { "type": "string" }, "position": { "type": "number" } }, "required": ["type", "id", "position"], "additionalProperties": false }, { "type": "object", "properties": { "type": { "type": "string", "const": "cancel" }, "id": { "type": "string" } }, "required": ["type", "id"], "additionalProperties": false }], "description": "Snapshot \u4E2D\u53EF\u56DE\u653E\u7684 GoalPlan \u589E\u91CF\u64CD\u4F5C\u3002" };
    var schema42 = { "anyOf": [{ "type": "object", "properties": { "type": { "type": "string", "const": "upsert_fact" }, "fact": { "type": "object", "properties": { "subject": { "type": "string" }, "predicate": { "type": "string" }, "value": { "$ref": "#/definitions/SnapshotJsonValue" }, "stability": { "type": "string", "enum": ["stable", "last_observed"] }, "evidenceSequences": { "type": "array", "items": { "type": "number" } }, "scope": { "type": "string", "enum": ["goal", "phase"] } }, "required": ["subject", "predicate", "value", "stability", "evidenceSequences"], "additionalProperties": false } }, "required": ["type", "fact"], "additionalProperties": false }, { "type": "object", "properties": { "type": { "type": "string", "const": "retire_fact" }, "fact": { "type": "object", "properties": { "id": { "type": "string" }, "evidenceSequences": { "type": "array", "items": { "type": "number" } } }, "required": ["id", "evidenceSequences"], "additionalProperties": false } }, "required": ["type", "fact"], "additionalProperties": false }, { "type": "object", "properties": { "type": { "type": "string", "const": "create_hypothesis" }, "hypothesis": { "type": "object", "properties": { "statement": { "type": "string" }, "scope": { "type": "string", "enum": ["goal", "phase"] } }, "required": ["statement"], "additionalProperties": false } }, "required": ["type", "hypothesis"], "additionalProperties": false }, { "type": "object", "properties": { "type": { "type": "string", "const": "update_hypothesis" }, "hypothesis": { "type": "object", "properties": { "id": { "type": "string" }, "statement": { "type": "string" }, "status": { "type": "string", "enum": ["active", "resolved", "superseded"] } }, "required": ["id"], "additionalProperties": false } }, "required": ["type", "hypothesis"], "additionalProperties": false }, { "type": "object", "properties": { "type": { "type": "string", "const": "create_blocker" }, "blocker": { "type": "object", "properties": { "description": { "type": "string" }, "scope": { "type": "string", "enum": ["goal", "phase"] } }, "required": ["description"], "additionalProperties": false } }, "required": ["type", "blocker"], "additionalProperties": false }, { "type": "object", "properties": { "type": { "type": "string", "const": "update_blocker" }, "blocker": { "type": "object", "properties": { "id": { "type": "string" }, "description": { "type": "string" }, "status": { "type": "string", "enum": ["active", "resolved", "superseded"] } }, "required": ["id"], "additionalProperties": false } }, "required": ["type", "blocker"], "additionalProperties": false }], "description": "Snapshot \u4E2D\u7684\u4E00\u6761 Memory Patch \u64CD\u4F5C\u3002" };
    function validate35(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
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
        if (data.fact === void 0) {
          const err1 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "fact" }, message: "must have required property 'fact'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "type" || key0 === "fact")) {
            const err2 = { instancePath, schemaPath: "#/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
        }
        if (data.type !== void 0) {
          let data0 = data.type;
          if (typeof data0 !== "string") {
            const err3 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/0/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
          if ("upsert_fact" !== data0) {
            const err4 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/0/properties/type/const", keyword: "const", params: { allowedValue: "upsert_fact" }, message: "must be equal to constant" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
        }
        if (data.fact !== void 0) {
          let data1 = data.fact;
          if (data1 && typeof data1 == "object" && !Array.isArray(data1)) {
            if (data1.subject === void 0) {
              const err5 = { instancePath: instancePath + "/fact", schemaPath: "#/anyOf/0/properties/fact/required", keyword: "required", params: { missingProperty: "subject" }, message: "must have required property 'subject'" };
              if (vErrors === null) {
                vErrors = [err5];
              } else {
                vErrors.push(err5);
              }
              errors++;
            }
            if (data1.predicate === void 0) {
              const err6 = { instancePath: instancePath + "/fact", schemaPath: "#/anyOf/0/properties/fact/required", keyword: "required", params: { missingProperty: "predicate" }, message: "must have required property 'predicate'" };
              if (vErrors === null) {
                vErrors = [err6];
              } else {
                vErrors.push(err6);
              }
              errors++;
            }
            if (data1.value === void 0) {
              const err7 = { instancePath: instancePath + "/fact", schemaPath: "#/anyOf/0/properties/fact/required", keyword: "required", params: { missingProperty: "value" }, message: "must have required property 'value'" };
              if (vErrors === null) {
                vErrors = [err7];
              } else {
                vErrors.push(err7);
              }
              errors++;
            }
            if (data1.stability === void 0) {
              const err8 = { instancePath: instancePath + "/fact", schemaPath: "#/anyOf/0/properties/fact/required", keyword: "required", params: { missingProperty: "stability" }, message: "must have required property 'stability'" };
              if (vErrors === null) {
                vErrors = [err8];
              } else {
                vErrors.push(err8);
              }
              errors++;
            }
            if (data1.evidenceSequences === void 0) {
              const err9 = { instancePath: instancePath + "/fact", schemaPath: "#/anyOf/0/properties/fact/required", keyword: "required", params: { missingProperty: "evidenceSequences" }, message: "must have required property 'evidenceSequences'" };
              if (vErrors === null) {
                vErrors = [err9];
              } else {
                vErrors.push(err9);
              }
              errors++;
            }
            for (const key1 in data1) {
              if (!(key1 === "subject" || key1 === "predicate" || key1 === "value" || key1 === "stability" || key1 === "evidenceSequences" || key1 === "scope")) {
                const err10 = { instancePath: instancePath + "/fact", schemaPath: "#/anyOf/0/properties/fact/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err10];
                } else {
                  vErrors.push(err10);
                }
                errors++;
              }
            }
            if (data1.subject !== void 0) {
              if (typeof data1.subject !== "string") {
                const err11 = { instancePath: instancePath + "/fact/subject", schemaPath: "#/anyOf/0/properties/fact/properties/subject/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err11];
                } else {
                  vErrors.push(err11);
                }
                errors++;
              }
            }
            if (data1.predicate !== void 0) {
              if (typeof data1.predicate !== "string") {
                const err12 = { instancePath: instancePath + "/fact/predicate", schemaPath: "#/anyOf/0/properties/fact/properties/predicate/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err12];
                } else {
                  vErrors.push(err12);
                }
                errors++;
              }
            }
            if (data1.value !== void 0) {
              if (!validate26(data1.value, { instancePath: instancePath + "/fact/value", parentData: data1, parentDataProperty: "value", rootData })) {
                vErrors = vErrors === null ? validate26.errors : vErrors.concat(validate26.errors);
                errors = vErrors.length;
              }
            }
            if (data1.stability !== void 0) {
              let data5 = data1.stability;
              if (typeof data5 !== "string") {
                const err13 = { instancePath: instancePath + "/fact/stability", schemaPath: "#/anyOf/0/properties/fact/properties/stability/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err13];
                } else {
                  vErrors.push(err13);
                }
                errors++;
              }
              if (!(data5 === "stable" || data5 === "last_observed")) {
                const err14 = { instancePath: instancePath + "/fact/stability", schemaPath: "#/anyOf/0/properties/fact/properties/stability/enum", keyword: "enum", params: { allowedValues: schema42.anyOf[0].properties.fact.properties.stability.enum }, message: "must be equal to one of the allowed values" };
                if (vErrors === null) {
                  vErrors = [err14];
                } else {
                  vErrors.push(err14);
                }
                errors++;
              }
            }
            if (data1.evidenceSequences !== void 0) {
              let data6 = data1.evidenceSequences;
              if (Array.isArray(data6)) {
                const len0 = data6.length;
                for (let i0 = 0; i0 < len0; i0++) {
                  let data7 = data6[i0];
                  if (!(typeof data7 == "number" && isFinite(data7))) {
                    const err15 = { instancePath: instancePath + "/fact/evidenceSequences/" + i0, schemaPath: "#/anyOf/0/properties/fact/properties/evidenceSequences/items/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err15];
                    } else {
                      vErrors.push(err15);
                    }
                    errors++;
                  }
                }
              } else {
                const err16 = { instancePath: instancePath + "/fact/evidenceSequences", schemaPath: "#/anyOf/0/properties/fact/properties/evidenceSequences/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                if (vErrors === null) {
                  vErrors = [err16];
                } else {
                  vErrors.push(err16);
                }
                errors++;
              }
            }
            if (data1.scope !== void 0) {
              let data8 = data1.scope;
              if (typeof data8 !== "string") {
                const err17 = { instancePath: instancePath + "/fact/scope", schemaPath: "#/anyOf/0/properties/fact/properties/scope/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err17];
                } else {
                  vErrors.push(err17);
                }
                errors++;
              }
              if (!(data8 === "goal" || data8 === "phase")) {
                const err18 = { instancePath: instancePath + "/fact/scope", schemaPath: "#/anyOf/0/properties/fact/properties/scope/enum", keyword: "enum", params: { allowedValues: schema42.anyOf[0].properties.fact.properties.scope.enum }, message: "must be equal to one of the allowed values" };
                if (vErrors === null) {
                  vErrors = [err18];
                } else {
                  vErrors.push(err18);
                }
                errors++;
              }
            }
          } else {
            const err19 = { instancePath: instancePath + "/fact", schemaPath: "#/anyOf/0/properties/fact/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err19];
            } else {
              vErrors.push(err19);
            }
            errors++;
          }
        }
      } else {
        const err20 = { instancePath, schemaPath: "#/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err20];
        } else {
          vErrors.push(err20);
        }
        errors++;
      }
      var _valid0 = _errs1 === errors;
      valid0 = valid0 || _valid0;
      if (!valid0) {
        const _errs22 = errors;
        if (data && typeof data == "object" && !Array.isArray(data)) {
          if (data.type === void 0) {
            const err21 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
            if (vErrors === null) {
              vErrors = [err21];
            } else {
              vErrors.push(err21);
            }
            errors++;
          }
          if (data.fact === void 0) {
            const err22 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "fact" }, message: "must have required property 'fact'" };
            if (vErrors === null) {
              vErrors = [err22];
            } else {
              vErrors.push(err22);
            }
            errors++;
          }
          for (const key2 in data) {
            if (!(key2 === "type" || key2 === "fact")) {
              const err23 = { instancePath, schemaPath: "#/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
              if (vErrors === null) {
                vErrors = [err23];
              } else {
                vErrors.push(err23);
              }
              errors++;
            }
          }
          if (data.type !== void 0) {
            let data9 = data.type;
            if (typeof data9 !== "string") {
              const err24 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/1/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err24];
              } else {
                vErrors.push(err24);
              }
              errors++;
            }
            if ("retire_fact" !== data9) {
              const err25 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/1/properties/type/const", keyword: "const", params: { allowedValue: "retire_fact" }, message: "must be equal to constant" };
              if (vErrors === null) {
                vErrors = [err25];
              } else {
                vErrors.push(err25);
              }
              errors++;
            }
          }
          if (data.fact !== void 0) {
            let data10 = data.fact;
            if (data10 && typeof data10 == "object" && !Array.isArray(data10)) {
              if (data10.id === void 0) {
                const err26 = { instancePath: instancePath + "/fact", schemaPath: "#/anyOf/1/properties/fact/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                if (vErrors === null) {
                  vErrors = [err26];
                } else {
                  vErrors.push(err26);
                }
                errors++;
              }
              if (data10.evidenceSequences === void 0) {
                const err27 = { instancePath: instancePath + "/fact", schemaPath: "#/anyOf/1/properties/fact/required", keyword: "required", params: { missingProperty: "evidenceSequences" }, message: "must have required property 'evidenceSequences'" };
                if (vErrors === null) {
                  vErrors = [err27];
                } else {
                  vErrors.push(err27);
                }
                errors++;
              }
              for (const key3 in data10) {
                if (!(key3 === "id" || key3 === "evidenceSequences")) {
                  const err28 = { instancePath: instancePath + "/fact", schemaPath: "#/anyOf/1/properties/fact/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err28];
                  } else {
                    vErrors.push(err28);
                  }
                  errors++;
                }
              }
              if (data10.id !== void 0) {
                if (typeof data10.id !== "string") {
                  const err29 = { instancePath: instancePath + "/fact/id", schemaPath: "#/anyOf/1/properties/fact/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err29];
                  } else {
                    vErrors.push(err29);
                  }
                  errors++;
                }
              }
              if (data10.evidenceSequences !== void 0) {
                let data12 = data10.evidenceSequences;
                if (Array.isArray(data12)) {
                  const len1 = data12.length;
                  for (let i1 = 0; i1 < len1; i1++) {
                    let data13 = data12[i1];
                    if (!(typeof data13 == "number" && isFinite(data13))) {
                      const err30 = { instancePath: instancePath + "/fact/evidenceSequences/" + i1, schemaPath: "#/anyOf/1/properties/fact/properties/evidenceSequences/items/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                      if (vErrors === null) {
                        vErrors = [err30];
                      } else {
                        vErrors.push(err30);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err31 = { instancePath: instancePath + "/fact/evidenceSequences", schemaPath: "#/anyOf/1/properties/fact/properties/evidenceSequences/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                  if (vErrors === null) {
                    vErrors = [err31];
                  } else {
                    vErrors.push(err31);
                  }
                  errors++;
                }
              }
            } else {
              const err32 = { instancePath: instancePath + "/fact", schemaPath: "#/anyOf/1/properties/fact/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err32];
              } else {
                vErrors.push(err32);
              }
              errors++;
            }
          }
        } else {
          const err33 = { instancePath, schemaPath: "#/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err33];
          } else {
            vErrors.push(err33);
          }
          errors++;
        }
        var _valid0 = _errs22 === errors;
        valid0 = valid0 || _valid0;
        if (!valid0) {
          const _errs36 = errors;
          if (data && typeof data == "object" && !Array.isArray(data)) {
            if (data.type === void 0) {
              const err34 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
              if (vErrors === null) {
                vErrors = [err34];
              } else {
                vErrors.push(err34);
              }
              errors++;
            }
            if (data.hypothesis === void 0) {
              const err35 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "hypothesis" }, message: "must have required property 'hypothesis'" };
              if (vErrors === null) {
                vErrors = [err35];
              } else {
                vErrors.push(err35);
              }
              errors++;
            }
            for (const key4 in data) {
              if (!(key4 === "type" || key4 === "hypothesis")) {
                const err36 = { instancePath, schemaPath: "#/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key4 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err36];
                } else {
                  vErrors.push(err36);
                }
                errors++;
              }
            }
            if (data.type !== void 0) {
              let data14 = data.type;
              if (typeof data14 !== "string") {
                const err37 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/2/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err37];
                } else {
                  vErrors.push(err37);
                }
                errors++;
              }
              if ("create_hypothesis" !== data14) {
                const err38 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/2/properties/type/const", keyword: "const", params: { allowedValue: "create_hypothesis" }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err38];
                } else {
                  vErrors.push(err38);
                }
                errors++;
              }
            }
            if (data.hypothesis !== void 0) {
              let data15 = data.hypothesis;
              if (data15 && typeof data15 == "object" && !Array.isArray(data15)) {
                if (data15.statement === void 0) {
                  const err39 = { instancePath: instancePath + "/hypothesis", schemaPath: "#/anyOf/2/properties/hypothesis/required", keyword: "required", params: { missingProperty: "statement" }, message: "must have required property 'statement'" };
                  if (vErrors === null) {
                    vErrors = [err39];
                  } else {
                    vErrors.push(err39);
                  }
                  errors++;
                }
                for (const key5 in data15) {
                  if (!(key5 === "statement" || key5 === "scope")) {
                    const err40 = { instancePath: instancePath + "/hypothesis", schemaPath: "#/anyOf/2/properties/hypothesis/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key5 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err40];
                    } else {
                      vErrors.push(err40);
                    }
                    errors++;
                  }
                }
                if (data15.statement !== void 0) {
                  if (typeof data15.statement !== "string") {
                    const err41 = { instancePath: instancePath + "/hypothesis/statement", schemaPath: "#/anyOf/2/properties/hypothesis/properties/statement/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err41];
                    } else {
                      vErrors.push(err41);
                    }
                    errors++;
                  }
                }
                if (data15.scope !== void 0) {
                  let data17 = data15.scope;
                  if (typeof data17 !== "string") {
                    const err42 = { instancePath: instancePath + "/hypothesis/scope", schemaPath: "#/anyOf/2/properties/hypothesis/properties/scope/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err42];
                    } else {
                      vErrors.push(err42);
                    }
                    errors++;
                  }
                  if (!(data17 === "goal" || data17 === "phase")) {
                    const err43 = { instancePath: instancePath + "/hypothesis/scope", schemaPath: "#/anyOf/2/properties/hypothesis/properties/scope/enum", keyword: "enum", params: { allowedValues: schema42.anyOf[2].properties.hypothesis.properties.scope.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err43];
                    } else {
                      vErrors.push(err43);
                    }
                    errors++;
                  }
                }
              } else {
                const err44 = { instancePath: instancePath + "/hypothesis", schemaPath: "#/anyOf/2/properties/hypothesis/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err44];
                } else {
                  vErrors.push(err44);
                }
                errors++;
              }
            }
          } else {
            const err45 = { instancePath, schemaPath: "#/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err45];
            } else {
              vErrors.push(err45);
            }
            errors++;
          }
          var _valid0 = _errs36 === errors;
          valid0 = valid0 || _valid0;
          if (!valid0) {
            const _errs48 = errors;
            if (data && typeof data == "object" && !Array.isArray(data)) {
              if (data.type === void 0) {
                const err46 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                if (vErrors === null) {
                  vErrors = [err46];
                } else {
                  vErrors.push(err46);
                }
                errors++;
              }
              if (data.hypothesis === void 0) {
                const err47 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "hypothesis" }, message: "must have required property 'hypothesis'" };
                if (vErrors === null) {
                  vErrors = [err47];
                } else {
                  vErrors.push(err47);
                }
                errors++;
              }
              for (const key6 in data) {
                if (!(key6 === "type" || key6 === "hypothesis")) {
                  const err48 = { instancePath, schemaPath: "#/anyOf/3/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key6 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err48];
                  } else {
                    vErrors.push(err48);
                  }
                  errors++;
                }
              }
              if (data.type !== void 0) {
                let data18 = data.type;
                if (typeof data18 !== "string") {
                  const err49 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/3/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err49];
                  } else {
                    vErrors.push(err49);
                  }
                  errors++;
                }
                if ("update_hypothesis" !== data18) {
                  const err50 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/3/properties/type/const", keyword: "const", params: { allowedValue: "update_hypothesis" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err50];
                  } else {
                    vErrors.push(err50);
                  }
                  errors++;
                }
              }
              if (data.hypothesis !== void 0) {
                let data19 = data.hypothesis;
                if (data19 && typeof data19 == "object" && !Array.isArray(data19)) {
                  if (data19.id === void 0) {
                    const err51 = { instancePath: instancePath + "/hypothesis", schemaPath: "#/anyOf/3/properties/hypothesis/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                    if (vErrors === null) {
                      vErrors = [err51];
                    } else {
                      vErrors.push(err51);
                    }
                    errors++;
                  }
                  for (const key7 in data19) {
                    if (!(key7 === "id" || key7 === "statement" || key7 === "status")) {
                      const err52 = { instancePath: instancePath + "/hypothesis", schemaPath: "#/anyOf/3/properties/hypothesis/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key7 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err52];
                      } else {
                        vErrors.push(err52);
                      }
                      errors++;
                    }
                  }
                  if (data19.id !== void 0) {
                    if (typeof data19.id !== "string") {
                      const err53 = { instancePath: instancePath + "/hypothesis/id", schemaPath: "#/anyOf/3/properties/hypothesis/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err53];
                      } else {
                        vErrors.push(err53);
                      }
                      errors++;
                    }
                  }
                  if (data19.statement !== void 0) {
                    if (typeof data19.statement !== "string") {
                      const err54 = { instancePath: instancePath + "/hypothesis/statement", schemaPath: "#/anyOf/3/properties/hypothesis/properties/statement/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err54];
                      } else {
                        vErrors.push(err54);
                      }
                      errors++;
                    }
                  }
                  if (data19.status !== void 0) {
                    let data22 = data19.status;
                    if (typeof data22 !== "string") {
                      const err55 = { instancePath: instancePath + "/hypothesis/status", schemaPath: "#/anyOf/3/properties/hypothesis/properties/status/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err55];
                      } else {
                        vErrors.push(err55);
                      }
                      errors++;
                    }
                    if (!(data22 === "active" || data22 === "resolved" || data22 === "superseded")) {
                      const err56 = { instancePath: instancePath + "/hypothesis/status", schemaPath: "#/anyOf/3/properties/hypothesis/properties/status/enum", keyword: "enum", params: { allowedValues: schema42.anyOf[3].properties.hypothesis.properties.status.enum }, message: "must be equal to one of the allowed values" };
                      if (vErrors === null) {
                        vErrors = [err56];
                      } else {
                        vErrors.push(err56);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err57 = { instancePath: instancePath + "/hypothesis", schemaPath: "#/anyOf/3/properties/hypothesis/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err57];
                  } else {
                    vErrors.push(err57);
                  }
                  errors++;
                }
              }
            } else {
              const err58 = { instancePath, schemaPath: "#/anyOf/3/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err58];
              } else {
                vErrors.push(err58);
              }
              errors++;
            }
            var _valid0 = _errs48 === errors;
            valid0 = valid0 || _valid0;
            if (!valid0) {
              const _errs62 = errors;
              if (data && typeof data == "object" && !Array.isArray(data)) {
                if (data.type === void 0) {
                  const err59 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                  if (vErrors === null) {
                    vErrors = [err59];
                  } else {
                    vErrors.push(err59);
                  }
                  errors++;
                }
                if (data.blocker === void 0) {
                  const err60 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "blocker" }, message: "must have required property 'blocker'" };
                  if (vErrors === null) {
                    vErrors = [err60];
                  } else {
                    vErrors.push(err60);
                  }
                  errors++;
                }
                for (const key8 in data) {
                  if (!(key8 === "type" || key8 === "blocker")) {
                    const err61 = { instancePath, schemaPath: "#/anyOf/4/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key8 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err61];
                    } else {
                      vErrors.push(err61);
                    }
                    errors++;
                  }
                }
                if (data.type !== void 0) {
                  let data23 = data.type;
                  if (typeof data23 !== "string") {
                    const err62 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/4/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err62];
                    } else {
                      vErrors.push(err62);
                    }
                    errors++;
                  }
                  if ("create_blocker" !== data23) {
                    const err63 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/4/properties/type/const", keyword: "const", params: { allowedValue: "create_blocker" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err63];
                    } else {
                      vErrors.push(err63);
                    }
                    errors++;
                  }
                }
                if (data.blocker !== void 0) {
                  let data24 = data.blocker;
                  if (data24 && typeof data24 == "object" && !Array.isArray(data24)) {
                    if (data24.description === void 0) {
                      const err64 = { instancePath: instancePath + "/blocker", schemaPath: "#/anyOf/4/properties/blocker/required", keyword: "required", params: { missingProperty: "description" }, message: "must have required property 'description'" };
                      if (vErrors === null) {
                        vErrors = [err64];
                      } else {
                        vErrors.push(err64);
                      }
                      errors++;
                    }
                    for (const key9 in data24) {
                      if (!(key9 === "description" || key9 === "scope")) {
                        const err65 = { instancePath: instancePath + "/blocker", schemaPath: "#/anyOf/4/properties/blocker/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key9 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err65];
                        } else {
                          vErrors.push(err65);
                        }
                        errors++;
                      }
                    }
                    if (data24.description !== void 0) {
                      if (typeof data24.description !== "string") {
                        const err66 = { instancePath: instancePath + "/blocker/description", schemaPath: "#/anyOf/4/properties/blocker/properties/description/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err66];
                        } else {
                          vErrors.push(err66);
                        }
                        errors++;
                      }
                    }
                    if (data24.scope !== void 0) {
                      let data26 = data24.scope;
                      if (typeof data26 !== "string") {
                        const err67 = { instancePath: instancePath + "/blocker/scope", schemaPath: "#/anyOf/4/properties/blocker/properties/scope/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err67];
                        } else {
                          vErrors.push(err67);
                        }
                        errors++;
                      }
                      if (!(data26 === "goal" || data26 === "phase")) {
                        const err68 = { instancePath: instancePath + "/blocker/scope", schemaPath: "#/anyOf/4/properties/blocker/properties/scope/enum", keyword: "enum", params: { allowedValues: schema42.anyOf[4].properties.blocker.properties.scope.enum }, message: "must be equal to one of the allowed values" };
                        if (vErrors === null) {
                          vErrors = [err68];
                        } else {
                          vErrors.push(err68);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err69 = { instancePath: instancePath + "/blocker", schemaPath: "#/anyOf/4/properties/blocker/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err69];
                    } else {
                      vErrors.push(err69);
                    }
                    errors++;
                  }
                }
              } else {
                const err70 = { instancePath, schemaPath: "#/anyOf/4/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err70];
                } else {
                  vErrors.push(err70);
                }
                errors++;
              }
              var _valid0 = _errs62 === errors;
              valid0 = valid0 || _valid0;
              if (!valid0) {
                const _errs74 = errors;
                if (data && typeof data == "object" && !Array.isArray(data)) {
                  if (data.type === void 0) {
                    const err71 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                    if (vErrors === null) {
                      vErrors = [err71];
                    } else {
                      vErrors.push(err71);
                    }
                    errors++;
                  }
                  if (data.blocker === void 0) {
                    const err72 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "blocker" }, message: "must have required property 'blocker'" };
                    if (vErrors === null) {
                      vErrors = [err72];
                    } else {
                      vErrors.push(err72);
                    }
                    errors++;
                  }
                  for (const key10 in data) {
                    if (!(key10 === "type" || key10 === "blocker")) {
                      const err73 = { instancePath, schemaPath: "#/anyOf/5/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key10 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err73];
                      } else {
                        vErrors.push(err73);
                      }
                      errors++;
                    }
                  }
                  if (data.type !== void 0) {
                    let data27 = data.type;
                    if (typeof data27 !== "string") {
                      const err74 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/5/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err74];
                      } else {
                        vErrors.push(err74);
                      }
                      errors++;
                    }
                    if ("update_blocker" !== data27) {
                      const err75 = { instancePath: instancePath + "/type", schemaPath: "#/anyOf/5/properties/type/const", keyword: "const", params: { allowedValue: "update_blocker" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err75];
                      } else {
                        vErrors.push(err75);
                      }
                      errors++;
                    }
                  }
                  if (data.blocker !== void 0) {
                    let data28 = data.blocker;
                    if (data28 && typeof data28 == "object" && !Array.isArray(data28)) {
                      if (data28.id === void 0) {
                        const err76 = { instancePath: instancePath + "/blocker", schemaPath: "#/anyOf/5/properties/blocker/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                        if (vErrors === null) {
                          vErrors = [err76];
                        } else {
                          vErrors.push(err76);
                        }
                        errors++;
                      }
                      for (const key11 in data28) {
                        if (!(key11 === "id" || key11 === "description" || key11 === "status")) {
                          const err77 = { instancePath: instancePath + "/blocker", schemaPath: "#/anyOf/5/properties/blocker/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key11 }, message: "must NOT have additional properties" };
                          if (vErrors === null) {
                            vErrors = [err77];
                          } else {
                            vErrors.push(err77);
                          }
                          errors++;
                        }
                      }
                      if (data28.id !== void 0) {
                        if (typeof data28.id !== "string") {
                          const err78 = { instancePath: instancePath + "/blocker/id", schemaPath: "#/anyOf/5/properties/blocker/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err78];
                          } else {
                            vErrors.push(err78);
                          }
                          errors++;
                        }
                      }
                      if (data28.description !== void 0) {
                        if (typeof data28.description !== "string") {
                          const err79 = { instancePath: instancePath + "/blocker/description", schemaPath: "#/anyOf/5/properties/blocker/properties/description/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err79];
                          } else {
                            vErrors.push(err79);
                          }
                          errors++;
                        }
                      }
                      if (data28.status !== void 0) {
                        let data31 = data28.status;
                        if (typeof data31 !== "string") {
                          const err80 = { instancePath: instancePath + "/blocker/status", schemaPath: "#/anyOf/5/properties/blocker/properties/status/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err80];
                          } else {
                            vErrors.push(err80);
                          }
                          errors++;
                        }
                        if (!(data31 === "active" || data31 === "resolved" || data31 === "superseded")) {
                          const err81 = { instancePath: instancePath + "/blocker/status", schemaPath: "#/anyOf/5/properties/blocker/properties/status/enum", keyword: "enum", params: { allowedValues: schema42.anyOf[5].properties.blocker.properties.status.enum }, message: "must be equal to one of the allowed values" };
                          if (vErrors === null) {
                            vErrors = [err81];
                          } else {
                            vErrors.push(err81);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err82 = { instancePath: instancePath + "/blocker", schemaPath: "#/anyOf/5/properties/blocker/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                      if (vErrors === null) {
                        vErrors = [err82];
                      } else {
                        vErrors.push(err82);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err83 = { instancePath, schemaPath: "#/anyOf/5/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err83];
                  } else {
                    vErrors.push(err83);
                  }
                  errors++;
                }
                var _valid0 = _errs74 === errors;
                valid0 = valid0 || _valid0;
              }
            }
          }
        }
      }
      if (!valid0) {
        const err84 = { instancePath, schemaPath: "#/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
        if (vErrors === null) {
          vErrors = [err84];
        } else {
          vErrors.push(err84);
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
      validate35.errors = vErrors;
      return errors === 0;
    }
    function validate34(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.protocolVersion === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "protocolVersion" }, message: "must have required property 'protocolVersion'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.operations === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "operations" }, message: "must have required property 'operations'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "protocolVersion" || key0 === "operations")) {
            const err2 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
        }
        if (data.protocolVersion !== void 0) {
          let data0 = data.protocolVersion;
          if (!(typeof data0 == "number" && isFinite(data0))) {
            const err3 = { instancePath: instancePath + "/protocolVersion", schemaPath: "#/properties/protocolVersion/type", keyword: "type", params: { type: "number" }, message: "must be number" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
          if (1 !== data0) {
            const err4 = { instancePath: instancePath + "/protocolVersion", schemaPath: "#/properties/protocolVersion/const", keyword: "const", params: { allowedValue: 1 }, message: "must be equal to constant" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
        }
        if (data.operations !== void 0) {
          let data1 = data.operations;
          if (Array.isArray(data1)) {
            const len0 = data1.length;
            for (let i0 = 0; i0 < len0; i0++) {
              if (!validate35(data1[i0], { instancePath: instancePath + "/operations/" + i0, parentData: data1, parentDataProperty: i0, rootData })) {
                vErrors = vErrors === null ? validate35.errors : vErrors.concat(validate35.errors);
                errors = vErrors.length;
              }
            }
          } else {
            const err5 = { instancePath: instancePath + "/operations", schemaPath: "#/properties/operations/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
      } else {
        const err6 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err6];
        } else {
          vErrors.push(err6);
        }
        errors++;
      }
      validate34.errors = vErrors;
      return errors === 0;
    }
    function validate33(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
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
        if (data.summary === void 0) {
          const err1 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "summary" }, message: "must have required property 'summary'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.evidenceSequences === void 0) {
          const err2 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "evidenceSequences" }, message: "must have required property 'evidenceSequences'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "kind" || key0 === "summary" || key0 === "evidenceSequences" || key0 === "memoryPatch")) {
            const err3 = { instancePath, schemaPath: "#/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
        }
        if (data.kind !== void 0) {
          let data0 = data.kind;
          if (typeof data0 !== "string") {
            const err4 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/0/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
          if ("complete" !== data0) {
            const err5 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/0/properties/kind/const", keyword: "const", params: { allowedValue: "complete" }, message: "must be equal to constant" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
        if (data.summary !== void 0) {
          if (typeof data.summary !== "string") {
            const err6 = { instancePath: instancePath + "/summary", schemaPath: "#/anyOf/0/properties/summary/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
        }
        if (data.evidenceSequences !== void 0) {
          let data2 = data.evidenceSequences;
          if (Array.isArray(data2)) {
            const len0 = data2.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data3 = data2[i0];
              if (!(typeof data3 == "number" && isFinite(data3))) {
                const err7 = { instancePath: instancePath + "/evidenceSequences/" + i0, schemaPath: "#/anyOf/0/properties/evidenceSequences/items/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err7];
                } else {
                  vErrors.push(err7);
                }
                errors++;
              }
            }
          } else {
            const err8 = { instancePath: instancePath + "/evidenceSequences", schemaPath: "#/anyOf/0/properties/evidenceSequences/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
        }
        if (data.memoryPatch !== void 0) {
          if (!validate34(data.memoryPatch, { instancePath: instancePath + "/memoryPatch", parentData: data, parentDataProperty: "memoryPatch", rootData })) {
            vErrors = vErrors === null ? validate34.errors : vErrors.concat(validate34.errors);
            errors = vErrors.length;
          }
        }
      } else {
        const err9 = { instancePath, schemaPath: "#/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err9];
        } else {
          vErrors.push(err9);
        }
        errors++;
      }
      var _valid0 = _errs1 === errors;
      valid0 = valid0 || _valid0;
      if (!valid0) {
        const _errs13 = errors;
        if (data && typeof data == "object" && !Array.isArray(data)) {
          if (data.kind === void 0) {
            const err10 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
            if (vErrors === null) {
              vErrors = [err10];
            } else {
              vErrors.push(err10);
            }
            errors++;
          }
          if (data.reason === void 0) {
            const err11 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "reason" }, message: "must have required property 'reason'" };
            if (vErrors === null) {
              vErrors = [err11];
            } else {
              vErrors.push(err11);
            }
            errors++;
          }
          for (const key1 in data) {
            if (!(key1 === "kind" || key1 === "reason" || key1 === "memoryPatch")) {
              const err12 = { instancePath, schemaPath: "#/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
              if (vErrors === null) {
                vErrors = [err12];
              } else {
                vErrors.push(err12);
              }
              errors++;
            }
          }
          if (data.kind !== void 0) {
            let data5 = data.kind;
            if (typeof data5 !== "string") {
              const err13 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/1/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err13];
              } else {
                vErrors.push(err13);
              }
              errors++;
            }
            if ("wait" !== data5) {
              const err14 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/1/properties/kind/const", keyword: "const", params: { allowedValue: "wait" }, message: "must be equal to constant" };
              if (vErrors === null) {
                vErrors = [err14];
              } else {
                vErrors.push(err14);
              }
              errors++;
            }
          }
          if (data.reason !== void 0) {
            if (typeof data.reason !== "string") {
              const err15 = { instancePath: instancePath + "/reason", schemaPath: "#/anyOf/1/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err15];
              } else {
                vErrors.push(err15);
              }
              errors++;
            }
          }
          if (data.memoryPatch !== void 0) {
            if (!validate34(data.memoryPatch, { instancePath: instancePath + "/memoryPatch", parentData: data, parentDataProperty: "memoryPatch", rootData })) {
              vErrors = vErrors === null ? validate34.errors : vErrors.concat(validate34.errors);
              errors = vErrors.length;
            }
          }
        } else {
          const err16 = { instancePath, schemaPath: "#/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err16];
          } else {
            vErrors.push(err16);
          }
          errors++;
        }
        var _valid0 = _errs13 === errors;
        valid0 = valid0 || _valid0;
        if (!valid0) {
          const _errs21 = errors;
          if (data && typeof data == "object" && !Array.isArray(data)) {
            if (data.kind === void 0) {
              const err17 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
              if (vErrors === null) {
                vErrors = [err17];
              } else {
                vErrors.push(err17);
              }
              errors++;
            }
            if (data.error === void 0) {
              const err18 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "error" }, message: "must have required property 'error'" };
              if (vErrors === null) {
                vErrors = [err18];
              } else {
                vErrors.push(err18);
              }
              errors++;
            }
            for (const key2 in data) {
              if (!(key2 === "kind" || key2 === "error" || key2 === "memoryPatch")) {
                const err19 = { instancePath, schemaPath: "#/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err19];
                } else {
                  vErrors.push(err19);
                }
                errors++;
              }
            }
            if (data.kind !== void 0) {
              let data8 = data.kind;
              if (typeof data8 !== "string") {
                const err20 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/2/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err20];
                } else {
                  vErrors.push(err20);
                }
                errors++;
              }
              if ("fail" !== data8) {
                const err21 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/2/properties/kind/const", keyword: "const", params: { allowedValue: "fail" }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err21];
                } else {
                  vErrors.push(err21);
                }
                errors++;
              }
            }
            if (data.error !== void 0) {
              if (typeof data.error !== "string") {
                const err22 = { instancePath: instancePath + "/error", schemaPath: "#/anyOf/2/properties/error/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err22];
                } else {
                  vErrors.push(err22);
                }
                errors++;
              }
            }
            if (data.memoryPatch !== void 0) {
              if (!validate34(data.memoryPatch, { instancePath: instancePath + "/memoryPatch", parentData: data, parentDataProperty: "memoryPatch", rootData })) {
                vErrors = vErrors === null ? validate34.errors : vErrors.concat(validate34.errors);
                errors = vErrors.length;
              }
            }
          } else {
            const err23 = { instancePath, schemaPath: "#/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err23];
            } else {
              vErrors.push(err23);
            }
            errors++;
          }
          var _valid0 = _errs21 === errors;
          valid0 = valid0 || _valid0;
          if (!valid0) {
            const _errs29 = errors;
            if (data && typeof data == "object" && !Array.isArray(data)) {
              if (data.kind === void 0) {
                const err24 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                if (vErrors === null) {
                  vErrors = [err24];
                } else {
                  vErrors.push(err24);
                }
                errors++;
              }
              for (const key3 in data) {
                if (!func2.call(schema40.anyOf[3].properties, key3)) {
                  const err25 = { instancePath, schemaPath: "#/anyOf/3/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err25];
                  } else {
                    vErrors.push(err25);
                  }
                  errors++;
                }
              }
              if (data.kind !== void 0) {
                let data11 = data.kind;
                if (typeof data11 !== "string") {
                  const err26 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/3/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err26];
                  } else {
                    vErrors.push(err26);
                  }
                  errors++;
                }
                if ("context_lookup" !== data11) {
                  const err27 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/3/properties/kind/const", keyword: "const", params: { allowedValue: "context_lookup" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err27];
                  } else {
                    vErrors.push(err27);
                  }
                  errors++;
                }
              }
              if (data.operation !== void 0) {
                let data12 = data.operation;
                if (typeof data12 !== "string") {
                  const err28 = { instancePath: instancePath + "/operation", schemaPath: "#/anyOf/3/properties/operation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err28];
                  } else {
                    vErrors.push(err28);
                  }
                  errors++;
                }
                if (!(data12 === "history_search" || data12 === "directory_browse" || data12 === "directory_search" || data12 === "source_expand")) {
                  const err29 = { instancePath: instancePath + "/operation", schemaPath: "#/anyOf/3/properties/operation/enum", keyword: "enum", params: { allowedValues: schema40.anyOf[3].properties.operation.enum }, message: "must be equal to one of the allowed values" };
                  if (vErrors === null) {
                    vErrors = [err29];
                  } else {
                    vErrors.push(err29);
                  }
                  errors++;
                }
              }
              if (data.need !== void 0) {
                let data13 = data.need;
                if (typeof data13 !== "string") {
                  const err30 = { instancePath: instancePath + "/need", schemaPath: "#/anyOf/3/properties/need/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err30];
                  } else {
                    vErrors.push(err30);
                  }
                  errors++;
                }
                if (!(data13 === "conversation_history" || data13 === "historical_execution" || data13 === "decision_rationale")) {
                  const err31 = { instancePath: instancePath + "/need", schemaPath: "#/anyOf/3/properties/need/enum", keyword: "enum", params: { allowedValues: schema40.anyOf[3].properties.need.enum }, message: "must be equal to one of the allowed values" };
                  if (vErrors === null) {
                    vErrors = [err31];
                  } else {
                    vErrors.push(err31);
                  }
                  errors++;
                }
              }
              if (data.question !== void 0) {
                if (typeof data.question !== "string") {
                  const err32 = { instancePath: instancePath + "/question", schemaPath: "#/anyOf/3/properties/question/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err32];
                  } else {
                    vErrors.push(err32);
                  }
                  errors++;
                }
              }
              if (data.filters !== void 0) {
                let data15 = data.filters;
                if (data15 && typeof data15 == "object" && !Array.isArray(data15)) {
                  for (const key4 in data15) {
                    if (!(key4 === "eventTypes" || key4 === "toolIds" || key4 === "actionIds" || key4 === "stepIndexes" || key4 === "paths" || key4 === "errorCodes" || key4 === "objectIds" || key4 === "sequenceRange")) {
                      const err33 = { instancePath: instancePath + "/filters", schemaPath: "#/definitions/GoalSnapshotContextLookupFiltersV1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key4 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err33];
                      } else {
                        vErrors.push(err33);
                      }
                      errors++;
                    }
                  }
                  if (data15.eventTypes !== void 0) {
                    let data16 = data15.eventTypes;
                    if (Array.isArray(data16)) {
                      const len1 = data16.length;
                      for (let i1 = 0; i1 < len1; i1++) {
                        if (typeof data16[i1] !== "string") {
                          const err34 = { instancePath: instancePath + "/filters/eventTypes/" + i1, schemaPath: "#/definitions/GoalSnapshotContextLookupFiltersV1/properties/eventTypes/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err34];
                          } else {
                            vErrors.push(err34);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err35 = { instancePath: instancePath + "/filters/eventTypes", schemaPath: "#/definitions/GoalSnapshotContextLookupFiltersV1/properties/eventTypes/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                      if (vErrors === null) {
                        vErrors = [err35];
                      } else {
                        vErrors.push(err35);
                      }
                      errors++;
                    }
                  }
                  if (data15.toolIds !== void 0) {
                    let data18 = data15.toolIds;
                    if (Array.isArray(data18)) {
                      const len2 = data18.length;
                      for (let i2 = 0; i2 < len2; i2++) {
                        if (typeof data18[i2] !== "string") {
                          const err36 = { instancePath: instancePath + "/filters/toolIds/" + i2, schemaPath: "#/definitions/GoalSnapshotContextLookupFiltersV1/properties/toolIds/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err36];
                          } else {
                            vErrors.push(err36);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err37 = { instancePath: instancePath + "/filters/toolIds", schemaPath: "#/definitions/GoalSnapshotContextLookupFiltersV1/properties/toolIds/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                      if (vErrors === null) {
                        vErrors = [err37];
                      } else {
                        vErrors.push(err37);
                      }
                      errors++;
                    }
                  }
                  if (data15.actionIds !== void 0) {
                    let data20 = data15.actionIds;
                    if (Array.isArray(data20)) {
                      const len3 = data20.length;
                      for (let i3 = 0; i3 < len3; i3++) {
                        if (typeof data20[i3] !== "string") {
                          const err38 = { instancePath: instancePath + "/filters/actionIds/" + i3, schemaPath: "#/definitions/GoalSnapshotContextLookupFiltersV1/properties/actionIds/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err38];
                          } else {
                            vErrors.push(err38);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err39 = { instancePath: instancePath + "/filters/actionIds", schemaPath: "#/definitions/GoalSnapshotContextLookupFiltersV1/properties/actionIds/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                      if (vErrors === null) {
                        vErrors = [err39];
                      } else {
                        vErrors.push(err39);
                      }
                      errors++;
                    }
                  }
                  if (data15.stepIndexes !== void 0) {
                    let data22 = data15.stepIndexes;
                    if (Array.isArray(data22)) {
                      const len4 = data22.length;
                      for (let i4 = 0; i4 < len4; i4++) {
                        let data23 = data22[i4];
                        if (!(typeof data23 == "number" && isFinite(data23))) {
                          const err40 = { instancePath: instancePath + "/filters/stepIndexes/" + i4, schemaPath: "#/definitions/GoalSnapshotContextLookupFiltersV1/properties/stepIndexes/items/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                          if (vErrors === null) {
                            vErrors = [err40];
                          } else {
                            vErrors.push(err40);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err41 = { instancePath: instancePath + "/filters/stepIndexes", schemaPath: "#/definitions/GoalSnapshotContextLookupFiltersV1/properties/stepIndexes/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                      if (vErrors === null) {
                        vErrors = [err41];
                      } else {
                        vErrors.push(err41);
                      }
                      errors++;
                    }
                  }
                  if (data15.paths !== void 0) {
                    let data24 = data15.paths;
                    if (Array.isArray(data24)) {
                      const len5 = data24.length;
                      for (let i5 = 0; i5 < len5; i5++) {
                        if (typeof data24[i5] !== "string") {
                          const err42 = { instancePath: instancePath + "/filters/paths/" + i5, schemaPath: "#/definitions/GoalSnapshotContextLookupFiltersV1/properties/paths/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err42];
                          } else {
                            vErrors.push(err42);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err43 = { instancePath: instancePath + "/filters/paths", schemaPath: "#/definitions/GoalSnapshotContextLookupFiltersV1/properties/paths/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                      if (vErrors === null) {
                        vErrors = [err43];
                      } else {
                        vErrors.push(err43);
                      }
                      errors++;
                    }
                  }
                  if (data15.errorCodes !== void 0) {
                    let data26 = data15.errorCodes;
                    if (Array.isArray(data26)) {
                      const len6 = data26.length;
                      for (let i6 = 0; i6 < len6; i6++) {
                        if (typeof data26[i6] !== "string") {
                          const err44 = { instancePath: instancePath + "/filters/errorCodes/" + i6, schemaPath: "#/definitions/GoalSnapshotContextLookupFiltersV1/properties/errorCodes/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err44];
                          } else {
                            vErrors.push(err44);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err45 = { instancePath: instancePath + "/filters/errorCodes", schemaPath: "#/definitions/GoalSnapshotContextLookupFiltersV1/properties/errorCodes/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                      if (vErrors === null) {
                        vErrors = [err45];
                      } else {
                        vErrors.push(err45);
                      }
                      errors++;
                    }
                  }
                  if (data15.objectIds !== void 0) {
                    let data28 = data15.objectIds;
                    if (Array.isArray(data28)) {
                      const len7 = data28.length;
                      for (let i7 = 0; i7 < len7; i7++) {
                        if (typeof data28[i7] !== "string") {
                          const err46 = { instancePath: instancePath + "/filters/objectIds/" + i7, schemaPath: "#/definitions/GoalSnapshotContextLookupFiltersV1/properties/objectIds/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err46];
                          } else {
                            vErrors.push(err46);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err47 = { instancePath: instancePath + "/filters/objectIds", schemaPath: "#/definitions/GoalSnapshotContextLookupFiltersV1/properties/objectIds/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                      if (vErrors === null) {
                        vErrors = [err47];
                      } else {
                        vErrors.push(err47);
                      }
                      errors++;
                    }
                  }
                  if (data15.sequenceRange !== void 0) {
                    let data30 = data15.sequenceRange;
                    if (data30 && typeof data30 == "object" && !Array.isArray(data30)) {
                      if (data30.from === void 0) {
                        const err48 = { instancePath: instancePath + "/filters/sequenceRange", schemaPath: "#/definitions/GoalSnapshotContextLookupFiltersV1/properties/sequenceRange/required", keyword: "required", params: { missingProperty: "from" }, message: "must have required property 'from'" };
                        if (vErrors === null) {
                          vErrors = [err48];
                        } else {
                          vErrors.push(err48);
                        }
                        errors++;
                      }
                      if (data30.to === void 0) {
                        const err49 = { instancePath: instancePath + "/filters/sequenceRange", schemaPath: "#/definitions/GoalSnapshotContextLookupFiltersV1/properties/sequenceRange/required", keyword: "required", params: { missingProperty: "to" }, message: "must have required property 'to'" };
                        if (vErrors === null) {
                          vErrors = [err49];
                        } else {
                          vErrors.push(err49);
                        }
                        errors++;
                      }
                      for (const key5 in data30) {
                        if (!(key5 === "from" || key5 === "to")) {
                          const err50 = { instancePath: instancePath + "/filters/sequenceRange", schemaPath: "#/definitions/GoalSnapshotContextLookupFiltersV1/properties/sequenceRange/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key5 }, message: "must NOT have additional properties" };
                          if (vErrors === null) {
                            vErrors = [err50];
                          } else {
                            vErrors.push(err50);
                          }
                          errors++;
                        }
                      }
                      if (data30.from !== void 0) {
                        let data31 = data30.from;
                        if (!(typeof data31 == "number" && isFinite(data31))) {
                          const err51 = { instancePath: instancePath + "/filters/sequenceRange/from", schemaPath: "#/definitions/GoalSnapshotContextLookupFiltersV1/properties/sequenceRange/properties/from/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                          if (vErrors === null) {
                            vErrors = [err51];
                          } else {
                            vErrors.push(err51);
                          }
                          errors++;
                        }
                      }
                      if (data30.to !== void 0) {
                        let data32 = data30.to;
                        if (!(typeof data32 == "number" && isFinite(data32))) {
                          const err52 = { instancePath: instancePath + "/filters/sequenceRange/to", schemaPath: "#/definitions/GoalSnapshotContextLookupFiltersV1/properties/sequenceRange/properties/to/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                          if (vErrors === null) {
                            vErrors = [err52];
                          } else {
                            vErrors.push(err52);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err53 = { instancePath: instancePath + "/filters/sequenceRange", schemaPath: "#/definitions/GoalSnapshotContextLookupFiltersV1/properties/sequenceRange/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                      if (vErrors === null) {
                        vErrors = [err53];
                      } else {
                        vErrors.push(err53);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err54 = { instancePath: instancePath + "/filters", schemaPath: "#/definitions/GoalSnapshotContextLookupFiltersV1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err54];
                  } else {
                    vErrors.push(err54);
                  }
                  errors++;
                }
              }
              if (data.query !== void 0) {
                if (typeof data.query !== "string") {
                  const err55 = { instancePath: instancePath + "/query", schemaPath: "#/anyOf/3/properties/query/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err55];
                  } else {
                    vErrors.push(err55);
                  }
                  errors++;
                }
              }
              if (data.cursor !== void 0) {
                if (typeof data.cursor !== "string") {
                  const err56 = { instancePath: instancePath + "/cursor", schemaPath: "#/anyOf/3/properties/cursor/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err56];
                  } else {
                    vErrors.push(err56);
                  }
                  errors++;
                }
              }
              if (data.limit !== void 0) {
                let data35 = data.limit;
                if (!(typeof data35 == "number" && isFinite(data35))) {
                  const err57 = { instancePath: instancePath + "/limit", schemaPath: "#/anyOf/3/properties/limit/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                  if (vErrors === null) {
                    vErrors = [err57];
                  } else {
                    vErrors.push(err57);
                  }
                  errors++;
                }
              }
              if (data.category !== void 0) {
                if (typeof data.category !== "string") {
                  const err58 = { instancePath: instancePath + "/category", schemaPath: "#/anyOf/3/properties/category/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err58];
                  } else {
                    vErrors.push(err58);
                  }
                  errors++;
                }
              }
              if (data.sourceRef !== void 0) {
                if (typeof data.sourceRef !== "string") {
                  const err59 = { instancePath: instancePath + "/sourceRef", schemaPath: "#/anyOf/3/properties/sourceRef/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err59];
                  } else {
                    vErrors.push(err59);
                  }
                  errors++;
                }
              }
              if (data.offset !== void 0) {
                let data38 = data.offset;
                if (!(typeof data38 == "number" && isFinite(data38))) {
                  const err60 = { instancePath: instancePath + "/offset", schemaPath: "#/anyOf/3/properties/offset/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                  if (vErrors === null) {
                    vErrors = [err60];
                  } else {
                    vErrors.push(err60);
                  }
                  errors++;
                }
              }
            } else {
              const err61 = { instancePath, schemaPath: "#/anyOf/3/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err61];
              } else {
                vErrors.push(err61);
              }
              errors++;
            }
            var _valid0 = _errs29 === errors;
            valid0 = valid0 || _valid0;
            if (!valid0) {
              const _errs91 = errors;
              if (data && typeof data == "object" && !Array.isArray(data)) {
                if (data.kind === void 0) {
                  const err62 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                  if (vErrors === null) {
                    vErrors = [err62];
                  } else {
                    vErrors.push(err62);
                  }
                  errors++;
                }
                if (data.query === void 0) {
                  const err63 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "query" }, message: "must have required property 'query'" };
                  if (vErrors === null) {
                    vErrors = [err63];
                  } else {
                    vErrors.push(err63);
                  }
                  errors++;
                }
                for (const key6 in data) {
                  if (!(key6 === "kind" || key6 === "query")) {
                    const err64 = { instancePath, schemaPath: "#/anyOf/4/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key6 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err64];
                    } else {
                      vErrors.push(err64);
                    }
                    errors++;
                  }
                }
                if (data.kind !== void 0) {
                  let data39 = data.kind;
                  if (typeof data39 !== "string") {
                    const err65 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/4/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err65];
                    } else {
                      vErrors.push(err65);
                    }
                    errors++;
                  }
                  if ("tool_discovery" !== data39) {
                    const err66 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/4/properties/kind/const", keyword: "const", params: { allowedValue: "tool_discovery" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err66];
                    } else {
                      vErrors.push(err66);
                    }
                    errors++;
                  }
                }
                if (data.query !== void 0) {
                  if (typeof data.query !== "string") {
                    const err67 = { instancePath: instancePath + "/query", schemaPath: "#/anyOf/4/properties/query/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err67];
                    } else {
                      vErrors.push(err67);
                    }
                    errors++;
                  }
                }
              } else {
                const err68 = { instancePath, schemaPath: "#/anyOf/4/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err68];
                } else {
                  vErrors.push(err68);
                }
                errors++;
              }
              var _valid0 = _errs91 === errors;
              valid0 = valid0 || _valid0;
              if (!valid0) {
                const _errs98 = errors;
                if (data && typeof data == "object" && !Array.isArray(data)) {
                  if (data.kind === void 0) {
                    const err69 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                    if (vErrors === null) {
                      vErrors = [err69];
                    } else {
                      vErrors.push(err69);
                    }
                    errors++;
                  }
                  if (data.baseRevision === void 0) {
                    const err70 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "baseRevision" }, message: "must have required property 'baseRevision'" };
                    if (vErrors === null) {
                      vErrors = [err70];
                    } else {
                      vErrors.push(err70);
                    }
                    errors++;
                  }
                  if (data.operations === void 0) {
                    const err71 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "operations" }, message: "must have required property 'operations'" };
                    if (vErrors === null) {
                      vErrors = [err71];
                    } else {
                      vErrors.push(err71);
                    }
                    errors++;
                  }
                  for (const key7 in data) {
                    if (!(key7 === "kind" || key7 === "baseRevision" || key7 === "operations" || key7 === "memoryPatch")) {
                      const err72 = { instancePath, schemaPath: "#/anyOf/5/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key7 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err72];
                      } else {
                        vErrors.push(err72);
                      }
                      errors++;
                    }
                  }
                  if (data.kind !== void 0) {
                    let data41 = data.kind;
                    if (typeof data41 !== "string") {
                      const err73 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/5/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err73];
                      } else {
                        vErrors.push(err73);
                      }
                      errors++;
                    }
                    if ("goal_plan_update" !== data41) {
                      const err74 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/5/properties/kind/const", keyword: "const", params: { allowedValue: "goal_plan_update" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err74];
                      } else {
                        vErrors.push(err74);
                      }
                      errors++;
                    }
                  }
                  if (data.baseRevision !== void 0) {
                    let data42 = data.baseRevision;
                    if (!(typeof data42 == "number" && isFinite(data42))) {
                      const err75 = { instancePath: instancePath + "/baseRevision", schemaPath: "#/anyOf/5/properties/baseRevision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                      if (vErrors === null) {
                        vErrors = [err75];
                      } else {
                        vErrors.push(err75);
                      }
                      errors++;
                    }
                  }
                  if (data.operations !== void 0) {
                    let data43 = data.operations;
                    if (Array.isArray(data43)) {
                      const len8 = data43.length;
                      for (let i8 = 0; i8 < len8; i8++) {
                        let data44 = data43[i8];
                        const _errs109 = errors;
                        let valid29 = false;
                        const _errs110 = errors;
                        if (data44 && typeof data44 == "object" && !Array.isArray(data44)) {
                          if (data44.type === void 0) {
                            const err76 = { instancePath: instancePath + "/operations/" + i8, schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/0/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                            if (vErrors === null) {
                              vErrors = [err76];
                            } else {
                              vErrors.push(err76);
                            }
                            errors++;
                          }
                          if (data44.content === void 0) {
                            const err77 = { instancePath: instancePath + "/operations/" + i8, schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/0/required", keyword: "required", params: { missingProperty: "content" }, message: "must have required property 'content'" };
                            if (vErrors === null) {
                              vErrors = [err77];
                            } else {
                              vErrors.push(err77);
                            }
                            errors++;
                          }
                          for (const key8 in data44) {
                            if (!(key8 === "type" || key8 === "content" || key8 === "position")) {
                              const err78 = { instancePath: instancePath + "/operations/" + i8, schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key8 }, message: "must NOT have additional properties" };
                              if (vErrors === null) {
                                vErrors = [err78];
                              } else {
                                vErrors.push(err78);
                              }
                              errors++;
                            }
                          }
                          if (data44.type !== void 0) {
                            let data45 = data44.type;
                            if (typeof data45 !== "string") {
                              const err79 = { instancePath: instancePath + "/operations/" + i8 + "/type", schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/0/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err79];
                              } else {
                                vErrors.push(err79);
                              }
                              errors++;
                            }
                            if ("add" !== data45) {
                              const err80 = { instancePath: instancePath + "/operations/" + i8 + "/type", schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/0/properties/type/const", keyword: "const", params: { allowedValue: "add" }, message: "must be equal to constant" };
                              if (vErrors === null) {
                                vErrors = [err80];
                              } else {
                                vErrors.push(err80);
                              }
                              errors++;
                            }
                          }
                          if (data44.content !== void 0) {
                            if (typeof data44.content !== "string") {
                              const err81 = { instancePath: instancePath + "/operations/" + i8 + "/content", schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/0/properties/content/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err81];
                              } else {
                                vErrors.push(err81);
                              }
                              errors++;
                            }
                          }
                          if (data44.position !== void 0) {
                            let data47 = data44.position;
                            if (!(typeof data47 == "number" && isFinite(data47))) {
                              const err82 = { instancePath: instancePath + "/operations/" + i8 + "/position", schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/0/properties/position/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                              if (vErrors === null) {
                                vErrors = [err82];
                              } else {
                                vErrors.push(err82);
                              }
                              errors++;
                            }
                          }
                        } else {
                          const err83 = { instancePath: instancePath + "/operations/" + i8, schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                          if (vErrors === null) {
                            vErrors = [err83];
                          } else {
                            vErrors.push(err83);
                          }
                          errors++;
                        }
                        var _valid1 = _errs110 === errors;
                        valid29 = valid29 || _valid1;
                        if (!valid29) {
                          const _errs119 = errors;
                          if (data44 && typeof data44 == "object" && !Array.isArray(data44)) {
                            if (data44.type === void 0) {
                              const err84 = { instancePath: instancePath + "/operations/" + i8, schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/1/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                              if (vErrors === null) {
                                vErrors = [err84];
                              } else {
                                vErrors.push(err84);
                              }
                              errors++;
                            }
                            if (data44.id === void 0) {
                              const err85 = { instancePath: instancePath + "/operations/" + i8, schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/1/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                              if (vErrors === null) {
                                vErrors = [err85];
                              } else {
                                vErrors.push(err85);
                              }
                              errors++;
                            }
                            for (const key9 in data44) {
                              if (!(key9 === "type" || key9 === "id" || key9 === "content" || key9 === "status" || key9 === "evidenceSequences")) {
                                const err86 = { instancePath: instancePath + "/operations/" + i8, schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key9 }, message: "must NOT have additional properties" };
                                if (vErrors === null) {
                                  vErrors = [err86];
                                } else {
                                  vErrors.push(err86);
                                }
                                errors++;
                              }
                            }
                            if (data44.type !== void 0) {
                              let data48 = data44.type;
                              if (typeof data48 !== "string") {
                                const err87 = { instancePath: instancePath + "/operations/" + i8 + "/type", schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/1/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err87];
                                } else {
                                  vErrors.push(err87);
                                }
                                errors++;
                              }
                              if ("update" !== data48) {
                                const err88 = { instancePath: instancePath + "/operations/" + i8 + "/type", schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/1/properties/type/const", keyword: "const", params: { allowedValue: "update" }, message: "must be equal to constant" };
                                if (vErrors === null) {
                                  vErrors = [err88];
                                } else {
                                  vErrors.push(err88);
                                }
                                errors++;
                              }
                            }
                            if (data44.id !== void 0) {
                              if (typeof data44.id !== "string") {
                                const err89 = { instancePath: instancePath + "/operations/" + i8 + "/id", schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/1/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err89];
                                } else {
                                  vErrors.push(err89);
                                }
                                errors++;
                              }
                            }
                            if (data44.content !== void 0) {
                              if (typeof data44.content !== "string") {
                                const err90 = { instancePath: instancePath + "/operations/" + i8 + "/content", schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/1/properties/content/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err90];
                                } else {
                                  vErrors.push(err90);
                                }
                                errors++;
                              }
                            }
                            if (data44.status !== void 0) {
                              let data51 = data44.status;
                              if (typeof data51 !== "string") {
                                const err91 = { instancePath: instancePath + "/operations/" + i8 + "/status", schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/1/properties/status/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err91];
                                } else {
                                  vErrors.push(err91);
                                }
                                errors++;
                              }
                              if (!(data51 === "pending" || data51 === "in_progress" || data51 === "completed" || data51 === "cancelled")) {
                                const err92 = { instancePath: instancePath + "/operations/" + i8 + "/status", schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/1/properties/status/enum", keyword: "enum", params: { allowedValues: schema44.anyOf[1].properties.status.enum }, message: "must be equal to one of the allowed values" };
                                if (vErrors === null) {
                                  vErrors = [err92];
                                } else {
                                  vErrors.push(err92);
                                }
                                errors++;
                              }
                            }
                            if (data44.evidenceSequences !== void 0) {
                              let data52 = data44.evidenceSequences;
                              if (Array.isArray(data52)) {
                                const len9 = data52.length;
                                for (let i9 = 0; i9 < len9; i9++) {
                                  let data53 = data52[i9];
                                  if (!(typeof data53 == "number" && isFinite(data53))) {
                                    const err93 = { instancePath: instancePath + "/operations/" + i8 + "/evidenceSequences/" + i9, schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/1/properties/evidenceSequences/items/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                                    if (vErrors === null) {
                                      vErrors = [err93];
                                    } else {
                                      vErrors.push(err93);
                                    }
                                    errors++;
                                  }
                                }
                              } else {
                                const err94 = { instancePath: instancePath + "/operations/" + i8 + "/evidenceSequences", schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/1/properties/evidenceSequences/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                                if (vErrors === null) {
                                  vErrors = [err94];
                                } else {
                                  vErrors.push(err94);
                                }
                                errors++;
                              }
                            }
                          } else {
                            const err95 = { instancePath: instancePath + "/operations/" + i8, schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                            if (vErrors === null) {
                              vErrors = [err95];
                            } else {
                              vErrors.push(err95);
                            }
                            errors++;
                          }
                          var _valid1 = _errs119 === errors;
                          valid29 = valid29 || _valid1;
                          if (!valid29) {
                            const _errs134 = errors;
                            if (data44 && typeof data44 == "object" && !Array.isArray(data44)) {
                              if (data44.type === void 0) {
                                const err96 = { instancePath: instancePath + "/operations/" + i8, schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/2/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                                if (vErrors === null) {
                                  vErrors = [err96];
                                } else {
                                  vErrors.push(err96);
                                }
                                errors++;
                              }
                              if (data44.id === void 0) {
                                const err97 = { instancePath: instancePath + "/operations/" + i8, schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/2/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                                if (vErrors === null) {
                                  vErrors = [err97];
                                } else {
                                  vErrors.push(err97);
                                }
                                errors++;
                              }
                              if (data44.position === void 0) {
                                const err98 = { instancePath: instancePath + "/operations/" + i8, schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/2/required", keyword: "required", params: { missingProperty: "position" }, message: "must have required property 'position'" };
                                if (vErrors === null) {
                                  vErrors = [err98];
                                } else {
                                  vErrors.push(err98);
                                }
                                errors++;
                              }
                              for (const key10 in data44) {
                                if (!(key10 === "type" || key10 === "id" || key10 === "position")) {
                                  const err99 = { instancePath: instancePath + "/operations/" + i8, schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key10 }, message: "must NOT have additional properties" };
                                  if (vErrors === null) {
                                    vErrors = [err99];
                                  } else {
                                    vErrors.push(err99);
                                  }
                                  errors++;
                                }
                              }
                              if (data44.type !== void 0) {
                                let data54 = data44.type;
                                if (typeof data54 !== "string") {
                                  const err100 = { instancePath: instancePath + "/operations/" + i8 + "/type", schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/2/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err100];
                                  } else {
                                    vErrors.push(err100);
                                  }
                                  errors++;
                                }
                                if ("reorder" !== data54) {
                                  const err101 = { instancePath: instancePath + "/operations/" + i8 + "/type", schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/2/properties/type/const", keyword: "const", params: { allowedValue: "reorder" }, message: "must be equal to constant" };
                                  if (vErrors === null) {
                                    vErrors = [err101];
                                  } else {
                                    vErrors.push(err101);
                                  }
                                  errors++;
                                }
                              }
                              if (data44.id !== void 0) {
                                if (typeof data44.id !== "string") {
                                  const err102 = { instancePath: instancePath + "/operations/" + i8 + "/id", schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/2/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err102];
                                  } else {
                                    vErrors.push(err102);
                                  }
                                  errors++;
                                }
                              }
                              if (data44.position !== void 0) {
                                let data56 = data44.position;
                                if (!(typeof data56 == "number" && isFinite(data56))) {
                                  const err103 = { instancePath: instancePath + "/operations/" + i8 + "/position", schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/2/properties/position/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                                  if (vErrors === null) {
                                    vErrors = [err103];
                                  } else {
                                    vErrors.push(err103);
                                  }
                                  errors++;
                                }
                              }
                            } else {
                              const err104 = { instancePath: instancePath + "/operations/" + i8, schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                              if (vErrors === null) {
                                vErrors = [err104];
                              } else {
                                vErrors.push(err104);
                              }
                              errors++;
                            }
                            var _valid1 = _errs134 === errors;
                            valid29 = valid29 || _valid1;
                            if (!valid29) {
                              const _errs143 = errors;
                              if (data44 && typeof data44 == "object" && !Array.isArray(data44)) {
                                if (data44.type === void 0) {
                                  const err105 = { instancePath: instancePath + "/operations/" + i8, schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/3/required", keyword: "required", params: { missingProperty: "type" }, message: "must have required property 'type'" };
                                  if (vErrors === null) {
                                    vErrors = [err105];
                                  } else {
                                    vErrors.push(err105);
                                  }
                                  errors++;
                                }
                                if (data44.id === void 0) {
                                  const err106 = { instancePath: instancePath + "/operations/" + i8, schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/3/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                                  if (vErrors === null) {
                                    vErrors = [err106];
                                  } else {
                                    vErrors.push(err106);
                                  }
                                  errors++;
                                }
                                for (const key11 in data44) {
                                  if (!(key11 === "type" || key11 === "id")) {
                                    const err107 = { instancePath: instancePath + "/operations/" + i8, schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/3/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key11 }, message: "must NOT have additional properties" };
                                    if (vErrors === null) {
                                      vErrors = [err107];
                                    } else {
                                      vErrors.push(err107);
                                    }
                                    errors++;
                                  }
                                }
                                if (data44.type !== void 0) {
                                  let data57 = data44.type;
                                  if (typeof data57 !== "string") {
                                    const err108 = { instancePath: instancePath + "/operations/" + i8 + "/type", schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/3/properties/type/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err108];
                                    } else {
                                      vErrors.push(err108);
                                    }
                                    errors++;
                                  }
                                  if ("cancel" !== data57) {
                                    const err109 = { instancePath: instancePath + "/operations/" + i8 + "/type", schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/3/properties/type/const", keyword: "const", params: { allowedValue: "cancel" }, message: "must be equal to constant" };
                                    if (vErrors === null) {
                                      vErrors = [err109];
                                    } else {
                                      vErrors.push(err109);
                                    }
                                    errors++;
                                  }
                                }
                                if (data44.id !== void 0) {
                                  if (typeof data44.id !== "string") {
                                    const err110 = { instancePath: instancePath + "/operations/" + i8 + "/id", schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/3/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err110];
                                    } else {
                                      vErrors.push(err110);
                                    }
                                    errors++;
                                  }
                                }
                              } else {
                                const err111 = { instancePath: instancePath + "/operations/" + i8, schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf/3/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                if (vErrors === null) {
                                  vErrors = [err111];
                                } else {
                                  vErrors.push(err111);
                                }
                                errors++;
                              }
                              var _valid1 = _errs143 === errors;
                              valid29 = valid29 || _valid1;
                            }
                          }
                        }
                        if (!valid29) {
                          const err112 = { instancePath: instancePath + "/operations/" + i8, schemaPath: "#/definitions/GoalSnapshotGoalPlanPatchOperationV1/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                          if (vErrors === null) {
                            vErrors = [err112];
                          } else {
                            vErrors.push(err112);
                          }
                          errors++;
                        } else {
                          errors = _errs109;
                          if (vErrors !== null) {
                            if (_errs109) {
                              vErrors.length = _errs109;
                            } else {
                              vErrors = null;
                            }
                          }
                        }
                      }
                    } else {
                      const err113 = { instancePath: instancePath + "/operations", schemaPath: "#/anyOf/5/properties/operations/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                      if (vErrors === null) {
                        vErrors = [err113];
                      } else {
                        vErrors.push(err113);
                      }
                      errors++;
                    }
                  }
                  if (data.memoryPatch !== void 0) {
                    if (!validate34(data.memoryPatch, { instancePath: instancePath + "/memoryPatch", parentData: data, parentDataProperty: "memoryPatch", rootData })) {
                      vErrors = vErrors === null ? validate34.errors : vErrors.concat(validate34.errors);
                      errors = vErrors.length;
                    }
                  }
                } else {
                  const err114 = { instancePath, schemaPath: "#/anyOf/5/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err114];
                  } else {
                    vErrors.push(err114);
                  }
                  errors++;
                }
                var _valid0 = _errs98 === errors;
                valid0 = valid0 || _valid0;
                if (!valid0) {
                  const _errs151 = errors;
                  if (data && typeof data == "object" && !Array.isArray(data)) {
                    if (data.kind === void 0) {
                      const err115 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                      if (vErrors === null) {
                        vErrors = [err115];
                      } else {
                        vErrors.push(err115);
                      }
                      errors++;
                    }
                    if (data.target === void 0) {
                      const err116 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
                      if (vErrors === null) {
                        vErrors = [err116];
                      } else {
                        vErrors.push(err116);
                      }
                      errors++;
                    }
                    if (data.acceptanceCriteria === void 0) {
                      const err117 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "acceptanceCriteria" }, message: "must have required property 'acceptanceCriteria'" };
                      if (vErrors === null) {
                        vErrors = [err117];
                      } else {
                        vErrors.push(err117);
                      }
                      errors++;
                    }
                    for (const key12 in data) {
                      if (!(key12 === "kind" || key12 === "stageId" || key12 === "baseRevision" || key12 === "reason" || key12 === "target" || key12 === "acceptanceCriteria" || key12 === "memoryPatch")) {
                        const err118 = { instancePath, schemaPath: "#/anyOf/6/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key12 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err118];
                        } else {
                          vErrors.push(err118);
                        }
                        errors++;
                      }
                    }
                    if (data.kind !== void 0) {
                      let data60 = data.kind;
                      if (typeof data60 !== "string") {
                        const err119 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/6/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err119];
                        } else {
                          vErrors.push(err119);
                        }
                        errors++;
                      }
                      if ("run_stage_update" !== data60) {
                        const err120 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/6/properties/kind/const", keyword: "const", params: { allowedValue: "run_stage_update" }, message: "must be equal to constant" };
                        if (vErrors === null) {
                          vErrors = [err120];
                        } else {
                          vErrors.push(err120);
                        }
                        errors++;
                      }
                    }
                    if (data.stageId !== void 0) {
                      if (typeof data.stageId !== "string") {
                        const err121 = { instancePath: instancePath + "/stageId", schemaPath: "#/anyOf/6/properties/stageId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err121];
                        } else {
                          vErrors.push(err121);
                        }
                        errors++;
                      }
                    }
                    if (data.baseRevision !== void 0) {
                      let data62 = data.baseRevision;
                      if (!(typeof data62 == "number" && isFinite(data62))) {
                        const err122 = { instancePath: instancePath + "/baseRevision", schemaPath: "#/anyOf/6/properties/baseRevision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                        if (vErrors === null) {
                          vErrors = [err122];
                        } else {
                          vErrors.push(err122);
                        }
                        errors++;
                      }
                    }
                    if (data.reason !== void 0) {
                      if (typeof data.reason !== "string") {
                        const err123 = { instancePath: instancePath + "/reason", schemaPath: "#/anyOf/6/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err123];
                        } else {
                          vErrors.push(err123);
                        }
                        errors++;
                      }
                    }
                    if (data.target !== void 0) {
                      if (typeof data.target !== "string") {
                        const err124 = { instancePath: instancePath + "/target", schemaPath: "#/anyOf/6/properties/target/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err124];
                        } else {
                          vErrors.push(err124);
                        }
                        errors++;
                      }
                    }
                    if (data.acceptanceCriteria !== void 0) {
                      let data65 = data.acceptanceCriteria;
                      if (Array.isArray(data65)) {
                        const len10 = data65.length;
                        for (let i10 = 0; i10 < len10; i10++) {
                          if (typeof data65[i10] !== "string") {
                            const err125 = { instancePath: instancePath + "/acceptanceCriteria/" + i10, schemaPath: "#/anyOf/6/properties/acceptanceCriteria/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err125];
                            } else {
                              vErrors.push(err125);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err126 = { instancePath: instancePath + "/acceptanceCriteria", schemaPath: "#/anyOf/6/properties/acceptanceCriteria/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                        if (vErrors === null) {
                          vErrors = [err126];
                        } else {
                          vErrors.push(err126);
                        }
                        errors++;
                      }
                    }
                    if (data.memoryPatch !== void 0) {
                      if (!validate34(data.memoryPatch, { instancePath: instancePath + "/memoryPatch", parentData: data, parentDataProperty: "memoryPatch", rootData })) {
                        vErrors = vErrors === null ? validate34.errors : vErrors.concat(validate34.errors);
                        errors = vErrors.length;
                      }
                    }
                  } else {
                    const err127 = { instancePath, schemaPath: "#/anyOf/6/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err127];
                    } else {
                      vErrors.push(err127);
                    }
                    errors++;
                  }
                  var _valid0 = _errs151 === errors;
                  valid0 = valid0 || _valid0;
                  if (!valid0) {
                    const _errs169 = errors;
                    if (data && typeof data == "object" && !Array.isArray(data)) {
                      if (data.kind === void 0) {
                        const err128 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                        if (vErrors === null) {
                          vErrors = [err128];
                        } else {
                          vErrors.push(err128);
                        }
                        errors++;
                      }
                      if (data.stageId === void 0) {
                        const err129 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "stageId" }, message: "must have required property 'stageId'" };
                        if (vErrors === null) {
                          vErrors = [err129];
                        } else {
                          vErrors.push(err129);
                        }
                        errors++;
                      }
                      if (data.summary === void 0) {
                        const err130 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "summary" }, message: "must have required property 'summary'" };
                        if (vErrors === null) {
                          vErrors = [err130];
                        } else {
                          vErrors.push(err130);
                        }
                        errors++;
                      }
                      for (const key13 in data) {
                        if (!(key13 === "kind" || key13 === "stageId" || key13 === "summary" || key13 === "evidenceSequences" || key13 === "memoryPatch")) {
                          const err131 = { instancePath, schemaPath: "#/anyOf/7/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key13 }, message: "must NOT have additional properties" };
                          if (vErrors === null) {
                            vErrors = [err131];
                          } else {
                            vErrors.push(err131);
                          }
                          errors++;
                        }
                      }
                      if (data.kind !== void 0) {
                        let data68 = data.kind;
                        if (typeof data68 !== "string") {
                          const err132 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/7/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err132];
                          } else {
                            vErrors.push(err132);
                          }
                          errors++;
                        }
                        if ("run_stage_complete" !== data68) {
                          const err133 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/7/properties/kind/const", keyword: "const", params: { allowedValue: "run_stage_complete" }, message: "must be equal to constant" };
                          if (vErrors === null) {
                            vErrors = [err133];
                          } else {
                            vErrors.push(err133);
                          }
                          errors++;
                        }
                      }
                      if (data.stageId !== void 0) {
                        if (typeof data.stageId !== "string") {
                          const err134 = { instancePath: instancePath + "/stageId", schemaPath: "#/anyOf/7/properties/stageId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err134];
                          } else {
                            vErrors.push(err134);
                          }
                          errors++;
                        }
                      }
                      if (data.summary !== void 0) {
                        if (typeof data.summary !== "string") {
                          const err135 = { instancePath: instancePath + "/summary", schemaPath: "#/anyOf/7/properties/summary/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err135];
                          } else {
                            vErrors.push(err135);
                          }
                          errors++;
                        }
                      }
                      if (data.evidenceSequences !== void 0) {
                        let data71 = data.evidenceSequences;
                        if (Array.isArray(data71)) {
                          const len11 = data71.length;
                          for (let i11 = 0; i11 < len11; i11++) {
                            let data72 = data71[i11];
                            if (!(typeof data72 == "number" && isFinite(data72))) {
                              const err136 = { instancePath: instancePath + "/evidenceSequences/" + i11, schemaPath: "#/anyOf/7/properties/evidenceSequences/items/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                              if (vErrors === null) {
                                vErrors = [err136];
                              } else {
                                vErrors.push(err136);
                              }
                              errors++;
                            }
                          }
                        } else {
                          const err137 = { instancePath: instancePath + "/evidenceSequences", schemaPath: "#/anyOf/7/properties/evidenceSequences/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                          if (vErrors === null) {
                            vErrors = [err137];
                          } else {
                            vErrors.push(err137);
                          }
                          errors++;
                        }
                      }
                      if (data.memoryPatch !== void 0) {
                        if (!validate34(data.memoryPatch, { instancePath: instancePath + "/memoryPatch", parentData: data, parentDataProperty: "memoryPatch", rootData })) {
                          vErrors = vErrors === null ? validate34.errors : vErrors.concat(validate34.errors);
                          errors = vErrors.length;
                        }
                      }
                    } else {
                      const err138 = { instancePath, schemaPath: "#/anyOf/7/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                      if (vErrors === null) {
                        vErrors = [err138];
                      } else {
                        vErrors.push(err138);
                      }
                      errors++;
                    }
                    var _valid0 = _errs169 === errors;
                    valid0 = valid0 || _valid0;
                  }
                }
              }
            }
          }
        }
      }
      if (!valid0) {
        const err139 = { instancePath, schemaPath: "#/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
        if (vErrors === null) {
          vErrors = [err139];
        } else {
          vErrors.push(err139);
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
      validate33.errors = vErrors;
      return errors === 0;
    }
    function validate24(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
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
        if (data.action === void 0) {
          const err1 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.observation === void 0) {
          const err2 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "observation" }, message: "must have required property 'observation'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "kind" || key0 === "action" || key0 === "observation")) {
            const err3 = { instancePath, schemaPath: "#/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
        }
        if (data.kind !== void 0) {
          let data0 = data.kind;
          if (typeof data0 !== "string") {
            const err4 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/0/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
          if ("action" !== data0) {
            const err5 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/0/properties/kind/const", keyword: "const", params: { allowedValue: "action" }, message: "must be equal to constant" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
        if (data.action !== void 0) {
          if (!validate25(data.action, { instancePath: instancePath + "/action", parentData: data, parentDataProperty: "action", rootData })) {
            vErrors = vErrors === null ? validate25.errors : vErrors.concat(validate25.errors);
            errors = vErrors.length;
          }
        }
        if (data.observation !== void 0) {
          if (!validate29(data.observation, { instancePath: instancePath + "/observation", parentData: data, parentDataProperty: "observation", rootData })) {
            vErrors = vErrors === null ? validate29.errors : vErrors.concat(validate29.errors);
            errors = vErrors.length;
          }
        }
      } else {
        const err6 = { instancePath, schemaPath: "#/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err6];
        } else {
          vErrors.push(err6);
        }
        errors++;
      }
      var _valid0 = _errs1 === errors;
      valid0 = valid0 || _valid0;
      if (!valid0) {
        const _errs8 = errors;
        if (data && typeof data == "object" && !Array.isArray(data)) {
          if (data.kind === void 0) {
            const err7 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
          if (data.result === void 0) {
            const err8 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "result" }, message: "must have required property 'result'" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
          for (const key1 in data) {
            if (!(key1 === "kind" || key1 === "result")) {
              const err9 = { instancePath, schemaPath: "#/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
              if (vErrors === null) {
                vErrors = [err9];
              } else {
                vErrors.push(err9);
              }
              errors++;
            }
          }
          if (data.kind !== void 0) {
            let data3 = data.kind;
            if (typeof data3 !== "string") {
              const err10 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/1/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err10];
              } else {
                vErrors.push(err10);
              }
              errors++;
            }
            if ("decision" !== data3) {
              const err11 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/1/properties/kind/const", keyword: "const", params: { allowedValue: "decision" }, message: "must be equal to constant" };
              if (vErrors === null) {
                vErrors = [err11];
              } else {
                vErrors.push(err11);
              }
              errors++;
            }
          }
          if (data.result !== void 0) {
            if (!validate33(data.result, { instancePath: instancePath + "/result", parentData: data, parentDataProperty: "result", rootData })) {
              vErrors = vErrors === null ? validate33.errors : vErrors.concat(validate33.errors);
              errors = vErrors.length;
            }
          }
        } else {
          const err12 = { instancePath, schemaPath: "#/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err12];
          } else {
            vErrors.push(err12);
          }
          errors++;
        }
        var _valid0 = _errs8 === errors;
        valid0 = valid0 || _valid0;
      }
      if (!valid0) {
        const err13 = { instancePath, schemaPath: "#/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
        if (vErrors === null) {
          vErrors = [err13];
        } else {
          vErrors.push(err13);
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
      validate24.errors = vErrors;
      return errors === 0;
    }
    var schema45 = { "type": "object", "properties": { "action": { "$ref": "#/definitions/GoalSnapshotToolCallActionV1" }, "status": { "type": "string", "enum": ["approved", "awaiting_approval", "outcome_unknown"] }, "executionUnitId": { "type": "string", "description": "\u6682\u5B58\u8BE5 Action \u7684\u6267\u884C\u5355\u5143\uFF1B\u6062\u590D\u6267\u884C\u540E\u7EE7\u7EED\u4F7F\u7528\u540C\u4E00\u8EAB\u4EFD\u3002" }, "attemptsStarted": { "type": "number" }, "approvalScope": { "type": "string", "enum": ["action", "goal", "workspace"] }, "grantId": { "type": "string" }, "approvalKind": { "type": "string", "enum": ["tool", "sandbox"] }, "effectiveSandboxScope": { "type": "object", "properties": { "extraFiles": { "type": "array", "items": { "type": "object", "properties": { "canonicalPath": { "type": "string" }, "access": { "type": "string", "enum": ["read", "write"] }, "kind": { "type": "string", "enum": ["file", "directory_tree"] } }, "required": ["canonicalPath", "access", "kind"], "additionalProperties": false } }, "network": { "type": "string", "enum": ["none", "all_outbound"] } }, "required": ["extraFiles", "network"], "additionalProperties": false }, "approvalInputId": { "type": "string", "description": "\u6279\u51C6\u8BE5 Action \u7684\u7A33\u5B9A\u51B3\u5B9A\u8EAB\u4EFD\uFF1B\u6301\u7EED\u6388\u6743\u6309\u8BE5\u8EAB\u4EFD\u6682\u5B58\u4E0E\u6FC0\u6D3B\u3002" }, "executionVersion": { "$ref": "#/definitions/GoalSnapshotExecutionVersionV1", "description": "\u5DF2\u83B7\u6279 Action \u7684\u6700\u7EC8\u6267\u884C\u7248\u672C\uFF1B\u672A\u4FEE\u8BA2\u7684\u6279\u51C6\u7701\u7565\u3002" }, "recoveryRef": { "type": "string", "description": "\u7ED3\u679C\u672A\u77E5\u7B49\u5F85\u7684\u6062\u590D\u8EAB\u4EFD\uFF1B\u8DE8\u91CD\u542F\u7A33\u5B9A\u3002" } }, "required": ["action", "status"], "additionalProperties": false, "description": "Snapshot \u4E2D\u7684\u672A\u5B8C\u6210 Action\u3002" };
    var schema46 = { "type": "object", "properties": { "original": { "type": "object", "properties": { "actionId": { "type": "string" }, "toolId": { "type": "string" }, "input": { "$ref": "#/definitions/SnapshotJsonValue" } }, "required": ["actionId", "toolId", "input"], "additionalProperties": false, "description": "\u539F\u8BF7\u6C42\u7684\u7A33\u5B9A\u5F15\u7528\u4E0E\u539F\u59CB\u53C2\u6570\uFF1B\u4E0D\u88AB\u4FEE\u8BA2\u8986\u76D6\u3002" }, "input": { "$ref": "#/definitions/SnapshotJsonValue", "description": "\u6700\u7EC8 canonical \u6267\u884C\u53C2\u6570\u3002" }, "reviewRef": { "type": "string", "description": "\u7ED1\u5B9A\u7684\u5BA1\u9605\u6307\u7EB9\u3002" }, "scope": { "type": "string", "enum": ["action", "goal", "workspace"], "description": "\u5B9E\u9645\u83B7\u6279\u7684\u6388\u6743\u671F\u9650\u3002" }, "revision": { "type": "object", "properties": { "source": { "type": "string", "enum": ["user", "host"] } }, "required": ["source"], "additionalProperties": false, "description": "\u4FEE\u8BA2\u6765\u6E90\uFF1B\u672A\u4FEE\u8BA2\u7684\u6279\u51C6\u7701\u7565\u3002" } }, "required": ["original", "input", "reviewRef", "scope"], "additionalProperties": false, "description": "Snapshot \u4E2D\u5DF2\u83B7\u6279 Action \u7684\u6700\u7EC8\u6267\u884C\u7248\u672C\u3002" };
    function validate48(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.original === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "original" }, message: "must have required property 'original'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.input === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "input" }, message: "must have required property 'input'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.reviewRef === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "reviewRef" }, message: "must have required property 'reviewRef'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.scope === void 0) {
          const err3 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "scope" }, message: "must have required property 'scope'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "original" || key0 === "input" || key0 === "reviewRef" || key0 === "scope" || key0 === "revision")) {
            const err4 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
        }
        if (data.original !== void 0) {
          let data0 = data.original;
          if (data0 && typeof data0 == "object" && !Array.isArray(data0)) {
            if (data0.actionId === void 0) {
              const err5 = { instancePath: instancePath + "/original", schemaPath: "#/properties/original/required", keyword: "required", params: { missingProperty: "actionId" }, message: "must have required property 'actionId'" };
              if (vErrors === null) {
                vErrors = [err5];
              } else {
                vErrors.push(err5);
              }
              errors++;
            }
            if (data0.toolId === void 0) {
              const err6 = { instancePath: instancePath + "/original", schemaPath: "#/properties/original/required", keyword: "required", params: { missingProperty: "toolId" }, message: "must have required property 'toolId'" };
              if (vErrors === null) {
                vErrors = [err6];
              } else {
                vErrors.push(err6);
              }
              errors++;
            }
            if (data0.input === void 0) {
              const err7 = { instancePath: instancePath + "/original", schemaPath: "#/properties/original/required", keyword: "required", params: { missingProperty: "input" }, message: "must have required property 'input'" };
              if (vErrors === null) {
                vErrors = [err7];
              } else {
                vErrors.push(err7);
              }
              errors++;
            }
            for (const key1 in data0) {
              if (!(key1 === "actionId" || key1 === "toolId" || key1 === "input")) {
                const err8 = { instancePath: instancePath + "/original", schemaPath: "#/properties/original/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err8];
                } else {
                  vErrors.push(err8);
                }
                errors++;
              }
            }
            if (data0.actionId !== void 0) {
              if (typeof data0.actionId !== "string") {
                const err9 = { instancePath: instancePath + "/original/actionId", schemaPath: "#/properties/original/properties/actionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err9];
                } else {
                  vErrors.push(err9);
                }
                errors++;
              }
            }
            if (data0.toolId !== void 0) {
              if (typeof data0.toolId !== "string") {
                const err10 = { instancePath: instancePath + "/original/toolId", schemaPath: "#/properties/original/properties/toolId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err10];
                } else {
                  vErrors.push(err10);
                }
                errors++;
              }
            }
            if (data0.input !== void 0) {
              if (!validate26(data0.input, { instancePath: instancePath + "/original/input", parentData: data0, parentDataProperty: "input", rootData })) {
                vErrors = vErrors === null ? validate26.errors : vErrors.concat(validate26.errors);
                errors = vErrors.length;
              }
            }
          } else {
            const err11 = { instancePath: instancePath + "/original", schemaPath: "#/properties/original/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err11];
            } else {
              vErrors.push(err11);
            }
            errors++;
          }
        }
        if (data.input !== void 0) {
          if (!validate26(data.input, { instancePath: instancePath + "/input", parentData: data, parentDataProperty: "input", rootData })) {
            vErrors = vErrors === null ? validate26.errors : vErrors.concat(validate26.errors);
            errors = vErrors.length;
          }
        }
        if (data.reviewRef !== void 0) {
          if (typeof data.reviewRef !== "string") {
            const err12 = { instancePath: instancePath + "/reviewRef", schemaPath: "#/properties/reviewRef/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err12];
            } else {
              vErrors.push(err12);
            }
            errors++;
          }
        }
        if (data.scope !== void 0) {
          let data6 = data.scope;
          if (typeof data6 !== "string") {
            const err13 = { instancePath: instancePath + "/scope", schemaPath: "#/properties/scope/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err13];
            } else {
              vErrors.push(err13);
            }
            errors++;
          }
          if (!(data6 === "action" || data6 === "goal" || data6 === "workspace")) {
            const err14 = { instancePath: instancePath + "/scope", schemaPath: "#/properties/scope/enum", keyword: "enum", params: { allowedValues: schema46.properties.scope.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err14];
            } else {
              vErrors.push(err14);
            }
            errors++;
          }
        }
        if (data.revision !== void 0) {
          let data7 = data.revision;
          if (data7 && typeof data7 == "object" && !Array.isArray(data7)) {
            if (data7.source === void 0) {
              const err15 = { instancePath: instancePath + "/revision", schemaPath: "#/properties/revision/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
              if (vErrors === null) {
                vErrors = [err15];
              } else {
                vErrors.push(err15);
              }
              errors++;
            }
            for (const key2 in data7) {
              if (!(key2 === "source")) {
                const err16 = { instancePath: instancePath + "/revision", schemaPath: "#/properties/revision/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err16];
                } else {
                  vErrors.push(err16);
                }
                errors++;
              }
            }
            if (data7.source !== void 0) {
              let data8 = data7.source;
              if (typeof data8 !== "string") {
                const err17 = { instancePath: instancePath + "/revision/source", schemaPath: "#/properties/revision/properties/source/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err17];
                } else {
                  vErrors.push(err17);
                }
                errors++;
              }
              if (!(data8 === "user" || data8 === "host")) {
                const err18 = { instancePath: instancePath + "/revision/source", schemaPath: "#/properties/revision/properties/source/enum", keyword: "enum", params: { allowedValues: schema46.properties.revision.properties.source.enum }, message: "must be equal to one of the allowed values" };
                if (vErrors === null) {
                  vErrors = [err18];
                } else {
                  vErrors.push(err18);
                }
                errors++;
              }
            }
          } else {
            const err19 = { instancePath: instancePath + "/revision", schemaPath: "#/properties/revision/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err19];
            } else {
              vErrors.push(err19);
            }
            errors++;
          }
        }
      } else {
        const err20 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err20];
        } else {
          vErrors.push(err20);
        }
        errors++;
      }
      validate48.errors = vErrors;
      return errors === 0;
    }
    function validate46(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.action === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.status === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!func2.call(schema45.properties, key0)) {
            const err2 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
        }
        if (data.action !== void 0) {
          if (!validate25(data.action, { instancePath: instancePath + "/action", parentData: data, parentDataProperty: "action", rootData })) {
            vErrors = vErrors === null ? validate25.errors : vErrors.concat(validate25.errors);
            errors = vErrors.length;
          }
        }
        if (data.status !== void 0) {
          let data1 = data.status;
          if (typeof data1 !== "string") {
            const err3 = { instancePath: instancePath + "/status", schemaPath: "#/properties/status/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
          if (!(data1 === "approved" || data1 === "awaiting_approval" || data1 === "outcome_unknown")) {
            const err4 = { instancePath: instancePath + "/status", schemaPath: "#/properties/status/enum", keyword: "enum", params: { allowedValues: schema45.properties.status.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
        }
        if (data.executionUnitId !== void 0) {
          if (typeof data.executionUnitId !== "string") {
            const err5 = { instancePath: instancePath + "/executionUnitId", schemaPath: "#/properties/executionUnitId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
        if (data.attemptsStarted !== void 0) {
          let data3 = data.attemptsStarted;
          if (!(typeof data3 == "number" && isFinite(data3))) {
            const err6 = { instancePath: instancePath + "/attemptsStarted", schemaPath: "#/properties/attemptsStarted/type", keyword: "type", params: { type: "number" }, message: "must be number" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
        }
        if (data.approvalScope !== void 0) {
          let data4 = data.approvalScope;
          if (typeof data4 !== "string") {
            const err7 = { instancePath: instancePath + "/approvalScope", schemaPath: "#/properties/approvalScope/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
          if (!(data4 === "action" || data4 === "goal" || data4 === "workspace")) {
            const err8 = { instancePath: instancePath + "/approvalScope", schemaPath: "#/properties/approvalScope/enum", keyword: "enum", params: { allowedValues: schema45.properties.approvalScope.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
        }
        if (data.grantId !== void 0) {
          if (typeof data.grantId !== "string") {
            const err9 = { instancePath: instancePath + "/grantId", schemaPath: "#/properties/grantId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err9];
            } else {
              vErrors.push(err9);
            }
            errors++;
          }
        }
        if (data.approvalKind !== void 0) {
          let data6 = data.approvalKind;
          if (typeof data6 !== "string") {
            const err10 = { instancePath: instancePath + "/approvalKind", schemaPath: "#/properties/approvalKind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err10];
            } else {
              vErrors.push(err10);
            }
            errors++;
          }
          if (!(data6 === "tool" || data6 === "sandbox")) {
            const err11 = { instancePath: instancePath + "/approvalKind", schemaPath: "#/properties/approvalKind/enum", keyword: "enum", params: { allowedValues: schema45.properties.approvalKind.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err11];
            } else {
              vErrors.push(err11);
            }
            errors++;
          }
        }
        if (data.effectiveSandboxScope !== void 0) {
          let data7 = data.effectiveSandboxScope;
          if (data7 && typeof data7 == "object" && !Array.isArray(data7)) {
            if (data7.extraFiles === void 0) {
              const err12 = { instancePath: instancePath + "/effectiveSandboxScope", schemaPath: "#/properties/effectiveSandboxScope/required", keyword: "required", params: { missingProperty: "extraFiles" }, message: "must have required property 'extraFiles'" };
              if (vErrors === null) {
                vErrors = [err12];
              } else {
                vErrors.push(err12);
              }
              errors++;
            }
            if (data7.network === void 0) {
              const err13 = { instancePath: instancePath + "/effectiveSandboxScope", schemaPath: "#/properties/effectiveSandboxScope/required", keyword: "required", params: { missingProperty: "network" }, message: "must have required property 'network'" };
              if (vErrors === null) {
                vErrors = [err13];
              } else {
                vErrors.push(err13);
              }
              errors++;
            }
            for (const key1 in data7) {
              if (!(key1 === "extraFiles" || key1 === "network")) {
                const err14 = { instancePath: instancePath + "/effectiveSandboxScope", schemaPath: "#/properties/effectiveSandboxScope/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err14];
                } else {
                  vErrors.push(err14);
                }
                errors++;
              }
            }
            if (data7.extraFiles !== void 0) {
              let data8 = data7.extraFiles;
              if (Array.isArray(data8)) {
                const len0 = data8.length;
                for (let i0 = 0; i0 < len0; i0++) {
                  let data9 = data8[i0];
                  if (data9 && typeof data9 == "object" && !Array.isArray(data9)) {
                    if (data9.canonicalPath === void 0) {
                      const err15 = { instancePath: instancePath + "/effectiveSandboxScope/extraFiles/" + i0, schemaPath: "#/properties/effectiveSandboxScope/properties/extraFiles/items/required", keyword: "required", params: { missingProperty: "canonicalPath" }, message: "must have required property 'canonicalPath'" };
                      if (vErrors === null) {
                        vErrors = [err15];
                      } else {
                        vErrors.push(err15);
                      }
                      errors++;
                    }
                    if (data9.access === void 0) {
                      const err16 = { instancePath: instancePath + "/effectiveSandboxScope/extraFiles/" + i0, schemaPath: "#/properties/effectiveSandboxScope/properties/extraFiles/items/required", keyword: "required", params: { missingProperty: "access" }, message: "must have required property 'access'" };
                      if (vErrors === null) {
                        vErrors = [err16];
                      } else {
                        vErrors.push(err16);
                      }
                      errors++;
                    }
                    if (data9.kind === void 0) {
                      const err17 = { instancePath: instancePath + "/effectiveSandboxScope/extraFiles/" + i0, schemaPath: "#/properties/effectiveSandboxScope/properties/extraFiles/items/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                      if (vErrors === null) {
                        vErrors = [err17];
                      } else {
                        vErrors.push(err17);
                      }
                      errors++;
                    }
                    for (const key2 in data9) {
                      if (!(key2 === "canonicalPath" || key2 === "access" || key2 === "kind")) {
                        const err18 = { instancePath: instancePath + "/effectiveSandboxScope/extraFiles/" + i0, schemaPath: "#/properties/effectiveSandboxScope/properties/extraFiles/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err18];
                        } else {
                          vErrors.push(err18);
                        }
                        errors++;
                      }
                    }
                    if (data9.canonicalPath !== void 0) {
                      if (typeof data9.canonicalPath !== "string") {
                        const err19 = { instancePath: instancePath + "/effectiveSandboxScope/extraFiles/" + i0 + "/canonicalPath", schemaPath: "#/properties/effectiveSandboxScope/properties/extraFiles/items/properties/canonicalPath/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err19];
                        } else {
                          vErrors.push(err19);
                        }
                        errors++;
                      }
                    }
                    if (data9.access !== void 0) {
                      let data11 = data9.access;
                      if (typeof data11 !== "string") {
                        const err20 = { instancePath: instancePath + "/effectiveSandboxScope/extraFiles/" + i0 + "/access", schemaPath: "#/properties/effectiveSandboxScope/properties/extraFiles/items/properties/access/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err20];
                        } else {
                          vErrors.push(err20);
                        }
                        errors++;
                      }
                      if (!(data11 === "read" || data11 === "write")) {
                        const err21 = { instancePath: instancePath + "/effectiveSandboxScope/extraFiles/" + i0 + "/access", schemaPath: "#/properties/effectiveSandboxScope/properties/extraFiles/items/properties/access/enum", keyword: "enum", params: { allowedValues: schema45.properties.effectiveSandboxScope.properties.extraFiles.items.properties.access.enum }, message: "must be equal to one of the allowed values" };
                        if (vErrors === null) {
                          vErrors = [err21];
                        } else {
                          vErrors.push(err21);
                        }
                        errors++;
                      }
                    }
                    if (data9.kind !== void 0) {
                      let data12 = data9.kind;
                      if (typeof data12 !== "string") {
                        const err22 = { instancePath: instancePath + "/effectiveSandboxScope/extraFiles/" + i0 + "/kind", schemaPath: "#/properties/effectiveSandboxScope/properties/extraFiles/items/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err22];
                        } else {
                          vErrors.push(err22);
                        }
                        errors++;
                      }
                      if (!(data12 === "file" || data12 === "directory_tree")) {
                        const err23 = { instancePath: instancePath + "/effectiveSandboxScope/extraFiles/" + i0 + "/kind", schemaPath: "#/properties/effectiveSandboxScope/properties/extraFiles/items/properties/kind/enum", keyword: "enum", params: { allowedValues: schema45.properties.effectiveSandboxScope.properties.extraFiles.items.properties.kind.enum }, message: "must be equal to one of the allowed values" };
                        if (vErrors === null) {
                          vErrors = [err23];
                        } else {
                          vErrors.push(err23);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err24 = { instancePath: instancePath + "/effectiveSandboxScope/extraFiles/" + i0, schemaPath: "#/properties/effectiveSandboxScope/properties/extraFiles/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err24];
                    } else {
                      vErrors.push(err24);
                    }
                    errors++;
                  }
                }
              } else {
                const err25 = { instancePath: instancePath + "/effectiveSandboxScope/extraFiles", schemaPath: "#/properties/effectiveSandboxScope/properties/extraFiles/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                if (vErrors === null) {
                  vErrors = [err25];
                } else {
                  vErrors.push(err25);
                }
                errors++;
              }
            }
            if (data7.network !== void 0) {
              let data13 = data7.network;
              if (typeof data13 !== "string") {
                const err26 = { instancePath: instancePath + "/effectiveSandboxScope/network", schemaPath: "#/properties/effectiveSandboxScope/properties/network/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err26];
                } else {
                  vErrors.push(err26);
                }
                errors++;
              }
              if (!(data13 === "none" || data13 === "all_outbound")) {
                const err27 = { instancePath: instancePath + "/effectiveSandboxScope/network", schemaPath: "#/properties/effectiveSandboxScope/properties/network/enum", keyword: "enum", params: { allowedValues: schema45.properties.effectiveSandboxScope.properties.network.enum }, message: "must be equal to one of the allowed values" };
                if (vErrors === null) {
                  vErrors = [err27];
                } else {
                  vErrors.push(err27);
                }
                errors++;
              }
            }
          } else {
            const err28 = { instancePath: instancePath + "/effectiveSandboxScope", schemaPath: "#/properties/effectiveSandboxScope/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err28];
            } else {
              vErrors.push(err28);
            }
            errors++;
          }
        }
        if (data.approvalInputId !== void 0) {
          if (typeof data.approvalInputId !== "string") {
            const err29 = { instancePath: instancePath + "/approvalInputId", schemaPath: "#/properties/approvalInputId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err29];
            } else {
              vErrors.push(err29);
            }
            errors++;
          }
        }
        if (data.executionVersion !== void 0) {
          if (!validate48(data.executionVersion, { instancePath: instancePath + "/executionVersion", parentData: data, parentDataProperty: "executionVersion", rootData })) {
            vErrors = vErrors === null ? validate48.errors : vErrors.concat(validate48.errors);
            errors = vErrors.length;
          }
        }
        if (data.recoveryRef !== void 0) {
          if (typeof data.recoveryRef !== "string") {
            const err30 = { instancePath: instancePath + "/recoveryRef", schemaPath: "#/properties/recoveryRef/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err30];
            } else {
              vErrors.push(err30);
            }
            errors++;
          }
        }
      } else {
        const err31 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err31];
        } else {
          vErrors.push(err31);
        }
        errors++;
      }
      validate46.errors = vErrors;
      return errors === 0;
    }
    function validate53(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.batchId === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "batchId" }, message: "must have required property 'batchId'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.remaining === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "remaining" }, message: "must have required property 'remaining'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "batchId" || key0 === "remaining")) {
            const err2 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
        }
        if (data.batchId !== void 0) {
          if (typeof data.batchId !== "string") {
            const err3 = { instancePath: instancePath + "/batchId", schemaPath: "#/properties/batchId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
        }
        if (data.remaining !== void 0) {
          let data1 = data.remaining;
          if (Array.isArray(data1)) {
            const len0 = data1.length;
            for (let i0 = 0; i0 < len0; i0++) {
              if (!validate25(data1[i0], { instancePath: instancePath + "/remaining/" + i0, parentData: data1, parentDataProperty: i0, rootData })) {
                vErrors = vErrors === null ? validate25.errors : vErrors.concat(validate25.errors);
                errors = vErrors.length;
              }
            }
          } else {
            const err4 = { instancePath: instancePath + "/remaining", schemaPath: "#/properties/remaining/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
        }
      } else {
        const err5 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err5];
        } else {
          vErrors.push(err5);
        }
        errors++;
      }
      validate53.errors = vErrors;
      return errors === 0;
    }
    var schema48 = { "type": "object", "properties": { "programId": { "type": "string" }, "action": { "$ref": "#/definitions/GoalSnapshotToolCallActionV1" }, "executionUnitId": { "type": "string" }, "codeHash": { "type": "string" }, "workerHash": { "type": "string" }, "nodeVersion": { "type": "string" }, "fixedTime": { "type": "number" }, "seed": { "type": "number" }, "nextCallIndex": { "type": "number" }, "resultBytes": { "type": "number" }, "pendingStop": { "type": "object", "properties": { "code": { "type": "string" }, "message": { "type": "string" } }, "required": ["code", "message"], "additionalProperties": false } }, "required": ["programId", "action", "executionUnitId", "codeHash", "workerHash", "nodeVersion", "fixedTime", "seed", "nextCallIndex", "resultBytes"], "additionalProperties": false, "description": "\u5F53\u524D\u7A0B\u5E8F\u7684\u7236 Action \u4E0E\u6062\u590D\u8EAB\u4EFD\uFF1B\u4E2D\u95F4\u7ED3\u679C\u4ECD\u53EA\u5B58 Trajectory\u3002" };
    function validate56(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.programId === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "programId" }, message: "must have required property 'programId'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.action === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.executionUnitId === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "executionUnitId" }, message: "must have required property 'executionUnitId'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.codeHash === void 0) {
          const err3 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "codeHash" }, message: "must have required property 'codeHash'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        if (data.workerHash === void 0) {
          const err4 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "workerHash" }, message: "must have required property 'workerHash'" };
          if (vErrors === null) {
            vErrors = [err4];
          } else {
            vErrors.push(err4);
          }
          errors++;
        }
        if (data.nodeVersion === void 0) {
          const err5 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "nodeVersion" }, message: "must have required property 'nodeVersion'" };
          if (vErrors === null) {
            vErrors = [err5];
          } else {
            vErrors.push(err5);
          }
          errors++;
        }
        if (data.fixedTime === void 0) {
          const err6 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "fixedTime" }, message: "must have required property 'fixedTime'" };
          if (vErrors === null) {
            vErrors = [err6];
          } else {
            vErrors.push(err6);
          }
          errors++;
        }
        if (data.seed === void 0) {
          const err7 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "seed" }, message: "must have required property 'seed'" };
          if (vErrors === null) {
            vErrors = [err7];
          } else {
            vErrors.push(err7);
          }
          errors++;
        }
        if (data.nextCallIndex === void 0) {
          const err8 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "nextCallIndex" }, message: "must have required property 'nextCallIndex'" };
          if (vErrors === null) {
            vErrors = [err8];
          } else {
            vErrors.push(err8);
          }
          errors++;
        }
        if (data.resultBytes === void 0) {
          const err9 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "resultBytes" }, message: "must have required property 'resultBytes'" };
          if (vErrors === null) {
            vErrors = [err9];
          } else {
            vErrors.push(err9);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!func2.call(schema48.properties, key0)) {
            const err10 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err10];
            } else {
              vErrors.push(err10);
            }
            errors++;
          }
        }
        if (data.programId !== void 0) {
          if (typeof data.programId !== "string") {
            const err11 = { instancePath: instancePath + "/programId", schemaPath: "#/properties/programId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err11];
            } else {
              vErrors.push(err11);
            }
            errors++;
          }
        }
        if (data.action !== void 0) {
          if (!validate25(data.action, { instancePath: instancePath + "/action", parentData: data, parentDataProperty: "action", rootData })) {
            vErrors = vErrors === null ? validate25.errors : vErrors.concat(validate25.errors);
            errors = vErrors.length;
          }
        }
        if (data.executionUnitId !== void 0) {
          if (typeof data.executionUnitId !== "string") {
            const err12 = { instancePath: instancePath + "/executionUnitId", schemaPath: "#/properties/executionUnitId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err12];
            } else {
              vErrors.push(err12);
            }
            errors++;
          }
        }
        if (data.codeHash !== void 0) {
          if (typeof data.codeHash !== "string") {
            const err13 = { instancePath: instancePath + "/codeHash", schemaPath: "#/properties/codeHash/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err13];
            } else {
              vErrors.push(err13);
            }
            errors++;
          }
        }
        if (data.workerHash !== void 0) {
          if (typeof data.workerHash !== "string") {
            const err14 = { instancePath: instancePath + "/workerHash", schemaPath: "#/properties/workerHash/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err14];
            } else {
              vErrors.push(err14);
            }
            errors++;
          }
        }
        if (data.nodeVersion !== void 0) {
          if (typeof data.nodeVersion !== "string") {
            const err15 = { instancePath: instancePath + "/nodeVersion", schemaPath: "#/properties/nodeVersion/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err15];
            } else {
              vErrors.push(err15);
            }
            errors++;
          }
        }
        if (data.fixedTime !== void 0) {
          let data6 = data.fixedTime;
          if (!(typeof data6 == "number" && isFinite(data6))) {
            const err16 = { instancePath: instancePath + "/fixedTime", schemaPath: "#/properties/fixedTime/type", keyword: "type", params: { type: "number" }, message: "must be number" };
            if (vErrors === null) {
              vErrors = [err16];
            } else {
              vErrors.push(err16);
            }
            errors++;
          }
        }
        if (data.seed !== void 0) {
          let data7 = data.seed;
          if (!(typeof data7 == "number" && isFinite(data7))) {
            const err17 = { instancePath: instancePath + "/seed", schemaPath: "#/properties/seed/type", keyword: "type", params: { type: "number" }, message: "must be number" };
            if (vErrors === null) {
              vErrors = [err17];
            } else {
              vErrors.push(err17);
            }
            errors++;
          }
        }
        if (data.nextCallIndex !== void 0) {
          let data8 = data.nextCallIndex;
          if (!(typeof data8 == "number" && isFinite(data8))) {
            const err18 = { instancePath: instancePath + "/nextCallIndex", schemaPath: "#/properties/nextCallIndex/type", keyword: "type", params: { type: "number" }, message: "must be number" };
            if (vErrors === null) {
              vErrors = [err18];
            } else {
              vErrors.push(err18);
            }
            errors++;
          }
        }
        if (data.resultBytes !== void 0) {
          let data9 = data.resultBytes;
          if (!(typeof data9 == "number" && isFinite(data9))) {
            const err19 = { instancePath: instancePath + "/resultBytes", schemaPath: "#/properties/resultBytes/type", keyword: "type", params: { type: "number" }, message: "must be number" };
            if (vErrors === null) {
              vErrors = [err19];
            } else {
              vErrors.push(err19);
            }
            errors++;
          }
        }
        if (data.pendingStop !== void 0) {
          let data10 = data.pendingStop;
          if (data10 && typeof data10 == "object" && !Array.isArray(data10)) {
            if (data10.code === void 0) {
              const err20 = { instancePath: instancePath + "/pendingStop", schemaPath: "#/properties/pendingStop/required", keyword: "required", params: { missingProperty: "code" }, message: "must have required property 'code'" };
              if (vErrors === null) {
                vErrors = [err20];
              } else {
                vErrors.push(err20);
              }
              errors++;
            }
            if (data10.message === void 0) {
              const err21 = { instancePath: instancePath + "/pendingStop", schemaPath: "#/properties/pendingStop/required", keyword: "required", params: { missingProperty: "message" }, message: "must have required property 'message'" };
              if (vErrors === null) {
                vErrors = [err21];
              } else {
                vErrors.push(err21);
              }
              errors++;
            }
            for (const key1 in data10) {
              if (!(key1 === "code" || key1 === "message")) {
                const err22 = { instancePath: instancePath + "/pendingStop", schemaPath: "#/properties/pendingStop/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err22];
                } else {
                  vErrors.push(err22);
                }
                errors++;
              }
            }
            if (data10.code !== void 0) {
              if (typeof data10.code !== "string") {
                const err23 = { instancePath: instancePath + "/pendingStop/code", schemaPath: "#/properties/pendingStop/properties/code/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err23];
                } else {
                  vErrors.push(err23);
                }
                errors++;
              }
            }
            if (data10.message !== void 0) {
              if (typeof data10.message !== "string") {
                const err24 = { instancePath: instancePath + "/pendingStop/message", schemaPath: "#/properties/pendingStop/properties/message/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err24];
                } else {
                  vErrors.push(err24);
                }
                errors++;
              }
            }
          } else {
            const err25 = { instancePath: instancePath + "/pendingStop", schemaPath: "#/properties/pendingStop/type", keyword: "type", params: { type: "object" }, message: "must be object" };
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
      validate56.errors = vErrors;
      return errors === 0;
    }
    function validate60(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.id === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.header === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "header" }, message: "must have required property 'header'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.question === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "question" }, message: "must have required property 'question'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.options === void 0) {
          const err3 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "options" }, message: "must have required property 'options'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        if (data.multiSelect === void 0) {
          const err4 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "multiSelect" }, message: "must have required property 'multiSelect'" };
          if (vErrors === null) {
            vErrors = [err4];
          } else {
            vErrors.push(err4);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "id" || key0 === "header" || key0 === "question" || key0 === "options" || key0 === "multiSelect")) {
            const err5 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
        if (data.id !== void 0) {
          if (typeof data.id !== "string") {
            const err6 = { instancePath: instancePath + "/id", schemaPath: "#/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
        }
        if (data.header !== void 0) {
          if (typeof data.header !== "string") {
            const err7 = { instancePath: instancePath + "/header", schemaPath: "#/properties/header/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
        }
        if (data.question !== void 0) {
          if (typeof data.question !== "string") {
            const err8 = { instancePath: instancePath + "/question", schemaPath: "#/properties/question/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
        }
        if (data.options !== void 0) {
          let data3 = data.options;
          if (Array.isArray(data3)) {
            const len0 = data3.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data4 = data3[i0];
              if (data4 && typeof data4 == "object" && !Array.isArray(data4)) {
                if (data4.id === void 0) {
                  const err9 = { instancePath: instancePath + "/options/" + i0, schemaPath: "#/definitions/GoalSnapshotAskUserOptionV1/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                  if (vErrors === null) {
                    vErrors = [err9];
                  } else {
                    vErrors.push(err9);
                  }
                  errors++;
                }
                if (data4.label === void 0) {
                  const err10 = { instancePath: instancePath + "/options/" + i0, schemaPath: "#/definitions/GoalSnapshotAskUserOptionV1/required", keyword: "required", params: { missingProperty: "label" }, message: "must have required property 'label'" };
                  if (vErrors === null) {
                    vErrors = [err10];
                  } else {
                    vErrors.push(err10);
                  }
                  errors++;
                }
                for (const key1 in data4) {
                  if (!(key1 === "id" || key1 === "label" || key1 === "description")) {
                    const err11 = { instancePath: instancePath + "/options/" + i0, schemaPath: "#/definitions/GoalSnapshotAskUserOptionV1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err11];
                    } else {
                      vErrors.push(err11);
                    }
                    errors++;
                  }
                }
                if (data4.id !== void 0) {
                  if (typeof data4.id !== "string") {
                    const err12 = { instancePath: instancePath + "/options/" + i0 + "/id", schemaPath: "#/definitions/GoalSnapshotAskUserOptionV1/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err12];
                    } else {
                      vErrors.push(err12);
                    }
                    errors++;
                  }
                }
                if (data4.label !== void 0) {
                  if (typeof data4.label !== "string") {
                    const err13 = { instancePath: instancePath + "/options/" + i0 + "/label", schemaPath: "#/definitions/GoalSnapshotAskUserOptionV1/properties/label/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err13];
                    } else {
                      vErrors.push(err13);
                    }
                    errors++;
                  }
                }
                if (data4.description !== void 0) {
                  if (typeof data4.description !== "string") {
                    const err14 = { instancePath: instancePath + "/options/" + i0 + "/description", schemaPath: "#/definitions/GoalSnapshotAskUserOptionV1/properties/description/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err14];
                    } else {
                      vErrors.push(err14);
                    }
                    errors++;
                  }
                }
              } else {
                const err15 = { instancePath: instancePath + "/options/" + i0, schemaPath: "#/definitions/GoalSnapshotAskUserOptionV1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err15];
                } else {
                  vErrors.push(err15);
                }
                errors++;
              }
            }
          } else {
            const err16 = { instancePath: instancePath + "/options", schemaPath: "#/properties/options/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err16];
            } else {
              vErrors.push(err16);
            }
            errors++;
          }
        }
        if (data.multiSelect !== void 0) {
          if (typeof data.multiSelect !== "boolean") {
            const err17 = { instancePath: instancePath + "/multiSelect", schemaPath: "#/properties/multiSelect/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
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
      validate60.errors = vErrors;
      return errors === 0;
    }
    function validate59(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.kind === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.requestId === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "requestId" }, message: "must have required property 'requestId'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.questions === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "questions" }, message: "must have required property 'questions'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "kind" || key0 === "requestId" || key0 === "questions")) {
            const err3 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
        }
        if (data.kind !== void 0) {
          let data0 = data.kind;
          if (typeof data0 !== "string") {
            const err4 = { instancePath: instancePath + "/kind", schemaPath: "#/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
          if ("ask_user" !== data0) {
            const err5 = { instancePath: instancePath + "/kind", schemaPath: "#/properties/kind/const", keyword: "const", params: { allowedValue: "ask_user" }, message: "must be equal to constant" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
        if (data.requestId !== void 0) {
          if (typeof data.requestId !== "string") {
            const err6 = { instancePath: instancePath + "/requestId", schemaPath: "#/properties/requestId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
        }
        if (data.questions !== void 0) {
          let data2 = data.questions;
          if (Array.isArray(data2)) {
            const len0 = data2.length;
            for (let i0 = 0; i0 < len0; i0++) {
              if (!validate60(data2[i0], { instancePath: instancePath + "/questions/" + i0, parentData: data2, parentDataProperty: i0, rootData })) {
                vErrors = vErrors === null ? validate60.errors : vErrors.concat(validate60.errors);
                errors = vErrors.length;
              }
            }
          } else {
            const err7 = { instancePath: instancePath + "/questions", schemaPath: "#/properties/questions/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
        }
      } else {
        const err8 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err8];
        } else {
          vErrors.push(err8);
        }
        errors++;
      }
      validate59.errors = vErrors;
      return errors === 0;
    }
    var schema55 = { "type": "object", "properties": { "requestId": { "type": "string" }, "status": { "type": "string", "enum": ["requested", "finished"] }, "interruptedActions": { "type": "array", "items": { "$ref": "#/definitions/GoalSnapshotToolCallActionV1" } }, "outcomeUnknown": { "type": "boolean" } }, "required": ["requestId", "status"], "additionalProperties": false, "description": "Snapshot \u4E2D\u7684\u7528\u6237 Interrupt \u8BF7\u6C42\u53CA\u53D6\u6D88\u7ED3\u7B97\u72B6\u6001\u3002" };
    function validate63(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.requestId === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "requestId" }, message: "must have required property 'requestId'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.status === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "requestId" || key0 === "status" || key0 === "interruptedActions" || key0 === "outcomeUnknown")) {
            const err2 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
        }
        if (data.requestId !== void 0) {
          if (typeof data.requestId !== "string") {
            const err3 = { instancePath: instancePath + "/requestId", schemaPath: "#/properties/requestId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
        }
        if (data.status !== void 0) {
          let data1 = data.status;
          if (typeof data1 !== "string") {
            const err4 = { instancePath: instancePath + "/status", schemaPath: "#/properties/status/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
          if (!(data1 === "requested" || data1 === "finished")) {
            const err5 = { instancePath: instancePath + "/status", schemaPath: "#/properties/status/enum", keyword: "enum", params: { allowedValues: schema55.properties.status.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
        if (data.interruptedActions !== void 0) {
          let data2 = data.interruptedActions;
          if (Array.isArray(data2)) {
            const len0 = data2.length;
            for (let i0 = 0; i0 < len0; i0++) {
              if (!validate25(data2[i0], { instancePath: instancePath + "/interruptedActions/" + i0, parentData: data2, parentDataProperty: i0, rootData })) {
                vErrors = vErrors === null ? validate25.errors : vErrors.concat(validate25.errors);
                errors = vErrors.length;
              }
            }
          } else {
            const err6 = { instancePath: instancePath + "/interruptedActions", schemaPath: "#/properties/interruptedActions/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
        }
        if (data.outcomeUnknown !== void 0) {
          if (typeof data.outcomeUnknown !== "boolean") {
            const err7 = { instancePath: instancePath + "/outcomeUnknown", schemaPath: "#/properties/outcomeUnknown/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
        }
      } else {
        const err8 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err8];
        } else {
          vErrors.push(err8);
        }
        errors++;
      }
      validate63.errors = vErrors;
      return errors === 0;
    }
    function validate21(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.id === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.status === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.stepCount === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "stepCount" }, message: "must have required property 'stepCount'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.exposedToolIds === void 0) {
          const err3 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "exposedToolIds" }, message: "must have required property 'exposedToolIds'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        if (data.committedThroughSequence === void 0) {
          const err4 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "committedThroughSequence" }, message: "must have required property 'committedThroughSequence'" };
          if (vErrors === null) {
            vErrors = [err4];
          } else {
            vErrors.push(err4);
          }
          errors++;
        }
        if (data.contextEpoch === void 0) {
          const err5 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "contextEpoch" }, message: "must have required property 'contextEpoch'" };
          if (vErrors === null) {
            vErrors = [err5];
          } else {
            vErrors.push(err5);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!func2.call(schema29.properties, key0)) {
            const err6 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
        }
        if (data.supergoalResult !== void 0) {
          let data0 = data.supergoalResult;
          if (data0 && typeof data0 == "object" && !Array.isArray(data0)) {
            if (data0.id === void 0) {
              const err7 = { instancePath: instancePath + "/supergoalResult", schemaPath: "#/properties/supergoalResult/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
              if (vErrors === null) {
                vErrors = [err7];
              } else {
                vErrors.push(err7);
              }
              errors++;
            }
            if (data0.status === void 0) {
              const err8 = { instancePath: instancePath + "/supergoalResult", schemaPath: "#/properties/supergoalResult/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
              if (vErrors === null) {
                vErrors = [err8];
              } else {
                vErrors.push(err8);
              }
              errors++;
            }
            for (const key1 in data0) {
              if (!(key1 === "id" || key1 === "status" || key1 === "childGoalId" || key1 === "answer")) {
                const err9 = { instancePath: instancePath + "/supergoalResult", schemaPath: "#/properties/supergoalResult/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err9];
                } else {
                  vErrors.push(err9);
                }
                errors++;
              }
            }
            if (data0.id !== void 0) {
              if (typeof data0.id !== "string") {
                const err10 = { instancePath: instancePath + "/supergoalResult/id", schemaPath: "#/properties/supergoalResult/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err10];
                } else {
                  vErrors.push(err10);
                }
                errors++;
              }
            }
            if (data0.status !== void 0) {
              let data2 = data0.status;
              if (typeof data2 !== "string") {
                const err11 = { instancePath: instancePath + "/supergoalResult/status", schemaPath: "#/properties/supergoalResult/properties/status/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err11];
                } else {
                  vErrors.push(err11);
                }
                errors++;
              }
              if (!(data2 === "completed" || data2 === "failed" || data2 === "cancelled" || data2 === "dispatch_failed")) {
                const err12 = { instancePath: instancePath + "/supergoalResult/status", schemaPath: "#/properties/supergoalResult/properties/status/enum", keyword: "enum", params: { allowedValues: schema29.properties.supergoalResult.properties.status.enum }, message: "must be equal to one of the allowed values" };
                if (vErrors === null) {
                  vErrors = [err12];
                } else {
                  vErrors.push(err12);
                }
                errors++;
              }
            }
            if (data0.childGoalId !== void 0) {
              if (typeof data0.childGoalId !== "string") {
                const err13 = { instancePath: instancePath + "/supergoalResult/childGoalId", schemaPath: "#/properties/supergoalResult/properties/childGoalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err13];
                } else {
                  vErrors.push(err13);
                }
                errors++;
              }
            }
            if (data0.answer !== void 0) {
              let data4 = data0.answer;
              if (typeof data4 === "string") {
                if (func5(data4) > 8e3) {
                  const err14 = { instancePath: instancePath + "/supergoalResult/answer", schemaPath: "#/properties/supergoalResult/properties/answer/maxLength", keyword: "maxLength", params: { limit: 8e3 }, message: "must NOT have more than 8000 characters" };
                  if (vErrors === null) {
                    vErrors = [err14];
                  } else {
                    vErrors.push(err14);
                  }
                  errors++;
                }
              } else {
                const err15 = { instancePath: instancePath + "/supergoalResult/answer", schemaPath: "#/properties/supergoalResult/properties/answer/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err15];
                } else {
                  vErrors.push(err15);
                }
                errors++;
              }
            }
          } else {
            const err16 = { instancePath: instancePath + "/supergoalResult", schemaPath: "#/properties/supergoalResult/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err16];
            } else {
              vErrors.push(err16);
            }
            errors++;
          }
        }
        if (data.id !== void 0) {
          if (typeof data.id !== "string") {
            const err17 = { instancePath: instancePath + "/id", schemaPath: "#/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err17];
            } else {
              vErrors.push(err17);
            }
            errors++;
          }
        }
        if (data.status !== void 0) {
          let data6 = data.status;
          if (typeof data6 !== "string") {
            const err18 = { instancePath: instancePath + "/status", schemaPath: "#/properties/status/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err18];
            } else {
              vErrors.push(err18);
            }
            errors++;
          }
          if (!(data6 === "created" || data6 === "running" || data6 === "waiting" || data6 === "completed" || data6 === "failed" || data6 === "cancelled")) {
            const err19 = { instancePath: instancePath + "/status", schemaPath: "#/properties/status/enum", keyword: "enum", params: { allowedValues: schema29.properties.status.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err19];
            } else {
              vErrors.push(err19);
            }
            errors++;
          }
        }
        if (data.purpose !== void 0) {
          let data7 = data.purpose;
          if (typeof data7 !== "string") {
            const err20 = { instancePath: instancePath + "/purpose", schemaPath: "#/properties/purpose/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err20];
            } else {
              vErrors.push(err20);
            }
            errors++;
          }
          if (!(data7 === "spec" || data7 === "architecture-proposal")) {
            const err21 = { instancePath: instancePath + "/purpose", schemaPath: "#/properties/purpose/enum", keyword: "enum", params: { allowedValues: schema29.properties.purpose.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err21];
            } else {
              vErrors.push(err21);
            }
            errors++;
          }
        }
        if (data.architectureProposalDismissed !== void 0) {
          let data8 = data.architectureProposalDismissed;
          if (typeof data8 !== "boolean") {
            const err22 = { instancePath: instancePath + "/architectureProposalDismissed", schemaPath: "#/properties/architectureProposalDismissed/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
            if (vErrors === null) {
              vErrors = [err22];
            } else {
              vErrors.push(err22);
            }
            errors++;
          }
          if (true !== data8) {
            const err23 = { instancePath: instancePath + "/architectureProposalDismissed", schemaPath: "#/properties/architectureProposalDismissed/const", keyword: "const", params: { allowedValue: true }, message: "must be equal to constant" };
            if (vErrors === null) {
              vErrors = [err23];
            } else {
              vErrors.push(err23);
            }
            errors++;
          }
        }
        if (data.pendingSpecSubmission !== void 0) {
          let data9 = data.pendingSpecSubmission;
          if (data9 && typeof data9 == "object" && !Array.isArray(data9)) {
            if (data9.submissionId === void 0) {
              const err24 = { instancePath: instancePath + "/pendingSpecSubmission", schemaPath: "#/definitions/GoalSnapshotPendingSpecSubmissionV1/required", keyword: "required", params: { missingProperty: "submissionId" }, message: "must have required property 'submissionId'" };
              if (vErrors === null) {
                vErrors = [err24];
              } else {
                vErrors.push(err24);
              }
              errors++;
            }
            if (data9.feature === void 0) {
              const err25 = { instancePath: instancePath + "/pendingSpecSubmission", schemaPath: "#/definitions/GoalSnapshotPendingSpecSubmissionV1/required", keyword: "required", params: { missingProperty: "feature" }, message: "must have required property 'feature'" };
              if (vErrors === null) {
                vErrors = [err25];
              } else {
                vErrors.push(err25);
              }
              errors++;
            }
            if (data9.content === void 0) {
              const err26 = { instancePath: instancePath + "/pendingSpecSubmission", schemaPath: "#/definitions/GoalSnapshotPendingSpecSubmissionV1/required", keyword: "required", params: { missingProperty: "content" }, message: "must have required property 'content'" };
              if (vErrors === null) {
                vErrors = [err26];
              } else {
                vErrors.push(err26);
              }
              errors++;
            }
            if (data9.digest === void 0) {
              const err27 = { instancePath: instancePath + "/pendingSpecSubmission", schemaPath: "#/definitions/GoalSnapshotPendingSpecSubmissionV1/required", keyword: "required", params: { missingProperty: "digest" }, message: "must have required property 'digest'" };
              if (vErrors === null) {
                vErrors = [err27];
              } else {
                vErrors.push(err27);
              }
              errors++;
            }
            for (const key2 in data9) {
              if (!(key2 === "submissionId" || key2 === "feature" || key2 === "content" || key2 === "digest")) {
                const err28 = { instancePath: instancePath + "/pendingSpecSubmission", schemaPath: "#/definitions/GoalSnapshotPendingSpecSubmissionV1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err28];
                } else {
                  vErrors.push(err28);
                }
                errors++;
              }
            }
            if (data9.submissionId !== void 0) {
              if (typeof data9.submissionId !== "string") {
                const err29 = { instancePath: instancePath + "/pendingSpecSubmission/submissionId", schemaPath: "#/definitions/GoalSnapshotPendingSpecSubmissionV1/properties/submissionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err29];
                } else {
                  vErrors.push(err29);
                }
                errors++;
              }
            }
            if (data9.feature !== void 0) {
              if (typeof data9.feature !== "string") {
                const err30 = { instancePath: instancePath + "/pendingSpecSubmission/feature", schemaPath: "#/definitions/GoalSnapshotPendingSpecSubmissionV1/properties/feature/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err30];
                } else {
                  vErrors.push(err30);
                }
                errors++;
              }
            }
            if (data9.content !== void 0) {
              if (typeof data9.content !== "string") {
                const err31 = { instancePath: instancePath + "/pendingSpecSubmission/content", schemaPath: "#/definitions/GoalSnapshotPendingSpecSubmissionV1/properties/content/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err31];
                } else {
                  vErrors.push(err31);
                }
                errors++;
              }
            }
            if (data9.digest !== void 0) {
              if (typeof data9.digest !== "string") {
                const err32 = { instancePath: instancePath + "/pendingSpecSubmission/digest", schemaPath: "#/definitions/GoalSnapshotPendingSpecSubmissionV1/properties/digest/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err32];
                } else {
                  vErrors.push(err32);
                }
                errors++;
              }
            }
          } else {
            const err33 = { instancePath: instancePath + "/pendingSpecSubmission", schemaPath: "#/definitions/GoalSnapshotPendingSpecSubmissionV1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err33];
            } else {
              vErrors.push(err33);
            }
            errors++;
          }
        }
        if (data.specArtifact !== void 0) {
          let data14 = data.specArtifact;
          if (data14 && typeof data14 == "object" && !Array.isArray(data14)) {
            if (data14.submissionId === void 0) {
              const err34 = { instancePath: instancePath + "/specArtifact", schemaPath: "#/definitions/GoalSnapshotSpecArtifactV1/required", keyword: "required", params: { missingProperty: "submissionId" }, message: "must have required property 'submissionId'" };
              if (vErrors === null) {
                vErrors = [err34];
              } else {
                vErrors.push(err34);
              }
              errors++;
            }
            if (data14.feature === void 0) {
              const err35 = { instancePath: instancePath + "/specArtifact", schemaPath: "#/definitions/GoalSnapshotSpecArtifactV1/required", keyword: "required", params: { missingProperty: "feature" }, message: "must have required property 'feature'" };
              if (vErrors === null) {
                vErrors = [err35];
              } else {
                vErrors.push(err35);
              }
              errors++;
            }
            if (data14.digest === void 0) {
              const err36 = { instancePath: instancePath + "/specArtifact", schemaPath: "#/definitions/GoalSnapshotSpecArtifactV1/required", keyword: "required", params: { missingProperty: "digest" }, message: "must have required property 'digest'" };
              if (vErrors === null) {
                vErrors = [err36];
              } else {
                vErrors.push(err36);
              }
              errors++;
            }
            if (data14.bytes === void 0) {
              const err37 = { instancePath: instancePath + "/specArtifact", schemaPath: "#/definitions/GoalSnapshotSpecArtifactV1/required", keyword: "required", params: { missingProperty: "bytes" }, message: "must have required property 'bytes'" };
              if (vErrors === null) {
                vErrors = [err37];
              } else {
                vErrors.push(err37);
              }
              errors++;
            }
            for (const key3 in data14) {
              if (!(key3 === "submissionId" || key3 === "feature" || key3 === "digest" || key3 === "bytes")) {
                const err38 = { instancePath: instancePath + "/specArtifact", schemaPath: "#/definitions/GoalSnapshotSpecArtifactV1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err38];
                } else {
                  vErrors.push(err38);
                }
                errors++;
              }
            }
            if (data14.submissionId !== void 0) {
              if (typeof data14.submissionId !== "string") {
                const err39 = { instancePath: instancePath + "/specArtifact/submissionId", schemaPath: "#/definitions/GoalSnapshotSpecArtifactV1/properties/submissionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err39];
                } else {
                  vErrors.push(err39);
                }
                errors++;
              }
            }
            if (data14.feature !== void 0) {
              if (typeof data14.feature !== "string") {
                const err40 = { instancePath: instancePath + "/specArtifact/feature", schemaPath: "#/definitions/GoalSnapshotSpecArtifactV1/properties/feature/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err40];
                } else {
                  vErrors.push(err40);
                }
                errors++;
              }
            }
            if (data14.digest !== void 0) {
              if (typeof data14.digest !== "string") {
                const err41 = { instancePath: instancePath + "/specArtifact/digest", schemaPath: "#/definitions/GoalSnapshotSpecArtifactV1/properties/digest/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err41];
                } else {
                  vErrors.push(err41);
                }
                errors++;
              }
            }
            if (data14.bytes !== void 0) {
              let data18 = data14.bytes;
              if (!(typeof data18 == "number" && isFinite(data18))) {
                const err42 = { instancePath: instancePath + "/specArtifact/bytes", schemaPath: "#/definitions/GoalSnapshotSpecArtifactV1/properties/bytes/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err42];
                } else {
                  vErrors.push(err42);
                }
                errors++;
              }
            }
          } else {
            const err43 = { instancePath: instancePath + "/specArtifact", schemaPath: "#/definitions/GoalSnapshotSpecArtifactV1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err43];
            } else {
              vErrors.push(err43);
            }
            errors++;
          }
        }
        if (data.stepCount !== void 0) {
          let data19 = data.stepCount;
          if (!(typeof data19 == "number" && isFinite(data19))) {
            const err44 = { instancePath: instancePath + "/stepCount", schemaPath: "#/properties/stepCount/type", keyword: "type", params: { type: "number" }, message: "must be number" };
            if (vErrors === null) {
              vErrors = [err44];
            } else {
              vErrors.push(err44);
            }
            errors++;
          }
        }
        if (data.exposedToolIds !== void 0) {
          let data20 = data.exposedToolIds;
          if (Array.isArray(data20)) {
            const len0 = data20.length;
            for (let i0 = 0; i0 < len0; i0++) {
              if (typeof data20[i0] !== "string") {
                const err45 = { instancePath: instancePath + "/exposedToolIds/" + i0, schemaPath: "#/properties/exposedToolIds/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err45];
                } else {
                  vErrors.push(err45);
                }
                errors++;
              }
            }
          } else {
            const err46 = { instancePath: instancePath + "/exposedToolIds", schemaPath: "#/properties/exposedToolIds/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err46];
            } else {
              vErrors.push(err46);
            }
            errors++;
          }
        }
        if (data.committedThroughSequence !== void 0) {
          let data22 = data.committedThroughSequence;
          if (!(typeof data22 == "number" && isFinite(data22))) {
            const err47 = { instancePath: instancePath + "/committedThroughSequence", schemaPath: "#/properties/committedThroughSequence/type", keyword: "type", params: { type: "number" }, message: "must be number" };
            if (vErrors === null) {
              vErrors = [err47];
            } else {
              vErrors.push(err47);
            }
            errors++;
          }
        }
        if (data.excludedFactSequences !== void 0) {
          let data23 = data.excludedFactSequences;
          if (Array.isArray(data23)) {
            const len1 = data23.length;
            for (let i1 = 0; i1 < len1; i1++) {
              let data24 = data23[i1];
              if (!(typeof data24 == "number" && isFinite(data24))) {
                const err48 = { instancePath: instancePath + "/excludedFactSequences/" + i1, schemaPath: "#/properties/excludedFactSequences/items/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err48];
                } else {
                  vErrors.push(err48);
                }
                errors++;
              }
            }
          } else {
            const err49 = { instancePath: instancePath + "/excludedFactSequences", schemaPath: "#/properties/excludedFactSequences/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err49];
            } else {
              vErrors.push(err49);
            }
            errors++;
          }
        }
        if (data.memoryRevision !== void 0) {
          let data25 = data.memoryRevision;
          if (data25 && typeof data25 == "object" && !Array.isArray(data25)) {
            if (data25.eventId === void 0) {
              const err50 = { instancePath: instancePath + "/memoryRevision", schemaPath: "#/definitions/GoalSnapshotMemoryRevisionV1/required", keyword: "required", params: { missingProperty: "eventId" }, message: "must have required property 'eventId'" };
              if (vErrors === null) {
                vErrors = [err50];
              } else {
                vErrors.push(err50);
              }
              errors++;
            }
            if (data25.sequence === void 0) {
              const err51 = { instancePath: instancePath + "/memoryRevision", schemaPath: "#/definitions/GoalSnapshotMemoryRevisionV1/required", keyword: "required", params: { missingProperty: "sequence" }, message: "must have required property 'sequence'" };
              if (vErrors === null) {
                vErrors = [err51];
              } else {
                vErrors.push(err51);
              }
              errors++;
            }
            for (const key4 in data25) {
              if (!(key4 === "eventId" || key4 === "sequence")) {
                const err52 = { instancePath: instancePath + "/memoryRevision", schemaPath: "#/definitions/GoalSnapshotMemoryRevisionV1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key4 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err52];
                } else {
                  vErrors.push(err52);
                }
                errors++;
              }
            }
            if (data25.eventId !== void 0) {
              if (typeof data25.eventId !== "string") {
                const err53 = { instancePath: instancePath + "/memoryRevision/eventId", schemaPath: "#/definitions/GoalSnapshotMemoryRevisionV1/properties/eventId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err53];
                } else {
                  vErrors.push(err53);
                }
                errors++;
              }
            }
            if (data25.sequence !== void 0) {
              let data27 = data25.sequence;
              if (!(typeof data27 == "number" && isFinite(data27))) {
                const err54 = { instancePath: instancePath + "/memoryRevision/sequence", schemaPath: "#/definitions/GoalSnapshotMemoryRevisionV1/properties/sequence/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err54];
                } else {
                  vErrors.push(err54);
                }
                errors++;
              }
            }
          } else {
            const err55 = { instancePath: instancePath + "/memoryRevision", schemaPath: "#/definitions/GoalSnapshotMemoryRevisionV1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err55];
            } else {
              vErrors.push(err55);
            }
            errors++;
          }
        }
        if (data.currentStage !== void 0) {
          if (!validate22(data.currentStage, { instancePath: instancePath + "/currentStage", parentData: data, parentDataProperty: "currentStage", rootData })) {
            vErrors = vErrors === null ? validate22.errors : vErrors.concat(validate22.errors);
            errors = vErrors.length;
          }
        }
        if (data.lastStep !== void 0) {
          if (!validate24(data.lastStep, { instancePath: instancePath + "/lastStep", parentData: data, parentDataProperty: "lastStep", rootData })) {
            vErrors = vErrors === null ? validate24.errors : vErrors.concat(validate24.errors);
            errors = vErrors.length;
          }
        }
        if (data.pendingAction !== void 0) {
          if (!validate46(data.pendingAction, { instancePath: instancePath + "/pendingAction", parentData: data, parentDataProperty: "pendingAction", rootData })) {
            vErrors = vErrors === null ? validate46.errors : vErrors.concat(validate46.errors);
            errors = vErrors.length;
          }
        }
        if (data.pendingActionBatch !== void 0) {
          if (!validate53(data.pendingActionBatch, { instancePath: instancePath + "/pendingActionBatch", parentData: data, parentDataProperty: "pendingActionBatch", rootData })) {
            vErrors = vErrors === null ? validate53.errors : vErrors.concat(validate53.errors);
            errors = vErrors.length;
          }
        }
        if (data.pendingProgram !== void 0) {
          if (!validate56(data.pendingProgram, { instancePath: instancePath + "/pendingProgram", parentData: data, parentDataProperty: "pendingProgram", rootData })) {
            vErrors = vErrors === null ? validate56.errors : vErrors.concat(validate56.errors);
            errors = vErrors.length;
          }
        }
        if (data.pendingInteraction !== void 0) {
          if (!validate59(data.pendingInteraction, { instancePath: instancePath + "/pendingInteraction", parentData: data, parentDataProperty: "pendingInteraction", rootData })) {
            vErrors = vErrors === null ? validate59.errors : vErrors.concat(validate59.errors);
            errors = vErrors.length;
          }
        }
        if (data.pendingThink !== void 0) {
          let data34 = data.pendingThink;
          if (data34 && typeof data34 == "object" && !Array.isArray(data34)) {
            if (data34.goalId === void 0) {
              const err56 = { instancePath: instancePath + "/pendingThink", schemaPath: "#/definitions/GoalSnapshotPendingThinkV1/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
              if (vErrors === null) {
                vErrors = [err56];
              } else {
                vErrors.push(err56);
              }
              errors++;
            }
            if (data34.runId === void 0) {
              const err57 = { instancePath: instancePath + "/pendingThink", schemaPath: "#/definitions/GoalSnapshotPendingThinkV1/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
              if (vErrors === null) {
                vErrors = [err57];
              } else {
                vErrors.push(err57);
              }
              errors++;
            }
            if (data34.stepOrdinal === void 0) {
              const err58 = { instancePath: instancePath + "/pendingThink", schemaPath: "#/definitions/GoalSnapshotPendingThinkV1/required", keyword: "required", params: { missingProperty: "stepOrdinal" }, message: "must have required property 'stepOrdinal'" };
              if (vErrors === null) {
                vErrors = [err58];
              } else {
                vErrors.push(err58);
              }
              errors++;
            }
            if (data34.executionUnitId === void 0) {
              const err59 = { instancePath: instancePath + "/pendingThink", schemaPath: "#/definitions/GoalSnapshotPendingThinkV1/required", keyword: "required", params: { missingProperty: "executionUnitId" }, message: "must have required property 'executionUnitId'" };
              if (vErrors === null) {
                vErrors = [err59];
              } else {
                vErrors.push(err59);
              }
              errors++;
            }
            if (data34.inputBoundary === void 0) {
              const err60 = { instancePath: instancePath + "/pendingThink", schemaPath: "#/definitions/GoalSnapshotPendingThinkV1/required", keyword: "required", params: { missingProperty: "inputBoundary" }, message: "must have required property 'inputBoundary'" };
              if (vErrors === null) {
                vErrors = [err60];
              } else {
                vErrors.push(err60);
              }
              errors++;
            }
            if (data34.latestThinkEventId === void 0) {
              const err61 = { instancePath: instancePath + "/pendingThink", schemaPath: "#/definitions/GoalSnapshotPendingThinkV1/required", keyword: "required", params: { missingProperty: "latestThinkEventId" }, message: "must have required property 'latestThinkEventId'" };
              if (vErrors === null) {
                vErrors = [err61];
              } else {
                vErrors.push(err61);
              }
              errors++;
            }
            for (const key5 in data34) {
              if (!(key5 === "goalId" || key5 === "runId" || key5 === "stepOrdinal" || key5 === "executionUnitId" || key5 === "inputBoundary" || key5 === "latestThinkEventId")) {
                const err62 = { instancePath: instancePath + "/pendingThink", schemaPath: "#/definitions/GoalSnapshotPendingThinkV1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key5 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err62];
                } else {
                  vErrors.push(err62);
                }
                errors++;
              }
            }
            if (data34.goalId !== void 0) {
              if (typeof data34.goalId !== "string") {
                const err63 = { instancePath: instancePath + "/pendingThink/goalId", schemaPath: "#/definitions/GoalSnapshotPendingThinkV1/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err63];
                } else {
                  vErrors.push(err63);
                }
                errors++;
              }
            }
            if (data34.runId !== void 0) {
              if (typeof data34.runId !== "string") {
                const err64 = { instancePath: instancePath + "/pendingThink/runId", schemaPath: "#/definitions/GoalSnapshotPendingThinkV1/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err64];
                } else {
                  vErrors.push(err64);
                }
                errors++;
              }
            }
            if (data34.stepOrdinal !== void 0) {
              let data37 = data34.stepOrdinal;
              if (!(typeof data37 == "number" && isFinite(data37))) {
                const err65 = { instancePath: instancePath + "/pendingThink/stepOrdinal", schemaPath: "#/definitions/GoalSnapshotPendingThinkV1/properties/stepOrdinal/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err65];
                } else {
                  vErrors.push(err65);
                }
                errors++;
              }
            }
            if (data34.executionUnitId !== void 0) {
              if (typeof data34.executionUnitId !== "string") {
                const err66 = { instancePath: instancePath + "/pendingThink/executionUnitId", schemaPath: "#/definitions/GoalSnapshotPendingThinkV1/properties/executionUnitId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err66];
                } else {
                  vErrors.push(err66);
                }
                errors++;
              }
            }
            if (data34.inputBoundary !== void 0) {
              if (typeof data34.inputBoundary !== "string") {
                const err67 = { instancePath: instancePath + "/pendingThink/inputBoundary", schemaPath: "#/definitions/GoalSnapshotPendingThinkV1/properties/inputBoundary/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err67];
                } else {
                  vErrors.push(err67);
                }
                errors++;
              }
            }
            if (data34.latestThinkEventId !== void 0) {
              if (typeof data34.latestThinkEventId !== "string") {
                const err68 = { instancePath: instancePath + "/pendingThink/latestThinkEventId", schemaPath: "#/definitions/GoalSnapshotPendingThinkV1/properties/latestThinkEventId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err68];
                } else {
                  vErrors.push(err68);
                }
                errors++;
              }
            }
          } else {
            const err69 = { instancePath: instancePath + "/pendingThink", schemaPath: "#/definitions/GoalSnapshotPendingThinkV1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err69];
            } else {
              vErrors.push(err69);
            }
            errors++;
          }
        }
        if (data.pendingModelRepair !== void 0) {
          let data41 = data.pendingModelRepair;
          if (data41 && typeof data41 == "object" && !Array.isArray(data41)) {
            if (data41.goalId === void 0) {
              const err70 = { instancePath: instancePath + "/pendingModelRepair", schemaPath: "#/definitions/GoalSnapshotPendingModelRepairV1/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
              if (vErrors === null) {
                vErrors = [err70];
              } else {
                vErrors.push(err70);
              }
              errors++;
            }
            if (data41.runId === void 0) {
              const err71 = { instancePath: instancePath + "/pendingModelRepair", schemaPath: "#/definitions/GoalSnapshotPendingModelRepairV1/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
              if (vErrors === null) {
                vErrors = [err71];
              } else {
                vErrors.push(err71);
              }
              errors++;
            }
            if (data41.stepOrdinal === void 0) {
              const err72 = { instancePath: instancePath + "/pendingModelRepair", schemaPath: "#/definitions/GoalSnapshotPendingModelRepairV1/required", keyword: "required", params: { missingProperty: "stepOrdinal" }, message: "must have required property 'stepOrdinal'" };
              if (vErrors === null) {
                vErrors = [err72];
              } else {
                vErrors.push(err72);
              }
              errors++;
            }
            if (data41.executionUnitId === void 0) {
              const err73 = { instancePath: instancePath + "/pendingModelRepair", schemaPath: "#/definitions/GoalSnapshotPendingModelRepairV1/required", keyword: "required", params: { missingProperty: "executionUnitId" }, message: "must have required property 'executionUnitId'" };
              if (vErrors === null) {
                vErrors = [err73];
              } else {
                vErrors.push(err73);
              }
              errors++;
            }
            if (data41.stage === void 0) {
              const err74 = { instancePath: instancePath + "/pendingModelRepair", schemaPath: "#/definitions/GoalSnapshotPendingModelRepairV1/required", keyword: "required", params: { missingProperty: "stage" }, message: "must have required property 'stage'" };
              if (vErrors === null) {
                vErrors = [err74];
              } else {
                vErrors.push(err74);
              }
              errors++;
            }
            if (data41.inputBoundary === void 0) {
              const err75 = { instancePath: instancePath + "/pendingModelRepair", schemaPath: "#/definitions/GoalSnapshotPendingModelRepairV1/required", keyword: "required", params: { missingProperty: "inputBoundary" }, message: "must have required property 'inputBoundary'" };
              if (vErrors === null) {
                vErrors = [err75];
              } else {
                vErrors.push(err75);
              }
              errors++;
            }
            if (data41.attemptsStarted === void 0) {
              const err76 = { instancePath: instancePath + "/pendingModelRepair", schemaPath: "#/definitions/GoalSnapshotPendingModelRepairV1/required", keyword: "required", params: { missingProperty: "attemptsStarted" }, message: "must have required property 'attemptsStarted'" };
              if (vErrors === null) {
                vErrors = [err76];
              } else {
                vErrors.push(err76);
              }
              errors++;
            }
            if (data41.latestAttemptEventId === void 0) {
              const err77 = { instancePath: instancePath + "/pendingModelRepair", schemaPath: "#/definitions/GoalSnapshotPendingModelRepairV1/required", keyword: "required", params: { missingProperty: "latestAttemptEventId" }, message: "must have required property 'latestAttemptEventId'" };
              if (vErrors === null) {
                vErrors = [err77];
              } else {
                vErrors.push(err77);
              }
              errors++;
            }
            for (const key6 in data41) {
              if (!func2.call(schema53.properties, key6)) {
                const err78 = { instancePath: instancePath + "/pendingModelRepair", schemaPath: "#/definitions/GoalSnapshotPendingModelRepairV1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key6 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err78];
                } else {
                  vErrors.push(err78);
                }
                errors++;
              }
            }
            if (data41.goalId !== void 0) {
              if (typeof data41.goalId !== "string") {
                const err79 = { instancePath: instancePath + "/pendingModelRepair/goalId", schemaPath: "#/definitions/GoalSnapshotPendingModelRepairV1/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err79];
                } else {
                  vErrors.push(err79);
                }
                errors++;
              }
            }
            if (data41.runId !== void 0) {
              if (typeof data41.runId !== "string") {
                const err80 = { instancePath: instancePath + "/pendingModelRepair/runId", schemaPath: "#/definitions/GoalSnapshotPendingModelRepairV1/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err80];
                } else {
                  vErrors.push(err80);
                }
                errors++;
              }
            }
            if (data41.stepOrdinal !== void 0) {
              let data44 = data41.stepOrdinal;
              if (!(typeof data44 == "number" && isFinite(data44))) {
                const err81 = { instancePath: instancePath + "/pendingModelRepair/stepOrdinal", schemaPath: "#/definitions/GoalSnapshotPendingModelRepairV1/properties/stepOrdinal/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err81];
                } else {
                  vErrors.push(err81);
                }
                errors++;
              }
            }
            if (data41.executionUnitId !== void 0) {
              if (typeof data41.executionUnitId !== "string") {
                const err82 = { instancePath: instancePath + "/pendingModelRepair/executionUnitId", schemaPath: "#/definitions/GoalSnapshotPendingModelRepairV1/properties/executionUnitId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err82];
                } else {
                  vErrors.push(err82);
                }
                errors++;
              }
            }
            if (data41.stage !== void 0) {
              let data46 = data41.stage;
              if (typeof data46 !== "string") {
                const err83 = { instancePath: instancePath + "/pendingModelRepair/stage", schemaPath: "#/definitions/GoalSnapshotPendingModelRepairV1/properties/stage/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err83];
                } else {
                  vErrors.push(err83);
                }
                errors++;
              }
              if (!(data46 === "decide" || data46 === "think")) {
                const err84 = { instancePath: instancePath + "/pendingModelRepair/stage", schemaPath: "#/definitions/GoalSnapshotPendingModelRepairV1/properties/stage/enum", keyword: "enum", params: { allowedValues: schema53.properties.stage.enum }, message: "must be equal to one of the allowed values" };
                if (vErrors === null) {
                  vErrors = [err84];
                } else {
                  vErrors.push(err84);
                }
                errors++;
              }
            }
            if (data41.inputBoundary !== void 0) {
              if (typeof data41.inputBoundary !== "string") {
                const err85 = { instancePath: instancePath + "/pendingModelRepair/inputBoundary", schemaPath: "#/definitions/GoalSnapshotPendingModelRepairV1/properties/inputBoundary/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err85];
                } else {
                  vErrors.push(err85);
                }
                errors++;
              }
            }
            if (data41.attemptsStarted !== void 0) {
              let data48 = data41.attemptsStarted;
              if (!(typeof data48 == "number" && isFinite(data48))) {
                const err86 = { instancePath: instancePath + "/pendingModelRepair/attemptsStarted", schemaPath: "#/definitions/GoalSnapshotPendingModelRepairV1/properties/attemptsStarted/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err86];
                } else {
                  vErrors.push(err86);
                }
                errors++;
              }
            }
            if (data41.continuationsStarted !== void 0) {
              let data49 = data41.continuationsStarted;
              if (!(typeof data49 == "number" && isFinite(data49))) {
                const err87 = { instancePath: instancePath + "/pendingModelRepair/continuationsStarted", schemaPath: "#/definitions/GoalSnapshotPendingModelRepairV1/properties/continuationsStarted/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err87];
                } else {
                  vErrors.push(err87);
                }
                errors++;
              }
            }
            if (data41.latestFailureClass !== void 0) {
              let data50 = data41.latestFailureClass;
              if (typeof data50 !== "string") {
                const err88 = { instancePath: instancePath + "/pendingModelRepair/latestFailureClass", schemaPath: "#/definitions/GoalSnapshotPendingModelRepairV1/properties/latestFailureClass/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err88];
                } else {
                  vErrors.push(err88);
                }
                errors++;
              }
              if (!(data50 === "non_advancing" || data50 === "protocol")) {
                const err89 = { instancePath: instancePath + "/pendingModelRepair/latestFailureClass", schemaPath: "#/definitions/GoalSnapshotPendingModelRepairV1/properties/latestFailureClass/enum", keyword: "enum", params: { allowedValues: schema53.properties.latestFailureClass.enum }, message: "must be equal to one of the allowed values" };
                if (vErrors === null) {
                  vErrors = [err89];
                } else {
                  vErrors.push(err89);
                }
                errors++;
              }
            }
            if (data41.latestAttemptEventId !== void 0) {
              if (typeof data41.latestAttemptEventId !== "string") {
                const err90 = { instancePath: instancePath + "/pendingModelRepair/latestAttemptEventId", schemaPath: "#/definitions/GoalSnapshotPendingModelRepairV1/properties/latestAttemptEventId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err90];
                } else {
                  vErrors.push(err90);
                }
                errors++;
              }
            }
            if (data41.latestFeedbackEventId !== void 0) {
              if (typeof data41.latestFeedbackEventId !== "string") {
                const err91 = { instancePath: instancePath + "/pendingModelRepair/latestFeedbackEventId", schemaPath: "#/definitions/GoalSnapshotPendingModelRepairV1/properties/latestFeedbackEventId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err91];
                } else {
                  vErrors.push(err91);
                }
                errors++;
              }
            }
            if (data41.thinkRequestId !== void 0) {
              if (typeof data41.thinkRequestId !== "string") {
                const err92 = { instancePath: instancePath + "/pendingModelRepair/thinkRequestId", schemaPath: "#/definitions/GoalSnapshotPendingModelRepairV1/properties/thinkRequestId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err92];
                } else {
                  vErrors.push(err92);
                }
                errors++;
              }
            }
          } else {
            const err93 = { instancePath: instancePath + "/pendingModelRepair", schemaPath: "#/definitions/GoalSnapshotPendingModelRepairV1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err93];
            } else {
              vErrors.push(err93);
            }
            errors++;
          }
        }
        if (data.steerInputs !== void 0) {
          let data54 = data.steerInputs;
          if (Array.isArray(data54)) {
            const len2 = data54.length;
            for (let i2 = 0; i2 < len2; i2++) {
              let data55 = data54[i2];
              const _errs119 = errors;
              let valid19 = false;
              const _errs120 = errors;
              if (data55 && typeof data55 == "object" && !Array.isArray(data55)) {
                if (data55.messageId === void 0) {
                  const err94 = { instancePath: instancePath + "/steerInputs/" + i2, schemaPath: "#/definitions/GoalSnapshotSteerInputV1/anyOf/0/required", keyword: "required", params: { missingProperty: "messageId" }, message: "must have required property 'messageId'" };
                  if (vErrors === null) {
                    vErrors = [err94];
                  } else {
                    vErrors.push(err94);
                  }
                  errors++;
                }
                if (data55.status === void 0) {
                  const err95 = { instancePath: instancePath + "/steerInputs/" + i2, schemaPath: "#/definitions/GoalSnapshotSteerInputV1/anyOf/0/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
                  if (vErrors === null) {
                    vErrors = [err95];
                  } else {
                    vErrors.push(err95);
                  }
                  errors++;
                }
                if (data55.content === void 0) {
                  const err96 = { instancePath: instancePath + "/steerInputs/" + i2, schemaPath: "#/definitions/GoalSnapshotSteerInputV1/anyOf/0/required", keyword: "required", params: { missingProperty: "content" }, message: "must have required property 'content'" };
                  if (vErrors === null) {
                    vErrors = [err96];
                  } else {
                    vErrors.push(err96);
                  }
                  errors++;
                }
                for (const key7 in data55) {
                  if (!(key7 === "messageId" || key7 === "status" || key7 === "content")) {
                    const err97 = { instancePath: instancePath + "/steerInputs/" + i2, schemaPath: "#/definitions/GoalSnapshotSteerInputV1/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key7 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err97];
                    } else {
                      vErrors.push(err97);
                    }
                    errors++;
                  }
                }
                if (data55.messageId !== void 0) {
                  if (typeof data55.messageId !== "string") {
                    const err98 = { instancePath: instancePath + "/steerInputs/" + i2 + "/messageId", schemaPath: "#/definitions/GoalSnapshotSteerInputV1/anyOf/0/properties/messageId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err98];
                    } else {
                      vErrors.push(err98);
                    }
                    errors++;
                  }
                }
                if (data55.status !== void 0) {
                  let data57 = data55.status;
                  if (typeof data57 !== "string") {
                    const err99 = { instancePath: instancePath + "/steerInputs/" + i2 + "/status", schemaPath: "#/definitions/GoalSnapshotSteerInputV1/anyOf/0/properties/status/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err99];
                    } else {
                      vErrors.push(err99);
                    }
                    errors++;
                  }
                  if ("pending" !== data57) {
                    const err100 = { instancePath: instancePath + "/steerInputs/" + i2 + "/status", schemaPath: "#/definitions/GoalSnapshotSteerInputV1/anyOf/0/properties/status/const", keyword: "const", params: { allowedValue: "pending" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err100];
                    } else {
                      vErrors.push(err100);
                    }
                    errors++;
                  }
                }
                if (data55.content !== void 0) {
                  if (typeof data55.content !== "string") {
                    const err101 = { instancePath: instancePath + "/steerInputs/" + i2 + "/content", schemaPath: "#/definitions/GoalSnapshotSteerInputV1/anyOf/0/properties/content/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err101];
                    } else {
                      vErrors.push(err101);
                    }
                    errors++;
                  }
                }
              } else {
                const err102 = { instancePath: instancePath + "/steerInputs/" + i2, schemaPath: "#/definitions/GoalSnapshotSteerInputV1/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err102];
                } else {
                  vErrors.push(err102);
                }
                errors++;
              }
              var _valid0 = _errs120 === errors;
              valid19 = valid19 || _valid0;
              if (!valid19) {
                const _errs129 = errors;
                if (data55 && typeof data55 == "object" && !Array.isArray(data55)) {
                  if (data55.messageId === void 0) {
                    const err103 = { instancePath: instancePath + "/steerInputs/" + i2, schemaPath: "#/definitions/GoalSnapshotSteerInputV1/anyOf/1/required", keyword: "required", params: { missingProperty: "messageId" }, message: "must have required property 'messageId'" };
                    if (vErrors === null) {
                      vErrors = [err103];
                    } else {
                      vErrors.push(err103);
                    }
                    errors++;
                  }
                  if (data55.status === void 0) {
                    const err104 = { instancePath: instancePath + "/steerInputs/" + i2, schemaPath: "#/definitions/GoalSnapshotSteerInputV1/anyOf/1/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
                    if (vErrors === null) {
                      vErrors = [err104];
                    } else {
                      vErrors.push(err104);
                    }
                    errors++;
                  }
                  if (data55.messageIndex === void 0) {
                    const err105 = { instancePath: instancePath + "/steerInputs/" + i2, schemaPath: "#/definitions/GoalSnapshotSteerInputV1/anyOf/1/required", keyword: "required", params: { missingProperty: "messageIndex" }, message: "must have required property 'messageIndex'" };
                    if (vErrors === null) {
                      vErrors = [err105];
                    } else {
                      vErrors.push(err105);
                    }
                    errors++;
                  }
                  for (const key8 in data55) {
                    if (!(key8 === "messageId" || key8 === "status" || key8 === "messageIndex")) {
                      const err106 = { instancePath: instancePath + "/steerInputs/" + i2, schemaPath: "#/definitions/GoalSnapshotSteerInputV1/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key8 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err106];
                      } else {
                        vErrors.push(err106);
                      }
                      errors++;
                    }
                  }
                  if (data55.messageId !== void 0) {
                    if (typeof data55.messageId !== "string") {
                      const err107 = { instancePath: instancePath + "/steerInputs/" + i2 + "/messageId", schemaPath: "#/definitions/GoalSnapshotSteerInputV1/anyOf/1/properties/messageId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err107];
                      } else {
                        vErrors.push(err107);
                      }
                      errors++;
                    }
                  }
                  if (data55.status !== void 0) {
                    let data60 = data55.status;
                    if (typeof data60 !== "string") {
                      const err108 = { instancePath: instancePath + "/steerInputs/" + i2 + "/status", schemaPath: "#/definitions/GoalSnapshotSteerInputV1/anyOf/1/properties/status/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err108];
                      } else {
                        vErrors.push(err108);
                      }
                      errors++;
                    }
                    if ("applied" !== data60) {
                      const err109 = { instancePath: instancePath + "/steerInputs/" + i2 + "/status", schemaPath: "#/definitions/GoalSnapshotSteerInputV1/anyOf/1/properties/status/const", keyword: "const", params: { allowedValue: "applied" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err109];
                      } else {
                        vErrors.push(err109);
                      }
                      errors++;
                    }
                  }
                  if (data55.messageIndex !== void 0) {
                    let data61 = data55.messageIndex;
                    if (!(typeof data61 == "number" && isFinite(data61))) {
                      const err110 = { instancePath: instancePath + "/steerInputs/" + i2 + "/messageIndex", schemaPath: "#/definitions/GoalSnapshotSteerInputV1/anyOf/1/properties/messageIndex/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                      if (vErrors === null) {
                        vErrors = [err110];
                      } else {
                        vErrors.push(err110);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err111 = { instancePath: instancePath + "/steerInputs/" + i2, schemaPath: "#/definitions/GoalSnapshotSteerInputV1/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err111];
                  } else {
                    vErrors.push(err111);
                  }
                  errors++;
                }
                var _valid0 = _errs129 === errors;
                valid19 = valid19 || _valid0;
              }
              if (!valid19) {
                const err112 = { instancePath: instancePath + "/steerInputs/" + i2, schemaPath: "#/definitions/GoalSnapshotSteerInputV1/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                if (vErrors === null) {
                  vErrors = [err112];
                } else {
                  vErrors.push(err112);
                }
                errors++;
              } else {
                errors = _errs119;
                if (vErrors !== null) {
                  if (_errs119) {
                    vErrors.length = _errs119;
                  } else {
                    vErrors = null;
                  }
                }
              }
            }
          } else {
            const err113 = { instancePath: instancePath + "/steerInputs", schemaPath: "#/properties/steerInputs/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err113];
            } else {
              vErrors.push(err113);
            }
            errors++;
          }
        }
        if (data.interruption !== void 0) {
          if (!validate63(data.interruption, { instancePath: instancePath + "/interruption", parentData: data, parentDataProperty: "interruption", rootData })) {
            vErrors = vErrors === null ? validate63.errors : vErrors.concat(validate63.errors);
            errors = vErrors.length;
          }
        }
        if (data.stopReason !== void 0) {
          let data63 = data.stopReason;
          const _errs141 = errors;
          let valid23 = false;
          const _errs142 = errors;
          if (data63 && typeof data63 == "object" && !Array.isArray(data63)) {
            if (data63.kind === void 0) {
              const err114 = { instancePath: instancePath + "/stopReason", schemaPath: "#/definitions/GoalSnapshotStopReasonV1/anyOf/0/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
              if (vErrors === null) {
                vErrors = [err114];
              } else {
                vErrors.push(err114);
              }
              errors++;
            }
            for (const key9 in data63) {
              if (!(key9 === "kind")) {
                const err115 = { instancePath: instancePath + "/stopReason", schemaPath: "#/definitions/GoalSnapshotStopReasonV1/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key9 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err115];
                } else {
                  vErrors.push(err115);
                }
                errors++;
              }
            }
            if (data63.kind !== void 0) {
              let data64 = data63.kind;
              if (typeof data64 !== "string") {
                const err116 = { instancePath: instancePath + "/stopReason/kind", schemaPath: "#/definitions/GoalSnapshotStopReasonV1/anyOf/0/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err116];
                } else {
                  vErrors.push(err116);
                }
                errors++;
              }
              if ("max_steps_exceeded" !== data64) {
                const err117 = { instancePath: instancePath + "/stopReason/kind", schemaPath: "#/definitions/GoalSnapshotStopReasonV1/anyOf/0/properties/kind/const", keyword: "const", params: { allowedValue: "max_steps_exceeded" }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err117];
                } else {
                  vErrors.push(err117);
                }
                errors++;
              }
            }
          } else {
            const err118 = { instancePath: instancePath + "/stopReason", schemaPath: "#/definitions/GoalSnapshotStopReasonV1/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err118];
            } else {
              vErrors.push(err118);
            }
            errors++;
          }
          var _valid1 = _errs142 === errors;
          valid23 = valid23 || _valid1;
          if (!valid23) {
            const _errs147 = errors;
            if (data63 && typeof data63 == "object" && !Array.isArray(data63)) {
              if (data63.kind === void 0) {
                const err119 = { instancePath: instancePath + "/stopReason", schemaPath: "#/definitions/GoalSnapshotStopReasonV1/anyOf/1/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                if (vErrors === null) {
                  vErrors = [err119];
                } else {
                  vErrors.push(err119);
                }
                errors++;
              }
              if (data63.code === void 0) {
                const err120 = { instancePath: instancePath + "/stopReason", schemaPath: "#/definitions/GoalSnapshotStopReasonV1/anyOf/1/required", keyword: "required", params: { missingProperty: "code" }, message: "must have required property 'code'" };
                if (vErrors === null) {
                  vErrors = [err120];
                } else {
                  vErrors.push(err120);
                }
                errors++;
              }
              if (data63.message === void 0) {
                const err121 = { instancePath: instancePath + "/stopReason", schemaPath: "#/definitions/GoalSnapshotStopReasonV1/anyOf/1/required", keyword: "required", params: { missingProperty: "message" }, message: "must have required property 'message'" };
                if (vErrors === null) {
                  vErrors = [err121];
                } else {
                  vErrors.push(err121);
                }
                errors++;
              }
              for (const key10 in data63) {
                if (!(key10 === "kind" || key10 === "code" || key10 === "message")) {
                  const err122 = { instancePath: instancePath + "/stopReason", schemaPath: "#/definitions/GoalSnapshotStopReasonV1/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key10 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err122];
                  } else {
                    vErrors.push(err122);
                  }
                  errors++;
                }
              }
              if (data63.kind !== void 0) {
                let data65 = data63.kind;
                if (typeof data65 !== "string") {
                  const err123 = { instancePath: instancePath + "/stopReason/kind", schemaPath: "#/definitions/GoalSnapshotStopReasonV1/anyOf/1/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err123];
                  } else {
                    vErrors.push(err123);
                  }
                  errors++;
                }
                if ("execution_error" !== data65) {
                  const err124 = { instancePath: instancePath + "/stopReason/kind", schemaPath: "#/definitions/GoalSnapshotStopReasonV1/anyOf/1/properties/kind/const", keyword: "const", params: { allowedValue: "execution_error" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err124];
                  } else {
                    vErrors.push(err124);
                  }
                  errors++;
                }
              }
              if (data63.code !== void 0) {
                let data66 = data63.code;
                if (typeof data66 !== "string") {
                  const err125 = { instancePath: instancePath + "/stopReason/code", schemaPath: "#/definitions/GoalSnapshotStopReasonV1/anyOf/1/properties/code/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err125];
                  } else {
                    vErrors.push(err125);
                  }
                  errors++;
                }
                if (!(data66 === "TOOL_NOT_AUTHORIZED" || data66 === "TOOL_NOT_FOUND" || data66 === "INVALID_TOOL_INPUT" || data66 === "INVALID_MEMORY_PATCH" || data66 === "INVALID_AGENT_DECISION" || data66 === "MODEL_REQUEST_FAILED" || data66 === "CONTEXT_WINDOW_EXCEEDED" || data66 === "CONTEXT_WINDOW_RECOVERY_FAILED" || data66 === "CONTEXT_ASSEMBLY_FAILED" || data66 === "TOOL_EXECUTION_ERROR" || data66 === "SPEC_WRITING_UNAVAILABLE" || data66 === "SPEC_ARTIFACT_CONFLICT")) {
                  const err126 = { instancePath: instancePath + "/stopReason/code", schemaPath: "#/definitions/GoalSnapshotStopReasonV1/anyOf/1/properties/code/enum", keyword: "enum", params: { allowedValues: schema56.anyOf[1].properties.code.enum }, message: "must be equal to one of the allowed values" };
                  if (vErrors === null) {
                    vErrors = [err126];
                  } else {
                    vErrors.push(err126);
                  }
                  errors++;
                }
              }
              if (data63.message !== void 0) {
                if (typeof data63.message !== "string") {
                  const err127 = { instancePath: instancePath + "/stopReason/message", schemaPath: "#/definitions/GoalSnapshotStopReasonV1/anyOf/1/properties/message/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err127];
                  } else {
                    vErrors.push(err127);
                  }
                  errors++;
                }
              }
            } else {
              const err128 = { instancePath: instancePath + "/stopReason", schemaPath: "#/definitions/GoalSnapshotStopReasonV1/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err128];
              } else {
                vErrors.push(err128);
              }
              errors++;
            }
            var _valid1 = _errs147 === errors;
            valid23 = valid23 || _valid1;
          }
          if (!valid23) {
            const err129 = { instancePath: instancePath + "/stopReason", schemaPath: "#/definitions/GoalSnapshotStopReasonV1/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
            if (vErrors === null) {
              vErrors = [err129];
            } else {
              vErrors.push(err129);
            }
            errors++;
          } else {
            errors = _errs141;
            if (vErrors !== null) {
              if (_errs141) {
                vErrors.length = _errs141;
              } else {
                vErrors = null;
              }
            }
          }
        }
        if (data.contextEpoch !== void 0) {
          let data68 = data.contextEpoch;
          if (data68 && typeof data68 == "object" && !Array.isArray(data68)) {
            if (data68.version === void 0) {
              const err130 = { instancePath: instancePath + "/contextEpoch", schemaPath: "#/definitions/GoalSnapshotContextEpochV1/required", keyword: "required", params: { missingProperty: "version" }, message: "must have required property 'version'" };
              if (vErrors === null) {
                vErrors = [err130];
              } else {
                vErrors.push(err130);
              }
              errors++;
            }
            if (data68.number === void 0) {
              const err131 = { instancePath: instancePath + "/contextEpoch", schemaPath: "#/definitions/GoalSnapshotContextEpochV1/required", keyword: "required", params: { missingProperty: "number" }, message: "must have required property 'number'" };
              if (vErrors === null) {
                vErrors = [err131];
              } else {
                vErrors.push(err131);
              }
              errors++;
            }
            if (data68.conversationStartIndex === void 0) {
              const err132 = { instancePath: instancePath + "/contextEpoch", schemaPath: "#/definitions/GoalSnapshotContextEpochV1/required", keyword: "required", params: { missingProperty: "conversationStartIndex" }, message: "must have required property 'conversationStartIndex'" };
              if (vErrors === null) {
                vErrors = [err132];
              } else {
                vErrors.push(err132);
              }
              errors++;
            }
            if (data68.openedAtSequence === void 0) {
              const err133 = { instancePath: instancePath + "/contextEpoch", schemaPath: "#/definitions/GoalSnapshotContextEpochV1/required", keyword: "required", params: { missingProperty: "openedAtSequence" }, message: "must have required property 'openedAtSequence'" };
              if (vErrors === null) {
                vErrors = [err133];
              } else {
                vErrors.push(err133);
              }
              errors++;
            }
            for (const key11 in data68) {
              if (!(key11 === "version" || key11 === "number" || key11 === "conversationStartIndex" || key11 === "openedAtSequence" || key11 === "originRunId" || key11 === "originOpenedAtSequence" || key11 === "compactionSourceRunId")) {
                const err134 = { instancePath: instancePath + "/contextEpoch", schemaPath: "#/definitions/GoalSnapshotContextEpochV1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key11 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err134];
                } else {
                  vErrors.push(err134);
                }
                errors++;
              }
            }
            if (data68.version !== void 0) {
              let data69 = data68.version;
              if (!(typeof data69 == "number" && isFinite(data69))) {
                const err135 = { instancePath: instancePath + "/contextEpoch/version", schemaPath: "#/definitions/GoalSnapshotContextEpochV1/properties/version/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err135];
                } else {
                  vErrors.push(err135);
                }
                errors++;
              }
              if (1 !== data69) {
                const err136 = { instancePath: instancePath + "/contextEpoch/version", schemaPath: "#/definitions/GoalSnapshotContextEpochV1/properties/version/const", keyword: "const", params: { allowedValue: 1 }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err136];
                } else {
                  vErrors.push(err136);
                }
                errors++;
              }
            }
            if (data68.number !== void 0) {
              let data70 = data68.number;
              if (!(typeof data70 == "number" && isFinite(data70))) {
                const err137 = { instancePath: instancePath + "/contextEpoch/number", schemaPath: "#/definitions/GoalSnapshotContextEpochV1/properties/number/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err137];
                } else {
                  vErrors.push(err137);
                }
                errors++;
              }
            }
            if (data68.conversationStartIndex !== void 0) {
              let data71 = data68.conversationStartIndex;
              if (!(typeof data71 == "number" && isFinite(data71))) {
                const err138 = { instancePath: instancePath + "/contextEpoch/conversationStartIndex", schemaPath: "#/definitions/GoalSnapshotContextEpochV1/properties/conversationStartIndex/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err138];
                } else {
                  vErrors.push(err138);
                }
                errors++;
              }
            }
            if (data68.openedAtSequence !== void 0) {
              let data72 = data68.openedAtSequence;
              if (!(typeof data72 == "number" && isFinite(data72))) {
                const err139 = { instancePath: instancePath + "/contextEpoch/openedAtSequence", schemaPath: "#/definitions/GoalSnapshotContextEpochV1/properties/openedAtSequence/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err139];
                } else {
                  vErrors.push(err139);
                }
                errors++;
              }
            }
            if (data68.originRunId !== void 0) {
              let data73 = data68.originRunId;
              if (typeof data73 === "string") {
                if (func5(data73) < 1) {
                  const err140 = { instancePath: instancePath + "/contextEpoch/originRunId", schemaPath: "#/definitions/GoalSnapshotContextEpochV1/properties/originRunId/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                  if (vErrors === null) {
                    vErrors = [err140];
                  } else {
                    vErrors.push(err140);
                  }
                  errors++;
                }
              } else {
                const err141 = { instancePath: instancePath + "/contextEpoch/originRunId", schemaPath: "#/definitions/GoalSnapshotContextEpochV1/properties/originRunId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err141];
                } else {
                  vErrors.push(err141);
                }
                errors++;
              }
            }
            if (data68.originOpenedAtSequence !== void 0) {
              let data74 = data68.originOpenedAtSequence;
              if (!(typeof data74 == "number" && isFinite(data74))) {
                const err142 = { instancePath: instancePath + "/contextEpoch/originOpenedAtSequence", schemaPath: "#/definitions/GoalSnapshotContextEpochV1/properties/originOpenedAtSequence/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err142];
                } else {
                  vErrors.push(err142);
                }
                errors++;
              }
            }
            if (data68.compactionSourceRunId !== void 0) {
              let data75 = data68.compactionSourceRunId;
              if (typeof data75 === "string") {
                if (func5(data75) < 1) {
                  const err143 = { instancePath: instancePath + "/contextEpoch/compactionSourceRunId", schemaPath: "#/definitions/GoalSnapshotContextEpochV1/properties/compactionSourceRunId/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                  if (vErrors === null) {
                    vErrors = [err143];
                  } else {
                    vErrors.push(err143);
                  }
                  errors++;
                }
              } else {
                const err144 = { instancePath: instancePath + "/contextEpoch/compactionSourceRunId", schemaPath: "#/definitions/GoalSnapshotContextEpochV1/properties/compactionSourceRunId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err144];
                } else {
                  vErrors.push(err144);
                }
                errors++;
              }
            }
          } else {
            const err145 = { instancePath: instancePath + "/contextEpoch", schemaPath: "#/definitions/GoalSnapshotContextEpochV1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err145];
            } else {
              vErrors.push(err145);
            }
            errors++;
          }
        }
      } else {
        const err146 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err146];
        } else {
          vErrors.push(err146);
        }
        errors++;
      }
      validate21.errors = vErrors;
      return errors === 0;
    }
    var schema60 = { "type": "object", "properties": { "id": { "type": "string" }, "content": { "type": "string" }, "position": { "type": "number" }, "status": { "type": "string", "enum": ["pending", "in_progress", "completed", "cancelled"] } }, "required": ["id", "content", "position", "status"], "additionalProperties": false, "description": "Snapshot \u4E2D\u7684 GoalPlan Todo\u3002" };
    function validate67(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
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
          if (!(typeof data0 == "number" && isFinite(data0))) {
            const err3 = { instancePath: instancePath + "/revision", schemaPath: "#/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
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
                  const err4 = { instancePath: instancePath + "/items/" + i0, schemaPath: "#/definitions/GoalSnapshotGoalPlanItemV1/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                  if (vErrors === null) {
                    vErrors = [err4];
                  } else {
                    vErrors.push(err4);
                  }
                  errors++;
                }
                if (data2.content === void 0) {
                  const err5 = { instancePath: instancePath + "/items/" + i0, schemaPath: "#/definitions/GoalSnapshotGoalPlanItemV1/required", keyword: "required", params: { missingProperty: "content" }, message: "must have required property 'content'" };
                  if (vErrors === null) {
                    vErrors = [err5];
                  } else {
                    vErrors.push(err5);
                  }
                  errors++;
                }
                if (data2.position === void 0) {
                  const err6 = { instancePath: instancePath + "/items/" + i0, schemaPath: "#/definitions/GoalSnapshotGoalPlanItemV1/required", keyword: "required", params: { missingProperty: "position" }, message: "must have required property 'position'" };
                  if (vErrors === null) {
                    vErrors = [err6];
                  } else {
                    vErrors.push(err6);
                  }
                  errors++;
                }
                if (data2.status === void 0) {
                  const err7 = { instancePath: instancePath + "/items/" + i0, schemaPath: "#/definitions/GoalSnapshotGoalPlanItemV1/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
                  if (vErrors === null) {
                    vErrors = [err7];
                  } else {
                    vErrors.push(err7);
                  }
                  errors++;
                }
                for (const key1 in data2) {
                  if (!(key1 === "id" || key1 === "content" || key1 === "position" || key1 === "status")) {
                    const err8 = { instancePath: instancePath + "/items/" + i0, schemaPath: "#/definitions/GoalSnapshotGoalPlanItemV1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err8];
                    } else {
                      vErrors.push(err8);
                    }
                    errors++;
                  }
                }
                if (data2.id !== void 0) {
                  if (typeof data2.id !== "string") {
                    const err9 = { instancePath: instancePath + "/items/" + i0 + "/id", schemaPath: "#/definitions/GoalSnapshotGoalPlanItemV1/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err9];
                    } else {
                      vErrors.push(err9);
                    }
                    errors++;
                  }
                }
                if (data2.content !== void 0) {
                  if (typeof data2.content !== "string") {
                    const err10 = { instancePath: instancePath + "/items/" + i0 + "/content", schemaPath: "#/definitions/GoalSnapshotGoalPlanItemV1/properties/content/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err10];
                    } else {
                      vErrors.push(err10);
                    }
                    errors++;
                  }
                }
                if (data2.position !== void 0) {
                  let data5 = data2.position;
                  if (!(typeof data5 == "number" && isFinite(data5))) {
                    const err11 = { instancePath: instancePath + "/items/" + i0 + "/position", schemaPath: "#/definitions/GoalSnapshotGoalPlanItemV1/properties/position/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err11];
                    } else {
                      vErrors.push(err11);
                    }
                    errors++;
                  }
                }
                if (data2.status !== void 0) {
                  let data6 = data2.status;
                  if (typeof data6 !== "string") {
                    const err12 = { instancePath: instancePath + "/items/" + i0 + "/status", schemaPath: "#/definitions/GoalSnapshotGoalPlanItemV1/properties/status/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err12];
                    } else {
                      vErrors.push(err12);
                    }
                    errors++;
                  }
                  if (!(data6 === "pending" || data6 === "in_progress" || data6 === "completed" || data6 === "cancelled")) {
                    const err13 = { instancePath: instancePath + "/items/" + i0 + "/status", schemaPath: "#/definitions/GoalSnapshotGoalPlanItemV1/properties/status/enum", keyword: "enum", params: { allowedValues: schema60.properties.status.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err13];
                    } else {
                      vErrors.push(err13);
                    }
                    errors++;
                  }
                }
              } else {
                const err14 = { instancePath: instancePath + "/items/" + i0, schemaPath: "#/definitions/GoalSnapshotGoalPlanItemV1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err14];
                } else {
                  vErrors.push(err14);
                }
                errors++;
              }
            }
          } else {
            const err15 = { instancePath: instancePath + "/items", schemaPath: "#/properties/items/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err15];
            } else {
              vErrors.push(err15);
            }
            errors++;
          }
        }
      } else {
        const err16 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err16];
        } else {
          vErrors.push(err16);
        }
        errors++;
      }
      validate67.errors = vErrors;
      return errors === 0;
    }
    var schema61 = { "type": "object", "properties": { "runId": { "type": "string", "description": "\u5DF2\u5F52\u6863 Run \u7684\u7A33\u5B9A\u8EAB\u4EFD\u3002" }, "status": { "type": "string", "enum": ["completed", "failed", "cancelled"], "description": "\u5DF2\u5F52\u6863 Run \u7684\u771F\u5B9E\u7EC8\u6001\u3002" }, "stepCount": { "type": "number", "description": "\u5F52\u6863\u65F6\u5DF2\u63D0\u4EA4\u7684 Step \u6570\u91CF\u3002" }, "committedThroughSequence": { "type": "number", "description": "\u8BE5 Run \u7684\u8F68\u8FF9\u53EF\u89C1\u8FB9\u754C\u3002" }, "excludedFactSequences": { "type": "array", "items": { "type": "number" }, "description": "\u5DF2\u5199\u5165 Trajectory \u4F46\u88AB\u66F4\u665A\u51B3\u5B9A\u653E\u5F03\u7684\u4E8B\u5B9E\u5E8F\u53F7\u3002" }, "messageRange": { "type": "object", "properties": { "start": { "type": "number" }, "end": { "type": "number" } }, "required": ["start", "end"], "additionalProperties": false, "description": "\u8BE5 Run \u5728 Goal \u6D88\u606F\u6570\u7EC4\u4E2D\u7684\u534A\u5F00\u533A\u95F4\u3002" }, "continuation": { "type": "object", "properties": { "messageId": { "type": "string" }, "content": { "type": "string" }, "nextRunId": { "type": "string" } }, "required": ["messageId", "content", "nextRunId"], "additionalProperties": false, "description": "\u6D4F\u89C8\u5668\u7EED\u5199\u7684\u6301\u4E45\u5316\u5E42\u7B49\u6536\u636E\u3002" }, "architectureProposalDismissed": { "type": "boolean", "const": true, "description": "\u8BE5 Run \u5DF2\u63D0\u4EA4\u7684 Spec Mode \u8349\u6848\u5F15\u7528\u3002" }, "specArtifact": { "$ref": "#/definitions/GoalSnapshotSpecArtifactV1" } }, "required": ["runId", "status", "stepCount", "committedThroughSequence", "messageRange"], "additionalProperties": false, "description": "Snapshot \u4E2D\u5DF2\u5F52\u6863 Run \u7684\u6700\u5C0F\u5386\u53F2\u6458\u8981\u3002" };
    function validate69(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.runId === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.status === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.stepCount === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "stepCount" }, message: "must have required property 'stepCount'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.committedThroughSequence === void 0) {
          const err3 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "committedThroughSequence" }, message: "must have required property 'committedThroughSequence'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        if (data.messageRange === void 0) {
          const err4 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "messageRange" }, message: "must have required property 'messageRange'" };
          if (vErrors === null) {
            vErrors = [err4];
          } else {
            vErrors.push(err4);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!func2.call(schema61.properties, key0)) {
            const err5 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
        if (data.runId !== void 0) {
          if (typeof data.runId !== "string") {
            const err6 = { instancePath: instancePath + "/runId", schemaPath: "#/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
        }
        if (data.status !== void 0) {
          let data1 = data.status;
          if (typeof data1 !== "string") {
            const err7 = { instancePath: instancePath + "/status", schemaPath: "#/properties/status/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
          if (!(data1 === "completed" || data1 === "failed" || data1 === "cancelled")) {
            const err8 = { instancePath: instancePath + "/status", schemaPath: "#/properties/status/enum", keyword: "enum", params: { allowedValues: schema61.properties.status.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
        }
        if (data.stepCount !== void 0) {
          let data2 = data.stepCount;
          if (!(typeof data2 == "number" && isFinite(data2))) {
            const err9 = { instancePath: instancePath + "/stepCount", schemaPath: "#/properties/stepCount/type", keyword: "type", params: { type: "number" }, message: "must be number" };
            if (vErrors === null) {
              vErrors = [err9];
            } else {
              vErrors.push(err9);
            }
            errors++;
          }
        }
        if (data.committedThroughSequence !== void 0) {
          let data3 = data.committedThroughSequence;
          if (!(typeof data3 == "number" && isFinite(data3))) {
            const err10 = { instancePath: instancePath + "/committedThroughSequence", schemaPath: "#/properties/committedThroughSequence/type", keyword: "type", params: { type: "number" }, message: "must be number" };
            if (vErrors === null) {
              vErrors = [err10];
            } else {
              vErrors.push(err10);
            }
            errors++;
          }
        }
        if (data.excludedFactSequences !== void 0) {
          let data4 = data.excludedFactSequences;
          if (Array.isArray(data4)) {
            const len0 = data4.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data5 = data4[i0];
              if (!(typeof data5 == "number" && isFinite(data5))) {
                const err11 = { instancePath: instancePath + "/excludedFactSequences/" + i0, schemaPath: "#/properties/excludedFactSequences/items/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err11];
                } else {
                  vErrors.push(err11);
                }
                errors++;
              }
            }
          } else {
            const err12 = { instancePath: instancePath + "/excludedFactSequences", schemaPath: "#/properties/excludedFactSequences/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err12];
            } else {
              vErrors.push(err12);
            }
            errors++;
          }
        }
        if (data.messageRange !== void 0) {
          let data6 = data.messageRange;
          if (data6 && typeof data6 == "object" && !Array.isArray(data6)) {
            if (data6.start === void 0) {
              const err13 = { instancePath: instancePath + "/messageRange", schemaPath: "#/properties/messageRange/required", keyword: "required", params: { missingProperty: "start" }, message: "must have required property 'start'" };
              if (vErrors === null) {
                vErrors = [err13];
              } else {
                vErrors.push(err13);
              }
              errors++;
            }
            if (data6.end === void 0) {
              const err14 = { instancePath: instancePath + "/messageRange", schemaPath: "#/properties/messageRange/required", keyword: "required", params: { missingProperty: "end" }, message: "must have required property 'end'" };
              if (vErrors === null) {
                vErrors = [err14];
              } else {
                vErrors.push(err14);
              }
              errors++;
            }
            for (const key1 in data6) {
              if (!(key1 === "start" || key1 === "end")) {
                const err15 = { instancePath: instancePath + "/messageRange", schemaPath: "#/properties/messageRange/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err15];
                } else {
                  vErrors.push(err15);
                }
                errors++;
              }
            }
            if (data6.start !== void 0) {
              let data7 = data6.start;
              if (!(typeof data7 == "number" && isFinite(data7))) {
                const err16 = { instancePath: instancePath + "/messageRange/start", schemaPath: "#/properties/messageRange/properties/start/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err16];
                } else {
                  vErrors.push(err16);
                }
                errors++;
              }
            }
            if (data6.end !== void 0) {
              let data8 = data6.end;
              if (!(typeof data8 == "number" && isFinite(data8))) {
                const err17 = { instancePath: instancePath + "/messageRange/end", schemaPath: "#/properties/messageRange/properties/end/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err17];
                } else {
                  vErrors.push(err17);
                }
                errors++;
              }
            }
          } else {
            const err18 = { instancePath: instancePath + "/messageRange", schemaPath: "#/properties/messageRange/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err18];
            } else {
              vErrors.push(err18);
            }
            errors++;
          }
        }
        if (data.continuation !== void 0) {
          let data9 = data.continuation;
          if (data9 && typeof data9 == "object" && !Array.isArray(data9)) {
            if (data9.messageId === void 0) {
              const err19 = { instancePath: instancePath + "/continuation", schemaPath: "#/properties/continuation/required", keyword: "required", params: { missingProperty: "messageId" }, message: "must have required property 'messageId'" };
              if (vErrors === null) {
                vErrors = [err19];
              } else {
                vErrors.push(err19);
              }
              errors++;
            }
            if (data9.content === void 0) {
              const err20 = { instancePath: instancePath + "/continuation", schemaPath: "#/properties/continuation/required", keyword: "required", params: { missingProperty: "content" }, message: "must have required property 'content'" };
              if (vErrors === null) {
                vErrors = [err20];
              } else {
                vErrors.push(err20);
              }
              errors++;
            }
            if (data9.nextRunId === void 0) {
              const err21 = { instancePath: instancePath + "/continuation", schemaPath: "#/properties/continuation/required", keyword: "required", params: { missingProperty: "nextRunId" }, message: "must have required property 'nextRunId'" };
              if (vErrors === null) {
                vErrors = [err21];
              } else {
                vErrors.push(err21);
              }
              errors++;
            }
            for (const key2 in data9) {
              if (!(key2 === "messageId" || key2 === "content" || key2 === "nextRunId")) {
                const err22 = { instancePath: instancePath + "/continuation", schemaPath: "#/properties/continuation/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err22];
                } else {
                  vErrors.push(err22);
                }
                errors++;
              }
            }
            if (data9.messageId !== void 0) {
              if (typeof data9.messageId !== "string") {
                const err23 = { instancePath: instancePath + "/continuation/messageId", schemaPath: "#/properties/continuation/properties/messageId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err23];
                } else {
                  vErrors.push(err23);
                }
                errors++;
              }
            }
            if (data9.content !== void 0) {
              if (typeof data9.content !== "string") {
                const err24 = { instancePath: instancePath + "/continuation/content", schemaPath: "#/properties/continuation/properties/content/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err24];
                } else {
                  vErrors.push(err24);
                }
                errors++;
              }
            }
            if (data9.nextRunId !== void 0) {
              if (typeof data9.nextRunId !== "string") {
                const err25 = { instancePath: instancePath + "/continuation/nextRunId", schemaPath: "#/properties/continuation/properties/nextRunId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err25];
                } else {
                  vErrors.push(err25);
                }
                errors++;
              }
            }
          } else {
            const err26 = { instancePath: instancePath + "/continuation", schemaPath: "#/properties/continuation/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err26];
            } else {
              vErrors.push(err26);
            }
            errors++;
          }
        }
        if (data.architectureProposalDismissed !== void 0) {
          let data13 = data.architectureProposalDismissed;
          if (typeof data13 !== "boolean") {
            const err27 = { instancePath: instancePath + "/architectureProposalDismissed", schemaPath: "#/properties/architectureProposalDismissed/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
            if (vErrors === null) {
              vErrors = [err27];
            } else {
              vErrors.push(err27);
            }
            errors++;
          }
          if (true !== data13) {
            const err28 = { instancePath: instancePath + "/architectureProposalDismissed", schemaPath: "#/properties/architectureProposalDismissed/const", keyword: "const", params: { allowedValue: true }, message: "must be equal to constant" };
            if (vErrors === null) {
              vErrors = [err28];
            } else {
              vErrors.push(err28);
            }
            errors++;
          }
        }
        if (data.specArtifact !== void 0) {
          let data14 = data.specArtifact;
          if (data14 && typeof data14 == "object" && !Array.isArray(data14)) {
            if (data14.submissionId === void 0) {
              const err29 = { instancePath: instancePath + "/specArtifact", schemaPath: "#/definitions/GoalSnapshotSpecArtifactV1/required", keyword: "required", params: { missingProperty: "submissionId" }, message: "must have required property 'submissionId'" };
              if (vErrors === null) {
                vErrors = [err29];
              } else {
                vErrors.push(err29);
              }
              errors++;
            }
            if (data14.feature === void 0) {
              const err30 = { instancePath: instancePath + "/specArtifact", schemaPath: "#/definitions/GoalSnapshotSpecArtifactV1/required", keyword: "required", params: { missingProperty: "feature" }, message: "must have required property 'feature'" };
              if (vErrors === null) {
                vErrors = [err30];
              } else {
                vErrors.push(err30);
              }
              errors++;
            }
            if (data14.digest === void 0) {
              const err31 = { instancePath: instancePath + "/specArtifact", schemaPath: "#/definitions/GoalSnapshotSpecArtifactV1/required", keyword: "required", params: { missingProperty: "digest" }, message: "must have required property 'digest'" };
              if (vErrors === null) {
                vErrors = [err31];
              } else {
                vErrors.push(err31);
              }
              errors++;
            }
            if (data14.bytes === void 0) {
              const err32 = { instancePath: instancePath + "/specArtifact", schemaPath: "#/definitions/GoalSnapshotSpecArtifactV1/required", keyword: "required", params: { missingProperty: "bytes" }, message: "must have required property 'bytes'" };
              if (vErrors === null) {
                vErrors = [err32];
              } else {
                vErrors.push(err32);
              }
              errors++;
            }
            for (const key3 in data14) {
              if (!(key3 === "submissionId" || key3 === "feature" || key3 === "digest" || key3 === "bytes")) {
                const err33 = { instancePath: instancePath + "/specArtifact", schemaPath: "#/definitions/GoalSnapshotSpecArtifactV1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err33];
                } else {
                  vErrors.push(err33);
                }
                errors++;
              }
            }
            if (data14.submissionId !== void 0) {
              if (typeof data14.submissionId !== "string") {
                const err34 = { instancePath: instancePath + "/specArtifact/submissionId", schemaPath: "#/definitions/GoalSnapshotSpecArtifactV1/properties/submissionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err34];
                } else {
                  vErrors.push(err34);
                }
                errors++;
              }
            }
            if (data14.feature !== void 0) {
              if (typeof data14.feature !== "string") {
                const err35 = { instancePath: instancePath + "/specArtifact/feature", schemaPath: "#/definitions/GoalSnapshotSpecArtifactV1/properties/feature/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err35];
                } else {
                  vErrors.push(err35);
                }
                errors++;
              }
            }
            if (data14.digest !== void 0) {
              if (typeof data14.digest !== "string") {
                const err36 = { instancePath: instancePath + "/specArtifact/digest", schemaPath: "#/definitions/GoalSnapshotSpecArtifactV1/properties/digest/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err36];
                } else {
                  vErrors.push(err36);
                }
                errors++;
              }
            }
            if (data14.bytes !== void 0) {
              let data18 = data14.bytes;
              if (!(typeof data18 == "number" && isFinite(data18))) {
                const err37 = { instancePath: instancePath + "/specArtifact/bytes", schemaPath: "#/definitions/GoalSnapshotSpecArtifactV1/properties/bytes/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err37];
                } else {
                  vErrors.push(err37);
                }
                errors++;
              }
            }
          } else {
            const err38 = { instancePath: instancePath + "/specArtifact", schemaPath: "#/definitions/GoalSnapshotSpecArtifactV1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err38];
            } else {
              vErrors.push(err38);
            }
            errors++;
          }
        }
      } else {
        const err39 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err39];
        } else {
          vErrors.push(err39);
        }
        errors++;
      }
      validate69.errors = vErrors;
      return errors === 0;
    }
    function validate16(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.workflow === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "workflow" }, message: "must have required property 'workflow'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.messages === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "messages" }, message: "must have required property 'messages'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.run === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "run" }, message: "must have required property 'run'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.completedRuns === void 0) {
          const err3 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "completedRuns" }, message: "must have required property 'completedRuns'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!func2.call(schema19.properties, key0)) {
            const err4 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
        }
        if (data.supergoalDelegation !== void 0) {
          let data0 = data.supergoalDelegation;
          if (data0 && typeof data0 == "object" && !Array.isArray(data0)) {
            if (data0.runId === void 0) {
              const err5 = { instancePath: instancePath + "/supergoalDelegation", schemaPath: "#/properties/supergoalDelegation/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
              if (vErrors === null) {
                vErrors = [err5];
              } else {
                vErrors.push(err5);
              }
              errors++;
            }
            if (data0.actionId === void 0) {
              const err6 = { instancePath: instancePath + "/supergoalDelegation", schemaPath: "#/properties/supergoalDelegation/required", keyword: "required", params: { missingProperty: "actionId" }, message: "must have required property 'actionId'" };
              if (vErrors === null) {
                vErrors = [err6];
              } else {
                vErrors.push(err6);
              }
              errors++;
            }
            if (data0.task === void 0) {
              const err7 = { instancePath: instancePath + "/supergoalDelegation", schemaPath: "#/properties/supergoalDelegation/required", keyword: "required", params: { missingProperty: "task" }, message: "must have required property 'task'" };
              if (vErrors === null) {
                vErrors = [err7];
              } else {
                vErrors.push(err7);
              }
              errors++;
            }
            for (const key1 in data0) {
              if (!(key1 === "runId" || key1 === "actionId" || key1 === "task")) {
                const err8 = { instancePath: instancePath + "/supergoalDelegation", schemaPath: "#/properties/supergoalDelegation/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err8];
                } else {
                  vErrors.push(err8);
                }
                errors++;
              }
            }
            if (data0.runId !== void 0) {
              if (typeof data0.runId !== "string") {
                const err9 = { instancePath: instancePath + "/supergoalDelegation/runId", schemaPath: "#/properties/supergoalDelegation/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err9];
                } else {
                  vErrors.push(err9);
                }
                errors++;
              }
            }
            if (data0.actionId !== void 0) {
              if (typeof data0.actionId !== "string") {
                const err10 = { instancePath: instancePath + "/supergoalDelegation/actionId", schemaPath: "#/properties/supergoalDelegation/properties/actionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err10];
                } else {
                  vErrors.push(err10);
                }
                errors++;
              }
            }
            if (data0.task !== void 0) {
              let data3 = data0.task;
              if (typeof data3 === "string") {
                if (func5(data3) > 4e3) {
                  const err11 = { instancePath: instancePath + "/supergoalDelegation/task", schemaPath: "#/properties/supergoalDelegation/properties/task/maxLength", keyword: "maxLength", params: { limit: 4e3 }, message: "must NOT have more than 4000 characters" };
                  if (vErrors === null) {
                    vErrors = [err11];
                  } else {
                    vErrors.push(err11);
                  }
                  errors++;
                }
                if (func5(data3) < 1) {
                  const err12 = { instancePath: instancePath + "/supergoalDelegation/task", schemaPath: "#/properties/supergoalDelegation/properties/task/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                  if (vErrors === null) {
                    vErrors = [err12];
                  } else {
                    vErrors.push(err12);
                  }
                  errors++;
                }
              } else {
                const err13 = { instancePath: instancePath + "/supergoalDelegation/task", schemaPath: "#/properties/supergoalDelegation/properties/task/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err13];
                } else {
                  vErrors.push(err13);
                }
                errors++;
              }
            }
          } else {
            const err14 = { instancePath: instancePath + "/supergoalDelegation", schemaPath: "#/properties/supergoalDelegation/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err14];
            } else {
              vErrors.push(err14);
            }
            errors++;
          }
        }
        if (data.activeSkill !== void 0) {
          let data4 = data.activeSkill;
          if (data4 && typeof data4 == "object" && !Array.isArray(data4)) {
            if (data4.id === void 0) {
              const err15 = { instancePath: instancePath + "/activeSkill", schemaPath: "#/properties/activeSkill/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
              if (vErrors === null) {
                vErrors = [err15];
              } else {
                vErrors.push(err15);
              }
              errors++;
            }
            if (data4.version === void 0) {
              const err16 = { instancePath: instancePath + "/activeSkill", schemaPath: "#/properties/activeSkill/required", keyword: "required", params: { missingProperty: "version" }, message: "must have required property 'version'" };
              if (vErrors === null) {
                vErrors = [err16];
              } else {
                vErrors.push(err16);
              }
              errors++;
            }
            if (data4.source === void 0) {
              const err17 = { instancePath: instancePath + "/activeSkill", schemaPath: "#/properties/activeSkill/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
              if (vErrors === null) {
                vErrors = [err17];
              } else {
                vErrors.push(err17);
              }
              errors++;
            }
            for (const key2 in data4) {
              if (!(key2 === "id" || key2 === "version" || key2 === "source")) {
                const err18 = { instancePath: instancePath + "/activeSkill", schemaPath: "#/properties/activeSkill/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err18];
                } else {
                  vErrors.push(err18);
                }
                errors++;
              }
            }
            if (data4.id !== void 0) {
              let data5 = data4.id;
              if (typeof data5 === "string") {
                if (!pattern0.test(data5)) {
                  const err19 = { instancePath: instancePath + "/activeSkill/id", schemaPath: "#/properties/activeSkill/properties/id/pattern", keyword: "pattern", params: { pattern: "^(?:global|project):(?=[a-z0-9-]{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$" }, message: 'must match pattern "^(?:global|project):(?=[a-z0-9-]{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$"' };
                  if (vErrors === null) {
                    vErrors = [err19];
                  } else {
                    vErrors.push(err19);
                  }
                  errors++;
                }
              } else {
                const err20 = { instancePath: instancePath + "/activeSkill/id", schemaPath: "#/properties/activeSkill/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err20];
                } else {
                  vErrors.push(err20);
                }
                errors++;
              }
            }
            if (data4.version !== void 0) {
              let data6 = data4.version;
              if (typeof data6 === "string") {
                if (!pattern1.test(data6)) {
                  const err21 = { instancePath: instancePath + "/activeSkill/version", schemaPath: "#/properties/activeSkill/properties/version/pattern", keyword: "pattern", params: { pattern: "^[0-9a-f]{64}$" }, message: 'must match pattern "^[0-9a-f]{64}$"' };
                  if (vErrors === null) {
                    vErrors = [err21];
                  } else {
                    vErrors.push(err21);
                  }
                  errors++;
                }
              } else {
                const err22 = { instancePath: instancePath + "/activeSkill/version", schemaPath: "#/properties/activeSkill/properties/version/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err22];
                } else {
                  vErrors.push(err22);
                }
                errors++;
              }
            }
            if (data4.source !== void 0) {
              let data7 = data4.source;
              if (typeof data7 !== "string") {
                const err23 = { instancePath: instancePath + "/activeSkill/source", schemaPath: "#/properties/activeSkill/properties/source/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err23];
                } else {
                  vErrors.push(err23);
                }
                errors++;
              }
              if (!(data7 === "user" || data7 === "agent")) {
                const err24 = { instancePath: instancePath + "/activeSkill/source", schemaPath: "#/properties/activeSkill/properties/source/enum", keyword: "enum", params: { allowedValues: schema19.properties.activeSkill.properties.source.enum }, message: "must be equal to one of the allowed values" };
                if (vErrors === null) {
                  vErrors = [err24];
                } else {
                  vErrors.push(err24);
                }
                errors++;
              }
            }
          } else {
            const err25 = { instancePath: instancePath + "/activeSkill", schemaPath: "#/properties/activeSkill/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err25];
            } else {
              vErrors.push(err25);
            }
            errors++;
          }
        }
        if (data.commitRevision !== void 0) {
          let data8 = data.commitRevision;
          if (!(typeof data8 == "number" && isFinite(data8))) {
            const err26 = { instancePath: instancePath + "/commitRevision", schemaPath: "#/properties/commitRevision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
            if (vErrors === null) {
              vErrors = [err26];
            } else {
              vErrors.push(err26);
            }
            errors++;
          }
        }
        if (data.inputLedger !== void 0) {
          let data9 = data.inputLedger;
          if (Array.isArray(data9)) {
            const len0 = data9.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data10 = data9[i0];
              if (data10 && typeof data10 == "object" && !Array.isArray(data10)) {
                if (data10.inputId === void 0) {
                  const err27 = { instancePath: instancePath + "/inputLedger/" + i0, schemaPath: "#/definitions/GoalSnapshotSessionInputV1/required", keyword: "required", params: { missingProperty: "inputId" }, message: "must have required property 'inputId'" };
                  if (vErrors === null) {
                    vErrors = [err27];
                  } else {
                    vErrors.push(err27);
                  }
                  errors++;
                }
                if (data10.kind === void 0) {
                  const err28 = { instancePath: instancePath + "/inputLedger/" + i0, schemaPath: "#/definitions/GoalSnapshotSessionInputV1/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                  if (vErrors === null) {
                    vErrors = [err28];
                  } else {
                    vErrors.push(err28);
                  }
                  errors++;
                }
                if (data10.digest === void 0) {
                  const err29 = { instancePath: instancePath + "/inputLedger/" + i0, schemaPath: "#/definitions/GoalSnapshotSessionInputV1/required", keyword: "required", params: { missingProperty: "digest" }, message: "must have required property 'digest'" };
                  if (vErrors === null) {
                    vErrors = [err29];
                  } else {
                    vErrors.push(err29);
                  }
                  errors++;
                }
                if (data10.sequence === void 0) {
                  const err30 = { instancePath: instancePath + "/inputLedger/" + i0, schemaPath: "#/definitions/GoalSnapshotSessionInputV1/required", keyword: "required", params: { missingProperty: "sequence" }, message: "must have required property 'sequence'" };
                  if (vErrors === null) {
                    vErrors = [err30];
                  } else {
                    vErrors.push(err30);
                  }
                  errors++;
                }
                if (data10.status === void 0) {
                  const err31 = { instancePath: instancePath + "/inputLedger/" + i0, schemaPath: "#/definitions/GoalSnapshotSessionInputV1/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
                  if (vErrors === null) {
                    vErrors = [err31];
                  } else {
                    vErrors.push(err31);
                  }
                  errors++;
                }
                if (data10.admittedAtRevision === void 0) {
                  const err32 = { instancePath: instancePath + "/inputLedger/" + i0, schemaPath: "#/definitions/GoalSnapshotSessionInputV1/required", keyword: "required", params: { missingProperty: "admittedAtRevision" }, message: "must have required property 'admittedAtRevision'" };
                  if (vErrors === null) {
                    vErrors = [err32];
                  } else {
                    vErrors.push(err32);
                  }
                  errors++;
                }
                for (const key3 in data10) {
                  if (!func2.call(schema20.properties, key3)) {
                    const err33 = { instancePath: instancePath + "/inputLedger/" + i0, schemaPath: "#/definitions/GoalSnapshotSessionInputV1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err33];
                    } else {
                      vErrors.push(err33);
                    }
                    errors++;
                  }
                }
                if (data10.inputId !== void 0) {
                  if (typeof data10.inputId !== "string") {
                    const err34 = { instancePath: instancePath + "/inputLedger/" + i0 + "/inputId", schemaPath: "#/definitions/GoalSnapshotSessionInputV1/properties/inputId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err34];
                    } else {
                      vErrors.push(err34);
                    }
                    errors++;
                  }
                }
                if (data10.kind !== void 0) {
                  let data12 = data10.kind;
                  if (typeof data12 !== "string") {
                    const err35 = { instancePath: instancePath + "/inputLedger/" + i0 + "/kind", schemaPath: "#/definitions/GoalSnapshotSessionInputV1/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err35];
                    } else {
                      vErrors.push(err35);
                    }
                    errors++;
                  }
                  if (!(data12 === "message" || data12 === "spec" || data12 === "steer" || data12 === "interrupt" || data12 === "respond" || data12 === "resume" || data12 === "retry" || data12 === "queue_control" || data12 === "compact")) {
                    const err36 = { instancePath: instancePath + "/inputLedger/" + i0 + "/kind", schemaPath: "#/definitions/GoalSnapshotSessionInputV1/properties/kind/enum", keyword: "enum", params: { allowedValues: schema20.properties.kind.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err36];
                    } else {
                      vErrors.push(err36);
                    }
                    errors++;
                  }
                }
                if (data10.digest !== void 0) {
                  if (typeof data10.digest !== "string") {
                    const err37 = { instancePath: instancePath + "/inputLedger/" + i0 + "/digest", schemaPath: "#/definitions/GoalSnapshotSessionInputV1/properties/digest/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err37];
                    } else {
                      vErrors.push(err37);
                    }
                    errors++;
                  }
                }
                if (data10.sequence !== void 0) {
                  let data14 = data10.sequence;
                  if (!(typeof data14 == "number" && isFinite(data14))) {
                    const err38 = { instancePath: instancePath + "/inputLedger/" + i0 + "/sequence", schemaPath: "#/definitions/GoalSnapshotSessionInputV1/properties/sequence/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err38];
                    } else {
                      vErrors.push(err38);
                    }
                    errors++;
                  }
                }
                if (data10.status !== void 0) {
                  let data15 = data10.status;
                  if (typeof data15 !== "string") {
                    const err39 = { instancePath: instancePath + "/inputLedger/" + i0 + "/status", schemaPath: "#/definitions/GoalSnapshotSessionInputV1/properties/status/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err39];
                    } else {
                      vErrors.push(err39);
                    }
                    errors++;
                  }
                  if (!(data15 === "pending" || data15 === "applied" || data15 === "cleared")) {
                    const err40 = { instancePath: instancePath + "/inputLedger/" + i0 + "/status", schemaPath: "#/definitions/GoalSnapshotSessionInputV1/properties/status/enum", keyword: "enum", params: { allowedValues: schema20.properties.status.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err40];
                    } else {
                      vErrors.push(err40);
                    }
                    errors++;
                  }
                }
                if (data10.admittedAtRevision !== void 0) {
                  let data16 = data10.admittedAtRevision;
                  if (!(typeof data16 == "number" && isFinite(data16))) {
                    const err41 = { instancePath: instancePath + "/inputLedger/" + i0 + "/admittedAtRevision", schemaPath: "#/definitions/GoalSnapshotSessionInputV1/properties/admittedAtRevision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err41];
                    } else {
                      vErrors.push(err41);
                    }
                    errors++;
                  }
                }
                if (data10.targetRunId !== void 0) {
                  if (typeof data10.targetRunId !== "string") {
                    const err42 = { instancePath: instancePath + "/inputLedger/" + i0 + "/targetRunId", schemaPath: "#/definitions/GoalSnapshotSessionInputV1/properties/targetRunId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err42];
                    } else {
                      vErrors.push(err42);
                    }
                    errors++;
                  }
                }
                if (data10.appliedRunId !== void 0) {
                  if (typeof data10.appliedRunId !== "string") {
                    const err43 = { instancePath: instancePath + "/inputLedger/" + i0 + "/appliedRunId", schemaPath: "#/definitions/GoalSnapshotSessionInputV1/properties/appliedRunId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err43];
                    } else {
                      vErrors.push(err43);
                    }
                    errors++;
                  }
                }
                if (data10.messageIndex !== void 0) {
                  let data19 = data10.messageIndex;
                  if (!(typeof data19 == "number" && isFinite(data19))) {
                    const err44 = { instancePath: instancePath + "/inputLedger/" + i0 + "/messageIndex", schemaPath: "#/definitions/GoalSnapshotSessionInputV1/properties/messageIndex/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err44];
                    } else {
                      vErrors.push(err44);
                    }
                    errors++;
                  }
                }
              } else {
                const err45 = { instancePath: instancePath + "/inputLedger/" + i0, schemaPath: "#/definitions/GoalSnapshotSessionInputV1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err45];
                } else {
                  vErrors.push(err45);
                }
                errors++;
              }
            }
          } else {
            const err46 = { instancePath: instancePath + "/inputLedger", schemaPath: "#/properties/inputLedger/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err46];
            } else {
              vErrors.push(err46);
            }
            errors++;
          }
        }
        if (data.messageQueue !== void 0) {
          if (!validate17(data.messageQueue, { instancePath: instancePath + "/messageQueue", parentData: data, parentDataProperty: "messageQueue", rootData })) {
            vErrors = vErrors === null ? validate17.errors : vErrors.concat(validate17.errors);
            errors = vErrors.length;
          }
        }
        if (data.workflow !== void 0) {
          let data21 = data.workflow;
          if (data21 && typeof data21 == "object" && !Array.isArray(data21)) {
            if (data21.phase === void 0) {
              const err47 = { instancePath: instancePath + "/workflow", schemaPath: "#/definitions/GoalSnapshotWorkflowV1/required", keyword: "required", params: { missingProperty: "phase" }, message: "must have required property 'phase'" };
              if (vErrors === null) {
                vErrors = [err47];
              } else {
                vErrors.push(err47);
              }
              errors++;
            }
            for (const key4 in data21) {
              if (!(key4 === "phase")) {
                const err48 = { instancePath: instancePath + "/workflow", schemaPath: "#/definitions/GoalSnapshotWorkflowV1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key4 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err48];
                } else {
                  vErrors.push(err48);
                }
                errors++;
              }
            }
            if (data21.phase !== void 0) {
              let data22 = data21.phase;
              if (typeof data22 !== "string") {
                const err49 = { instancePath: instancePath + "/workflow/phase", schemaPath: "#/definitions/GoalSnapshotWorkflowV1/properties/phase/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err49];
                } else {
                  vErrors.push(err49);
                }
                errors++;
              }
              if ("executing" !== data22) {
                const err50 = { instancePath: instancePath + "/workflow/phase", schemaPath: "#/definitions/GoalSnapshotWorkflowV1/properties/phase/const", keyword: "const", params: { allowedValue: "executing" }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err50];
                } else {
                  vErrors.push(err50);
                }
                errors++;
              }
            }
          } else {
            const err51 = { instancePath: instancePath + "/workflow", schemaPath: "#/definitions/GoalSnapshotWorkflowV1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err51];
            } else {
              vErrors.push(err51);
            }
            errors++;
          }
        }
        if (data.messages !== void 0) {
          let data23 = data.messages;
          if (Array.isArray(data23)) {
            const len1 = data23.length;
            for (let i1 = 0; i1 < len1; i1++) {
              if (!validate19(data23[i1], { instancePath: instancePath + "/messages/" + i1, parentData: data23, parentDataProperty: i1, rootData })) {
                vErrors = vErrors === null ? validate19.errors : vErrors.concat(validate19.errors);
                errors = vErrors.length;
              }
            }
          } else {
            const err52 = { instancePath: instancePath + "/messages", schemaPath: "#/properties/messages/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err52];
            } else {
              vErrors.push(err52);
            }
            errors++;
          }
        }
        if (data.run !== void 0) {
          if (!validate21(data.run, { instancePath: instancePath + "/run", parentData: data, parentDataProperty: "run", rootData })) {
            vErrors = vErrors === null ? validate21.errors : vErrors.concat(validate21.errors);
            errors = vErrors.length;
          }
        }
        if (data.modelSelection !== void 0) {
          let data26 = data.modelSelection;
          if (data26 && typeof data26 == "object" && !Array.isArray(data26)) {
            if (data26.provider === void 0) {
              const err53 = { instancePath: instancePath + "/modelSelection", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/required", keyword: "required", params: { missingProperty: "provider" }, message: "must have required property 'provider'" };
              if (vErrors === null) {
                vErrors = [err53];
              } else {
                vErrors.push(err53);
              }
              errors++;
            }
            if (data26.modelId === void 0) {
              const err54 = { instancePath: instancePath + "/modelSelection", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/required", keyword: "required", params: { missingProperty: "modelId" }, message: "must have required property 'modelId'" };
              if (vErrors === null) {
                vErrors = [err54];
              } else {
                vErrors.push(err54);
              }
              errors++;
            }
            if (data26.inputEstimator === void 0) {
              const err55 = { instancePath: instancePath + "/modelSelection", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/required", keyword: "required", params: { missingProperty: "inputEstimator" }, message: "must have required property 'inputEstimator'" };
              if (vErrors === null) {
                vErrors = [err55];
              } else {
                vErrors.push(err55);
              }
              errors++;
            }
            for (const key5 in data26) {
              if (!func2.call(schema15.properties, key5)) {
                const err56 = { instancePath: instancePath + "/modelSelection", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key5 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err56];
                } else {
                  vErrors.push(err56);
                }
                errors++;
              }
            }
            if (data26.reasoningEffort !== void 0) {
              let data27 = data26.reasoningEffort;
              if (typeof data27 !== "string") {
                const err57 = { instancePath: instancePath + "/modelSelection/reasoningEffort", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/reasoningEffort/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err57];
                } else {
                  vErrors.push(err57);
                }
                errors++;
              }
              if (!(data27 === "none" || data27 === "low" || data27 === "medium" || data27 === "high" || data27 === "xhigh" || data27 === "max")) {
                const err58 = { instancePath: instancePath + "/modelSelection/reasoningEffort", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/reasoningEffort/enum", keyword: "enum", params: { allowedValues: schema15.properties.reasoningEffort.enum }, message: "must be equal to one of the allowed values" };
                if (vErrors === null) {
                  vErrors = [err58];
                } else {
                  vErrors.push(err58);
                }
                errors++;
              }
            }
            if (data26.reasoningEfforts !== void 0) {
              let data28 = data26.reasoningEfforts;
              if (Array.isArray(data28)) {
                const len2 = data28.length;
                for (let i2 = 0; i2 < len2; i2++) {
                  let data29 = data28[i2];
                  if (typeof data29 !== "string") {
                    const err59 = { instancePath: instancePath + "/modelSelection/reasoningEfforts/" + i2, schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/reasoningEfforts/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err59];
                    } else {
                      vErrors.push(err59);
                    }
                    errors++;
                  }
                  if (!(data29 === "none" || data29 === "low" || data29 === "medium" || data29 === "high" || data29 === "xhigh" || data29 === "max")) {
                    const err60 = { instancePath: instancePath + "/modelSelection/reasoningEfforts/" + i2, schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/reasoningEfforts/items/enum", keyword: "enum", params: { allowedValues: schema15.properties.reasoningEfforts.items.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err60];
                    } else {
                      vErrors.push(err60);
                    }
                    errors++;
                  }
                }
              } else {
                const err61 = { instancePath: instancePath + "/modelSelection/reasoningEfforts", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/reasoningEfforts/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                if (vErrors === null) {
                  vErrors = [err61];
                } else {
                  vErrors.push(err61);
                }
                errors++;
              }
            }
            if (data26.provider !== void 0) {
              if (typeof data26.provider !== "string") {
                const err62 = { instancePath: instancePath + "/modelSelection/provider", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/provider/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err62];
                } else {
                  vErrors.push(err62);
                }
                errors++;
              }
            }
            if (data26.name !== void 0) {
              if (typeof data26.name !== "string") {
                const err63 = { instancePath: instancePath + "/modelSelection/name", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err63];
                } else {
                  vErrors.push(err63);
                }
                errors++;
              }
            }
            if (data26.modelId !== void 0) {
              if (typeof data26.modelId !== "string") {
                const err64 = { instancePath: instancePath + "/modelSelection/modelId", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/modelId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err64];
                } else {
                  vErrors.push(err64);
                }
                errors++;
              }
            }
            if (data26.protocol !== void 0) {
              if (typeof data26.protocol !== "string") {
                const err65 = { instancePath: instancePath + "/modelSelection/protocol", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/protocol/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err65];
                } else {
                  vErrors.push(err65);
                }
                errors++;
              }
            }
            if (data26.contextWindowTokens !== void 0) {
              let data34 = data26.contextWindowTokens;
              if (!(typeof data34 == "number" && isFinite(data34))) {
                const err66 = { instancePath: instancePath + "/modelSelection/contextWindowTokens", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/contextWindowTokens/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err66];
                } else {
                  vErrors.push(err66);
                }
                errors++;
              }
            }
            if (data26.maxOutputTokens !== void 0) {
              let data35 = data26.maxOutputTokens;
              if (!(typeof data35 == "number" && isFinite(data35))) {
                const err67 = { instancePath: instancePath + "/modelSelection/maxOutputTokens", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/maxOutputTokens/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err67];
                } else {
                  vErrors.push(err67);
                }
                errors++;
              }
            }
            if (data26.reasoning !== void 0) {
              if (typeof data26.reasoning !== "boolean") {
                const err68 = { instancePath: instancePath + "/modelSelection/reasoning", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/reasoning/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                if (vErrors === null) {
                  vErrors = [err68];
                } else {
                  vErrors.push(err68);
                }
                errors++;
              }
            }
            if (data26.vision !== void 0) {
              if (typeof data26.vision !== "boolean") {
                const err69 = { instancePath: instancePath + "/modelSelection/vision", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/vision/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                if (vErrors === null) {
                  vErrors = [err69];
                } else {
                  vErrors.push(err69);
                }
                errors++;
              }
            }
            if (data26.supportsRequiredToolChoice !== void 0) {
              if (typeof data26.supportsRequiredToolChoice !== "boolean") {
                const err70 = { instancePath: instancePath + "/modelSelection/supportsRequiredToolChoice", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/supportsRequiredToolChoice/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                if (vErrors === null) {
                  vErrors = [err70];
                } else {
                  vErrors.push(err70);
                }
                errors++;
              }
            }
            if (data26.inputEstimator !== void 0) {
              let data39 = data26.inputEstimator;
              const _errs86 = errors;
              let valid15 = false;
              const _errs87 = errors;
              if (data39 && typeof data39 == "object" && !Array.isArray(data39)) {
                if (data39.kind === void 0) {
                  const err71 = { instancePath: instancePath + "/modelSelection/inputEstimator", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/inputEstimator/anyOf/0/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                  if (vErrors === null) {
                    vErrors = [err71];
                  } else {
                    vErrors.push(err71);
                  }
                  errors++;
                }
                for (const key6 in data39) {
                  if (!(key6 === "kind")) {
                    const err72 = { instancePath: instancePath + "/modelSelection/inputEstimator", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/inputEstimator/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key6 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err72];
                    } else {
                      vErrors.push(err72);
                    }
                    errors++;
                  }
                }
                if (data39.kind !== void 0) {
                  let data40 = data39.kind;
                  if (typeof data40 !== "string") {
                    const err73 = { instancePath: instancePath + "/modelSelection/inputEstimator/kind", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/inputEstimator/anyOf/0/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err73];
                    } else {
                      vErrors.push(err73);
                    }
                    errors++;
                  }
                  if ("character-v1" !== data40) {
                    const err74 = { instancePath: instancePath + "/modelSelection/inputEstimator/kind", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/inputEstimator/anyOf/0/properties/kind/const", keyword: "const", params: { allowedValue: "character-v1" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err74];
                    } else {
                      vErrors.push(err74);
                    }
                    errors++;
                  }
                }
              } else {
                const err75 = { instancePath: instancePath + "/modelSelection/inputEstimator", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/inputEstimator/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err75];
                } else {
                  vErrors.push(err75);
                }
                errors++;
              }
              var _valid0 = _errs87 === errors;
              valid15 = valid15 || _valid0;
              if (!valid15) {
                const _errs92 = errors;
                if (data39 && typeof data39 == "object" && !Array.isArray(data39)) {
                  if (data39.kind === void 0) {
                    const err76 = { instancePath: instancePath + "/modelSelection/inputEstimator", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/inputEstimator/anyOf/1/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                    if (vErrors === null) {
                      vErrors = [err76];
                    } else {
                      vErrors.push(err76);
                    }
                    errors++;
                  }
                  if (data39.encoding === void 0) {
                    const err77 = { instancePath: instancePath + "/modelSelection/inputEstimator", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/inputEstimator/anyOf/1/required", keyword: "required", params: { missingProperty: "encoding" }, message: "must have required property 'encoding'" };
                    if (vErrors === null) {
                      vErrors = [err77];
                    } else {
                      vErrors.push(err77);
                    }
                    errors++;
                  }
                  for (const key7 in data39) {
                    if (!(key7 === "kind" || key7 === "encoding")) {
                      const err78 = { instancePath: instancePath + "/modelSelection/inputEstimator", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/inputEstimator/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key7 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err78];
                      } else {
                        vErrors.push(err78);
                      }
                      errors++;
                    }
                  }
                  if (data39.kind !== void 0) {
                    let data41 = data39.kind;
                    if (typeof data41 !== "string") {
                      const err79 = { instancePath: instancePath + "/modelSelection/inputEstimator/kind", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/inputEstimator/anyOf/1/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err79];
                      } else {
                        vErrors.push(err79);
                      }
                      errors++;
                    }
                    if ("token-encoding" !== data41) {
                      const err80 = { instancePath: instancePath + "/modelSelection/inputEstimator/kind", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/inputEstimator/anyOf/1/properties/kind/const", keyword: "const", params: { allowedValue: "token-encoding" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err80];
                      } else {
                        vErrors.push(err80);
                      }
                      errors++;
                    }
                  }
                  if (data39.encoding !== void 0) {
                    let data42 = data39.encoding;
                    if (typeof data42 !== "string") {
                      const err81 = { instancePath: instancePath + "/modelSelection/inputEstimator/encoding", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/inputEstimator/anyOf/1/properties/encoding/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err81];
                      } else {
                        vErrors.push(err81);
                      }
                      errors++;
                    }
                    if (!(data42 === "cl100k_base" || data42 === "o200k_base")) {
                      const err82 = { instancePath: instancePath + "/modelSelection/inputEstimator/encoding", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/inputEstimator/anyOf/1/properties/encoding/enum", keyword: "enum", params: { allowedValues: schema15.properties.inputEstimator.anyOf[1].properties.encoding.enum }, message: "must be equal to one of the allowed values" };
                      if (vErrors === null) {
                        vErrors = [err82];
                      } else {
                        vErrors.push(err82);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err83 = { instancePath: instancePath + "/modelSelection/inputEstimator", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/inputEstimator/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err83];
                  } else {
                    vErrors.push(err83);
                  }
                  errors++;
                }
                var _valid0 = _errs92 === errors;
                valid15 = valid15 || _valid0;
              }
              if (!valid15) {
                const err84 = { instancePath: instancePath + "/modelSelection/inputEstimator", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/properties/inputEstimator/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                if (vErrors === null) {
                  vErrors = [err84];
                } else {
                  vErrors.push(err84);
                }
                errors++;
              } else {
                errors = _errs86;
                if (vErrors !== null) {
                  if (_errs86) {
                    vErrors.length = _errs86;
                  } else {
                    vErrors = null;
                  }
                }
              }
            }
          } else {
            const err85 = { instancePath: instancePath + "/modelSelection", schemaPath: "#/definitions/GoalSnapshotModelSelectionV1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err85];
            } else {
              vErrors.push(err85);
            }
            errors++;
          }
        }
        if (data.goalPlan !== void 0) {
          if (!validate67(data.goalPlan, { instancePath: instancePath + "/goalPlan", parentData: data, parentDataProperty: "goalPlan", rootData })) {
            vErrors = vErrors === null ? validate67.errors : vErrors.concat(validate67.errors);
            errors = vErrors.length;
          }
        }
        if (data.completedRuns !== void 0) {
          let data44 = data.completedRuns;
          if (Array.isArray(data44)) {
            const len3 = data44.length;
            for (let i3 = 0; i3 < len3; i3++) {
              if (!validate69(data44[i3], { instancePath: instancePath + "/completedRuns/" + i3, parentData: data44, parentDataProperty: i3, rootData })) {
                vErrors = vErrors === null ? validate69.errors : vErrors.concat(validate69.errors);
                errors = vErrors.length;
              }
            }
          } else {
            const err86 = { instancePath: instancePath + "/completedRuns", schemaPath: "#/properties/completedRuns/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err86];
            } else {
              vErrors.push(err86);
            }
            errors++;
          }
        }
      } else {
        const err87 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err87];
        } else {
          vErrors.push(err87);
        }
        errors++;
      }
      validate16.errors = vErrors;
      return errors === 0;
    }
    function validate11(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.id === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.metadata === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "metadata" }, message: "must have required property 'metadata'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.definition === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "definition" }, message: "must have required property 'definition'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.state === void 0) {
          const err3 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "state" }, message: "must have required property 'state'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "id" || key0 === "metadata" || key0 === "definition" || key0 === "state")) {
            const err4 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
        }
        if (data.id !== void 0) {
          if (typeof data.id !== "string") {
            const err5 = { instancePath: instancePath + "/id", schemaPath: "#/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
        if (data.metadata !== void 0) {
          let data1 = data.metadata;
          if (data1 && typeof data1 == "object" && !Array.isArray(data1)) {
            if (data1.schemaVersion === void 0) {
              const err6 = { instancePath: instancePath + "/metadata", schemaPath: "#/definitions/GoalSnapshotMetadataV1/required", keyword: "required", params: { missingProperty: "schemaVersion" }, message: "must have required property 'schemaVersion'" };
              if (vErrors === null) {
                vErrors = [err6];
              } else {
                vErrors.push(err6);
              }
              errors++;
            }
            for (const key1 in data1) {
              if (!(key1 === "schemaVersion")) {
                const err7 = { instancePath: instancePath + "/metadata", schemaPath: "#/definitions/GoalSnapshotMetadataV1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err7];
                } else {
                  vErrors.push(err7);
                }
                errors++;
              }
            }
            if (data1.schemaVersion !== void 0) {
              let data2 = data1.schemaVersion;
              if (!(typeof data2 == "number" && isFinite(data2))) {
                const err8 = { instancePath: instancePath + "/metadata/schemaVersion", schemaPath: "#/definitions/GoalSnapshotMetadataV1/properties/schemaVersion/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err8];
                } else {
                  vErrors.push(err8);
                }
                errors++;
              }
              if (1 !== data2) {
                const err9 = { instancePath: instancePath + "/metadata/schemaVersion", schemaPath: "#/definitions/GoalSnapshotMetadataV1/properties/schemaVersion/const", keyword: "const", params: { allowedValue: 1 }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err9];
                } else {
                  vErrors.push(err9);
                }
                errors++;
              }
            }
          } else {
            const err10 = { instancePath: instancePath + "/metadata", schemaPath: "#/definitions/GoalSnapshotMetadataV1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err10];
            } else {
              vErrors.push(err10);
            }
            errors++;
          }
        }
        if (data.definition !== void 0) {
          if (!validate12(data.definition, { instancePath: instancePath + "/definition", parentData: data, parentDataProperty: "definition", rootData })) {
            vErrors = vErrors === null ? validate12.errors : vErrors.concat(validate12.errors);
            errors = vErrors.length;
          }
        }
        if (data.state !== void 0) {
          if (!validate16(data.state, { instancePath: instancePath + "/state", parentData: data, parentDataProperty: "state", rootData })) {
            vErrors = vErrors === null ? validate16.errors : vErrors.concat(validate16.errors);
            errors = vErrors.length;
          }
        }
      } else {
        const err11 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err11];
        } else {
          vErrors.push(err11);
        }
        errors++;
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
export default require_GoalSnapshotV1_validator();
