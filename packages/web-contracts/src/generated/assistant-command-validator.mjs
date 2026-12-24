var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// BrowserAssistantCommand-validator.cjs
var require_BrowserAssistantCommand_validator = __commonJS({
  "BrowserAssistantCommand-validator.cjs"(exports, module) {
    module.exports = validate10;
    module.exports.default = validate10;
    var schema12 = { "anyOf": [{ "type": "object", "properties": { "kind": { "type": "string", "const": "delegate" }, "requestId": { "type": "string" }, "objective": { "type": "string" }, "acceptanceCriteria": { "type": "array", "items": { "type": "string" } }, "maxRequests": { "type": "number" }, "model": { "type": "object", "properties": { "name": { "type": "string" }, "modelId": { "type": "string" } }, "required": ["name", "modelId"], "additionalProperties": false } }, "required": ["kind", "requestId", "objective", "acceptanceCriteria", "maxRequests"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "answer" }, "goalId": { "type": "string" }, "decisionId": { "type": "string" }, "approved": { "type": "boolean" } }, "required": ["kind", "goalId", "decisionId", "approved"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "retry" }, "goalId": { "type": "string" }, "model": { "type": "object", "properties": { "name": { "type": "string" }, "modelId": { "type": "string" } }, "required": ["name", "modelId"], "additionalProperties": false } }, "required": ["kind", "goalId"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "control" }, "goalId": { "type": "string" }, "delegationId": { "type": "string" }, "runId": { "type": "string" }, "generation": { "type": "string" }, "requestId": { "type": "string" }, "action": { "type": "string", "enum": ["pause", "resume", "cancel"] } }, "required": ["kind", "goalId", "delegationId", "runId", "generation", "requestId", "action"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "confirm_effect" }, "goalId": { "type": "string" }, "delegationId": { "type": "string" }, "runId": { "type": "string" }, "generation": { "type": "string" }, "operationId": { "type": "string" }, "revision": { "type": "number" }, "observed": { "type": "string" } }, "required": ["kind", "goalId", "delegationId", "runId", "generation", "operationId", "revision", "observed"], "additionalProperties": false }], "description": "Assistant \u7684\u7528\u6237\u8F93\u5165\uFF1B\u73AF\u5883\u4ECE\u5DF2\u8BA4\u8BC1\u7684\u5BBF\u4E3B\u8DEF\u7531\u7ED1\u5B9A\uFF0C\u89D2\u8272\u3001\u5DE5\u5177\u548C\u59D4\u6D3E\u4E0D\u80FD\u7531\u5BA2\u6237\u7AEF\u6307\u5B9A\u3002" };
    function validate10(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      ;
      let vErrors = null;
      let errors = 0;
      const _errs1 = errors;
      let valid1 = false;
      const _errs2 = errors;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.kind === void 0) {
          const err0 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/0/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.requestId === void 0) {
          const err1 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/0/required", keyword: "required", params: { missingProperty: "requestId" }, message: "must have required property 'requestId'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.objective === void 0) {
          const err2 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/0/required", keyword: "required", params: { missingProperty: "objective" }, message: "must have required property 'objective'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.acceptanceCriteria === void 0) {
          const err3 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/0/required", keyword: "required", params: { missingProperty: "acceptanceCriteria" }, message: "must have required property 'acceptanceCriteria'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        if (data.maxRequests === void 0) {
          const err4 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/0/required", keyword: "required", params: { missingProperty: "maxRequests" }, message: "must have required property 'maxRequests'" };
          if (vErrors === null) {
            vErrors = [err4];
          } else {
            vErrors.push(err4);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "kind" || key0 === "requestId" || key0 === "objective" || key0 === "acceptanceCriteria" || key0 === "maxRequests" || key0 === "model")) {
            const err5 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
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
            const err6 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/0/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
          if ("delegate" !== data0) {
            const err7 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/0/properties/kind/const", keyword: "const", params: { allowedValue: "delegate" }, message: "must be equal to constant" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
        }
        if (data.requestId !== void 0) {
          if (typeof data.requestId !== "string") {
            const err8 = { instancePath: instancePath + "/requestId", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/0/properties/requestId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
        }
        if (data.objective !== void 0) {
          if (typeof data.objective !== "string") {
            const err9 = { instancePath: instancePath + "/objective", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/0/properties/objective/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err9];
            } else {
              vErrors.push(err9);
            }
            errors++;
          }
        }
        if (data.acceptanceCriteria !== void 0) {
          let data3 = data.acceptanceCriteria;
          if (Array.isArray(data3)) {
            const len0 = data3.length;
            for (let i0 = 0; i0 < len0; i0++) {
              if (typeof data3[i0] !== "string") {
                const err10 = { instancePath: instancePath + "/acceptanceCriteria/" + i0, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/0/properties/acceptanceCriteria/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err10];
                } else {
                  vErrors.push(err10);
                }
                errors++;
              }
            }
          } else {
            const err11 = { instancePath: instancePath + "/acceptanceCriteria", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/0/properties/acceptanceCriteria/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err11];
            } else {
              vErrors.push(err11);
            }
            errors++;
          }
        }
        if (data.maxRequests !== void 0) {
          let data5 = data.maxRequests;
          if (!(typeof data5 == "number" && isFinite(data5))) {
            const err12 = { instancePath: instancePath + "/maxRequests", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/0/properties/maxRequests/type", keyword: "type", params: { type: "number" }, message: "must be number" };
            if (vErrors === null) {
              vErrors = [err12];
            } else {
              vErrors.push(err12);
            }
            errors++;
          }
        }
        if (data.model !== void 0) {
          let data6 = data.model;
          if (data6 && typeof data6 == "object" && !Array.isArray(data6)) {
            if (data6.name === void 0) {
              const err13 = { instancePath: instancePath + "/model", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/0/properties/model/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
              if (vErrors === null) {
                vErrors = [err13];
              } else {
                vErrors.push(err13);
              }
              errors++;
            }
            if (data6.modelId === void 0) {
              const err14 = { instancePath: instancePath + "/model", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/0/properties/model/required", keyword: "required", params: { missingProperty: "modelId" }, message: "must have required property 'modelId'" };
              if (vErrors === null) {
                vErrors = [err14];
              } else {
                vErrors.push(err14);
              }
              errors++;
            }
            for (const key1 in data6) {
              if (!(key1 === "name" || key1 === "modelId")) {
                const err15 = { instancePath: instancePath + "/model", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/0/properties/model/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err15];
                } else {
                  vErrors.push(err15);
                }
                errors++;
              }
            }
            if (data6.name !== void 0) {
              if (typeof data6.name !== "string") {
                const err16 = { instancePath: instancePath + "/model/name", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/0/properties/model/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err16];
                } else {
                  vErrors.push(err16);
                }
                errors++;
              }
            }
            if (data6.modelId !== void 0) {
              if (typeof data6.modelId !== "string") {
                const err17 = { instancePath: instancePath + "/model/modelId", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/0/properties/model/properties/modelId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err17];
                } else {
                  vErrors.push(err17);
                }
                errors++;
              }
            }
          } else {
            const err18 = { instancePath: instancePath + "/model", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/0/properties/model/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err18];
            } else {
              vErrors.push(err18);
            }
            errors++;
          }
        }
      } else {
        const err19 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err19];
        } else {
          vErrors.push(err19);
        }
        errors++;
      }
      var _valid0 = _errs2 === errors;
      valid1 = valid1 || _valid0;
      if (!valid1) {
        const _errs24 = errors;
        if (data && typeof data == "object" && !Array.isArray(data)) {
          if (data.kind === void 0) {
            const err20 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/1/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
            if (vErrors === null) {
              vErrors = [err20];
            } else {
              vErrors.push(err20);
            }
            errors++;
          }
          if (data.goalId === void 0) {
            const err21 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/1/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
            if (vErrors === null) {
              vErrors = [err21];
            } else {
              vErrors.push(err21);
            }
            errors++;
          }
          if (data.decisionId === void 0) {
            const err22 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/1/required", keyword: "required", params: { missingProperty: "decisionId" }, message: "must have required property 'decisionId'" };
            if (vErrors === null) {
              vErrors = [err22];
            } else {
              vErrors.push(err22);
            }
            errors++;
          }
          if (data.approved === void 0) {
            const err23 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/1/required", keyword: "required", params: { missingProperty: "approved" }, message: "must have required property 'approved'" };
            if (vErrors === null) {
              vErrors = [err23];
            } else {
              vErrors.push(err23);
            }
            errors++;
          }
          for (const key2 in data) {
            if (!(key2 === "kind" || key2 === "goalId" || key2 === "decisionId" || key2 === "approved")) {
              const err24 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
              if (vErrors === null) {
                vErrors = [err24];
              } else {
                vErrors.push(err24);
              }
              errors++;
            }
          }
          if (data.kind !== void 0) {
            let data9 = data.kind;
            if (typeof data9 !== "string") {
              const err25 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/1/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err25];
              } else {
                vErrors.push(err25);
              }
              errors++;
            }
            if ("answer" !== data9) {
              const err26 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/1/properties/kind/const", keyword: "const", params: { allowedValue: "answer" }, message: "must be equal to constant" };
              if (vErrors === null) {
                vErrors = [err26];
              } else {
                vErrors.push(err26);
              }
              errors++;
            }
          }
          if (data.goalId !== void 0) {
            if (typeof data.goalId !== "string") {
              const err27 = { instancePath: instancePath + "/goalId", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/1/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err27];
              } else {
                vErrors.push(err27);
              }
              errors++;
            }
          }
          if (data.decisionId !== void 0) {
            if (typeof data.decisionId !== "string") {
              const err28 = { instancePath: instancePath + "/decisionId", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/1/properties/decisionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err28];
              } else {
                vErrors.push(err28);
              }
              errors++;
            }
          }
          if (data.approved !== void 0) {
            if (typeof data.approved !== "boolean") {
              const err29 = { instancePath: instancePath + "/approved", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/1/properties/approved/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
              if (vErrors === null) {
                vErrors = [err29];
              } else {
                vErrors.push(err29);
              }
              errors++;
            }
          }
        } else {
          const err30 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err30];
          } else {
            vErrors.push(err30);
          }
          errors++;
        }
        var _valid0 = _errs24 === errors;
        valid1 = valid1 || _valid0;
        if (!valid1) {
          const _errs35 = errors;
          if (data && typeof data == "object" && !Array.isArray(data)) {
            if (data.kind === void 0) {
              const err31 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/2/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
              if (vErrors === null) {
                vErrors = [err31];
              } else {
                vErrors.push(err31);
              }
              errors++;
            }
            if (data.goalId === void 0) {
              const err32 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/2/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
              if (vErrors === null) {
                vErrors = [err32];
              } else {
                vErrors.push(err32);
              }
              errors++;
            }
            for (const key3 in data) {
              if (!(key3 === "kind" || key3 === "goalId" || key3 === "model")) {
                const err33 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err33];
                } else {
                  vErrors.push(err33);
                }
                errors++;
              }
            }
            if (data.kind !== void 0) {
              let data13 = data.kind;
              if (typeof data13 !== "string") {
                const err34 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/2/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err34];
                } else {
                  vErrors.push(err34);
                }
                errors++;
              }
              if ("retry" !== data13) {
                const err35 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/2/properties/kind/const", keyword: "const", params: { allowedValue: "retry" }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err35];
                } else {
                  vErrors.push(err35);
                }
                errors++;
              }
            }
            if (data.goalId !== void 0) {
              if (typeof data.goalId !== "string") {
                const err36 = { instancePath: instancePath + "/goalId", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/2/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err36];
                } else {
                  vErrors.push(err36);
                }
                errors++;
              }
            }
            if (data.model !== void 0) {
              let data15 = data.model;
              if (data15 && typeof data15 == "object" && !Array.isArray(data15)) {
                if (data15.name === void 0) {
                  const err37 = { instancePath: instancePath + "/model", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/2/properties/model/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                  if (vErrors === null) {
                    vErrors = [err37];
                  } else {
                    vErrors.push(err37);
                  }
                  errors++;
                }
                if (data15.modelId === void 0) {
                  const err38 = { instancePath: instancePath + "/model", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/2/properties/model/required", keyword: "required", params: { missingProperty: "modelId" }, message: "must have required property 'modelId'" };
                  if (vErrors === null) {
                    vErrors = [err38];
                  } else {
                    vErrors.push(err38);
                  }
                  errors++;
                }
                for (const key4 in data15) {
                  if (!(key4 === "name" || key4 === "modelId")) {
                    const err39 = { instancePath: instancePath + "/model", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/2/properties/model/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key4 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err39];
                    } else {
                      vErrors.push(err39);
                    }
                    errors++;
                  }
                }
                if (data15.name !== void 0) {
                  if (typeof data15.name !== "string") {
                    const err40 = { instancePath: instancePath + "/model/name", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/2/properties/model/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err40];
                    } else {
                      vErrors.push(err40);
                    }
                    errors++;
                  }
                }
                if (data15.modelId !== void 0) {
                  if (typeof data15.modelId !== "string") {
                    const err41 = { instancePath: instancePath + "/model/modelId", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/2/properties/model/properties/modelId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err41];
                    } else {
                      vErrors.push(err41);
                    }
                    errors++;
                  }
                }
              } else {
                const err42 = { instancePath: instancePath + "/model", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/2/properties/model/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err42];
                } else {
                  vErrors.push(err42);
                }
                errors++;
              }
            }
          } else {
            const err43 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err43];
            } else {
              vErrors.push(err43);
            }
            errors++;
          }
          var _valid0 = _errs35 === errors;
          valid1 = valid1 || _valid0;
          if (!valid1) {
            const _errs49 = errors;
            if (data && typeof data == "object" && !Array.isArray(data)) {
              if (data.kind === void 0) {
                const err44 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/3/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                if (vErrors === null) {
                  vErrors = [err44];
                } else {
                  vErrors.push(err44);
                }
                errors++;
              }
              if (data.goalId === void 0) {
                const err45 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/3/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                if (vErrors === null) {
                  vErrors = [err45];
                } else {
                  vErrors.push(err45);
                }
                errors++;
              }
              if (data.delegationId === void 0) {
                const err46 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/3/required", keyword: "required", params: { missingProperty: "delegationId" }, message: "must have required property 'delegationId'" };
                if (vErrors === null) {
                  vErrors = [err46];
                } else {
                  vErrors.push(err46);
                }
                errors++;
              }
              if (data.runId === void 0) {
                const err47 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/3/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                if (vErrors === null) {
                  vErrors = [err47];
                } else {
                  vErrors.push(err47);
                }
                errors++;
              }
              if (data.generation === void 0) {
                const err48 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/3/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                if (vErrors === null) {
                  vErrors = [err48];
                } else {
                  vErrors.push(err48);
                }
                errors++;
              }
              if (data.requestId === void 0) {
                const err49 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/3/required", keyword: "required", params: { missingProperty: "requestId" }, message: "must have required property 'requestId'" };
                if (vErrors === null) {
                  vErrors = [err49];
                } else {
                  vErrors.push(err49);
                }
                errors++;
              }
              if (data.action === void 0) {
                const err50 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/3/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                if (vErrors === null) {
                  vErrors = [err50];
                } else {
                  vErrors.push(err50);
                }
                errors++;
              }
              for (const key5 in data) {
                if (!(key5 === "kind" || key5 === "goalId" || key5 === "delegationId" || key5 === "runId" || key5 === "generation" || key5 === "requestId" || key5 === "action")) {
                  const err51 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/3/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key5 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err51];
                  } else {
                    vErrors.push(err51);
                  }
                  errors++;
                }
              }
              if (data.kind !== void 0) {
                let data18 = data.kind;
                if (typeof data18 !== "string") {
                  const err52 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/3/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err52];
                  } else {
                    vErrors.push(err52);
                  }
                  errors++;
                }
                if ("control" !== data18) {
                  const err53 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/3/properties/kind/const", keyword: "const", params: { allowedValue: "control" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err53];
                  } else {
                    vErrors.push(err53);
                  }
                  errors++;
                }
              }
              if (data.goalId !== void 0) {
                if (typeof data.goalId !== "string") {
                  const err54 = { instancePath: instancePath + "/goalId", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/3/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err54];
                  } else {
                    vErrors.push(err54);
                  }
                  errors++;
                }
              }
              if (data.delegationId !== void 0) {
                if (typeof data.delegationId !== "string") {
                  const err55 = { instancePath: instancePath + "/delegationId", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/3/properties/delegationId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err55];
                  } else {
                    vErrors.push(err55);
                  }
                  errors++;
                }
              }
              if (data.runId !== void 0) {
                if (typeof data.runId !== "string") {
                  const err56 = { instancePath: instancePath + "/runId", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/3/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err56];
                  } else {
                    vErrors.push(err56);
                  }
                  errors++;
                }
              }
              if (data.generation !== void 0) {
                if (typeof data.generation !== "string") {
                  const err57 = { instancePath: instancePath + "/generation", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/3/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err57];
                  } else {
                    vErrors.push(err57);
                  }
                  errors++;
                }
              }
              if (data.requestId !== void 0) {
                if (typeof data.requestId !== "string") {
                  const err58 = { instancePath: instancePath + "/requestId", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/3/properties/requestId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err58];
                  } else {
                    vErrors.push(err58);
                  }
                  errors++;
                }
              }
              if (data.action !== void 0) {
                let data24 = data.action;
                if (typeof data24 !== "string") {
                  const err59 = { instancePath: instancePath + "/action", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/3/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err59];
                  } else {
                    vErrors.push(err59);
                  }
                  errors++;
                }
                if (!(data24 === "pause" || data24 === "resume" || data24 === "cancel")) {
                  const err60 = { instancePath: instancePath + "/action", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/3/properties/action/enum", keyword: "enum", params: { allowedValues: schema12.anyOf[3].properties.action.enum }, message: "must be equal to one of the allowed values" };
                  if (vErrors === null) {
                    vErrors = [err60];
                  } else {
                    vErrors.push(err60);
                  }
                  errors++;
                }
              }
            } else {
              const err61 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/3/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err61];
              } else {
                vErrors.push(err61);
              }
              errors++;
            }
            var _valid0 = _errs49 === errors;
            valid1 = valid1 || _valid0;
            if (!valid1) {
              const _errs66 = errors;
              if (data && typeof data == "object" && !Array.isArray(data)) {
                if (data.kind === void 0) {
                  const err62 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/4/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                  if (vErrors === null) {
                    vErrors = [err62];
                  } else {
                    vErrors.push(err62);
                  }
                  errors++;
                }
                if (data.goalId === void 0) {
                  const err63 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/4/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                  if (vErrors === null) {
                    vErrors = [err63];
                  } else {
                    vErrors.push(err63);
                  }
                  errors++;
                }
                if (data.delegationId === void 0) {
                  const err64 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/4/required", keyword: "required", params: { missingProperty: "delegationId" }, message: "must have required property 'delegationId'" };
                  if (vErrors === null) {
                    vErrors = [err64];
                  } else {
                    vErrors.push(err64);
                  }
                  errors++;
                }
                if (data.runId === void 0) {
                  const err65 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/4/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                  if (vErrors === null) {
                    vErrors = [err65];
                  } else {
                    vErrors.push(err65);
                  }
                  errors++;
                }
                if (data.generation === void 0) {
                  const err66 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/4/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                  if (vErrors === null) {
                    vErrors = [err66];
                  } else {
                    vErrors.push(err66);
                  }
                  errors++;
                }
                if (data.operationId === void 0) {
                  const err67 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/4/required", keyword: "required", params: { missingProperty: "operationId" }, message: "must have required property 'operationId'" };
                  if (vErrors === null) {
                    vErrors = [err67];
                  } else {
                    vErrors.push(err67);
                  }
                  errors++;
                }
                if (data.revision === void 0) {
                  const err68 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/4/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
                  if (vErrors === null) {
                    vErrors = [err68];
                  } else {
                    vErrors.push(err68);
                  }
                  errors++;
                }
                if (data.observed === void 0) {
                  const err69 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/4/required", keyword: "required", params: { missingProperty: "observed" }, message: "must have required property 'observed'" };
                  if (vErrors === null) {
                    vErrors = [err69];
                  } else {
                    vErrors.push(err69);
                  }
                  errors++;
                }
                for (const key6 in data) {
                  if (!(key6 === "kind" || key6 === "goalId" || key6 === "delegationId" || key6 === "runId" || key6 === "generation" || key6 === "operationId" || key6 === "revision" || key6 === "observed")) {
                    const err70 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/4/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key6 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err70];
                    } else {
                      vErrors.push(err70);
                    }
                    errors++;
                  }
                }
                if (data.kind !== void 0) {
                  let data25 = data.kind;
                  if (typeof data25 !== "string") {
                    const err71 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/4/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err71];
                    } else {
                      vErrors.push(err71);
                    }
                    errors++;
                  }
                  if ("confirm_effect" !== data25) {
                    const err72 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/4/properties/kind/const", keyword: "const", params: { allowedValue: "confirm_effect" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err72];
                    } else {
                      vErrors.push(err72);
                    }
                    errors++;
                  }
                }
                if (data.goalId !== void 0) {
                  if (typeof data.goalId !== "string") {
                    const err73 = { instancePath: instancePath + "/goalId", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/4/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err73];
                    } else {
                      vErrors.push(err73);
                    }
                    errors++;
                  }
                }
                if (data.delegationId !== void 0) {
                  if (typeof data.delegationId !== "string") {
                    const err74 = { instancePath: instancePath + "/delegationId", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/4/properties/delegationId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err74];
                    } else {
                      vErrors.push(err74);
                    }
                    errors++;
                  }
                }
                if (data.runId !== void 0) {
                  if (typeof data.runId !== "string") {
                    const err75 = { instancePath: instancePath + "/runId", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/4/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err75];
                    } else {
                      vErrors.push(err75);
                    }
                    errors++;
                  }
                }
                if (data.generation !== void 0) {
                  if (typeof data.generation !== "string") {
                    const err76 = { instancePath: instancePath + "/generation", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/4/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err76];
                    } else {
                      vErrors.push(err76);
                    }
                    errors++;
                  }
                }
                if (data.operationId !== void 0) {
                  if (typeof data.operationId !== "string") {
                    const err77 = { instancePath: instancePath + "/operationId", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/4/properties/operationId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err77];
                    } else {
                      vErrors.push(err77);
                    }
                    errors++;
                  }
                }
                if (data.revision !== void 0) {
                  let data31 = data.revision;
                  if (!(typeof data31 == "number" && isFinite(data31))) {
                    const err78 = { instancePath: instancePath + "/revision", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/4/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err78];
                    } else {
                      vErrors.push(err78);
                    }
                    errors++;
                  }
                }
                if (data.observed !== void 0) {
                  if (typeof data.observed !== "string") {
                    const err79 = { instancePath: instancePath + "/observed", schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/4/properties/observed/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err79];
                    } else {
                      vErrors.push(err79);
                    }
                    errors++;
                  }
                }
              } else {
                const err80 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf/4/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err80];
                } else {
                  vErrors.push(err80);
                }
                errors++;
              }
              var _valid0 = _errs66 === errors;
              valid1 = valid1 || _valid0;
            }
          }
        }
      }
      if (!valid1) {
        const err81 = { instancePath, schemaPath: "#/definitions/BrowserAssistantCommand/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
        if (vErrors === null) {
          vErrors = [err81];
        } else {
          vErrors.push(err81);
        }
        errors++;
      } else {
        errors = _errs1;
        if (vErrors !== null) {
          if (_errs1) {
            vErrors.length = _errs1;
          } else {
            vErrors = null;
          }
        }
      }
      validate10.errors = vErrors;
      return errors === 0;
    }
  }
});
export default require_BrowserAssistantCommand_validator();
