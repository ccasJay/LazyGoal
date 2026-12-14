var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// BrowserSessionInputResult-validator.cjs
var require_BrowserSessionInputResult_validator = __commonJS({
  "BrowserSessionInputResult-validator.cjs"(exports, module) {
    module.exports = validate10;
    module.exports.default = validate10;
    var schema13 = { "type": "object", "properties": { "goalId": { "type": "string", "pattern": "\\S" }, "inputId": { "type": "string", "pattern": "\\S" }, "kind": { "$ref": "#/definitions/BrowserSessionInputKind" }, "sequence": { "type": "integer", "maximum": 9007199254740991, "minimum": 1 }, "status": { "$ref": "#/definitions/BrowserSessionInputStatus" }, "rejection": { "type": "string", "enum": ["RUN_NOT_FOUND", "RUN_NOT_RUNNING", "INTERRUPT_CONFLICT"], "description": "\u4EC5\u8868\u793A\u5DF2\u53D7\u7406\u4E2D\u65AD\u7684\u660E\u786E\u62D2\u7EDD\uFF0C\u4E0D\u7528\u4E8E\u8D85\u65F6\u6216\u8BFB\u53D6\u5931\u8D25\u3002" }, "admittedAtRevision": { "type": "integer", "maximum": 9007199254740991, "minimum": 0 }, "targetRunId": { "type": "string", "pattern": "\\S" }, "appliedRunId": { "type": "string", "pattern": "\\S" }, "messageIndex": { "type": "integer", "maximum": 9007199254740991, "minimum": 0 } }, "required": ["goalId", "inputId", "kind", "sequence", "status", "admittedAtRevision"], "additionalProperties": false, "description": "\u4E00\u6761\u5DF2\u6301\u4E45\u5316\u8F93\u5165\u7684\u6536\u636E\u6295\u5F71\u3002" };
    var schema14 = { "type": "string", "enum": ["message", "spec", "steer", "interrupt", "respond", "resume", "retry", "queue_control", "compact"], "description": "\u4F1A\u8BDD\u8F93\u5165\u79CD\u7C7B\u3002" };
    var schema15 = { "type": "string", "enum": ["pending", "applied", "cleared", "rejected"], "description": "\u8F93\u5165\u8D26\u672C\u4E2D\u7684\u53D7\u7406\u72B6\u6001\u3002" };
    var func2 = Object.prototype.hasOwnProperty;
    var pattern0 = new RegExp("\\S", "u");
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
          if (!func2.call(schema13.properties, key0)) {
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
            const err12 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/BrowserSessionInputKind/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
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
          if (!(data4 === "pending" || data4 === "applied" || data4 === "cleared" || data4 === "rejected")) {
            const err17 = { instancePath: instancePath + "/status", schemaPath: "#/definitions/BrowserSessionInputStatus/enum", keyword: "enum", params: { allowedValues: schema15.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err17];
            } else {
              vErrors.push(err17);
            }
            errors++;
          }
        }
        if (data.rejection !== void 0) {
          let data5 = data.rejection;
          if (typeof data5 !== "string") {
            const err18 = { instancePath: instancePath + "/rejection", schemaPath: "#/properties/rejection/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err18];
            } else {
              vErrors.push(err18);
            }
            errors++;
          }
          if (!(data5 === "RUN_NOT_FOUND" || data5 === "RUN_NOT_RUNNING" || data5 === "INTERRUPT_CONFLICT")) {
            const err19 = { instancePath: instancePath + "/rejection", schemaPath: "#/properties/rejection/enum", keyword: "enum", params: { allowedValues: schema13.properties.rejection.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err19];
            } else {
              vErrors.push(err19);
            }
            errors++;
          }
        }
        if (data.admittedAtRevision !== void 0) {
          let data6 = data.admittedAtRevision;
          if (!(typeof data6 == "number" && (!(data6 % 1) && !isNaN(data6)) && isFinite(data6))) {
            const err20 = { instancePath: instancePath + "/admittedAtRevision", schemaPath: "#/properties/admittedAtRevision/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err20];
            } else {
              vErrors.push(err20);
            }
            errors++;
          }
          if (typeof data6 == "number" && isFinite(data6)) {
            if (data6 > 9007199254740991 || isNaN(data6)) {
              const err21 = { instancePath: instancePath + "/admittedAtRevision", schemaPath: "#/properties/admittedAtRevision/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err21];
              } else {
                vErrors.push(err21);
              }
              errors++;
            }
            if (data6 < 0 || isNaN(data6)) {
              const err22 = { instancePath: instancePath + "/admittedAtRevision", schemaPath: "#/properties/admittedAtRevision/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err22];
              } else {
                vErrors.push(err22);
              }
              errors++;
            }
          }
        }
        if (data.targetRunId !== void 0) {
          let data7 = data.targetRunId;
          if (typeof data7 === "string") {
            if (!pattern0.test(data7)) {
              const err23 = { instancePath: instancePath + "/targetRunId", schemaPath: "#/properties/targetRunId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err23];
              } else {
                vErrors.push(err23);
              }
              errors++;
            }
          } else {
            const err24 = { instancePath: instancePath + "/targetRunId", schemaPath: "#/properties/targetRunId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err24];
            } else {
              vErrors.push(err24);
            }
            errors++;
          }
        }
        if (data.appliedRunId !== void 0) {
          let data8 = data.appliedRunId;
          if (typeof data8 === "string") {
            if (!pattern0.test(data8)) {
              const err25 = { instancePath: instancePath + "/appliedRunId", schemaPath: "#/properties/appliedRunId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err25];
              } else {
                vErrors.push(err25);
              }
              errors++;
            }
          } else {
            const err26 = { instancePath: instancePath + "/appliedRunId", schemaPath: "#/properties/appliedRunId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err26];
            } else {
              vErrors.push(err26);
            }
            errors++;
          }
        }
        if (data.messageIndex !== void 0) {
          let data9 = data.messageIndex;
          if (!(typeof data9 == "number" && (!(data9 % 1) && !isNaN(data9)) && isFinite(data9))) {
            const err27 = { instancePath: instancePath + "/messageIndex", schemaPath: "#/properties/messageIndex/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err27];
            } else {
              vErrors.push(err27);
            }
            errors++;
          }
          if (typeof data9 == "number" && isFinite(data9)) {
            if (data9 > 9007199254740991 || isNaN(data9)) {
              const err28 = { instancePath: instancePath + "/messageIndex", schemaPath: "#/properties/messageIndex/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err28];
              } else {
                vErrors.push(err28);
              }
              errors++;
            }
            if (data9 < 0 || isNaN(data9)) {
              const err29 = { instancePath: instancePath + "/messageIndex", schemaPath: "#/properties/messageIndex/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err29];
              } else {
                vErrors.push(err29);
              }
              errors++;
            }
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
      validate12.errors = vErrors;
      return errors === 0;
    }
    var schema17 = { "type": "string", "enum": ["ATTACHMENT_INVALID", "ATTACHMENT_TOO_LARGE", "ATTACHMENT_STALE", "ATTACHMENT_UNAVAILABLE"], "description": "\u9644\u4EF6\u53D7\u7406\u9519\u8BEF\uFF0C\u4E0D\u643A\u5E26\u5BBF\u4E3B\u8DEF\u5F84\u6216\u6587\u4EF6\u6B63\u6587\u3002" };
    function validate14(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      const _errs0 = errors;
      let valid0 = false;
      const _errs1 = errors;
      if (typeof data !== "string") {
        const err0 = { instancePath, schemaPath: "#/definitions/BrowserTextAttachmentError/type", keyword: "type", params: { type: "string" }, message: "must be string" };
        if (vErrors === null) {
          vErrors = [err0];
        } else {
          vErrors.push(err0);
        }
        errors++;
      }
      if (!(data === "ATTACHMENT_INVALID" || data === "ATTACHMENT_TOO_LARGE" || data === "ATTACHMENT_STALE" || data === "ATTACHMENT_UNAVAILABLE")) {
        const err1 = { instancePath, schemaPath: "#/definitions/BrowserTextAttachmentError/enum", keyword: "enum", params: { allowedValues: schema17.enum }, message: "must be equal to one of the allowed values" };
        if (vErrors === null) {
          vErrors = [err1];
        } else {
          vErrors.push(err1);
        }
        errors++;
      }
      var _valid0 = _errs1 === errors;
      valid0 = valid0 || _valid0;
      if (!valid0) {
        const _errs4 = errors;
        if (typeof data !== "string") {
          const err2 = { instancePath, schemaPath: "#/anyOf/1/type", keyword: "type", params: { type: "string" }, message: "must be string" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if ("SKILL_UNAVAILABLE" !== data) {
          const err3 = { instancePath, schemaPath: "#/anyOf/1/const", keyword: "const", params: { allowedValue: "SKILL_UNAVAILABLE" }, message: "must be equal to constant" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        var _valid0 = _errs4 === errors;
        valid0 = valid0 || _valid0;
        if (!valid0) {
          const _errs6 = errors;
          if (typeof data !== "string") {
            const err4 = { instancePath, schemaPath: "#/anyOf/2/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
          if ("INVALID_INPUT" !== data) {
            const err5 = { instancePath, schemaPath: "#/anyOf/2/const", keyword: "const", params: { allowedValue: "INVALID_INPUT" }, message: "must be equal to constant" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
          var _valid0 = _errs6 === errors;
          valid0 = valid0 || _valid0;
          if (!valid0) {
            const _errs8 = errors;
            if (typeof data !== "string") {
              const err6 = { instancePath, schemaPath: "#/anyOf/3/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err6];
              } else {
                vErrors.push(err6);
              }
              errors++;
            }
            if ("SPEC_UNAVAILABLE" !== data) {
              const err7 = { instancePath, schemaPath: "#/anyOf/3/const", keyword: "const", params: { allowedValue: "SPEC_UNAVAILABLE" }, message: "must be equal to constant" };
              if (vErrors === null) {
                vErrors = [err7];
              } else {
                vErrors.push(err7);
              }
              errors++;
            }
            var _valid0 = _errs8 === errors;
            valid0 = valid0 || _valid0;
            if (!valid0) {
              const _errs10 = errors;
              if (typeof data !== "string") {
                const err8 = { instancePath, schemaPath: "#/anyOf/4/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err8];
                } else {
                  vErrors.push(err8);
                }
                errors++;
              }
              if ("SPEC_CHECKER_UNAVAILABLE" !== data) {
                const err9 = { instancePath, schemaPath: "#/anyOf/4/const", keyword: "const", params: { allowedValue: "SPEC_CHECKER_UNAVAILABLE" }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err9];
                } else {
                  vErrors.push(err9);
                }
                errors++;
              }
              var _valid0 = _errs10 === errors;
              valid0 = valid0 || _valid0;
              if (!valid0) {
                const _errs12 = errors;
                if (typeof data !== "string") {
                  const err10 = { instancePath, schemaPath: "#/anyOf/5/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err10];
                  } else {
                    vErrors.push(err10);
                  }
                  errors++;
                }
                if ("model_selection_required" !== data) {
                  const err11 = { instancePath, schemaPath: "#/anyOf/5/const", keyword: "const", params: { allowedValue: "model_selection_required" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err11];
                  } else {
                    vErrors.push(err11);
                  }
                  errors++;
                }
                var _valid0 = _errs12 === errors;
                valid0 = valid0 || _valid0;
                if (!valid0) {
                  const _errs14 = errors;
                  if (typeof data !== "string") {
                    const err12 = { instancePath, schemaPath: "#/anyOf/6/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err12];
                    } else {
                      vErrors.push(err12);
                    }
                    errors++;
                  }
                  if ("reasoning_effort_unsupported" !== data) {
                    const err13 = { instancePath, schemaPath: "#/anyOf/6/const", keyword: "const", params: { allowedValue: "reasoning_effort_unsupported" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err13];
                    } else {
                      vErrors.push(err13);
                    }
                    errors++;
                  }
                  var _valid0 = _errs14 === errors;
                  valid0 = valid0 || _valid0;
                  if (!valid0) {
                    const _errs16 = errors;
                    if (typeof data !== "string") {
                      const err14 = { instancePath, schemaPath: "#/anyOf/7/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err14];
                      } else {
                        vErrors.push(err14);
                      }
                      errors++;
                    }
                    if ("INPUT_CONFLICT" !== data) {
                      const err15 = { instancePath, schemaPath: "#/anyOf/7/const", keyword: "const", params: { allowedValue: "INPUT_CONFLICT" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err15];
                      } else {
                        vErrors.push(err15);
                      }
                      errors++;
                    }
                    var _valid0 = _errs16 === errors;
                    valid0 = valid0 || _valid0;
                    if (!valid0) {
                      const _errs18 = errors;
                      if (typeof data !== "string") {
                        const err16 = { instancePath, schemaPath: "#/anyOf/8/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err16];
                        } else {
                          vErrors.push(err16);
                        }
                        errors++;
                      }
                      if ("INPUT_NOT_FOUND" !== data) {
                        const err17 = { instancePath, schemaPath: "#/anyOf/8/const", keyword: "const", params: { allowedValue: "INPUT_NOT_FOUND" }, message: "must be equal to constant" };
                        if (vErrors === null) {
                          vErrors = [err17];
                        } else {
                          vErrors.push(err17);
                        }
                        errors++;
                      }
                      var _valid0 = _errs18 === errors;
                      valid0 = valid0 || _valid0;
                      if (!valid0) {
                        const _errs20 = errors;
                        if (typeof data !== "string") {
                          const err18 = { instancePath, schemaPath: "#/anyOf/9/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err18];
                          } else {
                            vErrors.push(err18);
                          }
                          errors++;
                        }
                        if ("GOAL_NOT_FOUND" !== data) {
                          const err19 = { instancePath, schemaPath: "#/anyOf/9/const", keyword: "const", params: { allowedValue: "GOAL_NOT_FOUND" }, message: "must be equal to constant" };
                          if (vErrors === null) {
                            vErrors = [err19];
                          } else {
                            vErrors.push(err19);
                          }
                          errors++;
                        }
                        var _valid0 = _errs20 === errors;
                        valid0 = valid0 || _valid0;
                        if (!valid0) {
                          const _errs22 = errors;
                          if (typeof data !== "string") {
                            const err20 = { instancePath, schemaPath: "#/anyOf/10/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err20];
                            } else {
                              vErrors.push(err20);
                            }
                            errors++;
                          }
                          if ("BUSY" !== data) {
                            const err21 = { instancePath, schemaPath: "#/anyOf/10/const", keyword: "const", params: { allowedValue: "BUSY" }, message: "must be equal to constant" };
                            if (vErrors === null) {
                              vErrors = [err21];
                            } else {
                              vErrors.push(err21);
                            }
                            errors++;
                          }
                          var _valid0 = _errs22 === errors;
                          valid0 = valid0 || _valid0;
                          if (!valid0) {
                            const _errs24 = errors;
                            if (typeof data !== "string") {
                              const err22 = { instancePath, schemaPath: "#/anyOf/11/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err22];
                              } else {
                                vErrors.push(err22);
                              }
                              errors++;
                            }
                            if ("STEER_CONFLICT" !== data) {
                              const err23 = { instancePath, schemaPath: "#/anyOf/11/const", keyword: "const", params: { allowedValue: "STEER_CONFLICT" }, message: "must be equal to constant" };
                              if (vErrors === null) {
                                vErrors = [err23];
                              } else {
                                vErrors.push(err23);
                              }
                              errors++;
                            }
                            var _valid0 = _errs24 === errors;
                            valid0 = valid0 || _valid0;
                            if (!valid0) {
                              const _errs26 = errors;
                              if (typeof data !== "string") {
                                const err24 = { instancePath, schemaPath: "#/anyOf/12/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err24];
                                } else {
                                  vErrors.push(err24);
                                }
                                errors++;
                              }
                              if ("INTERRUPT_CONFLICT" !== data) {
                                const err25 = { instancePath, schemaPath: "#/anyOf/12/const", keyword: "const", params: { allowedValue: "INTERRUPT_CONFLICT" }, message: "must be equal to constant" };
                                if (vErrors === null) {
                                  vErrors = [err25];
                                } else {
                                  vErrors.push(err25);
                                }
                                errors++;
                              }
                              var _valid0 = _errs26 === errors;
                              valid0 = valid0 || _valid0;
                              if (!valid0) {
                                const _errs28 = errors;
                                if (typeof data !== "string") {
                                  const err26 = { instancePath, schemaPath: "#/anyOf/13/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err26];
                                  } else {
                                    vErrors.push(err26);
                                  }
                                  errors++;
                                }
                                if ("STALE_REVISION" !== data) {
                                  const err27 = { instancePath, schemaPath: "#/anyOf/13/const", keyword: "const", params: { allowedValue: "STALE_REVISION" }, message: "must be equal to constant" };
                                  if (vErrors === null) {
                                    vErrors = [err27];
                                  } else {
                                    vErrors.push(err27);
                                  }
                                  errors++;
                                }
                                var _valid0 = _errs28 === errors;
                                valid0 = valid0 || _valid0;
                                if (!valid0) {
                                  const _errs30 = errors;
                                  if (typeof data !== "string") {
                                    const err28 = { instancePath, schemaPath: "#/anyOf/14/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err28];
                                    } else {
                                      vErrors.push(err28);
                                    }
                                    errors++;
                                  }
                                  if ("INTERACTION_MISMATCH" !== data) {
                                    const err29 = { instancePath, schemaPath: "#/anyOf/14/const", keyword: "const", params: { allowedValue: "INTERACTION_MISMATCH" }, message: "must be equal to constant" };
                                    if (vErrors === null) {
                                      vErrors = [err29];
                                    } else {
                                      vErrors.push(err29);
                                    }
                                    errors++;
                                  }
                                  var _valid0 = _errs30 === errors;
                                  valid0 = valid0 || _valid0;
                                  if (!valid0) {
                                    const _errs32 = errors;
                                    if (typeof data !== "string") {
                                      const err30 = { instancePath, schemaPath: "#/anyOf/15/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err30];
                                      } else {
                                        vErrors.push(err30);
                                      }
                                      errors++;
                                    }
                                    if ("INTERACTION_REQUIRED" !== data) {
                                      const err31 = { instancePath, schemaPath: "#/anyOf/15/const", keyword: "const", params: { allowedValue: "INTERACTION_REQUIRED" }, message: "must be equal to constant" };
                                      if (vErrors === null) {
                                        vErrors = [err31];
                                      } else {
                                        vErrors.push(err31);
                                      }
                                      errors++;
                                    }
                                    var _valid0 = _errs32 === errors;
                                    valid0 = valid0 || _valid0;
                                    if (!valid0) {
                                      const _errs34 = errors;
                                      if (typeof data !== "string") {
                                        const err32 = { instancePath, schemaPath: "#/anyOf/16/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                        if (vErrors === null) {
                                          vErrors = [err32];
                                        } else {
                                          vErrors.push(err32);
                                        }
                                        errors++;
                                      }
                                      if ("QUEUE_PAUSED" !== data) {
                                        const err33 = { instancePath, schemaPath: "#/anyOf/16/const", keyword: "const", params: { allowedValue: "QUEUE_PAUSED" }, message: "must be equal to constant" };
                                        if (vErrors === null) {
                                          vErrors = [err33];
                                        } else {
                                          vErrors.push(err33);
                                        }
                                        errors++;
                                      }
                                      var _valid0 = _errs34 === errors;
                                      valid0 = valid0 || _valid0;
                                      if (!valid0) {
                                        const _errs36 = errors;
                                        if (typeof data !== "string") {
                                          const err34 = { instancePath, schemaPath: "#/anyOf/17/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                          if (vErrors === null) {
                                            vErrors = [err34];
                                          } else {
                                            vErrors.push(err34);
                                          }
                                          errors++;
                                        }
                                        if ("RUN_NOT_RESUMABLE" !== data) {
                                          const err35 = { instancePath, schemaPath: "#/anyOf/17/const", keyword: "const", params: { allowedValue: "RUN_NOT_RESUMABLE" }, message: "must be equal to constant" };
                                          if (vErrors === null) {
                                            vErrors = [err35];
                                          } else {
                                            vErrors.push(err35);
                                          }
                                          errors++;
                                        }
                                        var _valid0 = _errs36 === errors;
                                        valid0 = valid0 || _valid0;
                                        if (!valid0) {
                                          const _errs38 = errors;
                                          if (typeof data !== "string") {
                                            const err36 = { instancePath, schemaPath: "#/anyOf/18/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                            if (vErrors === null) {
                                              vErrors = [err36];
                                            } else {
                                              vErrors.push(err36);
                                            }
                                            errors++;
                                          }
                                          if ("QUEUE_FULL" !== data) {
                                            const err37 = { instancePath, schemaPath: "#/anyOf/18/const", keyword: "const", params: { allowedValue: "QUEUE_FULL" }, message: "must be equal to constant" };
                                            if (vErrors === null) {
                                              vErrors = [err37];
                                            } else {
                                              vErrors.push(err37);
                                            }
                                            errors++;
                                          }
                                          var _valid0 = _errs38 === errors;
                                          valid0 = valid0 || _valid0;
                                          if (!valid0) {
                                            const _errs40 = errors;
                                            if (typeof data !== "string") {
                                              const err38 = { instancePath, schemaPath: "#/anyOf/19/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                              if (vErrors === null) {
                                                vErrors = [err38];
                                              } else {
                                                vErrors.push(err38);
                                              }
                                              errors++;
                                            }
                                            if ("QUEUE_TEXT_TOO_LARGE" !== data) {
                                              const err39 = { instancePath, schemaPath: "#/anyOf/19/const", keyword: "const", params: { allowedValue: "QUEUE_TEXT_TOO_LARGE" }, message: "must be equal to constant" };
                                              if (vErrors === null) {
                                                vErrors = [err39];
                                              } else {
                                                vErrors.push(err39);
                                              }
                                              errors++;
                                            }
                                            var _valid0 = _errs40 === errors;
                                            valid0 = valid0 || _valid0;
                                            if (!valid0) {
                                              const _errs42 = errors;
                                              if (typeof data !== "string") {
                                                const err40 = { instancePath, schemaPath: "#/anyOf/20/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                                if (vErrors === null) {
                                                  vErrors = [err40];
                                                } else {
                                                  vErrors.push(err40);
                                                }
                                                errors++;
                                              }
                                              if ("TEXT_TOO_LARGE" !== data) {
                                                const err41 = { instancePath, schemaPath: "#/anyOf/20/const", keyword: "const", params: { allowedValue: "TEXT_TOO_LARGE" }, message: "must be equal to constant" };
                                                if (vErrors === null) {
                                                  vErrors = [err41];
                                                } else {
                                                  vErrors.push(err41);
                                                }
                                                errors++;
                                              }
                                              var _valid0 = _errs42 === errors;
                                              valid0 = valid0 || _valid0;
                                              if (!valid0) {
                                                const _errs44 = errors;
                                                if (typeof data !== "string") {
                                                  const err42 = { instancePath, schemaPath: "#/anyOf/21/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                                  if (vErrors === null) {
                                                    vErrors = [err42];
                                                  } else {
                                                    vErrors.push(err42);
                                                  }
                                                  errors++;
                                                }
                                                if ("QUEUE_NOT_PAUSED" !== data) {
                                                  const err43 = { instancePath, schemaPath: "#/anyOf/21/const", keyword: "const", params: { allowedValue: "QUEUE_NOT_PAUSED" }, message: "must be equal to constant" };
                                                  if (vErrors === null) {
                                                    vErrors = [err43];
                                                  } else {
                                                    vErrors.push(err43);
                                                  }
                                                  errors++;
                                                }
                                                var _valid0 = _errs44 === errors;
                                                valid0 = valid0 || _valid0;
                                                if (!valid0) {
                                                  const _errs46 = errors;
                                                  if (typeof data !== "string") {
                                                    const err44 = { instancePath, schemaPath: "#/anyOf/22/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                                    if (vErrors === null) {
                                                      vErrors = [err44];
                                                    } else {
                                                      vErrors.push(err44);
                                                    }
                                                    errors++;
                                                  }
                                                  if ("QUEUE_REVISION_MISMATCH" !== data) {
                                                    const err45 = { instancePath, schemaPath: "#/anyOf/22/const", keyword: "const", params: { allowedValue: "QUEUE_REVISION_MISMATCH" }, message: "must be equal to constant" };
                                                    if (vErrors === null) {
                                                      vErrors = [err45];
                                                    } else {
                                                      vErrors.push(err45);
                                                    }
                                                    errors++;
                                                  }
                                                  var _valid0 = _errs46 === errors;
                                                  valid0 = valid0 || _valid0;
                                                  if (!valid0) {
                                                    const _errs48 = errors;
                                                    if (typeof data !== "string") {
                                                      const err46 = { instancePath, schemaPath: "#/anyOf/23/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                                      if (vErrors === null) {
                                                        vErrors = [err46];
                                                      } else {
                                                        vErrors.push(err46);
                                                      }
                                                      errors++;
                                                    }
                                                    if ("QUEUED_MESSAGE_NOT_FOUND" !== data) {
                                                      const err47 = { instancePath, schemaPath: "#/anyOf/23/const", keyword: "const", params: { allowedValue: "QUEUED_MESSAGE_NOT_FOUND" }, message: "must be equal to constant" };
                                                      if (vErrors === null) {
                                                        vErrors = [err47];
                                                      } else {
                                                        vErrors.push(err47);
                                                      }
                                                      errors++;
                                                    }
                                                    var _valid0 = _errs48 === errors;
                                                    valid0 = valid0 || _valid0;
                                                    if (!valid0) {
                                                      const _errs50 = errors;
                                                      if (typeof data !== "string") {
                                                        const err48 = { instancePath, schemaPath: "#/anyOf/24/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                                        if (vErrors === null) {
                                                          vErrors = [err48];
                                                        } else {
                                                          vErrors.push(err48);
                                                        }
                                                        errors++;
                                                      }
                                                      if ("RUN_NOT_FOUND" !== data) {
                                                        const err49 = { instancePath, schemaPath: "#/anyOf/24/const", keyword: "const", params: { allowedValue: "RUN_NOT_FOUND" }, message: "must be equal to constant" };
                                                        if (vErrors === null) {
                                                          vErrors = [err49];
                                                        } else {
                                                          vErrors.push(err49);
                                                        }
                                                        errors++;
                                                      }
                                                      var _valid0 = _errs50 === errors;
                                                      valid0 = valid0 || _valid0;
                                                      if (!valid0) {
                                                        const _errs52 = errors;
                                                        if (typeof data !== "string") {
                                                          const err50 = { instancePath, schemaPath: "#/anyOf/25/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                                          if (vErrors === null) {
                                                            vErrors = [err50];
                                                          } else {
                                                            vErrors.push(err50);
                                                          }
                                                          errors++;
                                                        }
                                                        if ("RUN_NOT_RUNNING" !== data) {
                                                          const err51 = { instancePath, schemaPath: "#/anyOf/25/const", keyword: "const", params: { allowedValue: "RUN_NOT_RUNNING" }, message: "must be equal to constant" };
                                                          if (vErrors === null) {
                                                            vErrors = [err51];
                                                          } else {
                                                            vErrors.push(err51);
                                                          }
                                                          errors++;
                                                        }
                                                        var _valid0 = _errs52 === errors;
                                                        valid0 = valid0 || _valid0;
                                                        if (!valid0) {
                                                          const _errs54 = errors;
                                                          if (typeof data !== "string") {
                                                            const err52 = { instancePath, schemaPath: "#/anyOf/26/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                                            if (vErrors === null) {
                                                              vErrors = [err52];
                                                            } else {
                                                              vErrors.push(err52);
                                                            }
                                                            errors++;
                                                          }
                                                          if ("CONTINUATION_UNAVAILABLE" !== data) {
                                                            const err53 = { instancePath, schemaPath: "#/anyOf/26/const", keyword: "const", params: { allowedValue: "CONTINUATION_UNAVAILABLE" }, message: "must be equal to constant" };
                                                            if (vErrors === null) {
                                                              vErrors = [err53];
                                                            } else {
                                                              vErrors.push(err53);
                                                            }
                                                            errors++;
                                                          }
                                                          var _valid0 = _errs54 === errors;
                                                          valid0 = valid0 || _valid0;
                                                          if (!valid0) {
                                                            const _errs56 = errors;
                                                            if (typeof data !== "string") {
                                                              const err54 = { instancePath, schemaPath: "#/anyOf/27/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                                              if (vErrors === null) {
                                                                vErrors = [err54];
                                                              } else {
                                                                vErrors.push(err54);
                                                              }
                                                              errors++;
                                                            }
                                                            if ("RUN_CONTROL_UNAVAILABLE" !== data) {
                                                              const err55 = { instancePath, schemaPath: "#/anyOf/27/const", keyword: "const", params: { allowedValue: "RUN_CONTROL_UNAVAILABLE" }, message: "must be equal to constant" };
                                                              if (vErrors === null) {
                                                                vErrors = [err55];
                                                              } else {
                                                                vErrors.push(err55);
                                                              }
                                                              errors++;
                                                            }
                                                            var _valid0 = _errs56 === errors;
                                                            valid0 = valid0 || _valid0;
                                                            if (!valid0) {
                                                              const _errs58 = errors;
                                                              if (typeof data !== "string") {
                                                                const err56 = { instancePath, schemaPath: "#/anyOf/28/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                                                if (vErrors === null) {
                                                                  vErrors = [err56];
                                                                } else {
                                                                  vErrors.push(err56);
                                                                }
                                                                errors++;
                                                              }
                                                              if ("CONTEXT_COMPACTION_UNAVAILABLE" !== data) {
                                                                const err57 = { instancePath, schemaPath: "#/anyOf/28/const", keyword: "const", params: { allowedValue: "CONTEXT_COMPACTION_UNAVAILABLE" }, message: "must be equal to constant" };
                                                                if (vErrors === null) {
                                                                  vErrors = [err57];
                                                                } else {
                                                                  vErrors.push(err57);
                                                                }
                                                                errors++;
                                                              }
                                                              var _valid0 = _errs58 === errors;
                                                              valid0 = valid0 || _valid0;
                                                              if (!valid0) {
                                                                const _errs60 = errors;
                                                                if (typeof data !== "string") {
                                                                  const err58 = { instancePath, schemaPath: "#/anyOf/29/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                                                  if (vErrors === null) {
                                                                    vErrors = [err58];
                                                                  } else {
                                                                    vErrors.push(err58);
                                                                  }
                                                                  errors++;
                                                                }
                                                                if ("input_admission_failed" !== data) {
                                                                  const err59 = { instancePath, schemaPath: "#/anyOf/29/const", keyword: "const", params: { allowedValue: "input_admission_failed" }, message: "must be equal to constant" };
                                                                  if (vErrors === null) {
                                                                    vErrors = [err59];
                                                                  } else {
                                                                    vErrors.push(err59);
                                                                  }
                                                                  errors++;
                                                                }
                                                                var _valid0 = _errs60 === errors;
                                                                valid0 = valid0 || _valid0;
                                                                if (!valid0) {
                                                                  const _errs62 = errors;
                                                                  if (typeof data !== "string") {
                                                                    const err60 = { instancePath, schemaPath: "#/anyOf/30/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                                                    if (vErrors === null) {
                                                                      vErrors = [err60];
                                                                    } else {
                                                                      vErrors.push(err60);
                                                                    }
                                                                    errors++;
                                                                  }
                                                                  if ("session_unavailable" !== data) {
                                                                    const err61 = { instancePath, schemaPath: "#/anyOf/30/const", keyword: "const", params: { allowedValue: "session_unavailable" }, message: "must be equal to constant" };
                                                                    if (vErrors === null) {
                                                                      vErrors = [err61];
                                                                    } else {
                                                                      vErrors.push(err61);
                                                                    }
                                                                    errors++;
                                                                  }
                                                                  var _valid0 = _errs62 === errors;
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
        const err62 = { instancePath, schemaPath: "#/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
        if (vErrors === null) {
          vErrors = [err62];
        } else {
          vErrors.push(err62);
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
      validate14.errors = vErrors;
      return errors === 0;
    }
    function validate11(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      const _errs0 = errors;
      let valid0 = false;
      const _errs1 = errors;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.ok === void 0) {
          const err0 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "ok" }, message: "must have required property 'ok'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.existing === void 0) {
          const err1 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "existing" }, message: "must have required property 'existing'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.receipt === void 0) {
          const err2 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "receipt" }, message: "must have required property 'receipt'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "ok" || key0 === "existing" || key0 === "receipt")) {
            const err3 = { instancePath, schemaPath: "#/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
        }
        if (data.ok !== void 0) {
          let data0 = data.ok;
          if (typeof data0 !== "boolean") {
            const err4 = { instancePath: instancePath + "/ok", schemaPath: "#/anyOf/0/properties/ok/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
          if (true !== data0) {
            const err5 = { instancePath: instancePath + "/ok", schemaPath: "#/anyOf/0/properties/ok/const", keyword: "const", params: { allowedValue: true }, message: "must be equal to constant" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
        if (data.existing !== void 0) {
          if (typeof data.existing !== "boolean") {
            const err6 = { instancePath: instancePath + "/existing", schemaPath: "#/anyOf/0/properties/existing/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
        }
        if (data.receipt !== void 0) {
          if (!validate12(data.receipt, { instancePath: instancePath + "/receipt", parentData: data, parentDataProperty: "receipt", rootData })) {
            vErrors = vErrors === null ? validate12.errors : vErrors.concat(validate12.errors);
            errors = vErrors.length;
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
          if (data.ok === void 0) {
            const err8 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "ok" }, message: "must have required property 'ok'" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
          if (data.error === void 0) {
            const err9 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "error" }, message: "must have required property 'error'" };
            if (vErrors === null) {
              vErrors = [err9];
            } else {
              vErrors.push(err9);
            }
            errors++;
          }
          for (const key1 in data) {
            if (!(key1 === "ok" || key1 === "error")) {
              const err10 = { instancePath, schemaPath: "#/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
              if (vErrors === null) {
                vErrors = [err10];
              } else {
                vErrors.push(err10);
              }
              errors++;
            }
          }
          if (data.ok !== void 0) {
            let data3 = data.ok;
            if (typeof data3 !== "boolean") {
              const err11 = { instancePath: instancePath + "/ok", schemaPath: "#/anyOf/1/properties/ok/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
              if (vErrors === null) {
                vErrors = [err11];
              } else {
                vErrors.push(err11);
              }
              errors++;
            }
            if (false !== data3) {
              const err12 = { instancePath: instancePath + "/ok", schemaPath: "#/anyOf/1/properties/ok/const", keyword: "const", params: { allowedValue: false }, message: "must be equal to constant" };
              if (vErrors === null) {
                vErrors = [err12];
              } else {
                vErrors.push(err12);
              }
              errors++;
            }
          }
          if (data.error !== void 0) {
            if (!validate14(data.error, { instancePath: instancePath + "/error", parentData: data, parentDataProperty: "error", rootData })) {
              vErrors = vErrors === null ? validate14.errors : vErrors.concat(validate14.errors);
              errors = vErrors.length;
            }
          }
        } else {
          const err13 = { instancePath, schemaPath: "#/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err13];
          } else {
            vErrors.push(err13);
          }
          errors++;
        }
        var _valid0 = _errs9 === errors;
        valid0 = valid0 || _valid0;
      }
      if (!valid0) {
        const err14 = { instancePath, schemaPath: "#/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
        if (vErrors === null) {
          vErrors = [err14];
        } else {
          vErrors.push(err14);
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
export default require_BrowserSessionInputResult_validator();
