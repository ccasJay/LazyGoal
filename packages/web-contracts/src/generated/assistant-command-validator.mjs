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
    var schema12 = { "anyOf": [{ "type": "object", "properties": { "kind": { "type": "string", "const": "delegate" }, "requestId": { "type": "string" }, "objective": { "type": "string" }, "acceptanceCriteria": { "type": "array", "items": { "type": "string" } }, "maxRequests": { "type": "number" }, "model": { "type": "object", "properties": { "name": { "type": "string" }, "modelId": { "type": "string" } }, "required": ["name", "modelId"], "additionalProperties": false }, "checks": { "type": "array", "items": { "$ref": "#/definitions/BrowserAssistantCheck" } } }, "required": ["kind", "requestId", "objective", "acceptanceCriteria", "maxRequests"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "answer" }, "goalId": { "type": "string" }, "decisionId": { "type": "string" }, "approved": { "type": "boolean" } }, "required": ["kind", "goalId", "decisionId", "approved"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "retry" }, "goalId": { "type": "string" }, "model": { "type": "object", "properties": { "name": { "type": "string" }, "modelId": { "type": "string" } }, "required": ["name", "modelId"], "additionalProperties": false } }, "required": ["kind", "goalId"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "control" }, "goalId": { "type": "string" }, "delegationId": { "type": "string" }, "runId": { "type": "string" }, "generation": { "type": "string" }, "requestId": { "type": "string" }, "action": { "type": "string", "enum": ["pause", "resume", "cancel"] } }, "required": ["kind", "goalId", "delegationId", "runId", "generation", "requestId", "action"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "confirm_effect" }, "goalId": { "type": "string" }, "delegationId": { "type": "string" }, "runId": { "type": "string" }, "generation": { "type": "string" }, "operationId": { "type": "string" }, "revision": { "type": "number" }, "observed": { "type": "string" } }, "required": ["kind", "goalId", "delegationId", "runId", "generation", "operationId", "revision", "observed"], "additionalProperties": false }], "description": "Assistant \u7684\u7528\u6237\u8F93\u5165\uFF1B\u73AF\u5883\u4ECE\u5DF2\u8BA4\u8BC1\u7684\u5BBF\u4E3B\u8DEF\u7531\u7ED1\u5B9A\uFF0C\u89D2\u8272\u3001\u5DE5\u5177\u548C\u59D4\u6D3E\u4E0D\u80FD\u7531\u5BA2\u6237\u7AEF\u6307\u5B9A\u3002" };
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
        if (data.requestId === void 0) {
          const err1 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "requestId" }, message: "must have required property 'requestId'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.objective === void 0) {
          const err2 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "objective" }, message: "must have required property 'objective'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.acceptanceCriteria === void 0) {
          const err3 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "acceptanceCriteria" }, message: "must have required property 'acceptanceCriteria'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        if (data.maxRequests === void 0) {
          const err4 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "maxRequests" }, message: "must have required property 'maxRequests'" };
          if (vErrors === null) {
            vErrors = [err4];
          } else {
            vErrors.push(err4);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "kind" || key0 === "requestId" || key0 === "objective" || key0 === "acceptanceCriteria" || key0 === "maxRequests" || key0 === "model" || key0 === "checks")) {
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
          if ("delegate" !== data0) {
            const err7 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/0/properties/kind/const", keyword: "const", params: { allowedValue: "delegate" }, message: "must be equal to constant" };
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
            const err8 = { instancePath: instancePath + "/requestId", schemaPath: "#/anyOf/0/properties/requestId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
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
            const err9 = { instancePath: instancePath + "/objective", schemaPath: "#/anyOf/0/properties/objective/type", keyword: "type", params: { type: "string" }, message: "must be string" };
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
                const err10 = { instancePath: instancePath + "/acceptanceCriteria/" + i0, schemaPath: "#/anyOf/0/properties/acceptanceCriteria/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err10];
                } else {
                  vErrors.push(err10);
                }
                errors++;
              }
            }
          } else {
            const err11 = { instancePath: instancePath + "/acceptanceCriteria", schemaPath: "#/anyOf/0/properties/acceptanceCriteria/type", keyword: "type", params: { type: "array" }, message: "must be array" };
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
            const err12 = { instancePath: instancePath + "/maxRequests", schemaPath: "#/anyOf/0/properties/maxRequests/type", keyword: "type", params: { type: "number" }, message: "must be number" };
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
              const err13 = { instancePath: instancePath + "/model", schemaPath: "#/anyOf/0/properties/model/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
              if (vErrors === null) {
                vErrors = [err13];
              } else {
                vErrors.push(err13);
              }
              errors++;
            }
            if (data6.modelId === void 0) {
              const err14 = { instancePath: instancePath + "/model", schemaPath: "#/anyOf/0/properties/model/required", keyword: "required", params: { missingProperty: "modelId" }, message: "must have required property 'modelId'" };
              if (vErrors === null) {
                vErrors = [err14];
              } else {
                vErrors.push(err14);
              }
              errors++;
            }
            for (const key1 in data6) {
              if (!(key1 === "name" || key1 === "modelId")) {
                const err15 = { instancePath: instancePath + "/model", schemaPath: "#/anyOf/0/properties/model/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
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
                const err16 = { instancePath: instancePath + "/model/name", schemaPath: "#/anyOf/0/properties/model/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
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
                const err17 = { instancePath: instancePath + "/model/modelId", schemaPath: "#/anyOf/0/properties/model/properties/modelId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err17];
                } else {
                  vErrors.push(err17);
                }
                errors++;
              }
            }
          } else {
            const err18 = { instancePath: instancePath + "/model", schemaPath: "#/anyOf/0/properties/model/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err18];
            } else {
              vErrors.push(err18);
            }
            errors++;
          }
        }
        if (data.checks !== void 0) {
          let data9 = data.checks;
          if (Array.isArray(data9)) {
            const len1 = data9.length;
            for (let i1 = 0; i1 < len1; i1++) {
              let data10 = data9[i1];
              if (data10 && typeof data10 == "object" && !Array.isArray(data10)) {
                if (data10.criterion === void 0) {
                  const err19 = { instancePath: instancePath + "/checks/" + i1, schemaPath: "#/definitions/BrowserAssistantCheck/required", keyword: "required", params: { missingProperty: "criterion" }, message: "must have required property 'criterion'" };
                  if (vErrors === null) {
                    vErrors = [err19];
                  } else {
                    vErrors.push(err19);
                  }
                  errors++;
                }
                if (data10.executable === void 0) {
                  const err20 = { instancePath: instancePath + "/checks/" + i1, schemaPath: "#/definitions/BrowserAssistantCheck/required", keyword: "required", params: { missingProperty: "executable" }, message: "must have required property 'executable'" };
                  if (vErrors === null) {
                    vErrors = [err20];
                  } else {
                    vErrors.push(err20);
                  }
                  errors++;
                }
                if (data10.args === void 0) {
                  const err21 = { instancePath: instancePath + "/checks/" + i1, schemaPath: "#/definitions/BrowserAssistantCheck/required", keyword: "required", params: { missingProperty: "args" }, message: "must have required property 'args'" };
                  if (vErrors === null) {
                    vErrors = [err21];
                  } else {
                    vErrors.push(err21);
                  }
                  errors++;
                }
                for (const key2 in data10) {
                  if (!(key2 === "criterion" || key2 === "executable" || key2 === "args")) {
                    const err22 = { instancePath: instancePath + "/checks/" + i1, schemaPath: "#/definitions/BrowserAssistantCheck/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err22];
                    } else {
                      vErrors.push(err22);
                    }
                    errors++;
                  }
                }
                if (data10.criterion !== void 0) {
                  if (typeof data10.criterion !== "string") {
                    const err23 = { instancePath: instancePath + "/checks/" + i1 + "/criterion", schemaPath: "#/definitions/BrowserAssistantCheck/properties/criterion/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err23];
                    } else {
                      vErrors.push(err23);
                    }
                    errors++;
                  }
                }
                if (data10.executable !== void 0) {
                  if (typeof data10.executable !== "string") {
                    const err24 = { instancePath: instancePath + "/checks/" + i1 + "/executable", schemaPath: "#/definitions/BrowserAssistantCheck/properties/executable/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err24];
                    } else {
                      vErrors.push(err24);
                    }
                    errors++;
                  }
                }
                if (data10.args !== void 0) {
                  let data13 = data10.args;
                  if (Array.isArray(data13)) {
                    const len2 = data13.length;
                    for (let i2 = 0; i2 < len2; i2++) {
                      if (typeof data13[i2] !== "string") {
                        const err25 = { instancePath: instancePath + "/checks/" + i1 + "/args/" + i2, schemaPath: "#/definitions/BrowserAssistantCheck/properties/args/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err25];
                        } else {
                          vErrors.push(err25);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err26 = { instancePath: instancePath + "/checks/" + i1 + "/args", schemaPath: "#/definitions/BrowserAssistantCheck/properties/args/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err26];
                    } else {
                      vErrors.push(err26);
                    }
                    errors++;
                  }
                }
              } else {
                const err27 = { instancePath: instancePath + "/checks/" + i1, schemaPath: "#/definitions/BrowserAssistantCheck/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err27];
                } else {
                  vErrors.push(err27);
                }
                errors++;
              }
            }
          } else {
            const err28 = { instancePath: instancePath + "/checks", schemaPath: "#/anyOf/0/properties/checks/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err28];
            } else {
              vErrors.push(err28);
            }
            errors++;
          }
        }
      } else {
        const err29 = { instancePath, schemaPath: "#/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err29];
        } else {
          vErrors.push(err29);
        }
        errors++;
      }
      var _valid0 = _errs1 === errors;
      valid0 = valid0 || _valid0;
      if (!valid0) {
        const _errs37 = errors;
        if (data && typeof data == "object" && !Array.isArray(data)) {
          if (data.kind === void 0) {
            const err30 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
            if (vErrors === null) {
              vErrors = [err30];
            } else {
              vErrors.push(err30);
            }
            errors++;
          }
          if (data.goalId === void 0) {
            const err31 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
            if (vErrors === null) {
              vErrors = [err31];
            } else {
              vErrors.push(err31);
            }
            errors++;
          }
          if (data.decisionId === void 0) {
            const err32 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "decisionId" }, message: "must have required property 'decisionId'" };
            if (vErrors === null) {
              vErrors = [err32];
            } else {
              vErrors.push(err32);
            }
            errors++;
          }
          if (data.approved === void 0) {
            const err33 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "approved" }, message: "must have required property 'approved'" };
            if (vErrors === null) {
              vErrors = [err33];
            } else {
              vErrors.push(err33);
            }
            errors++;
          }
          for (const key3 in data) {
            if (!(key3 === "kind" || key3 === "goalId" || key3 === "decisionId" || key3 === "approved")) {
              const err34 = { instancePath, schemaPath: "#/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
              if (vErrors === null) {
                vErrors = [err34];
              } else {
                vErrors.push(err34);
              }
              errors++;
            }
          }
          if (data.kind !== void 0) {
            let data15 = data.kind;
            if (typeof data15 !== "string") {
              const err35 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/1/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err35];
              } else {
                vErrors.push(err35);
              }
              errors++;
            }
            if ("answer" !== data15) {
              const err36 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/1/properties/kind/const", keyword: "const", params: { allowedValue: "answer" }, message: "must be equal to constant" };
              if (vErrors === null) {
                vErrors = [err36];
              } else {
                vErrors.push(err36);
              }
              errors++;
            }
          }
          if (data.goalId !== void 0) {
            if (typeof data.goalId !== "string") {
              const err37 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/1/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err37];
              } else {
                vErrors.push(err37);
              }
              errors++;
            }
          }
          if (data.decisionId !== void 0) {
            if (typeof data.decisionId !== "string") {
              const err38 = { instancePath: instancePath + "/decisionId", schemaPath: "#/anyOf/1/properties/decisionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err38];
              } else {
                vErrors.push(err38);
              }
              errors++;
            }
          }
          if (data.approved !== void 0) {
            if (typeof data.approved !== "boolean") {
              const err39 = { instancePath: instancePath + "/approved", schemaPath: "#/anyOf/1/properties/approved/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
              if (vErrors === null) {
                vErrors = [err39];
              } else {
                vErrors.push(err39);
              }
              errors++;
            }
          }
        } else {
          const err40 = { instancePath, schemaPath: "#/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err40];
          } else {
            vErrors.push(err40);
          }
          errors++;
        }
        var _valid0 = _errs37 === errors;
        valid0 = valid0 || _valid0;
        if (!valid0) {
          const _errs48 = errors;
          if (data && typeof data == "object" && !Array.isArray(data)) {
            if (data.kind === void 0) {
              const err41 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
              if (vErrors === null) {
                vErrors = [err41];
              } else {
                vErrors.push(err41);
              }
              errors++;
            }
            if (data.goalId === void 0) {
              const err42 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
              if (vErrors === null) {
                vErrors = [err42];
              } else {
                vErrors.push(err42);
              }
              errors++;
            }
            for (const key4 in data) {
              if (!(key4 === "kind" || key4 === "goalId" || key4 === "model")) {
                const err43 = { instancePath, schemaPath: "#/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key4 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err43];
                } else {
                  vErrors.push(err43);
                }
                errors++;
              }
            }
            if (data.kind !== void 0) {
              let data19 = data.kind;
              if (typeof data19 !== "string") {
                const err44 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/2/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err44];
                } else {
                  vErrors.push(err44);
                }
                errors++;
              }
              if ("retry" !== data19) {
                const err45 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/2/properties/kind/const", keyword: "const", params: { allowedValue: "retry" }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err45];
                } else {
                  vErrors.push(err45);
                }
                errors++;
              }
            }
            if (data.goalId !== void 0) {
              if (typeof data.goalId !== "string") {
                const err46 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/2/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err46];
                } else {
                  vErrors.push(err46);
                }
                errors++;
              }
            }
            if (data.model !== void 0) {
              let data21 = data.model;
              if (data21 && typeof data21 == "object" && !Array.isArray(data21)) {
                if (data21.name === void 0) {
                  const err47 = { instancePath: instancePath + "/model", schemaPath: "#/anyOf/2/properties/model/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                  if (vErrors === null) {
                    vErrors = [err47];
                  } else {
                    vErrors.push(err47);
                  }
                  errors++;
                }
                if (data21.modelId === void 0) {
                  const err48 = { instancePath: instancePath + "/model", schemaPath: "#/anyOf/2/properties/model/required", keyword: "required", params: { missingProperty: "modelId" }, message: "must have required property 'modelId'" };
                  if (vErrors === null) {
                    vErrors = [err48];
                  } else {
                    vErrors.push(err48);
                  }
                  errors++;
                }
                for (const key5 in data21) {
                  if (!(key5 === "name" || key5 === "modelId")) {
                    const err49 = { instancePath: instancePath + "/model", schemaPath: "#/anyOf/2/properties/model/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key5 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err49];
                    } else {
                      vErrors.push(err49);
                    }
                    errors++;
                  }
                }
                if (data21.name !== void 0) {
                  if (typeof data21.name !== "string") {
                    const err50 = { instancePath: instancePath + "/model/name", schemaPath: "#/anyOf/2/properties/model/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err50];
                    } else {
                      vErrors.push(err50);
                    }
                    errors++;
                  }
                }
                if (data21.modelId !== void 0) {
                  if (typeof data21.modelId !== "string") {
                    const err51 = { instancePath: instancePath + "/model/modelId", schemaPath: "#/anyOf/2/properties/model/properties/modelId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err51];
                    } else {
                      vErrors.push(err51);
                    }
                    errors++;
                  }
                }
              } else {
                const err52 = { instancePath: instancePath + "/model", schemaPath: "#/anyOf/2/properties/model/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err52];
                } else {
                  vErrors.push(err52);
                }
                errors++;
              }
            }
          } else {
            const err53 = { instancePath, schemaPath: "#/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err53];
            } else {
              vErrors.push(err53);
            }
            errors++;
          }
          var _valid0 = _errs48 === errors;
          valid0 = valid0 || _valid0;
          if (!valid0) {
            const _errs62 = errors;
            if (data && typeof data == "object" && !Array.isArray(data)) {
              if (data.kind === void 0) {
                const err54 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                if (vErrors === null) {
                  vErrors = [err54];
                } else {
                  vErrors.push(err54);
                }
                errors++;
              }
              if (data.goalId === void 0) {
                const err55 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                if (vErrors === null) {
                  vErrors = [err55];
                } else {
                  vErrors.push(err55);
                }
                errors++;
              }
              if (data.delegationId === void 0) {
                const err56 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "delegationId" }, message: "must have required property 'delegationId'" };
                if (vErrors === null) {
                  vErrors = [err56];
                } else {
                  vErrors.push(err56);
                }
                errors++;
              }
              if (data.runId === void 0) {
                const err57 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                if (vErrors === null) {
                  vErrors = [err57];
                } else {
                  vErrors.push(err57);
                }
                errors++;
              }
              if (data.generation === void 0) {
                const err58 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                if (vErrors === null) {
                  vErrors = [err58];
                } else {
                  vErrors.push(err58);
                }
                errors++;
              }
              if (data.requestId === void 0) {
                const err59 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "requestId" }, message: "must have required property 'requestId'" };
                if (vErrors === null) {
                  vErrors = [err59];
                } else {
                  vErrors.push(err59);
                }
                errors++;
              }
              if (data.action === void 0) {
                const err60 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
                if (vErrors === null) {
                  vErrors = [err60];
                } else {
                  vErrors.push(err60);
                }
                errors++;
              }
              for (const key6 in data) {
                if (!(key6 === "kind" || key6 === "goalId" || key6 === "delegationId" || key6 === "runId" || key6 === "generation" || key6 === "requestId" || key6 === "action")) {
                  const err61 = { instancePath, schemaPath: "#/anyOf/3/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key6 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err61];
                  } else {
                    vErrors.push(err61);
                  }
                  errors++;
                }
              }
              if (data.kind !== void 0) {
                let data24 = data.kind;
                if (typeof data24 !== "string") {
                  const err62 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/3/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err62];
                  } else {
                    vErrors.push(err62);
                  }
                  errors++;
                }
                if ("control" !== data24) {
                  const err63 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/3/properties/kind/const", keyword: "const", params: { allowedValue: "control" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err63];
                  } else {
                    vErrors.push(err63);
                  }
                  errors++;
                }
              }
              if (data.goalId !== void 0) {
                if (typeof data.goalId !== "string") {
                  const err64 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/3/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err64];
                  } else {
                    vErrors.push(err64);
                  }
                  errors++;
                }
              }
              if (data.delegationId !== void 0) {
                if (typeof data.delegationId !== "string") {
                  const err65 = { instancePath: instancePath + "/delegationId", schemaPath: "#/anyOf/3/properties/delegationId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err65];
                  } else {
                    vErrors.push(err65);
                  }
                  errors++;
                }
              }
              if (data.runId !== void 0) {
                if (typeof data.runId !== "string") {
                  const err66 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/3/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err66];
                  } else {
                    vErrors.push(err66);
                  }
                  errors++;
                }
              }
              if (data.generation !== void 0) {
                if (typeof data.generation !== "string") {
                  const err67 = { instancePath: instancePath + "/generation", schemaPath: "#/anyOf/3/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err67];
                  } else {
                    vErrors.push(err67);
                  }
                  errors++;
                }
              }
              if (data.requestId !== void 0) {
                if (typeof data.requestId !== "string") {
                  const err68 = { instancePath: instancePath + "/requestId", schemaPath: "#/anyOf/3/properties/requestId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err68];
                  } else {
                    vErrors.push(err68);
                  }
                  errors++;
                }
              }
              if (data.action !== void 0) {
                let data30 = data.action;
                if (typeof data30 !== "string") {
                  const err69 = { instancePath: instancePath + "/action", schemaPath: "#/anyOf/3/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err69];
                  } else {
                    vErrors.push(err69);
                  }
                  errors++;
                }
                if (!(data30 === "pause" || data30 === "resume" || data30 === "cancel")) {
                  const err70 = { instancePath: instancePath + "/action", schemaPath: "#/anyOf/3/properties/action/enum", keyword: "enum", params: { allowedValues: schema12.anyOf[3].properties.action.enum }, message: "must be equal to one of the allowed values" };
                  if (vErrors === null) {
                    vErrors = [err70];
                  } else {
                    vErrors.push(err70);
                  }
                  errors++;
                }
              }
            } else {
              const err71 = { instancePath, schemaPath: "#/anyOf/3/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err71];
              } else {
                vErrors.push(err71);
              }
              errors++;
            }
            var _valid0 = _errs62 === errors;
            valid0 = valid0 || _valid0;
            if (!valid0) {
              const _errs79 = errors;
              if (data && typeof data == "object" && !Array.isArray(data)) {
                if (data.kind === void 0) {
                  const err72 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                  if (vErrors === null) {
                    vErrors = [err72];
                  } else {
                    vErrors.push(err72);
                  }
                  errors++;
                }
                if (data.goalId === void 0) {
                  const err73 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                  if (vErrors === null) {
                    vErrors = [err73];
                  } else {
                    vErrors.push(err73);
                  }
                  errors++;
                }
                if (data.delegationId === void 0) {
                  const err74 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "delegationId" }, message: "must have required property 'delegationId'" };
                  if (vErrors === null) {
                    vErrors = [err74];
                  } else {
                    vErrors.push(err74);
                  }
                  errors++;
                }
                if (data.runId === void 0) {
                  const err75 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                  if (vErrors === null) {
                    vErrors = [err75];
                  } else {
                    vErrors.push(err75);
                  }
                  errors++;
                }
                if (data.generation === void 0) {
                  const err76 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                  if (vErrors === null) {
                    vErrors = [err76];
                  } else {
                    vErrors.push(err76);
                  }
                  errors++;
                }
                if (data.operationId === void 0) {
                  const err77 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "operationId" }, message: "must have required property 'operationId'" };
                  if (vErrors === null) {
                    vErrors = [err77];
                  } else {
                    vErrors.push(err77);
                  }
                  errors++;
                }
                if (data.revision === void 0) {
                  const err78 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
                  if (vErrors === null) {
                    vErrors = [err78];
                  } else {
                    vErrors.push(err78);
                  }
                  errors++;
                }
                if (data.observed === void 0) {
                  const err79 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "observed" }, message: "must have required property 'observed'" };
                  if (vErrors === null) {
                    vErrors = [err79];
                  } else {
                    vErrors.push(err79);
                  }
                  errors++;
                }
                for (const key7 in data) {
                  if (!(key7 === "kind" || key7 === "goalId" || key7 === "delegationId" || key7 === "runId" || key7 === "generation" || key7 === "operationId" || key7 === "revision" || key7 === "observed")) {
                    const err80 = { instancePath, schemaPath: "#/anyOf/4/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key7 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err80];
                    } else {
                      vErrors.push(err80);
                    }
                    errors++;
                  }
                }
                if (data.kind !== void 0) {
                  let data31 = data.kind;
                  if (typeof data31 !== "string") {
                    const err81 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/4/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err81];
                    } else {
                      vErrors.push(err81);
                    }
                    errors++;
                  }
                  if ("confirm_effect" !== data31) {
                    const err82 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/4/properties/kind/const", keyword: "const", params: { allowedValue: "confirm_effect" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err82];
                    } else {
                      vErrors.push(err82);
                    }
                    errors++;
                  }
                }
                if (data.goalId !== void 0) {
                  if (typeof data.goalId !== "string") {
                    const err83 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/4/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err83];
                    } else {
                      vErrors.push(err83);
                    }
                    errors++;
                  }
                }
                if (data.delegationId !== void 0) {
                  if (typeof data.delegationId !== "string") {
                    const err84 = { instancePath: instancePath + "/delegationId", schemaPath: "#/anyOf/4/properties/delegationId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err84];
                    } else {
                      vErrors.push(err84);
                    }
                    errors++;
                  }
                }
                if (data.runId !== void 0) {
                  if (typeof data.runId !== "string") {
                    const err85 = { instancePath: instancePath + "/runId", schemaPath: "#/anyOf/4/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err85];
                    } else {
                      vErrors.push(err85);
                    }
                    errors++;
                  }
                }
                if (data.generation !== void 0) {
                  if (typeof data.generation !== "string") {
                    const err86 = { instancePath: instancePath + "/generation", schemaPath: "#/anyOf/4/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err86];
                    } else {
                      vErrors.push(err86);
                    }
                    errors++;
                  }
                }
                if (data.operationId !== void 0) {
                  if (typeof data.operationId !== "string") {
                    const err87 = { instancePath: instancePath + "/operationId", schemaPath: "#/anyOf/4/properties/operationId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err87];
                    } else {
                      vErrors.push(err87);
                    }
                    errors++;
                  }
                }
                if (data.revision !== void 0) {
                  let data37 = data.revision;
                  if (!(typeof data37 == "number" && isFinite(data37))) {
                    const err88 = { instancePath: instancePath + "/revision", schemaPath: "#/anyOf/4/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err88];
                    } else {
                      vErrors.push(err88);
                    }
                    errors++;
                  }
                }
                if (data.observed !== void 0) {
                  if (typeof data.observed !== "string") {
                    const err89 = { instancePath: instancePath + "/observed", schemaPath: "#/anyOf/4/properties/observed/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err89];
                    } else {
                      vErrors.push(err89);
                    }
                    errors++;
                  }
                }
              } else {
                const err90 = { instancePath, schemaPath: "#/anyOf/4/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err90];
                } else {
                  vErrors.push(err90);
                }
                errors++;
              }
              var _valid0 = _errs79 === errors;
              valid0 = valid0 || _valid0;
            }
          }
        }
      }
      if (!valid0) {
        const err91 = { instancePath, schemaPath: "#/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
        if (vErrors === null) {
          vErrors = [err91];
        } else {
          vErrors.push(err91);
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
export default require_BrowserAssistantCommand_validator();
