var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// BrowserRunChanges-validator.cjs
var require_BrowserRunChanges_validator = __commonJS({
  "BrowserRunChanges-validator.cjs"(exports, module) {
    module.exports = validate10;
    module.exports.default = validate10;
    var schema12 = { "type": "object", "properties": { "goalId": { "type": "string" }, "runId": { "type": "string" }, "committedThroughSequence": { "type": "number", "minimum": 0 }, "status": { "type": "string", "enum": ["complete", "partial", "unavailable"] }, "reasons": { "type": "array", "items": { "type": "string", "enum": ["unsupported_tool", "missing_evidence", "discontinuous", "limited", "unconfirmed"] } }, "files": { "type": "array", "items": { "type": "object", "properties": { "path": { "type": "string" }, "kind": { "type": "string", "enum": ["created", "modified", "deleted", "unavailable"] } }, "required": ["path", "kind"], "additionalProperties": false }, "description": "\u6267\u884C\u6839\u5185\u5B89\u5168\u7684\u76F8\u5BF9\u8DEF\u5F84\u3002\u4E0D\u53EF\u6838\u5B9E\u7684\u6587\u4EF6\u4E0D\u63D0\u4F9B\u5DEE\u5F02\u6B63\u6587\u3002" } }, "required": ["goalId", "runId", "committedThroughSequence", "status", "reasons", "files"], "additionalProperties": false, "description": "\u5DF2\u7ED3\u7B97 Run \u7684\u53D7\u9650\u6587\u4EF6\u5199\u5165\u5BA1\u9605\u3002\u4EC5\u6BD4\u8F83\u6709\u8FDE\u7EED\u8BC1\u636E\u7684\u6587\u4EF6\u7248\u672C\uFF0C\u4E0D\u7B49\u540C\u4E8E\u4ED3\u5E93\u5DEE\u5F02\u3002" };
    function validate10(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      ;
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.goalId === void 0) {
          const err0 = { instancePath, schemaPath: "#/definitions/BrowserRunChanges/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.runId === void 0) {
          const err1 = { instancePath, schemaPath: "#/definitions/BrowserRunChanges/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.committedThroughSequence === void 0) {
          const err2 = { instancePath, schemaPath: "#/definitions/BrowserRunChanges/required", keyword: "required", params: { missingProperty: "committedThroughSequence" }, message: "must have required property 'committedThroughSequence'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.status === void 0) {
          const err3 = { instancePath, schemaPath: "#/definitions/BrowserRunChanges/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        if (data.reasons === void 0) {
          const err4 = { instancePath, schemaPath: "#/definitions/BrowserRunChanges/required", keyword: "required", params: { missingProperty: "reasons" }, message: "must have required property 'reasons'" };
          if (vErrors === null) {
            vErrors = [err4];
          } else {
            vErrors.push(err4);
          }
          errors++;
        }
        if (data.files === void 0) {
          const err5 = { instancePath, schemaPath: "#/definitions/BrowserRunChanges/required", keyword: "required", params: { missingProperty: "files" }, message: "must have required property 'files'" };
          if (vErrors === null) {
            vErrors = [err5];
          } else {
            vErrors.push(err5);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "goalId" || key0 === "runId" || key0 === "committedThroughSequence" || key0 === "status" || key0 === "reasons" || key0 === "files")) {
            const err6 = { instancePath, schemaPath: "#/definitions/BrowserRunChanges/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
        }
        if (data.goalId !== void 0) {
          if (typeof data.goalId !== "string") {
            const err7 = { instancePath: instancePath + "/goalId", schemaPath: "#/definitions/BrowserRunChanges/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
        }
        if (data.runId !== void 0) {
          if (typeof data.runId !== "string") {
            const err8 = { instancePath: instancePath + "/runId", schemaPath: "#/definitions/BrowserRunChanges/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
        }
        if (data.committedThroughSequence !== void 0) {
          let data2 = data.committedThroughSequence;
          if (typeof data2 == "number" && isFinite(data2)) {
            if (data2 < 0 || isNaN(data2)) {
              const err9 = { instancePath: instancePath + "/committedThroughSequence", schemaPath: "#/definitions/BrowserRunChanges/properties/committedThroughSequence/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err9];
              } else {
                vErrors.push(err9);
              }
              errors++;
            }
          } else {
            const err10 = { instancePath: instancePath + "/committedThroughSequence", schemaPath: "#/definitions/BrowserRunChanges/properties/committedThroughSequence/type", keyword: "type", params: { type: "number" }, message: "must be number" };
            if (vErrors === null) {
              vErrors = [err10];
            } else {
              vErrors.push(err10);
            }
            errors++;
          }
        }
        if (data.status !== void 0) {
          let data3 = data.status;
          if (typeof data3 !== "string") {
            const err11 = { instancePath: instancePath + "/status", schemaPath: "#/definitions/BrowserRunChanges/properties/status/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err11];
            } else {
              vErrors.push(err11);
            }
            errors++;
          }
          if (!(data3 === "complete" || data3 === "partial" || data3 === "unavailable")) {
            const err12 = { instancePath: instancePath + "/status", schemaPath: "#/definitions/BrowserRunChanges/properties/status/enum", keyword: "enum", params: { allowedValues: schema12.properties.status.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err12];
            } else {
              vErrors.push(err12);
            }
            errors++;
          }
        }
        if (data.reasons !== void 0) {
          let data4 = data.reasons;
          if (Array.isArray(data4)) {
            const len0 = data4.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data5 = data4[i0];
              if (typeof data5 !== "string") {
                const err13 = { instancePath: instancePath + "/reasons/" + i0, schemaPath: "#/definitions/BrowserRunChanges/properties/reasons/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err13];
                } else {
                  vErrors.push(err13);
                }
                errors++;
              }
              if (!(data5 === "unsupported_tool" || data5 === "missing_evidence" || data5 === "discontinuous" || data5 === "limited" || data5 === "unconfirmed")) {
                const err14 = { instancePath: instancePath + "/reasons/" + i0, schemaPath: "#/definitions/BrowserRunChanges/properties/reasons/items/enum", keyword: "enum", params: { allowedValues: schema12.properties.reasons.items.enum }, message: "must be equal to one of the allowed values" };
                if (vErrors === null) {
                  vErrors = [err14];
                } else {
                  vErrors.push(err14);
                }
                errors++;
              }
            }
          } else {
            const err15 = { instancePath: instancePath + "/reasons", schemaPath: "#/definitions/BrowserRunChanges/properties/reasons/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err15];
            } else {
              vErrors.push(err15);
            }
            errors++;
          }
        }
        if (data.files !== void 0) {
          let data6 = data.files;
          if (Array.isArray(data6)) {
            const len1 = data6.length;
            for (let i1 = 0; i1 < len1; i1++) {
              let data7 = data6[i1];
              if (data7 && typeof data7 == "object" && !Array.isArray(data7)) {
                if (data7.path === void 0) {
                  const err16 = { instancePath: instancePath + "/files/" + i1, schemaPath: "#/definitions/BrowserRunChanges/properties/files/items/required", keyword: "required", params: { missingProperty: "path" }, message: "must have required property 'path'" };
                  if (vErrors === null) {
                    vErrors = [err16];
                  } else {
                    vErrors.push(err16);
                  }
                  errors++;
                }
                if (data7.kind === void 0) {
                  const err17 = { instancePath: instancePath + "/files/" + i1, schemaPath: "#/definitions/BrowserRunChanges/properties/files/items/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                  if (vErrors === null) {
                    vErrors = [err17];
                  } else {
                    vErrors.push(err17);
                  }
                  errors++;
                }
                for (const key1 in data7) {
                  if (!(key1 === "path" || key1 === "kind")) {
                    const err18 = { instancePath: instancePath + "/files/" + i1, schemaPath: "#/definitions/BrowserRunChanges/properties/files/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err18];
                    } else {
                      vErrors.push(err18);
                    }
                    errors++;
                  }
                }
                if (data7.path !== void 0) {
                  if (typeof data7.path !== "string") {
                    const err19 = { instancePath: instancePath + "/files/" + i1 + "/path", schemaPath: "#/definitions/BrowserRunChanges/properties/files/items/properties/path/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err19];
                    } else {
                      vErrors.push(err19);
                    }
                    errors++;
                  }
                }
                if (data7.kind !== void 0) {
                  let data9 = data7.kind;
                  if (typeof data9 !== "string") {
                    const err20 = { instancePath: instancePath + "/files/" + i1 + "/kind", schemaPath: "#/definitions/BrowserRunChanges/properties/files/items/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err20];
                    } else {
                      vErrors.push(err20);
                    }
                    errors++;
                  }
                  if (!(data9 === "created" || data9 === "modified" || data9 === "deleted" || data9 === "unavailable")) {
                    const err21 = { instancePath: instancePath + "/files/" + i1 + "/kind", schemaPath: "#/definitions/BrowserRunChanges/properties/files/items/properties/kind/enum", keyword: "enum", params: { allowedValues: schema12.properties.files.items.properties.kind.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err21];
                    } else {
                      vErrors.push(err21);
                    }
                    errors++;
                  }
                }
              } else {
                const err22 = { instancePath: instancePath + "/files/" + i1, schemaPath: "#/definitions/BrowserRunChanges/properties/files/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err22];
                } else {
                  vErrors.push(err22);
                }
                errors++;
              }
            }
          } else {
            const err23 = { instancePath: instancePath + "/files", schemaPath: "#/definitions/BrowserRunChanges/properties/files/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err23];
            } else {
              vErrors.push(err23);
            }
            errors++;
          }
        }
      } else {
        const err24 = { instancePath, schemaPath: "#/definitions/BrowserRunChanges/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err24];
        } else {
          vErrors.push(err24);
        }
        errors++;
      }
      validate10.errors = vErrors;
      return errors === 0;
    }
  }
});
export default require_BrowserRunChanges_validator();
