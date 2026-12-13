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

// BrowserGoalVerification-validator.cjs
var require_BrowserGoalVerification_validator = __commonJS({
  "BrowserGoalVerification-validator.cjs"(exports, module) {
    module.exports = validate10;
    module.exports.default = validate10;
    var schema12 = { "type": "object", "properties": { "goalId": { "type": "string", "pattern": "\\S" }, "currentRunId": { "type": "string", "pattern": "\\S" }, "historyPartial": { "type": "boolean", "description": "\u8F83\u65E9\u7684 Run \u5DF2\u88AB\u9884\u7B97\u88C1\u526A\u6216\u90E8\u5206\u8F68\u8FF9\u65E0\u6CD5\u8BFB\u53D6\uFF0C\u4E0D\u80FD\u628A\u7F3A\u8BC1\u5F53\u6210\u672A\u66FE\u6267\u884C\u3002" }, "requirements": { "type": "array", "items": { "type": "object", "properties": { "id": { "type": "string" }, "requestedRunNumber": { "type": "integer" }, "scopes": { "type": "array", "items": { "type": "string" }, "maxItems": 16 }, "status": { "type": "string", "enum": ["passed", "failed", "unverified"] }, "reason": { "type": ["string", "null"], "enum": ["not_run", "partial_scope", "output_incomplete", "workspace_changed", "workspace_unavailable", "scope_unspecified", "history_partial", null] }, "unverifiedScopes": { "type": "array", "items": { "type": "string" } } }, "required": ["id", "requestedRunNumber", "scopes", "status", "reason", "unverifiedScopes"], "additionalProperties": false }, "description": "\u5C1A\u9002\u7528\u7684\u7528\u6237\u8981\u6C42\uFF0C\u53CA\u5728\u5F53\u524D\u5DE5\u4F5C\u533A\u80FD\u591F\u786E\u8BA4\u548C\u4E0D\u80FD\u786E\u8BA4\u7684\u90E8\u5206\u3002", "maxItems": 16 }, "evidence": { "type": "array", "items": { "type": "object", "properties": { "runId": { "type": "string" }, "runNumber": { "type": "integer" }, "sequence": { "type": "integer" }, "watermark": { "type": "integer", "description": "\u8BB0\u5F55\u6240\u5728 Run \u7684\u63D0\u4EA4\u6C34\u4F4D\uFF0C\u5B9A\u4F4D Trajectory \u65F6\u4E0D\u53EF\u66FF\u6362\u4E3A\u5F53\u524D Run \u7684\u503C\u3002" }, "command": { "type": "string", "maxLength": 2048 }, "paths": { "type": "array", "items": { "type": "string" }, "maxItems": 32 }, "exitCode": { "type": "integer" }, "current": { "type": "boolean", "description": "\u5F53\u524D\u5DE5\u4F5C\u533A\u4E0E\u5F53\u65F6\u6267\u884C\u7684\u6587\u4EF6\u7248\u672C\u4E00\u81F4\u3002" }, "counts": { "anyOf": [{ "type": "object", "properties": { "tests": { "type": "integer" }, "passed": { "type": "integer" }, "failed": { "type": "integer" }, "skipped": { "type": "integer" }, "cancelled": { "type": "integer" }, "todo": { "type": "integer" } }, "required": ["tests", "passed", "failed", "skipped", "cancelled", "todo"], "additionalProperties": false }, { "type": "null" }] } }, "required": ["runId", "runNumber", "sequence", "watermark", "command", "paths", "exitCode", "current", "counts"], "additionalProperties": false }, "description": "\u7531\u5B9E\u9645 Bash \u542F\u52A8\u3001\u7ED3\u675F\u548C\u63D0\u4EA4 Observation \u7ED1\u5B9A\u7684\u6709\u754C\u5386\u53F2\u3002\u5DE5\u4F5C\u533A\u8FC7\u671F\u4E0D\u4F1A\u7BE1\u6539\u5386\u53F2\u7ED3\u679C\u3002", "maxItems": 12 } }, "required": ["goalId", "currentRunId", "historyPartial", "requirements", "evidence"], "additionalProperties": false, "description": "\u7528\u6237\u660E\u786E\u8981\u6C42\u7684\u6D4B\u8BD5\u53CA\u5176\u5DF2\u63D0\u4EA4\u6267\u884C\u8BC1\u636E\u3002\u4E0E Run \u751F\u547D\u5468\u671F\u65E0\u5173\uFF1B\u4E0D\u5305\u542B\u6A21\u578B\u81EA\u8FF0\u3001\u539F\u59CB\u8F93\u51FA\u6216\u5DE5\u4F5C\u533A\u5370\u8BB0\u3002" };
    var pattern0 = new RegExp("\\S", "u");
    var func2 = Object.prototype.hasOwnProperty;
    var func3 = require_ucs2length().default;
    function validate10(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      ;
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.goalId === void 0) {
          const err0 = { instancePath, schemaPath: "#/definitions/BrowserGoalVerification/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.currentRunId === void 0) {
          const err1 = { instancePath, schemaPath: "#/definitions/BrowserGoalVerification/required", keyword: "required", params: { missingProperty: "currentRunId" }, message: "must have required property 'currentRunId'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.historyPartial === void 0) {
          const err2 = { instancePath, schemaPath: "#/definitions/BrowserGoalVerification/required", keyword: "required", params: { missingProperty: "historyPartial" }, message: "must have required property 'historyPartial'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.requirements === void 0) {
          const err3 = { instancePath, schemaPath: "#/definitions/BrowserGoalVerification/required", keyword: "required", params: { missingProperty: "requirements" }, message: "must have required property 'requirements'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        if (data.evidence === void 0) {
          const err4 = { instancePath, schemaPath: "#/definitions/BrowserGoalVerification/required", keyword: "required", params: { missingProperty: "evidence" }, message: "must have required property 'evidence'" };
          if (vErrors === null) {
            vErrors = [err4];
          } else {
            vErrors.push(err4);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "goalId" || key0 === "currentRunId" || key0 === "historyPartial" || key0 === "requirements" || key0 === "evidence")) {
            const err5 = { instancePath, schemaPath: "#/definitions/BrowserGoalVerification/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
        if (data.goalId !== void 0) {
          let data0 = data.goalId;
          if (typeof data0 === "string") {
            if (!pattern0.test(data0)) {
              const err6 = { instancePath: instancePath + "/goalId", schemaPath: "#/definitions/BrowserGoalVerification/properties/goalId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err6];
              } else {
                vErrors.push(err6);
              }
              errors++;
            }
          } else {
            const err7 = { instancePath: instancePath + "/goalId", schemaPath: "#/definitions/BrowserGoalVerification/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
        }
        if (data.currentRunId !== void 0) {
          let data1 = data.currentRunId;
          if (typeof data1 === "string") {
            if (!pattern0.test(data1)) {
              const err8 = { instancePath: instancePath + "/currentRunId", schemaPath: "#/definitions/BrowserGoalVerification/properties/currentRunId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err8];
              } else {
                vErrors.push(err8);
              }
              errors++;
            }
          } else {
            const err9 = { instancePath: instancePath + "/currentRunId", schemaPath: "#/definitions/BrowserGoalVerification/properties/currentRunId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err9];
            } else {
              vErrors.push(err9);
            }
            errors++;
          }
        }
        if (data.historyPartial !== void 0) {
          if (typeof data.historyPartial !== "boolean") {
            const err10 = { instancePath: instancePath + "/historyPartial", schemaPath: "#/definitions/BrowserGoalVerification/properties/historyPartial/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
            if (vErrors === null) {
              vErrors = [err10];
            } else {
              vErrors.push(err10);
            }
            errors++;
          }
        }
        if (data.requirements !== void 0) {
          let data3 = data.requirements;
          if (Array.isArray(data3)) {
            if (data3.length > 16) {
              const err11 = { instancePath: instancePath + "/requirements", schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/maxItems", keyword: "maxItems", params: { limit: 16 }, message: "must NOT have more than 16 items" };
              if (vErrors === null) {
                vErrors = [err11];
              } else {
                vErrors.push(err11);
              }
              errors++;
            }
            const len0 = data3.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data4 = data3[i0];
              if (data4 && typeof data4 == "object" && !Array.isArray(data4)) {
                if (data4.id === void 0) {
                  const err12 = { instancePath: instancePath + "/requirements/" + i0, schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                  if (vErrors === null) {
                    vErrors = [err12];
                  } else {
                    vErrors.push(err12);
                  }
                  errors++;
                }
                if (data4.requestedRunNumber === void 0) {
                  const err13 = { instancePath: instancePath + "/requirements/" + i0, schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/required", keyword: "required", params: { missingProperty: "requestedRunNumber" }, message: "must have required property 'requestedRunNumber'" };
                  if (vErrors === null) {
                    vErrors = [err13];
                  } else {
                    vErrors.push(err13);
                  }
                  errors++;
                }
                if (data4.scopes === void 0) {
                  const err14 = { instancePath: instancePath + "/requirements/" + i0, schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/required", keyword: "required", params: { missingProperty: "scopes" }, message: "must have required property 'scopes'" };
                  if (vErrors === null) {
                    vErrors = [err14];
                  } else {
                    vErrors.push(err14);
                  }
                  errors++;
                }
                if (data4.status === void 0) {
                  const err15 = { instancePath: instancePath + "/requirements/" + i0, schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
                  if (vErrors === null) {
                    vErrors = [err15];
                  } else {
                    vErrors.push(err15);
                  }
                  errors++;
                }
                if (data4.reason === void 0) {
                  const err16 = { instancePath: instancePath + "/requirements/" + i0, schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/required", keyword: "required", params: { missingProperty: "reason" }, message: "must have required property 'reason'" };
                  if (vErrors === null) {
                    vErrors = [err16];
                  } else {
                    vErrors.push(err16);
                  }
                  errors++;
                }
                if (data4.unverifiedScopes === void 0) {
                  const err17 = { instancePath: instancePath + "/requirements/" + i0, schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/required", keyword: "required", params: { missingProperty: "unverifiedScopes" }, message: "must have required property 'unverifiedScopes'" };
                  if (vErrors === null) {
                    vErrors = [err17];
                  } else {
                    vErrors.push(err17);
                  }
                  errors++;
                }
                for (const key1 in data4) {
                  if (!(key1 === "id" || key1 === "requestedRunNumber" || key1 === "scopes" || key1 === "status" || key1 === "reason" || key1 === "unverifiedScopes")) {
                    const err18 = { instancePath: instancePath + "/requirements/" + i0, schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err18];
                    } else {
                      vErrors.push(err18);
                    }
                    errors++;
                  }
                }
                if (data4.id !== void 0) {
                  if (typeof data4.id !== "string") {
                    const err19 = { instancePath: instancePath + "/requirements/" + i0 + "/id", schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err19];
                    } else {
                      vErrors.push(err19);
                    }
                    errors++;
                  }
                }
                if (data4.requestedRunNumber !== void 0) {
                  let data6 = data4.requestedRunNumber;
                  if (!(typeof data6 == "number" && (!(data6 % 1) && !isNaN(data6)) && isFinite(data6))) {
                    const err20 = { instancePath: instancePath + "/requirements/" + i0 + "/requestedRunNumber", schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/properties/requestedRunNumber/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                    if (vErrors === null) {
                      vErrors = [err20];
                    } else {
                      vErrors.push(err20);
                    }
                    errors++;
                  }
                }
                if (data4.scopes !== void 0) {
                  let data7 = data4.scopes;
                  if (Array.isArray(data7)) {
                    if (data7.length > 16) {
                      const err21 = { instancePath: instancePath + "/requirements/" + i0 + "/scopes", schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/properties/scopes/maxItems", keyword: "maxItems", params: { limit: 16 }, message: "must NOT have more than 16 items" };
                      if (vErrors === null) {
                        vErrors = [err21];
                      } else {
                        vErrors.push(err21);
                      }
                      errors++;
                    }
                    const len1 = data7.length;
                    for (let i1 = 0; i1 < len1; i1++) {
                      if (typeof data7[i1] !== "string") {
                        const err22 = { instancePath: instancePath + "/requirements/" + i0 + "/scopes/" + i1, schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/properties/scopes/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err22];
                        } else {
                          vErrors.push(err22);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err23 = { instancePath: instancePath + "/requirements/" + i0 + "/scopes", schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/properties/scopes/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err23];
                    } else {
                      vErrors.push(err23);
                    }
                    errors++;
                  }
                }
                if (data4.status !== void 0) {
                  let data9 = data4.status;
                  if (typeof data9 !== "string") {
                    const err24 = { instancePath: instancePath + "/requirements/" + i0 + "/status", schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/properties/status/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err24];
                    } else {
                      vErrors.push(err24);
                    }
                    errors++;
                  }
                  if (!(data9 === "passed" || data9 === "failed" || data9 === "unverified")) {
                    const err25 = { instancePath: instancePath + "/requirements/" + i0 + "/status", schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/properties/status/enum", keyword: "enum", params: { allowedValues: schema12.properties.requirements.items.properties.status.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err25];
                    } else {
                      vErrors.push(err25);
                    }
                    errors++;
                  }
                }
                if (data4.reason !== void 0) {
                  let data10 = data4.reason;
                  if (typeof data10 !== "string" && data10 !== null) {
                    const err26 = { instancePath: instancePath + "/requirements/" + i0 + "/reason", schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/properties/reason/type", keyword: "type", params: { type: schema12.properties.requirements.items.properties.reason.type }, message: "must be string,null" };
                    if (vErrors === null) {
                      vErrors = [err26];
                    } else {
                      vErrors.push(err26);
                    }
                    errors++;
                  }
                  if (!(data10 === "not_run" || data10 === "partial_scope" || data10 === "output_incomplete" || data10 === "workspace_changed" || data10 === "workspace_unavailable" || data10 === "scope_unspecified" || data10 === "history_partial" || data10 === null)) {
                    const err27 = { instancePath: instancePath + "/requirements/" + i0 + "/reason", schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/properties/reason/enum", keyword: "enum", params: { allowedValues: schema12.properties.requirements.items.properties.reason.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err27];
                    } else {
                      vErrors.push(err27);
                    }
                    errors++;
                  }
                }
                if (data4.unverifiedScopes !== void 0) {
                  let data11 = data4.unverifiedScopes;
                  if (Array.isArray(data11)) {
                    const len2 = data11.length;
                    for (let i2 = 0; i2 < len2; i2++) {
                      if (typeof data11[i2] !== "string") {
                        const err28 = { instancePath: instancePath + "/requirements/" + i0 + "/unverifiedScopes/" + i2, schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/properties/unverifiedScopes/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err28];
                        } else {
                          vErrors.push(err28);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err29 = { instancePath: instancePath + "/requirements/" + i0 + "/unverifiedScopes", schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/properties/unverifiedScopes/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err29];
                    } else {
                      vErrors.push(err29);
                    }
                    errors++;
                  }
                }
              } else {
                const err30 = { instancePath: instancePath + "/requirements/" + i0, schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err30];
                } else {
                  vErrors.push(err30);
                }
                errors++;
              }
            }
          } else {
            const err31 = { instancePath: instancePath + "/requirements", schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err31];
            } else {
              vErrors.push(err31);
            }
            errors++;
          }
        }
        if (data.evidence !== void 0) {
          let data13 = data.evidence;
          if (Array.isArray(data13)) {
            if (data13.length > 12) {
              const err32 = { instancePath: instancePath + "/evidence", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/maxItems", keyword: "maxItems", params: { limit: 12 }, message: "must NOT have more than 12 items" };
              if (vErrors === null) {
                vErrors = [err32];
              } else {
                vErrors.push(err32);
              }
              errors++;
            }
            const len3 = data13.length;
            for (let i3 = 0; i3 < len3; i3++) {
              let data14 = data13[i3];
              if (data14 && typeof data14 == "object" && !Array.isArray(data14)) {
                if (data14.runId === void 0) {
                  const err33 = { instancePath: instancePath + "/evidence/" + i3, schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                  if (vErrors === null) {
                    vErrors = [err33];
                  } else {
                    vErrors.push(err33);
                  }
                  errors++;
                }
                if (data14.runNumber === void 0) {
                  const err34 = { instancePath: instancePath + "/evidence/" + i3, schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/required", keyword: "required", params: { missingProperty: "runNumber" }, message: "must have required property 'runNumber'" };
                  if (vErrors === null) {
                    vErrors = [err34];
                  } else {
                    vErrors.push(err34);
                  }
                  errors++;
                }
                if (data14.sequence === void 0) {
                  const err35 = { instancePath: instancePath + "/evidence/" + i3, schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/required", keyword: "required", params: { missingProperty: "sequence" }, message: "must have required property 'sequence'" };
                  if (vErrors === null) {
                    vErrors = [err35];
                  } else {
                    vErrors.push(err35);
                  }
                  errors++;
                }
                if (data14.watermark === void 0) {
                  const err36 = { instancePath: instancePath + "/evidence/" + i3, schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/required", keyword: "required", params: { missingProperty: "watermark" }, message: "must have required property 'watermark'" };
                  if (vErrors === null) {
                    vErrors = [err36];
                  } else {
                    vErrors.push(err36);
                  }
                  errors++;
                }
                if (data14.command === void 0) {
                  const err37 = { instancePath: instancePath + "/evidence/" + i3, schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/required", keyword: "required", params: { missingProperty: "command" }, message: "must have required property 'command'" };
                  if (vErrors === null) {
                    vErrors = [err37];
                  } else {
                    vErrors.push(err37);
                  }
                  errors++;
                }
                if (data14.paths === void 0) {
                  const err38 = { instancePath: instancePath + "/evidence/" + i3, schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/required", keyword: "required", params: { missingProperty: "paths" }, message: "must have required property 'paths'" };
                  if (vErrors === null) {
                    vErrors = [err38];
                  } else {
                    vErrors.push(err38);
                  }
                  errors++;
                }
                if (data14.exitCode === void 0) {
                  const err39 = { instancePath: instancePath + "/evidence/" + i3, schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/required", keyword: "required", params: { missingProperty: "exitCode" }, message: "must have required property 'exitCode'" };
                  if (vErrors === null) {
                    vErrors = [err39];
                  } else {
                    vErrors.push(err39);
                  }
                  errors++;
                }
                if (data14.current === void 0) {
                  const err40 = { instancePath: instancePath + "/evidence/" + i3, schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/required", keyword: "required", params: { missingProperty: "current" }, message: "must have required property 'current'" };
                  if (vErrors === null) {
                    vErrors = [err40];
                  } else {
                    vErrors.push(err40);
                  }
                  errors++;
                }
                if (data14.counts === void 0) {
                  const err41 = { instancePath: instancePath + "/evidence/" + i3, schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/required", keyword: "required", params: { missingProperty: "counts" }, message: "must have required property 'counts'" };
                  if (vErrors === null) {
                    vErrors = [err41];
                  } else {
                    vErrors.push(err41);
                  }
                  errors++;
                }
                for (const key2 in data14) {
                  if (!func2.call(schema12.properties.evidence.items.properties, key2)) {
                    const err42 = { instancePath: instancePath + "/evidence/" + i3, schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err42];
                    } else {
                      vErrors.push(err42);
                    }
                    errors++;
                  }
                }
                if (data14.runId !== void 0) {
                  if (typeof data14.runId !== "string") {
                    const err43 = { instancePath: instancePath + "/evidence/" + i3 + "/runId", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err43];
                    } else {
                      vErrors.push(err43);
                    }
                    errors++;
                  }
                }
                if (data14.runNumber !== void 0) {
                  let data16 = data14.runNumber;
                  if (!(typeof data16 == "number" && (!(data16 % 1) && !isNaN(data16)) && isFinite(data16))) {
                    const err44 = { instancePath: instancePath + "/evidence/" + i3 + "/runNumber", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/runNumber/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                    if (vErrors === null) {
                      vErrors = [err44];
                    } else {
                      vErrors.push(err44);
                    }
                    errors++;
                  }
                }
                if (data14.sequence !== void 0) {
                  let data17 = data14.sequence;
                  if (!(typeof data17 == "number" && (!(data17 % 1) && !isNaN(data17)) && isFinite(data17))) {
                    const err45 = { instancePath: instancePath + "/evidence/" + i3 + "/sequence", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/sequence/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                    if (vErrors === null) {
                      vErrors = [err45];
                    } else {
                      vErrors.push(err45);
                    }
                    errors++;
                  }
                }
                if (data14.watermark !== void 0) {
                  let data18 = data14.watermark;
                  if (!(typeof data18 == "number" && (!(data18 % 1) && !isNaN(data18)) && isFinite(data18))) {
                    const err46 = { instancePath: instancePath + "/evidence/" + i3 + "/watermark", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/watermark/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                    if (vErrors === null) {
                      vErrors = [err46];
                    } else {
                      vErrors.push(err46);
                    }
                    errors++;
                  }
                }
                if (data14.command !== void 0) {
                  let data19 = data14.command;
                  if (typeof data19 === "string") {
                    if (func3(data19) > 2048) {
                      const err47 = { instancePath: instancePath + "/evidence/" + i3 + "/command", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/command/maxLength", keyword: "maxLength", params: { limit: 2048 }, message: "must NOT have more than 2048 characters" };
                      if (vErrors === null) {
                        vErrors = [err47];
                      } else {
                        vErrors.push(err47);
                      }
                      errors++;
                    }
                  } else {
                    const err48 = { instancePath: instancePath + "/evidence/" + i3 + "/command", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/command/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err48];
                    } else {
                      vErrors.push(err48);
                    }
                    errors++;
                  }
                }
                if (data14.paths !== void 0) {
                  let data20 = data14.paths;
                  if (Array.isArray(data20)) {
                    if (data20.length > 32) {
                      const err49 = { instancePath: instancePath + "/evidence/" + i3 + "/paths", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/paths/maxItems", keyword: "maxItems", params: { limit: 32 }, message: "must NOT have more than 32 items" };
                      if (vErrors === null) {
                        vErrors = [err49];
                      } else {
                        vErrors.push(err49);
                      }
                      errors++;
                    }
                    const len4 = data20.length;
                    for (let i4 = 0; i4 < len4; i4++) {
                      if (typeof data20[i4] !== "string") {
                        const err50 = { instancePath: instancePath + "/evidence/" + i3 + "/paths/" + i4, schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/paths/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err50];
                        } else {
                          vErrors.push(err50);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err51 = { instancePath: instancePath + "/evidence/" + i3 + "/paths", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/paths/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err51];
                    } else {
                      vErrors.push(err51);
                    }
                    errors++;
                  }
                }
                if (data14.exitCode !== void 0) {
                  let data22 = data14.exitCode;
                  if (!(typeof data22 == "number" && (!(data22 % 1) && !isNaN(data22)) && isFinite(data22))) {
                    const err52 = { instancePath: instancePath + "/evidence/" + i3 + "/exitCode", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/exitCode/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                    if (vErrors === null) {
                      vErrors = [err52];
                    } else {
                      vErrors.push(err52);
                    }
                    errors++;
                  }
                }
                if (data14.current !== void 0) {
                  if (typeof data14.current !== "boolean") {
                    const err53 = { instancePath: instancePath + "/evidence/" + i3 + "/current", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/current/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                    if (vErrors === null) {
                      vErrors = [err53];
                    } else {
                      vErrors.push(err53);
                    }
                    errors++;
                  }
                }
                if (data14.counts !== void 0) {
                  let data24 = data14.counts;
                  const _errs54 = errors;
                  let valid14 = false;
                  const _errs55 = errors;
                  if (data24 && typeof data24 == "object" && !Array.isArray(data24)) {
                    if (data24.tests === void 0) {
                      const err54 = { instancePath: instancePath + "/evidence/" + i3 + "/counts", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/counts/anyOf/0/required", keyword: "required", params: { missingProperty: "tests" }, message: "must have required property 'tests'" };
                      if (vErrors === null) {
                        vErrors = [err54];
                      } else {
                        vErrors.push(err54);
                      }
                      errors++;
                    }
                    if (data24.passed === void 0) {
                      const err55 = { instancePath: instancePath + "/evidence/" + i3 + "/counts", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/counts/anyOf/0/required", keyword: "required", params: { missingProperty: "passed" }, message: "must have required property 'passed'" };
                      if (vErrors === null) {
                        vErrors = [err55];
                      } else {
                        vErrors.push(err55);
                      }
                      errors++;
                    }
                    if (data24.failed === void 0) {
                      const err56 = { instancePath: instancePath + "/evidence/" + i3 + "/counts", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/counts/anyOf/0/required", keyword: "required", params: { missingProperty: "failed" }, message: "must have required property 'failed'" };
                      if (vErrors === null) {
                        vErrors = [err56];
                      } else {
                        vErrors.push(err56);
                      }
                      errors++;
                    }
                    if (data24.skipped === void 0) {
                      const err57 = { instancePath: instancePath + "/evidence/" + i3 + "/counts", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/counts/anyOf/0/required", keyword: "required", params: { missingProperty: "skipped" }, message: "must have required property 'skipped'" };
                      if (vErrors === null) {
                        vErrors = [err57];
                      } else {
                        vErrors.push(err57);
                      }
                      errors++;
                    }
                    if (data24.cancelled === void 0) {
                      const err58 = { instancePath: instancePath + "/evidence/" + i3 + "/counts", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/counts/anyOf/0/required", keyword: "required", params: { missingProperty: "cancelled" }, message: "must have required property 'cancelled'" };
                      if (vErrors === null) {
                        vErrors = [err58];
                      } else {
                        vErrors.push(err58);
                      }
                      errors++;
                    }
                    if (data24.todo === void 0) {
                      const err59 = { instancePath: instancePath + "/evidence/" + i3 + "/counts", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/counts/anyOf/0/required", keyword: "required", params: { missingProperty: "todo" }, message: "must have required property 'todo'" };
                      if (vErrors === null) {
                        vErrors = [err59];
                      } else {
                        vErrors.push(err59);
                      }
                      errors++;
                    }
                    for (const key3 in data24) {
                      if (!(key3 === "tests" || key3 === "passed" || key3 === "failed" || key3 === "skipped" || key3 === "cancelled" || key3 === "todo")) {
                        const err60 = { instancePath: instancePath + "/evidence/" + i3 + "/counts", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/counts/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err60];
                        } else {
                          vErrors.push(err60);
                        }
                        errors++;
                      }
                    }
                    if (data24.tests !== void 0) {
                      let data25 = data24.tests;
                      if (!(typeof data25 == "number" && (!(data25 % 1) && !isNaN(data25)) && isFinite(data25))) {
                        const err61 = { instancePath: instancePath + "/evidence/" + i3 + "/counts/tests", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/counts/anyOf/0/properties/tests/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                        if (vErrors === null) {
                          vErrors = [err61];
                        } else {
                          vErrors.push(err61);
                        }
                        errors++;
                      }
                    }
                    if (data24.passed !== void 0) {
                      let data26 = data24.passed;
                      if (!(typeof data26 == "number" && (!(data26 % 1) && !isNaN(data26)) && isFinite(data26))) {
                        const err62 = { instancePath: instancePath + "/evidence/" + i3 + "/counts/passed", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/counts/anyOf/0/properties/passed/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                        if (vErrors === null) {
                          vErrors = [err62];
                        } else {
                          vErrors.push(err62);
                        }
                        errors++;
                      }
                    }
                    if (data24.failed !== void 0) {
                      let data27 = data24.failed;
                      if (!(typeof data27 == "number" && (!(data27 % 1) && !isNaN(data27)) && isFinite(data27))) {
                        const err63 = { instancePath: instancePath + "/evidence/" + i3 + "/counts/failed", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/counts/anyOf/0/properties/failed/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                        if (vErrors === null) {
                          vErrors = [err63];
                        } else {
                          vErrors.push(err63);
                        }
                        errors++;
                      }
                    }
                    if (data24.skipped !== void 0) {
                      let data28 = data24.skipped;
                      if (!(typeof data28 == "number" && (!(data28 % 1) && !isNaN(data28)) && isFinite(data28))) {
                        const err64 = { instancePath: instancePath + "/evidence/" + i3 + "/counts/skipped", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/counts/anyOf/0/properties/skipped/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                        if (vErrors === null) {
                          vErrors = [err64];
                        } else {
                          vErrors.push(err64);
                        }
                        errors++;
                      }
                    }
                    if (data24.cancelled !== void 0) {
                      let data29 = data24.cancelled;
                      if (!(typeof data29 == "number" && (!(data29 % 1) && !isNaN(data29)) && isFinite(data29))) {
                        const err65 = { instancePath: instancePath + "/evidence/" + i3 + "/counts/cancelled", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/counts/anyOf/0/properties/cancelled/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                        if (vErrors === null) {
                          vErrors = [err65];
                        } else {
                          vErrors.push(err65);
                        }
                        errors++;
                      }
                    }
                    if (data24.todo !== void 0) {
                      let data30 = data24.todo;
                      if (!(typeof data30 == "number" && (!(data30 % 1) && !isNaN(data30)) && isFinite(data30))) {
                        const err66 = { instancePath: instancePath + "/evidence/" + i3 + "/counts/todo", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/counts/anyOf/0/properties/todo/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                        if (vErrors === null) {
                          vErrors = [err66];
                        } else {
                          vErrors.push(err66);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err67 = { instancePath: instancePath + "/evidence/" + i3 + "/counts", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/counts/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err67];
                    } else {
                      vErrors.push(err67);
                    }
                    errors++;
                  }
                  var _valid0 = _errs55 === errors;
                  valid14 = valid14 || _valid0;
                  if (!valid14) {
                    const _errs70 = errors;
                    if (data24 !== null) {
                      const err68 = { instancePath: instancePath + "/evidence/" + i3 + "/counts", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/counts/anyOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
                      if (vErrors === null) {
                        vErrors = [err68];
                      } else {
                        vErrors.push(err68);
                      }
                      errors++;
                    }
                    var _valid0 = _errs70 === errors;
                    valid14 = valid14 || _valid0;
                  }
                  if (!valid14) {
                    const err69 = { instancePath: instancePath + "/evidence/" + i3 + "/counts", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/counts/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                    if (vErrors === null) {
                      vErrors = [err69];
                    } else {
                      vErrors.push(err69);
                    }
                    errors++;
                  } else {
                    errors = _errs54;
                    if (vErrors !== null) {
                      if (_errs54) {
                        vErrors.length = _errs54;
                      } else {
                        vErrors = null;
                      }
                    }
                  }
                }
              } else {
                const err70 = { instancePath: instancePath + "/evidence/" + i3, schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err70];
                } else {
                  vErrors.push(err70);
                }
                errors++;
              }
            }
          } else {
            const err71 = { instancePath: instancePath + "/evidence", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err71];
            } else {
              vErrors.push(err71);
            }
            errors++;
          }
        }
      } else {
        const err72 = { instancePath, schemaPath: "#/definitions/BrowserGoalVerification/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err72];
        } else {
          vErrors.push(err72);
        }
        errors++;
      }
      validate10.errors = vErrors;
      return errors === 0;
    }
  }
});
export default require_BrowserGoalVerification_validator();
