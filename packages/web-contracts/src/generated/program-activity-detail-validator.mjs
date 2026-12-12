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

// BrowserProgramActivityDetail-validator.cjs
var require_BrowserProgramActivityDetail_validator = __commonJS({
  "BrowserProgramActivityDetail-validator.cjs"(exports, module) {
    module.exports = validate10;
    module.exports.default = validate10;
    var schema12 = { "type": "object", "properties": { "goalId": { "type": "string", "pattern": "\\S" }, "runId": { "type": "string", "pattern": "\\S" }, "actionId": { "type": "string", "pattern": "\\S" }, "originSequence": { "type": "integer", "minimum": 1, "maximum": 9007199254740991 }, "committedThroughSequence": { "type": "integer", "minimum": 1, "maximum": 9007199254740991 }, "trajectorySequence": { "type": "integer", "description": "\u542F\u52A8\u4E8B\u5B9E\u6216\u540C\u4E00 Action \u7684\u6765\u6E90\u4E8B\u4EF6\uFF0C\u7528\u4E8E\u5728\u8F68\u8FF9\u4E2D\u6253\u5F00\u8BE6\u7EC6\u8BB0\u5F55\u3002", "minimum": 1, "maximum": 9007199254740991 }, "code": { "$ref": "#/definitions/BrowserProgramActivityPreview", "description": "\u53EA\u53D6\u5B9E\u9645\u53D1\u8D77\u6267\u884C\u65F6\u8BB0\u5F55\u7684\u7A0B\u5E8F\u6587\u672C\u3002" }, "result": { "anyOf": [{ "type": "object", "properties": { "kind": { "type": "string", "const": "success" }, "preview": { "$ref": "#/definitions/BrowserProgramActivityPreview" } }, "required": ["kind", "preview"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "enum": ["failure", "rejected"] }, "code": { "type": "string" }, "message": { "type": "string" } }, "required": ["kind", "message"], "additionalProperties": false }], "description": "\u5DF2\u63D0\u4EA4\u7684\u7236 Observation\uFF0C\u4E0D\u4F7F\u7528\u5C1A\u672A\u4FDD\u5B58\u7684\u8FD4\u56DE\u6216\u539F\u59CB\u5F02\u5E38\u3002" }, "calls": { "type": "object", "properties": { "complete": { "type": "boolean", "description": "\u53EA\u6709\u540C\u4E00\u7A0B\u5E8F\u5DF2\u7ED3\u7B97\u4E14\u5173\u8054\u8BC1\u636E\u5B8C\u6574\u65F6\u4E3A true\u3002" }, "recordedCount": { "type": "integer", "description": "\u5F53\u524D\u6C34\u4F4D\u5DF2\u9A8C\u8BC1\u7684\u8C03\u7528\u6570\uFF0C\u53EF\u80FD\u5927\u4E8E\u5C55\u793A\u6761\u6570\u3002", "minimum": 0, "maximum": 128 }, "entries": { "type": "array", "items": { "$ref": "#/definitions/BrowserProgramActivityCall" }, "maxItems": 8 } }, "required": ["complete", "recordedCount", "entries"], "additionalProperties": false } }, "required": ["goalId", "runId", "actionId", "originSequence", "committedThroughSequence", "trajectorySequence"], "additionalProperties": false, "description": "\u540C\u4E00 Run \u63D0\u4EA4\u6C34\u4F4D\u4E0B\u6309\u9700\u8BFB\u53D6\u7684\u53EA\u8BFB\u7A0B\u5E8F\u9884\u89C8\u3002" };
    var schema15 = { "type": "object", "properties": { "callIndex": { "type": "integer", "minimum": 0, "maximum": 127 }, "sequence": { "type": "integer", "minimum": 1, "maximum": 9007199254740991 }, "toolId": { "type": "string", "pattern": "\\S" }, "status": { "type": "string", "enum": ["recorded", "pending-result", "completed", "failed", "rejected", "waiting", "outcome-unknown"] }, "inputSummary": { "type": "string", "maxLength": 240 }, "summary": { "type": "string", "maxLength": 500 }, "retried": { "type": "boolean", "const": true, "description": "\u8BE5\u8C03\u7528\u5B58\u5728\u5DF2\u63D0\u4EA4\u7684\u5931\u8D25\u5C1D\u8BD5\u6216\u989D\u5916\u5C1D\u8BD5\u3002" } }, "required": ["callIndex", "sequence", "toolId", "status"], "additionalProperties": false, "description": "\u7531\u5DF2\u63D0\u4EA4\u7A0B\u5E8F\u8EAB\u4EFD\u548C\u8C03\u7528\u5E8F\u53F7\u786E\u8BA4\u7684\u5B50\u5DE5\u5177\u6458\u8981\u3002" };
    var func2 = Object.prototype.hasOwnProperty;
    var func3 = require_ucs2length().default;
    var pattern0 = new RegExp("\\S", "u");
    function validate11(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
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
        if (data.actionId === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "actionId" }, message: "must have required property 'actionId'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.originSequence === void 0) {
          const err3 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "originSequence" }, message: "must have required property 'originSequence'" };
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
        if (data.trajectorySequence === void 0) {
          const err5 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "trajectorySequence" }, message: "must have required property 'trajectorySequence'" };
          if (vErrors === null) {
            vErrors = [err5];
          } else {
            vErrors.push(err5);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!func2.call(schema12.properties, key0)) {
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
        if (data.actionId !== void 0) {
          let data2 = data.actionId;
          if (typeof data2 === "string") {
            if (!pattern0.test(data2)) {
              const err11 = { instancePath: instancePath + "/actionId", schemaPath: "#/properties/actionId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err11];
              } else {
                vErrors.push(err11);
              }
              errors++;
            }
          } else {
            const err12 = { instancePath: instancePath + "/actionId", schemaPath: "#/properties/actionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err12];
            } else {
              vErrors.push(err12);
            }
            errors++;
          }
        }
        if (data.originSequence !== void 0) {
          let data3 = data.originSequence;
          if (!(typeof data3 == "number" && (!(data3 % 1) && !isNaN(data3)) && isFinite(data3))) {
            const err13 = { instancePath: instancePath + "/originSequence", schemaPath: "#/properties/originSequence/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err13];
            } else {
              vErrors.push(err13);
            }
            errors++;
          }
          if (typeof data3 == "number" && isFinite(data3)) {
            if (data3 > 9007199254740991 || isNaN(data3)) {
              const err14 = { instancePath: instancePath + "/originSequence", schemaPath: "#/properties/originSequence/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err14];
              } else {
                vErrors.push(err14);
              }
              errors++;
            }
            if (data3 < 1 || isNaN(data3)) {
              const err15 = { instancePath: instancePath + "/originSequence", schemaPath: "#/properties/originSequence/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
              if (vErrors === null) {
                vErrors = [err15];
              } else {
                vErrors.push(err15);
              }
              errors++;
            }
          }
        }
        if (data.committedThroughSequence !== void 0) {
          let data4 = data.committedThroughSequence;
          if (!(typeof data4 == "number" && (!(data4 % 1) && !isNaN(data4)) && isFinite(data4))) {
            const err16 = { instancePath: instancePath + "/committedThroughSequence", schemaPath: "#/properties/committedThroughSequence/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err16];
            } else {
              vErrors.push(err16);
            }
            errors++;
          }
          if (typeof data4 == "number" && isFinite(data4)) {
            if (data4 > 9007199254740991 || isNaN(data4)) {
              const err17 = { instancePath: instancePath + "/committedThroughSequence", schemaPath: "#/properties/committedThroughSequence/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err17];
              } else {
                vErrors.push(err17);
              }
              errors++;
            }
            if (data4 < 1 || isNaN(data4)) {
              const err18 = { instancePath: instancePath + "/committedThroughSequence", schemaPath: "#/properties/committedThroughSequence/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
              if (vErrors === null) {
                vErrors = [err18];
              } else {
                vErrors.push(err18);
              }
              errors++;
            }
          }
        }
        if (data.trajectorySequence !== void 0) {
          let data5 = data.trajectorySequence;
          if (!(typeof data5 == "number" && (!(data5 % 1) && !isNaN(data5)) && isFinite(data5))) {
            const err19 = { instancePath: instancePath + "/trajectorySequence", schemaPath: "#/properties/trajectorySequence/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err19];
            } else {
              vErrors.push(err19);
            }
            errors++;
          }
          if (typeof data5 == "number" && isFinite(data5)) {
            if (data5 > 9007199254740991 || isNaN(data5)) {
              const err20 = { instancePath: instancePath + "/trajectorySequence", schemaPath: "#/properties/trajectorySequence/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err20];
              } else {
                vErrors.push(err20);
              }
              errors++;
            }
            if (data5 < 1 || isNaN(data5)) {
              const err21 = { instancePath: instancePath + "/trajectorySequence", schemaPath: "#/properties/trajectorySequence/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
              if (vErrors === null) {
                vErrors = [err21];
              } else {
                vErrors.push(err21);
              }
              errors++;
            }
          }
        }
        if (data.code !== void 0) {
          let data6 = data.code;
          if (data6 && typeof data6 == "object" && !Array.isArray(data6)) {
            if (data6.text === void 0) {
              const err22 = { instancePath: instancePath + "/code", schemaPath: "#/definitions/BrowserProgramActivityPreview/required", keyword: "required", params: { missingProperty: "text" }, message: "must have required property 'text'" };
              if (vErrors === null) {
                vErrors = [err22];
              } else {
                vErrors.push(err22);
              }
              errors++;
            }
            if (data6.truncated === void 0) {
              const err23 = { instancePath: instancePath + "/code", schemaPath: "#/definitions/BrowserProgramActivityPreview/required", keyword: "required", params: { missingProperty: "truncated" }, message: "must have required property 'truncated'" };
              if (vErrors === null) {
                vErrors = [err23];
              } else {
                vErrors.push(err23);
              }
              errors++;
            }
            for (const key1 in data6) {
              if (!(key1 === "text" || key1 === "truncated")) {
                const err24 = { instancePath: instancePath + "/code", schemaPath: "#/definitions/BrowserProgramActivityPreview/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err24];
                } else {
                  vErrors.push(err24);
                }
                errors++;
              }
            }
            if (data6.text !== void 0) {
              let data7 = data6.text;
              if (typeof data7 === "string") {
                if (func3(data7) > 2400) {
                  const err25 = { instancePath: instancePath + "/code/text", schemaPath: "#/definitions/BrowserProgramActivityPreview/properties/text/maxLength", keyword: "maxLength", params: { limit: 2400 }, message: "must NOT have more than 2400 characters" };
                  if (vErrors === null) {
                    vErrors = [err25];
                  } else {
                    vErrors.push(err25);
                  }
                  errors++;
                }
              } else {
                const err26 = { instancePath: instancePath + "/code/text", schemaPath: "#/definitions/BrowserProgramActivityPreview/properties/text/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err26];
                } else {
                  vErrors.push(err26);
                }
                errors++;
              }
            }
            if (data6.truncated !== void 0) {
              if (typeof data6.truncated !== "boolean") {
                const err27 = { instancePath: instancePath + "/code/truncated", schemaPath: "#/definitions/BrowserProgramActivityPreview/properties/truncated/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                if (vErrors === null) {
                  vErrors = [err27];
                } else {
                  vErrors.push(err27);
                }
                errors++;
              }
            }
          } else {
            const err28 = { instancePath: instancePath + "/code", schemaPath: "#/definitions/BrowserProgramActivityPreview/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err28];
            } else {
              vErrors.push(err28);
            }
            errors++;
          }
        }
        if (data.result !== void 0) {
          let data9 = data.result;
          const _errs23 = errors;
          let valid3 = false;
          const _errs24 = errors;
          if (data9 && typeof data9 == "object" && !Array.isArray(data9)) {
            if (data9.kind === void 0) {
              const err29 = { instancePath: instancePath + "/result", schemaPath: "#/properties/result/anyOf/0/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
              if (vErrors === null) {
                vErrors = [err29];
              } else {
                vErrors.push(err29);
              }
              errors++;
            }
            if (data9.preview === void 0) {
              const err30 = { instancePath: instancePath + "/result", schemaPath: "#/properties/result/anyOf/0/required", keyword: "required", params: { missingProperty: "preview" }, message: "must have required property 'preview'" };
              if (vErrors === null) {
                vErrors = [err30];
              } else {
                vErrors.push(err30);
              }
              errors++;
            }
            for (const key2 in data9) {
              if (!(key2 === "kind" || key2 === "preview")) {
                const err31 = { instancePath: instancePath + "/result", schemaPath: "#/properties/result/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err31];
                } else {
                  vErrors.push(err31);
                }
                errors++;
              }
            }
            if (data9.kind !== void 0) {
              let data10 = data9.kind;
              if (typeof data10 !== "string") {
                const err32 = { instancePath: instancePath + "/result/kind", schemaPath: "#/properties/result/anyOf/0/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err32];
                } else {
                  vErrors.push(err32);
                }
                errors++;
              }
              if ("success" !== data10) {
                const err33 = { instancePath: instancePath + "/result/kind", schemaPath: "#/properties/result/anyOf/0/properties/kind/const", keyword: "const", params: { allowedValue: "success" }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err33];
                } else {
                  vErrors.push(err33);
                }
                errors++;
              }
            }
            if (data9.preview !== void 0) {
              let data11 = data9.preview;
              if (data11 && typeof data11 == "object" && !Array.isArray(data11)) {
                if (data11.text === void 0) {
                  const err34 = { instancePath: instancePath + "/result/preview", schemaPath: "#/definitions/BrowserProgramActivityPreview/required", keyword: "required", params: { missingProperty: "text" }, message: "must have required property 'text'" };
                  if (vErrors === null) {
                    vErrors = [err34];
                  } else {
                    vErrors.push(err34);
                  }
                  errors++;
                }
                if (data11.truncated === void 0) {
                  const err35 = { instancePath: instancePath + "/result/preview", schemaPath: "#/definitions/BrowserProgramActivityPreview/required", keyword: "required", params: { missingProperty: "truncated" }, message: "must have required property 'truncated'" };
                  if (vErrors === null) {
                    vErrors = [err35];
                  } else {
                    vErrors.push(err35);
                  }
                  errors++;
                }
                for (const key3 in data11) {
                  if (!(key3 === "text" || key3 === "truncated")) {
                    const err36 = { instancePath: instancePath + "/result/preview", schemaPath: "#/definitions/BrowserProgramActivityPreview/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err36];
                    } else {
                      vErrors.push(err36);
                    }
                    errors++;
                  }
                }
                if (data11.text !== void 0) {
                  let data12 = data11.text;
                  if (typeof data12 === "string") {
                    if (func3(data12) > 2400) {
                      const err37 = { instancePath: instancePath + "/result/preview/text", schemaPath: "#/definitions/BrowserProgramActivityPreview/properties/text/maxLength", keyword: "maxLength", params: { limit: 2400 }, message: "must NOT have more than 2400 characters" };
                      if (vErrors === null) {
                        vErrors = [err37];
                      } else {
                        vErrors.push(err37);
                      }
                      errors++;
                    }
                  } else {
                    const err38 = { instancePath: instancePath + "/result/preview/text", schemaPath: "#/definitions/BrowserProgramActivityPreview/properties/text/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err38];
                    } else {
                      vErrors.push(err38);
                    }
                    errors++;
                  }
                }
                if (data11.truncated !== void 0) {
                  if (typeof data11.truncated !== "boolean") {
                    const err39 = { instancePath: instancePath + "/result/preview/truncated", schemaPath: "#/definitions/BrowserProgramActivityPreview/properties/truncated/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                    if (vErrors === null) {
                      vErrors = [err39];
                    } else {
                      vErrors.push(err39);
                    }
                    errors++;
                  }
                }
              } else {
                const err40 = { instancePath: instancePath + "/result/preview", schemaPath: "#/definitions/BrowserProgramActivityPreview/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err40];
                } else {
                  vErrors.push(err40);
                }
                errors++;
              }
            }
          } else {
            const err41 = { instancePath: instancePath + "/result", schemaPath: "#/properties/result/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err41];
            } else {
              vErrors.push(err41);
            }
            errors++;
          }
          var _valid0 = _errs24 === errors;
          valid3 = valid3 || _valid0;
          if (!valid3) {
            const _errs37 = errors;
            if (data9 && typeof data9 == "object" && !Array.isArray(data9)) {
              if (data9.kind === void 0) {
                const err42 = { instancePath: instancePath + "/result", schemaPath: "#/properties/result/anyOf/1/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                if (vErrors === null) {
                  vErrors = [err42];
                } else {
                  vErrors.push(err42);
                }
                errors++;
              }
              if (data9.message === void 0) {
                const err43 = { instancePath: instancePath + "/result", schemaPath: "#/properties/result/anyOf/1/required", keyword: "required", params: { missingProperty: "message" }, message: "must have required property 'message'" };
                if (vErrors === null) {
                  vErrors = [err43];
                } else {
                  vErrors.push(err43);
                }
                errors++;
              }
              for (const key4 in data9) {
                if (!(key4 === "kind" || key4 === "code" || key4 === "message")) {
                  const err44 = { instancePath: instancePath + "/result", schemaPath: "#/properties/result/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key4 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err44];
                  } else {
                    vErrors.push(err44);
                  }
                  errors++;
                }
              }
              if (data9.kind !== void 0) {
                let data14 = data9.kind;
                if (typeof data14 !== "string") {
                  const err45 = { instancePath: instancePath + "/result/kind", schemaPath: "#/properties/result/anyOf/1/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err45];
                  } else {
                    vErrors.push(err45);
                  }
                  errors++;
                }
                if (!(data14 === "failure" || data14 === "rejected")) {
                  const err46 = { instancePath: instancePath + "/result/kind", schemaPath: "#/properties/result/anyOf/1/properties/kind/enum", keyword: "enum", params: { allowedValues: schema12.properties.result.anyOf[1].properties.kind.enum }, message: "must be equal to one of the allowed values" };
                  if (vErrors === null) {
                    vErrors = [err46];
                  } else {
                    vErrors.push(err46);
                  }
                  errors++;
                }
              }
              if (data9.code !== void 0) {
                if (typeof data9.code !== "string") {
                  const err47 = { instancePath: instancePath + "/result/code", schemaPath: "#/properties/result/anyOf/1/properties/code/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err47];
                  } else {
                    vErrors.push(err47);
                  }
                  errors++;
                }
              }
              if (data9.message !== void 0) {
                if (typeof data9.message !== "string") {
                  const err48 = { instancePath: instancePath + "/result/message", schemaPath: "#/properties/result/anyOf/1/properties/message/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err48];
                  } else {
                    vErrors.push(err48);
                  }
                  errors++;
                }
              }
            } else {
              const err49 = { instancePath: instancePath + "/result", schemaPath: "#/properties/result/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err49];
              } else {
                vErrors.push(err49);
              }
              errors++;
            }
            var _valid0 = _errs37 === errors;
            valid3 = valid3 || _valid0;
          }
          if (!valid3) {
            const err50 = { instancePath: instancePath + "/result", schemaPath: "#/properties/result/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
            if (vErrors === null) {
              vErrors = [err50];
            } else {
              vErrors.push(err50);
            }
            errors++;
          } else {
            errors = _errs23;
            if (vErrors !== null) {
              if (_errs23) {
                vErrors.length = _errs23;
              } else {
                vErrors = null;
              }
            }
          }
        }
        if (data.calls !== void 0) {
          let data17 = data.calls;
          if (data17 && typeof data17 == "object" && !Array.isArray(data17)) {
            if (data17.complete === void 0) {
              const err51 = { instancePath: instancePath + "/calls", schemaPath: "#/properties/calls/required", keyword: "required", params: { missingProperty: "complete" }, message: "must have required property 'complete'" };
              if (vErrors === null) {
                vErrors = [err51];
              } else {
                vErrors.push(err51);
              }
              errors++;
            }
            if (data17.recordedCount === void 0) {
              const err52 = { instancePath: instancePath + "/calls", schemaPath: "#/properties/calls/required", keyword: "required", params: { missingProperty: "recordedCount" }, message: "must have required property 'recordedCount'" };
              if (vErrors === null) {
                vErrors = [err52];
              } else {
                vErrors.push(err52);
              }
              errors++;
            }
            if (data17.entries === void 0) {
              const err53 = { instancePath: instancePath + "/calls", schemaPath: "#/properties/calls/required", keyword: "required", params: { missingProperty: "entries" }, message: "must have required property 'entries'" };
              if (vErrors === null) {
                vErrors = [err53];
              } else {
                vErrors.push(err53);
              }
              errors++;
            }
            for (const key5 in data17) {
              if (!(key5 === "complete" || key5 === "recordedCount" || key5 === "entries")) {
                const err54 = { instancePath: instancePath + "/calls", schemaPath: "#/properties/calls/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key5 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err54];
                } else {
                  vErrors.push(err54);
                }
                errors++;
              }
            }
            if (data17.complete !== void 0) {
              if (typeof data17.complete !== "boolean") {
                const err55 = { instancePath: instancePath + "/calls/complete", schemaPath: "#/properties/calls/properties/complete/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                if (vErrors === null) {
                  vErrors = [err55];
                } else {
                  vErrors.push(err55);
                }
                errors++;
              }
            }
            if (data17.recordedCount !== void 0) {
              let data19 = data17.recordedCount;
              if (!(typeof data19 == "number" && (!(data19 % 1) && !isNaN(data19)) && isFinite(data19))) {
                const err56 = { instancePath: instancePath + "/calls/recordedCount", schemaPath: "#/properties/calls/properties/recordedCount/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                if (vErrors === null) {
                  vErrors = [err56];
                } else {
                  vErrors.push(err56);
                }
                errors++;
              }
              if (typeof data19 == "number" && isFinite(data19)) {
                if (data19 > 128 || isNaN(data19)) {
                  const err57 = { instancePath: instancePath + "/calls/recordedCount", schemaPath: "#/properties/calls/properties/recordedCount/maximum", keyword: "maximum", params: { comparison: "<=", limit: 128 }, message: "must be <= 128" };
                  if (vErrors === null) {
                    vErrors = [err57];
                  } else {
                    vErrors.push(err57);
                  }
                  errors++;
                }
                if (data19 < 0 || isNaN(data19)) {
                  const err58 = { instancePath: instancePath + "/calls/recordedCount", schemaPath: "#/properties/calls/properties/recordedCount/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
                  if (vErrors === null) {
                    vErrors = [err58];
                  } else {
                    vErrors.push(err58);
                  }
                  errors++;
                }
              }
            }
            if (data17.entries !== void 0) {
              let data20 = data17.entries;
              if (Array.isArray(data20)) {
                if (data20.length > 8) {
                  const err59 = { instancePath: instancePath + "/calls/entries", schemaPath: "#/properties/calls/properties/entries/maxItems", keyword: "maxItems", params: { limit: 8 }, message: "must NOT have more than 8 items" };
                  if (vErrors === null) {
                    vErrors = [err59];
                  } else {
                    vErrors.push(err59);
                  }
                  errors++;
                }
                const len0 = data20.length;
                for (let i0 = 0; i0 < len0; i0++) {
                  let data21 = data20[i0];
                  if (data21 && typeof data21 == "object" && !Array.isArray(data21)) {
                    if (data21.callIndex === void 0) {
                      const err60 = { instancePath: instancePath + "/calls/entries/" + i0, schemaPath: "#/definitions/BrowserProgramActivityCall/required", keyword: "required", params: { missingProperty: "callIndex" }, message: "must have required property 'callIndex'" };
                      if (vErrors === null) {
                        vErrors = [err60];
                      } else {
                        vErrors.push(err60);
                      }
                      errors++;
                    }
                    if (data21.sequence === void 0) {
                      const err61 = { instancePath: instancePath + "/calls/entries/" + i0, schemaPath: "#/definitions/BrowserProgramActivityCall/required", keyword: "required", params: { missingProperty: "sequence" }, message: "must have required property 'sequence'" };
                      if (vErrors === null) {
                        vErrors = [err61];
                      } else {
                        vErrors.push(err61);
                      }
                      errors++;
                    }
                    if (data21.toolId === void 0) {
                      const err62 = { instancePath: instancePath + "/calls/entries/" + i0, schemaPath: "#/definitions/BrowserProgramActivityCall/required", keyword: "required", params: { missingProperty: "toolId" }, message: "must have required property 'toolId'" };
                      if (vErrors === null) {
                        vErrors = [err62];
                      } else {
                        vErrors.push(err62);
                      }
                      errors++;
                    }
                    if (data21.status === void 0) {
                      const err63 = { instancePath: instancePath + "/calls/entries/" + i0, schemaPath: "#/definitions/BrowserProgramActivityCall/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
                      if (vErrors === null) {
                        vErrors = [err63];
                      } else {
                        vErrors.push(err63);
                      }
                      errors++;
                    }
                    for (const key6 in data21) {
                      if (!(key6 === "callIndex" || key6 === "sequence" || key6 === "toolId" || key6 === "status" || key6 === "inputSummary" || key6 === "summary" || key6 === "retried")) {
                        const err64 = { instancePath: instancePath + "/calls/entries/" + i0, schemaPath: "#/definitions/BrowserProgramActivityCall/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key6 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err64];
                        } else {
                          vErrors.push(err64);
                        }
                        errors++;
                      }
                    }
                    if (data21.callIndex !== void 0) {
                      let data22 = data21.callIndex;
                      if (!(typeof data22 == "number" && (!(data22 % 1) && !isNaN(data22)) && isFinite(data22))) {
                        const err65 = { instancePath: instancePath + "/calls/entries/" + i0 + "/callIndex", schemaPath: "#/definitions/BrowserProgramActivityCall/properties/callIndex/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                        if (vErrors === null) {
                          vErrors = [err65];
                        } else {
                          vErrors.push(err65);
                        }
                        errors++;
                      }
                      if (typeof data22 == "number" && isFinite(data22)) {
                        if (data22 > 127 || isNaN(data22)) {
                          const err66 = { instancePath: instancePath + "/calls/entries/" + i0 + "/callIndex", schemaPath: "#/definitions/BrowserProgramActivityCall/properties/callIndex/maximum", keyword: "maximum", params: { comparison: "<=", limit: 127 }, message: "must be <= 127" };
                          if (vErrors === null) {
                            vErrors = [err66];
                          } else {
                            vErrors.push(err66);
                          }
                          errors++;
                        }
                        if (data22 < 0 || isNaN(data22)) {
                          const err67 = { instancePath: instancePath + "/calls/entries/" + i0 + "/callIndex", schemaPath: "#/definitions/BrowserProgramActivityCall/properties/callIndex/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
                          if (vErrors === null) {
                            vErrors = [err67];
                          } else {
                            vErrors.push(err67);
                          }
                          errors++;
                        }
                      }
                    }
                    if (data21.sequence !== void 0) {
                      let data23 = data21.sequence;
                      if (!(typeof data23 == "number" && (!(data23 % 1) && !isNaN(data23)) && isFinite(data23))) {
                        const err68 = { instancePath: instancePath + "/calls/entries/" + i0 + "/sequence", schemaPath: "#/definitions/BrowserProgramActivityCall/properties/sequence/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                        if (vErrors === null) {
                          vErrors = [err68];
                        } else {
                          vErrors.push(err68);
                        }
                        errors++;
                      }
                      if (typeof data23 == "number" && isFinite(data23)) {
                        if (data23 > 9007199254740991 || isNaN(data23)) {
                          const err69 = { instancePath: instancePath + "/calls/entries/" + i0 + "/sequence", schemaPath: "#/definitions/BrowserProgramActivityCall/properties/sequence/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                          if (vErrors === null) {
                            vErrors = [err69];
                          } else {
                            vErrors.push(err69);
                          }
                          errors++;
                        }
                        if (data23 < 1 || isNaN(data23)) {
                          const err70 = { instancePath: instancePath + "/calls/entries/" + i0 + "/sequence", schemaPath: "#/definitions/BrowserProgramActivityCall/properties/sequence/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
                          if (vErrors === null) {
                            vErrors = [err70];
                          } else {
                            vErrors.push(err70);
                          }
                          errors++;
                        }
                      }
                    }
                    if (data21.toolId !== void 0) {
                      let data24 = data21.toolId;
                      if (typeof data24 === "string") {
                        if (!pattern0.test(data24)) {
                          const err71 = { instancePath: instancePath + "/calls/entries/" + i0 + "/toolId", schemaPath: "#/definitions/BrowserProgramActivityCall/properties/toolId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                          if (vErrors === null) {
                            vErrors = [err71];
                          } else {
                            vErrors.push(err71);
                          }
                          errors++;
                        }
                      } else {
                        const err72 = { instancePath: instancePath + "/calls/entries/" + i0 + "/toolId", schemaPath: "#/definitions/BrowserProgramActivityCall/properties/toolId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err72];
                        } else {
                          vErrors.push(err72);
                        }
                        errors++;
                      }
                    }
                    if (data21.status !== void 0) {
                      let data25 = data21.status;
                      if (typeof data25 !== "string") {
                        const err73 = { instancePath: instancePath + "/calls/entries/" + i0 + "/status", schemaPath: "#/definitions/BrowserProgramActivityCall/properties/status/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err73];
                        } else {
                          vErrors.push(err73);
                        }
                        errors++;
                      }
                      if (!(data25 === "recorded" || data25 === "pending-result" || data25 === "completed" || data25 === "failed" || data25 === "rejected" || data25 === "waiting" || data25 === "outcome-unknown")) {
                        const err74 = { instancePath: instancePath + "/calls/entries/" + i0 + "/status", schemaPath: "#/definitions/BrowserProgramActivityCall/properties/status/enum", keyword: "enum", params: { allowedValues: schema15.properties.status.enum }, message: "must be equal to one of the allowed values" };
                        if (vErrors === null) {
                          vErrors = [err74];
                        } else {
                          vErrors.push(err74);
                        }
                        errors++;
                      }
                    }
                    if (data21.inputSummary !== void 0) {
                      let data26 = data21.inputSummary;
                      if (typeof data26 === "string") {
                        if (func3(data26) > 240) {
                          const err75 = { instancePath: instancePath + "/calls/entries/" + i0 + "/inputSummary", schemaPath: "#/definitions/BrowserProgramActivityCall/properties/inputSummary/maxLength", keyword: "maxLength", params: { limit: 240 }, message: "must NOT have more than 240 characters" };
                          if (vErrors === null) {
                            vErrors = [err75];
                          } else {
                            vErrors.push(err75);
                          }
                          errors++;
                        }
                      } else {
                        const err76 = { instancePath: instancePath + "/calls/entries/" + i0 + "/inputSummary", schemaPath: "#/definitions/BrowserProgramActivityCall/properties/inputSummary/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err76];
                        } else {
                          vErrors.push(err76);
                        }
                        errors++;
                      }
                    }
                    if (data21.summary !== void 0) {
                      let data27 = data21.summary;
                      if (typeof data27 === "string") {
                        if (func3(data27) > 500) {
                          const err77 = { instancePath: instancePath + "/calls/entries/" + i0 + "/summary", schemaPath: "#/definitions/BrowserProgramActivityCall/properties/summary/maxLength", keyword: "maxLength", params: { limit: 500 }, message: "must NOT have more than 500 characters" };
                          if (vErrors === null) {
                            vErrors = [err77];
                          } else {
                            vErrors.push(err77);
                          }
                          errors++;
                        }
                      } else {
                        const err78 = { instancePath: instancePath + "/calls/entries/" + i0 + "/summary", schemaPath: "#/definitions/BrowserProgramActivityCall/properties/summary/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err78];
                        } else {
                          vErrors.push(err78);
                        }
                        errors++;
                      }
                    }
                    if (data21.retried !== void 0) {
                      let data28 = data21.retried;
                      if (typeof data28 !== "boolean") {
                        const err79 = { instancePath: instancePath + "/calls/entries/" + i0 + "/retried", schemaPath: "#/definitions/BrowserProgramActivityCall/properties/retried/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                        if (vErrors === null) {
                          vErrors = [err79];
                        } else {
                          vErrors.push(err79);
                        }
                        errors++;
                      }
                      if (true !== data28) {
                        const err80 = { instancePath: instancePath + "/calls/entries/" + i0 + "/retried", schemaPath: "#/definitions/BrowserProgramActivityCall/properties/retried/const", keyword: "const", params: { allowedValue: true }, message: "must be equal to constant" };
                        if (vErrors === null) {
                          vErrors = [err80];
                        } else {
                          vErrors.push(err80);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err81 = { instancePath: instancePath + "/calls/entries/" + i0, schemaPath: "#/definitions/BrowserProgramActivityCall/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err81];
                    } else {
                      vErrors.push(err81);
                    }
                    errors++;
                  }
                }
              } else {
                const err82 = { instancePath: instancePath + "/calls/entries", schemaPath: "#/properties/calls/properties/entries/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                if (vErrors === null) {
                  vErrors = [err82];
                } else {
                  vErrors.push(err82);
                }
                errors++;
              }
            }
          } else {
            const err83 = { instancePath: instancePath + "/calls", schemaPath: "#/properties/calls/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err83];
            } else {
              vErrors.push(err83);
            }
            errors++;
          }
        }
      } else {
        const err84 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err84];
        } else {
          vErrors.push(err84);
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
export default require_BrowserProgramActivityDetail_validator();
