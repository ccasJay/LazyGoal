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
    var schema12 = { "type": "object", "properties": { "criteria": { "type": "array", "items": { "type": "object", "properties": { "source": { "type": "string", "enum": ["user", "stage", "observed"] }, "label": { "type": "string" }, "status": { "type": "string", "enum": ["passed", "failed", "stale", "unverified"] }, "runId": { "type": "string" }, "sequence": { "type": "number" }, "metric": { "type": "object", "properties": { "name": { "type": "string" }, "operator": { "type": "string", "enum": [">=", "<="] }, "target": { "type": "number" }, "unit": { "type": "string" }, "current": { "type": "number" }, "best": { "type": "number" }, "trend": { "type": "string", "enum": ["initial", "improved", "plateau", "regressed"] } }, "required": ["name", "operator", "target", "unit", "current", "best", "trend"], "additionalProperties": false } }, "required": ["source", "label", "status"], "additionalProperties": false }, "description": "\u6309\u6765\u6E90\u533A\u5206\u7528\u6237\u8981\u6C42\u3001\u9636\u6BB5\u63D0\u8BAE\u548C\u5DF2\u89C2\u5BDF\u5230\u7684\u9879\u76EE\u68C0\u67E5\uFF1B\u5E8F\u53F7\u6307\u5411\u63D0\u4EA4\u7684\u89C2\u5BDF\u3002" }, "goalId": { "type": "string", "pattern": "\\S" }, "currentRunId": { "type": "string", "pattern": "\\S" }, "historyPartial": { "type": "boolean", "description": "\u8F83\u65E9\u7684 Run \u5DF2\u88AB\u9884\u7B97\u88C1\u526A\u6216\u90E8\u5206\u8F68\u8FF9\u65E0\u6CD5\u8BFB\u53D6\uFF0C\u4E0D\u80FD\u628A\u7F3A\u8BC1\u5F53\u6210\u672A\u66FE\u6267\u884C\u3002" }, "requirements": { "type": "array", "items": { "type": "object", "properties": { "id": { "type": "string" }, "requestedRunNumber": { "type": "integer" }, "scopes": { "type": "array", "items": { "type": "string" }, "maxItems": 16 }, "status": { "type": "string", "enum": ["passed", "failed", "unverified"] }, "reason": { "type": ["string", "null"], "enum": ["not_run", "partial_scope", "output_incomplete", "workspace_changed", "workspace_unavailable", "scope_unspecified", "history_partial", null] }, "unverifiedScopes": { "type": "array", "items": { "type": "string" } } }, "required": ["id", "requestedRunNumber", "scopes", "status", "reason", "unverifiedScopes"], "additionalProperties": false }, "description": "\u5C1A\u9002\u7528\u7684\u7528\u6237\u8981\u6C42\uFF0C\u53CA\u5728\u5F53\u524D\u5DE5\u4F5C\u533A\u80FD\u591F\u786E\u8BA4\u548C\u4E0D\u80FD\u786E\u8BA4\u7684\u90E8\u5206\u3002", "maxItems": 16 }, "evidence": { "type": "array", "items": { "type": "object", "properties": { "runId": { "type": "string" }, "runNumber": { "type": "integer" }, "sequence": { "type": "integer" }, "watermark": { "type": "integer", "description": "\u8BB0\u5F55\u6240\u5728 Run \u7684\u63D0\u4EA4\u6C34\u4F4D\uFF0C\u5B9A\u4F4D Trajectory \u65F6\u4E0D\u53EF\u66FF\u6362\u4E3A\u5F53\u524D Run \u7684\u503C\u3002" }, "command": { "type": "string", "maxLength": 2048 }, "paths": { "type": "array", "items": { "type": "string" }, "maxItems": 32 }, "exitCode": { "type": "integer" }, "current": { "type": "boolean", "description": "\u5F53\u524D\u5DE5\u4F5C\u533A\u4E0E\u5F53\u65F6\u6267\u884C\u7684\u6587\u4EF6\u7248\u672C\u4E00\u81F4\u3002" }, "counts": { "anyOf": [{ "type": "object", "properties": { "tests": { "type": "integer" }, "passed": { "type": "integer" }, "failed": { "type": "integer" }, "skipped": { "type": "integer" }, "cancelled": { "type": "integer" }, "todo": { "type": "integer" } }, "required": ["tests", "passed", "failed", "skipped", "cancelled", "todo"], "additionalProperties": false }, { "type": "null" }] } }, "required": ["runId", "runNumber", "sequence", "watermark", "command", "paths", "exitCode", "current", "counts"], "additionalProperties": false }, "description": "\u7531\u5B9E\u9645 Bash \u542F\u52A8\u3001\u7ED3\u675F\u548C\u63D0\u4EA4 Observation \u7ED1\u5B9A\u7684\u6709\u754C\u5386\u53F2\u3002\u5DE5\u4F5C\u533A\u8FC7\u671F\u4E0D\u4F1A\u7BE1\u6539\u5386\u53F2\u7ED3\u679C\u3002", "maxItems": 12 } }, "required": ["goalId", "currentRunId", "historyPartial", "requirements", "evidence"], "additionalProperties": false, "description": "\u7528\u6237\u8981\u6C42\u3001\u9636\u6BB5\u6761\u4EF6\u4E0E\u9879\u76EE\u68C0\u67E5\u7684\u53EA\u8BFB\u6838\u9A8C\u7ED3\u679C\u3002\u9636\u6BB5\u63D0\u8BAE\u4E0D\u8BC1\u660E\u901A\u8FC7\uFF0C\u54CD\u5E94\u7701\u7565\u539F\u59CB\u8F93\u51FA\u4E0E\u5DE5\u4F5C\u533A\u5370\u8BB0\u3002" };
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
          if (!(key0 === "criteria" || key0 === "goalId" || key0 === "currentRunId" || key0 === "historyPartial" || key0 === "requirements" || key0 === "evidence")) {
            const err5 = { instancePath, schemaPath: "#/definitions/BrowserGoalVerification/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
        if (data.criteria !== void 0) {
          let data0 = data.criteria;
          if (Array.isArray(data0)) {
            const len0 = data0.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data1 = data0[i0];
              if (data1 && typeof data1 == "object" && !Array.isArray(data1)) {
                if (data1.source === void 0) {
                  const err6 = { instancePath: instancePath + "/criteria/" + i0, schemaPath: "#/definitions/BrowserGoalVerification/properties/criteria/items/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
                  if (vErrors === null) {
                    vErrors = [err6];
                  } else {
                    vErrors.push(err6);
                  }
                  errors++;
                }
                if (data1.label === void 0) {
                  const err7 = { instancePath: instancePath + "/criteria/" + i0, schemaPath: "#/definitions/BrowserGoalVerification/properties/criteria/items/required", keyword: "required", params: { missingProperty: "label" }, message: "must have required property 'label'" };
                  if (vErrors === null) {
                    vErrors = [err7];
                  } else {
                    vErrors.push(err7);
                  }
                  errors++;
                }
                if (data1.status === void 0) {
                  const err8 = { instancePath: instancePath + "/criteria/" + i0, schemaPath: "#/definitions/BrowserGoalVerification/properties/criteria/items/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
                  if (vErrors === null) {
                    vErrors = [err8];
                  } else {
                    vErrors.push(err8);
                  }
                  errors++;
                }
                for (const key1 in data1) {
                  if (!(key1 === "source" || key1 === "label" || key1 === "status" || key1 === "runId" || key1 === "sequence" || key1 === "metric")) {
                    const err9 = { instancePath: instancePath + "/criteria/" + i0, schemaPath: "#/definitions/BrowserGoalVerification/properties/criteria/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err9];
                    } else {
                      vErrors.push(err9);
                    }
                    errors++;
                  }
                }
                if (data1.source !== void 0) {
                  let data2 = data1.source;
                  if (typeof data2 !== "string") {
                    const err10 = { instancePath: instancePath + "/criteria/" + i0 + "/source", schemaPath: "#/definitions/BrowserGoalVerification/properties/criteria/items/properties/source/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err10];
                    } else {
                      vErrors.push(err10);
                    }
                    errors++;
                  }
                  if (!(data2 === "user" || data2 === "stage" || data2 === "observed")) {
                    const err11 = { instancePath: instancePath + "/criteria/" + i0 + "/source", schemaPath: "#/definitions/BrowserGoalVerification/properties/criteria/items/properties/source/enum", keyword: "enum", params: { allowedValues: schema12.properties.criteria.items.properties.source.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err11];
                    } else {
                      vErrors.push(err11);
                    }
                    errors++;
                  }
                }
                if (data1.label !== void 0) {
                  if (typeof data1.label !== "string") {
                    const err12 = { instancePath: instancePath + "/criteria/" + i0 + "/label", schemaPath: "#/definitions/BrowserGoalVerification/properties/criteria/items/properties/label/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err12];
                    } else {
                      vErrors.push(err12);
                    }
                    errors++;
                  }
                }
                if (data1.status !== void 0) {
                  let data4 = data1.status;
                  if (typeof data4 !== "string") {
                    const err13 = { instancePath: instancePath + "/criteria/" + i0 + "/status", schemaPath: "#/definitions/BrowserGoalVerification/properties/criteria/items/properties/status/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err13];
                    } else {
                      vErrors.push(err13);
                    }
                    errors++;
                  }
                  if (!(data4 === "passed" || data4 === "failed" || data4 === "stale" || data4 === "unverified")) {
                    const err14 = { instancePath: instancePath + "/criteria/" + i0 + "/status", schemaPath: "#/definitions/BrowserGoalVerification/properties/criteria/items/properties/status/enum", keyword: "enum", params: { allowedValues: schema12.properties.criteria.items.properties.status.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err14];
                    } else {
                      vErrors.push(err14);
                    }
                    errors++;
                  }
                }
                if (data1.runId !== void 0) {
                  if (typeof data1.runId !== "string") {
                    const err15 = { instancePath: instancePath + "/criteria/" + i0 + "/runId", schemaPath: "#/definitions/BrowserGoalVerification/properties/criteria/items/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err15];
                    } else {
                      vErrors.push(err15);
                    }
                    errors++;
                  }
                }
                if (data1.sequence !== void 0) {
                  let data6 = data1.sequence;
                  if (!(typeof data6 == "number" && isFinite(data6))) {
                    const err16 = { instancePath: instancePath + "/criteria/" + i0 + "/sequence", schemaPath: "#/definitions/BrowserGoalVerification/properties/criteria/items/properties/sequence/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err16];
                    } else {
                      vErrors.push(err16);
                    }
                    errors++;
                  }
                }
                if (data1.metric !== void 0) {
                  let data7 = data1.metric;
                  if (data7 && typeof data7 == "object" && !Array.isArray(data7)) {
                    if (data7.name === void 0) {
                      const err17 = { instancePath: instancePath + "/criteria/" + i0 + "/metric", schemaPath: "#/definitions/BrowserGoalVerification/properties/criteria/items/properties/metric/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                      if (vErrors === null) {
                        vErrors = [err17];
                      } else {
                        vErrors.push(err17);
                      }
                      errors++;
                    }
                    if (data7.operator === void 0) {
                      const err18 = { instancePath: instancePath + "/criteria/" + i0 + "/metric", schemaPath: "#/definitions/BrowserGoalVerification/properties/criteria/items/properties/metric/required", keyword: "required", params: { missingProperty: "operator" }, message: "must have required property 'operator'" };
                      if (vErrors === null) {
                        vErrors = [err18];
                      } else {
                        vErrors.push(err18);
                      }
                      errors++;
                    }
                    if (data7.target === void 0) {
                      const err19 = { instancePath: instancePath + "/criteria/" + i0 + "/metric", schemaPath: "#/definitions/BrowserGoalVerification/properties/criteria/items/properties/metric/required", keyword: "required", params: { missingProperty: "target" }, message: "must have required property 'target'" };
                      if (vErrors === null) {
                        vErrors = [err19];
                      } else {
                        vErrors.push(err19);
                      }
                      errors++;
                    }
                    if (data7.unit === void 0) {
                      const err20 = { instancePath: instancePath + "/criteria/" + i0 + "/metric", schemaPath: "#/definitions/BrowserGoalVerification/properties/criteria/items/properties/metric/required", keyword: "required", params: { missingProperty: "unit" }, message: "must have required property 'unit'" };
                      if (vErrors === null) {
                        vErrors = [err20];
                      } else {
                        vErrors.push(err20);
                      }
                      errors++;
                    }
                    if (data7.current === void 0) {
                      const err21 = { instancePath: instancePath + "/criteria/" + i0 + "/metric", schemaPath: "#/definitions/BrowserGoalVerification/properties/criteria/items/properties/metric/required", keyword: "required", params: { missingProperty: "current" }, message: "must have required property 'current'" };
                      if (vErrors === null) {
                        vErrors = [err21];
                      } else {
                        vErrors.push(err21);
                      }
                      errors++;
                    }
                    if (data7.best === void 0) {
                      const err22 = { instancePath: instancePath + "/criteria/" + i0 + "/metric", schemaPath: "#/definitions/BrowserGoalVerification/properties/criteria/items/properties/metric/required", keyword: "required", params: { missingProperty: "best" }, message: "must have required property 'best'" };
                      if (vErrors === null) {
                        vErrors = [err22];
                      } else {
                        vErrors.push(err22);
                      }
                      errors++;
                    }
                    if (data7.trend === void 0) {
                      const err23 = { instancePath: instancePath + "/criteria/" + i0 + "/metric", schemaPath: "#/definitions/BrowserGoalVerification/properties/criteria/items/properties/metric/required", keyword: "required", params: { missingProperty: "trend" }, message: "must have required property 'trend'" };
                      if (vErrors === null) {
                        vErrors = [err23];
                      } else {
                        vErrors.push(err23);
                      }
                      errors++;
                    }
                    for (const key2 in data7) {
                      if (!(key2 === "name" || key2 === "operator" || key2 === "target" || key2 === "unit" || key2 === "current" || key2 === "best" || key2 === "trend")) {
                        const err24 = { instancePath: instancePath + "/criteria/" + i0 + "/metric", schemaPath: "#/definitions/BrowserGoalVerification/properties/criteria/items/properties/metric/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err24];
                        } else {
                          vErrors.push(err24);
                        }
                        errors++;
                      }
                    }
                    if (data7.name !== void 0) {
                      if (typeof data7.name !== "string") {
                        const err25 = { instancePath: instancePath + "/criteria/" + i0 + "/metric/name", schemaPath: "#/definitions/BrowserGoalVerification/properties/criteria/items/properties/metric/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err25];
                        } else {
                          vErrors.push(err25);
                        }
                        errors++;
                      }
                    }
                    if (data7.operator !== void 0) {
                      let data9 = data7.operator;
                      if (typeof data9 !== "string") {
                        const err26 = { instancePath: instancePath + "/criteria/" + i0 + "/metric/operator", schemaPath: "#/definitions/BrowserGoalVerification/properties/criteria/items/properties/metric/properties/operator/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err26];
                        } else {
                          vErrors.push(err26);
                        }
                        errors++;
                      }
                      if (!(data9 === ">=" || data9 === "<=")) {
                        const err27 = { instancePath: instancePath + "/criteria/" + i0 + "/metric/operator", schemaPath: "#/definitions/BrowserGoalVerification/properties/criteria/items/properties/metric/properties/operator/enum", keyword: "enum", params: { allowedValues: schema12.properties.criteria.items.properties.metric.properties.operator.enum }, message: "must be equal to one of the allowed values" };
                        if (vErrors === null) {
                          vErrors = [err27];
                        } else {
                          vErrors.push(err27);
                        }
                        errors++;
                      }
                    }
                    if (data7.target !== void 0) {
                      let data10 = data7.target;
                      if (!(typeof data10 == "number" && isFinite(data10))) {
                        const err28 = { instancePath: instancePath + "/criteria/" + i0 + "/metric/target", schemaPath: "#/definitions/BrowserGoalVerification/properties/criteria/items/properties/metric/properties/target/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                        if (vErrors === null) {
                          vErrors = [err28];
                        } else {
                          vErrors.push(err28);
                        }
                        errors++;
                      }
                    }
                    if (data7.unit !== void 0) {
                      if (typeof data7.unit !== "string") {
                        const err29 = { instancePath: instancePath + "/criteria/" + i0 + "/metric/unit", schemaPath: "#/definitions/BrowserGoalVerification/properties/criteria/items/properties/metric/properties/unit/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err29];
                        } else {
                          vErrors.push(err29);
                        }
                        errors++;
                      }
                    }
                    if (data7.current !== void 0) {
                      let data12 = data7.current;
                      if (!(typeof data12 == "number" && isFinite(data12))) {
                        const err30 = { instancePath: instancePath + "/criteria/" + i0 + "/metric/current", schemaPath: "#/definitions/BrowserGoalVerification/properties/criteria/items/properties/metric/properties/current/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                        if (vErrors === null) {
                          vErrors = [err30];
                        } else {
                          vErrors.push(err30);
                        }
                        errors++;
                      }
                    }
                    if (data7.best !== void 0) {
                      let data13 = data7.best;
                      if (!(typeof data13 == "number" && isFinite(data13))) {
                        const err31 = { instancePath: instancePath + "/criteria/" + i0 + "/metric/best", schemaPath: "#/definitions/BrowserGoalVerification/properties/criteria/items/properties/metric/properties/best/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                        if (vErrors === null) {
                          vErrors = [err31];
                        } else {
                          vErrors.push(err31);
                        }
                        errors++;
                      }
                    }
                    if (data7.trend !== void 0) {
                      let data14 = data7.trend;
                      if (typeof data14 !== "string") {
                        const err32 = { instancePath: instancePath + "/criteria/" + i0 + "/metric/trend", schemaPath: "#/definitions/BrowserGoalVerification/properties/criteria/items/properties/metric/properties/trend/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err32];
                        } else {
                          vErrors.push(err32);
                        }
                        errors++;
                      }
                      if (!(data14 === "initial" || data14 === "improved" || data14 === "plateau" || data14 === "regressed")) {
                        const err33 = { instancePath: instancePath + "/criteria/" + i0 + "/metric/trend", schemaPath: "#/definitions/BrowserGoalVerification/properties/criteria/items/properties/metric/properties/trend/enum", keyword: "enum", params: { allowedValues: schema12.properties.criteria.items.properties.metric.properties.trend.enum }, message: "must be equal to one of the allowed values" };
                        if (vErrors === null) {
                          vErrors = [err33];
                        } else {
                          vErrors.push(err33);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err34 = { instancePath: instancePath + "/criteria/" + i0 + "/metric", schemaPath: "#/definitions/BrowserGoalVerification/properties/criteria/items/properties/metric/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err34];
                    } else {
                      vErrors.push(err34);
                    }
                    errors++;
                  }
                }
              } else {
                const err35 = { instancePath: instancePath + "/criteria/" + i0, schemaPath: "#/definitions/BrowserGoalVerification/properties/criteria/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err35];
                } else {
                  vErrors.push(err35);
                }
                errors++;
              }
            }
          } else {
            const err36 = { instancePath: instancePath + "/criteria", schemaPath: "#/definitions/BrowserGoalVerification/properties/criteria/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err36];
            } else {
              vErrors.push(err36);
            }
            errors++;
          }
        }
        if (data.goalId !== void 0) {
          let data15 = data.goalId;
          if (typeof data15 === "string") {
            if (!pattern0.test(data15)) {
              const err37 = { instancePath: instancePath + "/goalId", schemaPath: "#/definitions/BrowserGoalVerification/properties/goalId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err37];
              } else {
                vErrors.push(err37);
              }
              errors++;
            }
          } else {
            const err38 = { instancePath: instancePath + "/goalId", schemaPath: "#/definitions/BrowserGoalVerification/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err38];
            } else {
              vErrors.push(err38);
            }
            errors++;
          }
        }
        if (data.currentRunId !== void 0) {
          let data16 = data.currentRunId;
          if (typeof data16 === "string") {
            if (!pattern0.test(data16)) {
              const err39 = { instancePath: instancePath + "/currentRunId", schemaPath: "#/definitions/BrowserGoalVerification/properties/currentRunId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err39];
              } else {
                vErrors.push(err39);
              }
              errors++;
            }
          } else {
            const err40 = { instancePath: instancePath + "/currentRunId", schemaPath: "#/definitions/BrowserGoalVerification/properties/currentRunId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err40];
            } else {
              vErrors.push(err40);
            }
            errors++;
          }
        }
        if (data.historyPartial !== void 0) {
          if (typeof data.historyPartial !== "boolean") {
            const err41 = { instancePath: instancePath + "/historyPartial", schemaPath: "#/definitions/BrowserGoalVerification/properties/historyPartial/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
            if (vErrors === null) {
              vErrors = [err41];
            } else {
              vErrors.push(err41);
            }
            errors++;
          }
        }
        if (data.requirements !== void 0) {
          let data18 = data.requirements;
          if (Array.isArray(data18)) {
            if (data18.length > 16) {
              const err42 = { instancePath: instancePath + "/requirements", schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/maxItems", keyword: "maxItems", params: { limit: 16 }, message: "must NOT have more than 16 items" };
              if (vErrors === null) {
                vErrors = [err42];
              } else {
                vErrors.push(err42);
              }
              errors++;
            }
            const len1 = data18.length;
            for (let i1 = 0; i1 < len1; i1++) {
              let data19 = data18[i1];
              if (data19 && typeof data19 == "object" && !Array.isArray(data19)) {
                if (data19.id === void 0) {
                  const err43 = { instancePath: instancePath + "/requirements/" + i1, schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                  if (vErrors === null) {
                    vErrors = [err43];
                  } else {
                    vErrors.push(err43);
                  }
                  errors++;
                }
                if (data19.requestedRunNumber === void 0) {
                  const err44 = { instancePath: instancePath + "/requirements/" + i1, schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/required", keyword: "required", params: { missingProperty: "requestedRunNumber" }, message: "must have required property 'requestedRunNumber'" };
                  if (vErrors === null) {
                    vErrors = [err44];
                  } else {
                    vErrors.push(err44);
                  }
                  errors++;
                }
                if (data19.scopes === void 0) {
                  const err45 = { instancePath: instancePath + "/requirements/" + i1, schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/required", keyword: "required", params: { missingProperty: "scopes" }, message: "must have required property 'scopes'" };
                  if (vErrors === null) {
                    vErrors = [err45];
                  } else {
                    vErrors.push(err45);
                  }
                  errors++;
                }
                if (data19.status === void 0) {
                  const err46 = { instancePath: instancePath + "/requirements/" + i1, schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
                  if (vErrors === null) {
                    vErrors = [err46];
                  } else {
                    vErrors.push(err46);
                  }
                  errors++;
                }
                if (data19.reason === void 0) {
                  const err47 = { instancePath: instancePath + "/requirements/" + i1, schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/required", keyword: "required", params: { missingProperty: "reason" }, message: "must have required property 'reason'" };
                  if (vErrors === null) {
                    vErrors = [err47];
                  } else {
                    vErrors.push(err47);
                  }
                  errors++;
                }
                if (data19.unverifiedScopes === void 0) {
                  const err48 = { instancePath: instancePath + "/requirements/" + i1, schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/required", keyword: "required", params: { missingProperty: "unverifiedScopes" }, message: "must have required property 'unverifiedScopes'" };
                  if (vErrors === null) {
                    vErrors = [err48];
                  } else {
                    vErrors.push(err48);
                  }
                  errors++;
                }
                for (const key3 in data19) {
                  if (!(key3 === "id" || key3 === "requestedRunNumber" || key3 === "scopes" || key3 === "status" || key3 === "reason" || key3 === "unverifiedScopes")) {
                    const err49 = { instancePath: instancePath + "/requirements/" + i1, schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err49];
                    } else {
                      vErrors.push(err49);
                    }
                    errors++;
                  }
                }
                if (data19.id !== void 0) {
                  if (typeof data19.id !== "string") {
                    const err50 = { instancePath: instancePath + "/requirements/" + i1 + "/id", schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err50];
                    } else {
                      vErrors.push(err50);
                    }
                    errors++;
                  }
                }
                if (data19.requestedRunNumber !== void 0) {
                  let data21 = data19.requestedRunNumber;
                  if (!(typeof data21 == "number" && (!(data21 % 1) && !isNaN(data21)) && isFinite(data21))) {
                    const err51 = { instancePath: instancePath + "/requirements/" + i1 + "/requestedRunNumber", schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/properties/requestedRunNumber/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                    if (vErrors === null) {
                      vErrors = [err51];
                    } else {
                      vErrors.push(err51);
                    }
                    errors++;
                  }
                }
                if (data19.scopes !== void 0) {
                  let data22 = data19.scopes;
                  if (Array.isArray(data22)) {
                    if (data22.length > 16) {
                      const err52 = { instancePath: instancePath + "/requirements/" + i1 + "/scopes", schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/properties/scopes/maxItems", keyword: "maxItems", params: { limit: 16 }, message: "must NOT have more than 16 items" };
                      if (vErrors === null) {
                        vErrors = [err52];
                      } else {
                        vErrors.push(err52);
                      }
                      errors++;
                    }
                    const len2 = data22.length;
                    for (let i2 = 0; i2 < len2; i2++) {
                      if (typeof data22[i2] !== "string") {
                        const err53 = { instancePath: instancePath + "/requirements/" + i1 + "/scopes/" + i2, schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/properties/scopes/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err53];
                        } else {
                          vErrors.push(err53);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err54 = { instancePath: instancePath + "/requirements/" + i1 + "/scopes", schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/properties/scopes/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err54];
                    } else {
                      vErrors.push(err54);
                    }
                    errors++;
                  }
                }
                if (data19.status !== void 0) {
                  let data24 = data19.status;
                  if (typeof data24 !== "string") {
                    const err55 = { instancePath: instancePath + "/requirements/" + i1 + "/status", schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/properties/status/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err55];
                    } else {
                      vErrors.push(err55);
                    }
                    errors++;
                  }
                  if (!(data24 === "passed" || data24 === "failed" || data24 === "unverified")) {
                    const err56 = { instancePath: instancePath + "/requirements/" + i1 + "/status", schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/properties/status/enum", keyword: "enum", params: { allowedValues: schema12.properties.requirements.items.properties.status.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err56];
                    } else {
                      vErrors.push(err56);
                    }
                    errors++;
                  }
                }
                if (data19.reason !== void 0) {
                  let data25 = data19.reason;
                  if (typeof data25 !== "string" && data25 !== null) {
                    const err57 = { instancePath: instancePath + "/requirements/" + i1 + "/reason", schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/properties/reason/type", keyword: "type", params: { type: schema12.properties.requirements.items.properties.reason.type }, message: "must be string,null" };
                    if (vErrors === null) {
                      vErrors = [err57];
                    } else {
                      vErrors.push(err57);
                    }
                    errors++;
                  }
                  if (!(data25 === "not_run" || data25 === "partial_scope" || data25 === "output_incomplete" || data25 === "workspace_changed" || data25 === "workspace_unavailable" || data25 === "scope_unspecified" || data25 === "history_partial" || data25 === null)) {
                    const err58 = { instancePath: instancePath + "/requirements/" + i1 + "/reason", schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/properties/reason/enum", keyword: "enum", params: { allowedValues: schema12.properties.requirements.items.properties.reason.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err58];
                    } else {
                      vErrors.push(err58);
                    }
                    errors++;
                  }
                }
                if (data19.unverifiedScopes !== void 0) {
                  let data26 = data19.unverifiedScopes;
                  if (Array.isArray(data26)) {
                    const len3 = data26.length;
                    for (let i3 = 0; i3 < len3; i3++) {
                      if (typeof data26[i3] !== "string") {
                        const err59 = { instancePath: instancePath + "/requirements/" + i1 + "/unverifiedScopes/" + i3, schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/properties/unverifiedScopes/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err59];
                        } else {
                          vErrors.push(err59);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err60 = { instancePath: instancePath + "/requirements/" + i1 + "/unverifiedScopes", schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/properties/unverifiedScopes/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err60];
                    } else {
                      vErrors.push(err60);
                    }
                    errors++;
                  }
                }
              } else {
                const err61 = { instancePath: instancePath + "/requirements/" + i1, schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err61];
                } else {
                  vErrors.push(err61);
                }
                errors++;
              }
            }
          } else {
            const err62 = { instancePath: instancePath + "/requirements", schemaPath: "#/definitions/BrowserGoalVerification/properties/requirements/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err62];
            } else {
              vErrors.push(err62);
            }
            errors++;
          }
        }
        if (data.evidence !== void 0) {
          let data28 = data.evidence;
          if (Array.isArray(data28)) {
            if (data28.length > 12) {
              const err63 = { instancePath: instancePath + "/evidence", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/maxItems", keyword: "maxItems", params: { limit: 12 }, message: "must NOT have more than 12 items" };
              if (vErrors === null) {
                vErrors = [err63];
              } else {
                vErrors.push(err63);
              }
              errors++;
            }
            const len4 = data28.length;
            for (let i4 = 0; i4 < len4; i4++) {
              let data29 = data28[i4];
              if (data29 && typeof data29 == "object" && !Array.isArray(data29)) {
                if (data29.runId === void 0) {
                  const err64 = { instancePath: instancePath + "/evidence/" + i4, schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                  if (vErrors === null) {
                    vErrors = [err64];
                  } else {
                    vErrors.push(err64);
                  }
                  errors++;
                }
                if (data29.runNumber === void 0) {
                  const err65 = { instancePath: instancePath + "/evidence/" + i4, schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/required", keyword: "required", params: { missingProperty: "runNumber" }, message: "must have required property 'runNumber'" };
                  if (vErrors === null) {
                    vErrors = [err65];
                  } else {
                    vErrors.push(err65);
                  }
                  errors++;
                }
                if (data29.sequence === void 0) {
                  const err66 = { instancePath: instancePath + "/evidence/" + i4, schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/required", keyword: "required", params: { missingProperty: "sequence" }, message: "must have required property 'sequence'" };
                  if (vErrors === null) {
                    vErrors = [err66];
                  } else {
                    vErrors.push(err66);
                  }
                  errors++;
                }
                if (data29.watermark === void 0) {
                  const err67 = { instancePath: instancePath + "/evidence/" + i4, schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/required", keyword: "required", params: { missingProperty: "watermark" }, message: "must have required property 'watermark'" };
                  if (vErrors === null) {
                    vErrors = [err67];
                  } else {
                    vErrors.push(err67);
                  }
                  errors++;
                }
                if (data29.command === void 0) {
                  const err68 = { instancePath: instancePath + "/evidence/" + i4, schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/required", keyword: "required", params: { missingProperty: "command" }, message: "must have required property 'command'" };
                  if (vErrors === null) {
                    vErrors = [err68];
                  } else {
                    vErrors.push(err68);
                  }
                  errors++;
                }
                if (data29.paths === void 0) {
                  const err69 = { instancePath: instancePath + "/evidence/" + i4, schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/required", keyword: "required", params: { missingProperty: "paths" }, message: "must have required property 'paths'" };
                  if (vErrors === null) {
                    vErrors = [err69];
                  } else {
                    vErrors.push(err69);
                  }
                  errors++;
                }
                if (data29.exitCode === void 0) {
                  const err70 = { instancePath: instancePath + "/evidence/" + i4, schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/required", keyword: "required", params: { missingProperty: "exitCode" }, message: "must have required property 'exitCode'" };
                  if (vErrors === null) {
                    vErrors = [err70];
                  } else {
                    vErrors.push(err70);
                  }
                  errors++;
                }
                if (data29.current === void 0) {
                  const err71 = { instancePath: instancePath + "/evidence/" + i4, schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/required", keyword: "required", params: { missingProperty: "current" }, message: "must have required property 'current'" };
                  if (vErrors === null) {
                    vErrors = [err71];
                  } else {
                    vErrors.push(err71);
                  }
                  errors++;
                }
                if (data29.counts === void 0) {
                  const err72 = { instancePath: instancePath + "/evidence/" + i4, schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/required", keyword: "required", params: { missingProperty: "counts" }, message: "must have required property 'counts'" };
                  if (vErrors === null) {
                    vErrors = [err72];
                  } else {
                    vErrors.push(err72);
                  }
                  errors++;
                }
                for (const key4 in data29) {
                  if (!func2.call(schema12.properties.evidence.items.properties, key4)) {
                    const err73 = { instancePath: instancePath + "/evidence/" + i4, schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key4 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err73];
                    } else {
                      vErrors.push(err73);
                    }
                    errors++;
                  }
                }
                if (data29.runId !== void 0) {
                  if (typeof data29.runId !== "string") {
                    const err74 = { instancePath: instancePath + "/evidence/" + i4 + "/runId", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err74];
                    } else {
                      vErrors.push(err74);
                    }
                    errors++;
                  }
                }
                if (data29.runNumber !== void 0) {
                  let data31 = data29.runNumber;
                  if (!(typeof data31 == "number" && (!(data31 % 1) && !isNaN(data31)) && isFinite(data31))) {
                    const err75 = { instancePath: instancePath + "/evidence/" + i4 + "/runNumber", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/runNumber/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                    if (vErrors === null) {
                      vErrors = [err75];
                    } else {
                      vErrors.push(err75);
                    }
                    errors++;
                  }
                }
                if (data29.sequence !== void 0) {
                  let data32 = data29.sequence;
                  if (!(typeof data32 == "number" && (!(data32 % 1) && !isNaN(data32)) && isFinite(data32))) {
                    const err76 = { instancePath: instancePath + "/evidence/" + i4 + "/sequence", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/sequence/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                    if (vErrors === null) {
                      vErrors = [err76];
                    } else {
                      vErrors.push(err76);
                    }
                    errors++;
                  }
                }
                if (data29.watermark !== void 0) {
                  let data33 = data29.watermark;
                  if (!(typeof data33 == "number" && (!(data33 % 1) && !isNaN(data33)) && isFinite(data33))) {
                    const err77 = { instancePath: instancePath + "/evidence/" + i4 + "/watermark", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/watermark/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                    if (vErrors === null) {
                      vErrors = [err77];
                    } else {
                      vErrors.push(err77);
                    }
                    errors++;
                  }
                }
                if (data29.command !== void 0) {
                  let data34 = data29.command;
                  if (typeof data34 === "string") {
                    if (func3(data34) > 2048) {
                      const err78 = { instancePath: instancePath + "/evidence/" + i4 + "/command", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/command/maxLength", keyword: "maxLength", params: { limit: 2048 }, message: "must NOT have more than 2048 characters" };
                      if (vErrors === null) {
                        vErrors = [err78];
                      } else {
                        vErrors.push(err78);
                      }
                      errors++;
                    }
                  } else {
                    const err79 = { instancePath: instancePath + "/evidence/" + i4 + "/command", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/command/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err79];
                    } else {
                      vErrors.push(err79);
                    }
                    errors++;
                  }
                }
                if (data29.paths !== void 0) {
                  let data35 = data29.paths;
                  if (Array.isArray(data35)) {
                    if (data35.length > 32) {
                      const err80 = { instancePath: instancePath + "/evidence/" + i4 + "/paths", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/paths/maxItems", keyword: "maxItems", params: { limit: 32 }, message: "must NOT have more than 32 items" };
                      if (vErrors === null) {
                        vErrors = [err80];
                      } else {
                        vErrors.push(err80);
                      }
                      errors++;
                    }
                    const len5 = data35.length;
                    for (let i5 = 0; i5 < len5; i5++) {
                      if (typeof data35[i5] !== "string") {
                        const err81 = { instancePath: instancePath + "/evidence/" + i4 + "/paths/" + i5, schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/paths/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err81];
                        } else {
                          vErrors.push(err81);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err82 = { instancePath: instancePath + "/evidence/" + i4 + "/paths", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/paths/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err82];
                    } else {
                      vErrors.push(err82);
                    }
                    errors++;
                  }
                }
                if (data29.exitCode !== void 0) {
                  let data37 = data29.exitCode;
                  if (!(typeof data37 == "number" && (!(data37 % 1) && !isNaN(data37)) && isFinite(data37))) {
                    const err83 = { instancePath: instancePath + "/evidence/" + i4 + "/exitCode", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/exitCode/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                    if (vErrors === null) {
                      vErrors = [err83];
                    } else {
                      vErrors.push(err83);
                    }
                    errors++;
                  }
                }
                if (data29.current !== void 0) {
                  if (typeof data29.current !== "boolean") {
                    const err84 = { instancePath: instancePath + "/evidence/" + i4 + "/current", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/current/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                    if (vErrors === null) {
                      vErrors = [err84];
                    } else {
                      vErrors.push(err84);
                    }
                    errors++;
                  }
                }
                if (data29.counts !== void 0) {
                  let data39 = data29.counts;
                  const _errs86 = errors;
                  let valid18 = false;
                  const _errs87 = errors;
                  if (data39 && typeof data39 == "object" && !Array.isArray(data39)) {
                    if (data39.tests === void 0) {
                      const err85 = { instancePath: instancePath + "/evidence/" + i4 + "/counts", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/counts/anyOf/0/required", keyword: "required", params: { missingProperty: "tests" }, message: "must have required property 'tests'" };
                      if (vErrors === null) {
                        vErrors = [err85];
                      } else {
                        vErrors.push(err85);
                      }
                      errors++;
                    }
                    if (data39.passed === void 0) {
                      const err86 = { instancePath: instancePath + "/evidence/" + i4 + "/counts", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/counts/anyOf/0/required", keyword: "required", params: { missingProperty: "passed" }, message: "must have required property 'passed'" };
                      if (vErrors === null) {
                        vErrors = [err86];
                      } else {
                        vErrors.push(err86);
                      }
                      errors++;
                    }
                    if (data39.failed === void 0) {
                      const err87 = { instancePath: instancePath + "/evidence/" + i4 + "/counts", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/counts/anyOf/0/required", keyword: "required", params: { missingProperty: "failed" }, message: "must have required property 'failed'" };
                      if (vErrors === null) {
                        vErrors = [err87];
                      } else {
                        vErrors.push(err87);
                      }
                      errors++;
                    }
                    if (data39.skipped === void 0) {
                      const err88 = { instancePath: instancePath + "/evidence/" + i4 + "/counts", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/counts/anyOf/0/required", keyword: "required", params: { missingProperty: "skipped" }, message: "must have required property 'skipped'" };
                      if (vErrors === null) {
                        vErrors = [err88];
                      } else {
                        vErrors.push(err88);
                      }
                      errors++;
                    }
                    if (data39.cancelled === void 0) {
                      const err89 = { instancePath: instancePath + "/evidence/" + i4 + "/counts", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/counts/anyOf/0/required", keyword: "required", params: { missingProperty: "cancelled" }, message: "must have required property 'cancelled'" };
                      if (vErrors === null) {
                        vErrors = [err89];
                      } else {
                        vErrors.push(err89);
                      }
                      errors++;
                    }
                    if (data39.todo === void 0) {
                      const err90 = { instancePath: instancePath + "/evidence/" + i4 + "/counts", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/counts/anyOf/0/required", keyword: "required", params: { missingProperty: "todo" }, message: "must have required property 'todo'" };
                      if (vErrors === null) {
                        vErrors = [err90];
                      } else {
                        vErrors.push(err90);
                      }
                      errors++;
                    }
                    for (const key5 in data39) {
                      if (!(key5 === "tests" || key5 === "passed" || key5 === "failed" || key5 === "skipped" || key5 === "cancelled" || key5 === "todo")) {
                        const err91 = { instancePath: instancePath + "/evidence/" + i4 + "/counts", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/counts/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key5 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err91];
                        } else {
                          vErrors.push(err91);
                        }
                        errors++;
                      }
                    }
                    if (data39.tests !== void 0) {
                      let data40 = data39.tests;
                      if (!(typeof data40 == "number" && (!(data40 % 1) && !isNaN(data40)) && isFinite(data40))) {
                        const err92 = { instancePath: instancePath + "/evidence/" + i4 + "/counts/tests", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/counts/anyOf/0/properties/tests/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                        if (vErrors === null) {
                          vErrors = [err92];
                        } else {
                          vErrors.push(err92);
                        }
                        errors++;
                      }
                    }
                    if (data39.passed !== void 0) {
                      let data41 = data39.passed;
                      if (!(typeof data41 == "number" && (!(data41 % 1) && !isNaN(data41)) && isFinite(data41))) {
                        const err93 = { instancePath: instancePath + "/evidence/" + i4 + "/counts/passed", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/counts/anyOf/0/properties/passed/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                        if (vErrors === null) {
                          vErrors = [err93];
                        } else {
                          vErrors.push(err93);
                        }
                        errors++;
                      }
                    }
                    if (data39.failed !== void 0) {
                      let data42 = data39.failed;
                      if (!(typeof data42 == "number" && (!(data42 % 1) && !isNaN(data42)) && isFinite(data42))) {
                        const err94 = { instancePath: instancePath + "/evidence/" + i4 + "/counts/failed", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/counts/anyOf/0/properties/failed/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                        if (vErrors === null) {
                          vErrors = [err94];
                        } else {
                          vErrors.push(err94);
                        }
                        errors++;
                      }
                    }
                    if (data39.skipped !== void 0) {
                      let data43 = data39.skipped;
                      if (!(typeof data43 == "number" && (!(data43 % 1) && !isNaN(data43)) && isFinite(data43))) {
                        const err95 = { instancePath: instancePath + "/evidence/" + i4 + "/counts/skipped", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/counts/anyOf/0/properties/skipped/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                        if (vErrors === null) {
                          vErrors = [err95];
                        } else {
                          vErrors.push(err95);
                        }
                        errors++;
                      }
                    }
                    if (data39.cancelled !== void 0) {
                      let data44 = data39.cancelled;
                      if (!(typeof data44 == "number" && (!(data44 % 1) && !isNaN(data44)) && isFinite(data44))) {
                        const err96 = { instancePath: instancePath + "/evidence/" + i4 + "/counts/cancelled", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/counts/anyOf/0/properties/cancelled/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                        if (vErrors === null) {
                          vErrors = [err96];
                        } else {
                          vErrors.push(err96);
                        }
                        errors++;
                      }
                    }
                    if (data39.todo !== void 0) {
                      let data45 = data39.todo;
                      if (!(typeof data45 == "number" && (!(data45 % 1) && !isNaN(data45)) && isFinite(data45))) {
                        const err97 = { instancePath: instancePath + "/evidence/" + i4 + "/counts/todo", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/counts/anyOf/0/properties/todo/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                        if (vErrors === null) {
                          vErrors = [err97];
                        } else {
                          vErrors.push(err97);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err98 = { instancePath: instancePath + "/evidence/" + i4 + "/counts", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/counts/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err98];
                    } else {
                      vErrors.push(err98);
                    }
                    errors++;
                  }
                  var _valid0 = _errs87 === errors;
                  valid18 = valid18 || _valid0;
                  if (!valid18) {
                    const _errs102 = errors;
                    if (data39 !== null) {
                      const err99 = { instancePath: instancePath + "/evidence/" + i4 + "/counts", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/counts/anyOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
                      if (vErrors === null) {
                        vErrors = [err99];
                      } else {
                        vErrors.push(err99);
                      }
                      errors++;
                    }
                    var _valid0 = _errs102 === errors;
                    valid18 = valid18 || _valid0;
                  }
                  if (!valid18) {
                    const err100 = { instancePath: instancePath + "/evidence/" + i4 + "/counts", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/properties/counts/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                    if (vErrors === null) {
                      vErrors = [err100];
                    } else {
                      vErrors.push(err100);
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
                const err101 = { instancePath: instancePath + "/evidence/" + i4, schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err101];
                } else {
                  vErrors.push(err101);
                }
                errors++;
              }
            }
          } else {
            const err102 = { instancePath: instancePath + "/evidence", schemaPath: "#/definitions/BrowserGoalVerification/properties/evidence/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err102];
            } else {
              vErrors.push(err102);
            }
            errors++;
          }
        }
      } else {
        const err103 = { instancePath, schemaPath: "#/definitions/BrowserGoalVerification/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err103];
        } else {
          vErrors.push(err103);
        }
        errors++;
      }
      validate10.errors = vErrors;
      return errors === 0;
    }
  }
});
export default require_BrowserGoalVerification_validator();
