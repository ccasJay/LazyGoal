var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// BrowserAssistantSnapshot-validator.cjs
var require_BrowserAssistantSnapshot_validator = __commonJS({
  "BrowserAssistantSnapshot-validator.cjs"(exports, module) {
    module.exports = validate10;
    module.exports.default = validate10;
    var schema12 = { "type": "object", "properties": { "environmentId": { "type": "string" }, "checksAvailable": { "type": "boolean", "description": "\u5F53\u524D\u5BBF\u4E3B\u662F\u5426\u5177\u5907\u9694\u79BB\u6267\u884C\u68C0\u67E5\u7684\u80FD\u529B\uFF1B\u4E0D\u662F\u5177\u4F53\u547D\u4EE4\u7684\u6743\u9650\u3002" }, "goals": { "type": "array", "items": { "type": "object", "properties": { "goalId": { "type": "string" }, "objective": { "type": "string" }, "acceptanceCriteria": { "type": "array", "items": { "type": "string" } }, "usedRequests": { "type": "number" }, "maxRequests": { "type": "number" }, "blocked": { "type": "boolean" }, "execution": { "type": "string", "enum": ["queued", "running", "idle", "needs_attention"] }, "candidates": { "type": "array", "items": { "type": "object", "properties": { "repositoryId": { "type": "string" }, "commit": { "type": "string" } }, "required": ["repositoryId", "commit"], "additionalProperties": false } }, "checks": { "type": "array", "items": { "$ref": "#/definitions/BrowserAssistantCheck" }, "description": "\u539F\u59CB\u6388\u6743\u53EF\u89C1\uFF1B\u6807\u51C6\u6539\u53D8\u540E\u4E0D\u5F97\u7528\u4E0D\u5339\u914D\u7684\u68C0\u67E5\u6267\u884C\u9A8C\u6536\u3002" }, "evidence": { "type": "array", "items": { "type": "object", "properties": { "criterion": { "type": "string" }, "passed": { "type": "boolean" }, "evidence": { "type": "string" } }, "required": ["criterion", "passed", "evidence"], "additionalProperties": false }, "description": "\u4EC5\u5F53\u524D\u5019\u9009\u7684\u72EC\u7ACB\u68C0\u67E5\u7ED3\u679C\uFF1B\u8FC7\u671F\u8BC1\u636E\u4E0D\u4F5C\u4E3A\u73B0\u72B6\u5C55\u793A\u3002" }, "model": { "anyOf": [{ "type": "object", "properties": { "name": { "type": "string" }, "modelId": { "type": "string" } }, "required": ["name", "modelId"], "additionalProperties": false }, { "type": "null" }] }, "workers": { "type": "array", "items": { "type": "object", "properties": { "delegationId": { "type": "string" }, "responsibility": { "type": "string" }, "state": { "type": "string", "enum": ["available", "running", "waiting", "idle", "paused"] }, "report": { "anyOf": [{ "type": "object", "properties": { "runId": { "type": "string" }, "summary": { "type": "string" }, "position": { "type": "string" } }, "required": ["runId", "summary", "position"], "additionalProperties": false }, { "type": "null" }], "description": "\u6700\u8FD1\u4E00\u6B21\u5DF2\u843D\u76D8\u7684\u516C\u5F00\u6C47\u62A5\uFF0C\u5E76\u975E\u5F53\u524D Run \u7684\u6267\u884C\u72B6\u6001\u6216 Goal \u9A8C\u6536\u7ED3\u679C\u3002" }, "control": { "anyOf": [{ "type": "object", "properties": { "runId": { "type": "string" }, "generation": { "type": "string" }, "unknown": { "anyOf": [{ "type": "object", "properties": { "revision": { "type": "number" }, "operationId": { "type": "string" }, "tool": { "type": "string" }, "targetHint": { "type": "string" } }, "required": ["revision", "operationId", "tool"], "additionalProperties": false }, { "type": "null" }] } }, "required": ["runId", "generation", "unknown"], "additionalProperties": false }, { "type": "null" }] } }, "required": ["delegationId", "responsibility", "state", "report", "control"], "additionalProperties": false } }, "verdict": { "type": "string", "enum": ["unreviewed", "pending", "failed", "stale", "accepted"] }, "decisions": { "type": "array", "items": { "type": "object", "properties": { "decisionId": { "type": "string" }, "delegationId": { "type": "string" }, "impact": { "type": "string" }, "proposal": { "$ref": "#/definitions/BrowserAssistantProposal" }, "state": { "type": "string", "enum": ["pending", "approved", "declined"] } }, "required": ["decisionId", "delegationId", "impact", "proposal", "state"], "additionalProperties": false } } }, "required": ["goalId", "objective", "acceptanceCriteria", "usedRequests", "maxRequests", "blocked", "execution", "candidates", "checks", "evidence", "model", "workers", "verdict", "decisions"], "additionalProperties": false } } }, "required": ["environmentId", "checksAvailable", "goals"], "additionalProperties": false, "description": "\u6309\u73AF\u5883\u8BFB\u53D6\u7684\u5DE5\u4F5C\u4E0E\u51B3\u5B9A\uFF0C\u4E0D\u5E26\u6A21\u578B\u6D88\u606F\u3001\u51ED\u8BC1\u6216\u5176\u4ED6 Goal \u7684\u79C1\u6709\u4E0A\u4E0B\u6587\u3002" };
    var func2 = Object.prototype.hasOwnProperty;
    function validate11(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.environmentId === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "environmentId" }, message: "must have required property 'environmentId'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.checksAvailable === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "checksAvailable" }, message: "must have required property 'checksAvailable'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.goals === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "goals" }, message: "must have required property 'goals'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "environmentId" || key0 === "checksAvailable" || key0 === "goals")) {
            const err3 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
        }
        if (data.environmentId !== void 0) {
          if (typeof data.environmentId !== "string") {
            const err4 = { instancePath: instancePath + "/environmentId", schemaPath: "#/properties/environmentId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
        }
        if (data.checksAvailable !== void 0) {
          if (typeof data.checksAvailable !== "boolean") {
            const err5 = { instancePath: instancePath + "/checksAvailable", schemaPath: "#/properties/checksAvailable/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
        if (data.goals !== void 0) {
          let data2 = data.goals;
          if (Array.isArray(data2)) {
            const len0 = data2.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data3 = data2[i0];
              if (data3 && typeof data3 == "object" && !Array.isArray(data3)) {
                if (data3.goalId === void 0) {
                  const err6 = { instancePath: instancePath + "/goals/" + i0, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                  if (vErrors === null) {
                    vErrors = [err6];
                  } else {
                    vErrors.push(err6);
                  }
                  errors++;
                }
                if (data3.objective === void 0) {
                  const err7 = { instancePath: instancePath + "/goals/" + i0, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "objective" }, message: "must have required property 'objective'" };
                  if (vErrors === null) {
                    vErrors = [err7];
                  } else {
                    vErrors.push(err7);
                  }
                  errors++;
                }
                if (data3.acceptanceCriteria === void 0) {
                  const err8 = { instancePath: instancePath + "/goals/" + i0, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "acceptanceCriteria" }, message: "must have required property 'acceptanceCriteria'" };
                  if (vErrors === null) {
                    vErrors = [err8];
                  } else {
                    vErrors.push(err8);
                  }
                  errors++;
                }
                if (data3.usedRequests === void 0) {
                  const err9 = { instancePath: instancePath + "/goals/" + i0, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "usedRequests" }, message: "must have required property 'usedRequests'" };
                  if (vErrors === null) {
                    vErrors = [err9];
                  } else {
                    vErrors.push(err9);
                  }
                  errors++;
                }
                if (data3.maxRequests === void 0) {
                  const err10 = { instancePath: instancePath + "/goals/" + i0, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "maxRequests" }, message: "must have required property 'maxRequests'" };
                  if (vErrors === null) {
                    vErrors = [err10];
                  } else {
                    vErrors.push(err10);
                  }
                  errors++;
                }
                if (data3.blocked === void 0) {
                  const err11 = { instancePath: instancePath + "/goals/" + i0, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "blocked" }, message: "must have required property 'blocked'" };
                  if (vErrors === null) {
                    vErrors = [err11];
                  } else {
                    vErrors.push(err11);
                  }
                  errors++;
                }
                if (data3.execution === void 0) {
                  const err12 = { instancePath: instancePath + "/goals/" + i0, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "execution" }, message: "must have required property 'execution'" };
                  if (vErrors === null) {
                    vErrors = [err12];
                  } else {
                    vErrors.push(err12);
                  }
                  errors++;
                }
                if (data3.candidates === void 0) {
                  const err13 = { instancePath: instancePath + "/goals/" + i0, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "candidates" }, message: "must have required property 'candidates'" };
                  if (vErrors === null) {
                    vErrors = [err13];
                  } else {
                    vErrors.push(err13);
                  }
                  errors++;
                }
                if (data3.checks === void 0) {
                  const err14 = { instancePath: instancePath + "/goals/" + i0, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "checks" }, message: "must have required property 'checks'" };
                  if (vErrors === null) {
                    vErrors = [err14];
                  } else {
                    vErrors.push(err14);
                  }
                  errors++;
                }
                if (data3.evidence === void 0) {
                  const err15 = { instancePath: instancePath + "/goals/" + i0, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "evidence" }, message: "must have required property 'evidence'" };
                  if (vErrors === null) {
                    vErrors = [err15];
                  } else {
                    vErrors.push(err15);
                  }
                  errors++;
                }
                if (data3.model === void 0) {
                  const err16 = { instancePath: instancePath + "/goals/" + i0, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "model" }, message: "must have required property 'model'" };
                  if (vErrors === null) {
                    vErrors = [err16];
                  } else {
                    vErrors.push(err16);
                  }
                  errors++;
                }
                if (data3.workers === void 0) {
                  const err17 = { instancePath: instancePath + "/goals/" + i0, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "workers" }, message: "must have required property 'workers'" };
                  if (vErrors === null) {
                    vErrors = [err17];
                  } else {
                    vErrors.push(err17);
                  }
                  errors++;
                }
                if (data3.verdict === void 0) {
                  const err18 = { instancePath: instancePath + "/goals/" + i0, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "verdict" }, message: "must have required property 'verdict'" };
                  if (vErrors === null) {
                    vErrors = [err18];
                  } else {
                    vErrors.push(err18);
                  }
                  errors++;
                }
                if (data3.decisions === void 0) {
                  const err19 = { instancePath: instancePath + "/goals/" + i0, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "decisions" }, message: "must have required property 'decisions'" };
                  if (vErrors === null) {
                    vErrors = [err19];
                  } else {
                    vErrors.push(err19);
                  }
                  errors++;
                }
                for (const key1 in data3) {
                  if (!func2.call(schema12.properties.goals.items.properties, key1)) {
                    const err20 = { instancePath: instancePath + "/goals/" + i0, schemaPath: "#/properties/goals/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err20];
                    } else {
                      vErrors.push(err20);
                    }
                    errors++;
                  }
                }
                if (data3.goalId !== void 0) {
                  if (typeof data3.goalId !== "string") {
                    const err21 = { instancePath: instancePath + "/goals/" + i0 + "/goalId", schemaPath: "#/properties/goals/items/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err21];
                    } else {
                      vErrors.push(err21);
                    }
                    errors++;
                  }
                }
                if (data3.objective !== void 0) {
                  if (typeof data3.objective !== "string") {
                    const err22 = { instancePath: instancePath + "/goals/" + i0 + "/objective", schemaPath: "#/properties/goals/items/properties/objective/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err22];
                    } else {
                      vErrors.push(err22);
                    }
                    errors++;
                  }
                }
                if (data3.acceptanceCriteria !== void 0) {
                  let data6 = data3.acceptanceCriteria;
                  if (Array.isArray(data6)) {
                    const len1 = data6.length;
                    for (let i1 = 0; i1 < len1; i1++) {
                      if (typeof data6[i1] !== "string") {
                        const err23 = { instancePath: instancePath + "/goals/" + i0 + "/acceptanceCriteria/" + i1, schemaPath: "#/properties/goals/items/properties/acceptanceCriteria/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err23];
                        } else {
                          vErrors.push(err23);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err24 = { instancePath: instancePath + "/goals/" + i0 + "/acceptanceCriteria", schemaPath: "#/properties/goals/items/properties/acceptanceCriteria/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err24];
                    } else {
                      vErrors.push(err24);
                    }
                    errors++;
                  }
                }
                if (data3.usedRequests !== void 0) {
                  let data8 = data3.usedRequests;
                  if (!(typeof data8 == "number" && isFinite(data8))) {
                    const err25 = { instancePath: instancePath + "/goals/" + i0 + "/usedRequests", schemaPath: "#/properties/goals/items/properties/usedRequests/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err25];
                    } else {
                      vErrors.push(err25);
                    }
                    errors++;
                  }
                }
                if (data3.maxRequests !== void 0) {
                  let data9 = data3.maxRequests;
                  if (!(typeof data9 == "number" && isFinite(data9))) {
                    const err26 = { instancePath: instancePath + "/goals/" + i0 + "/maxRequests", schemaPath: "#/properties/goals/items/properties/maxRequests/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err26];
                    } else {
                      vErrors.push(err26);
                    }
                    errors++;
                  }
                }
                if (data3.blocked !== void 0) {
                  if (typeof data3.blocked !== "boolean") {
                    const err27 = { instancePath: instancePath + "/goals/" + i0 + "/blocked", schemaPath: "#/properties/goals/items/properties/blocked/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                    if (vErrors === null) {
                      vErrors = [err27];
                    } else {
                      vErrors.push(err27);
                    }
                    errors++;
                  }
                }
                if (data3.execution !== void 0) {
                  let data11 = data3.execution;
                  if (typeof data11 !== "string") {
                    const err28 = { instancePath: instancePath + "/goals/" + i0 + "/execution", schemaPath: "#/properties/goals/items/properties/execution/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err28];
                    } else {
                      vErrors.push(err28);
                    }
                    errors++;
                  }
                  if (!(data11 === "queued" || data11 === "running" || data11 === "idle" || data11 === "needs_attention")) {
                    const err29 = { instancePath: instancePath + "/goals/" + i0 + "/execution", schemaPath: "#/properties/goals/items/properties/execution/enum", keyword: "enum", params: { allowedValues: schema12.properties.goals.items.properties.execution.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err29];
                    } else {
                      vErrors.push(err29);
                    }
                    errors++;
                  }
                }
                if (data3.candidates !== void 0) {
                  let data12 = data3.candidates;
                  if (Array.isArray(data12)) {
                    const len2 = data12.length;
                    for (let i2 = 0; i2 < len2; i2++) {
                      let data13 = data12[i2];
                      if (data13 && typeof data13 == "object" && !Array.isArray(data13)) {
                        if (data13.repositoryId === void 0) {
                          const err30 = { instancePath: instancePath + "/goals/" + i0 + "/candidates/" + i2, schemaPath: "#/properties/goals/items/properties/candidates/items/required", keyword: "required", params: { missingProperty: "repositoryId" }, message: "must have required property 'repositoryId'" };
                          if (vErrors === null) {
                            vErrors = [err30];
                          } else {
                            vErrors.push(err30);
                          }
                          errors++;
                        }
                        if (data13.commit === void 0) {
                          const err31 = { instancePath: instancePath + "/goals/" + i0 + "/candidates/" + i2, schemaPath: "#/properties/goals/items/properties/candidates/items/required", keyword: "required", params: { missingProperty: "commit" }, message: "must have required property 'commit'" };
                          if (vErrors === null) {
                            vErrors = [err31];
                          } else {
                            vErrors.push(err31);
                          }
                          errors++;
                        }
                        for (const key2 in data13) {
                          if (!(key2 === "repositoryId" || key2 === "commit")) {
                            const err32 = { instancePath: instancePath + "/goals/" + i0 + "/candidates/" + i2, schemaPath: "#/properties/goals/items/properties/candidates/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err32];
                            } else {
                              vErrors.push(err32);
                            }
                            errors++;
                          }
                        }
                        if (data13.repositoryId !== void 0) {
                          if (typeof data13.repositoryId !== "string") {
                            const err33 = { instancePath: instancePath + "/goals/" + i0 + "/candidates/" + i2 + "/repositoryId", schemaPath: "#/properties/goals/items/properties/candidates/items/properties/repositoryId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err33];
                            } else {
                              vErrors.push(err33);
                            }
                            errors++;
                          }
                        }
                        if (data13.commit !== void 0) {
                          if (typeof data13.commit !== "string") {
                            const err34 = { instancePath: instancePath + "/goals/" + i0 + "/candidates/" + i2 + "/commit", schemaPath: "#/properties/goals/items/properties/candidates/items/properties/commit/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err34];
                            } else {
                              vErrors.push(err34);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err35 = { instancePath: instancePath + "/goals/" + i0 + "/candidates/" + i2, schemaPath: "#/properties/goals/items/properties/candidates/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err35];
                        } else {
                          vErrors.push(err35);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err36 = { instancePath: instancePath + "/goals/" + i0 + "/candidates", schemaPath: "#/properties/goals/items/properties/candidates/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err36];
                    } else {
                      vErrors.push(err36);
                    }
                    errors++;
                  }
                }
                if (data3.checks !== void 0) {
                  let data16 = data3.checks;
                  if (Array.isArray(data16)) {
                    const len3 = data16.length;
                    for (let i3 = 0; i3 < len3; i3++) {
                      let data17 = data16[i3];
                      if (data17 && typeof data17 == "object" && !Array.isArray(data17)) {
                        if (data17.criterion === void 0) {
                          const err37 = { instancePath: instancePath + "/goals/" + i0 + "/checks/" + i3, schemaPath: "#/definitions/BrowserAssistantCheck/required", keyword: "required", params: { missingProperty: "criterion" }, message: "must have required property 'criterion'" };
                          if (vErrors === null) {
                            vErrors = [err37];
                          } else {
                            vErrors.push(err37);
                          }
                          errors++;
                        }
                        if (data17.executable === void 0) {
                          const err38 = { instancePath: instancePath + "/goals/" + i0 + "/checks/" + i3, schemaPath: "#/definitions/BrowserAssistantCheck/required", keyword: "required", params: { missingProperty: "executable" }, message: "must have required property 'executable'" };
                          if (vErrors === null) {
                            vErrors = [err38];
                          } else {
                            vErrors.push(err38);
                          }
                          errors++;
                        }
                        if (data17.args === void 0) {
                          const err39 = { instancePath: instancePath + "/goals/" + i0 + "/checks/" + i3, schemaPath: "#/definitions/BrowserAssistantCheck/required", keyword: "required", params: { missingProperty: "args" }, message: "must have required property 'args'" };
                          if (vErrors === null) {
                            vErrors = [err39];
                          } else {
                            vErrors.push(err39);
                          }
                          errors++;
                        }
                        for (const key3 in data17) {
                          if (!(key3 === "criterion" || key3 === "executable" || key3 === "args")) {
                            const err40 = { instancePath: instancePath + "/goals/" + i0 + "/checks/" + i3, schemaPath: "#/definitions/BrowserAssistantCheck/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err40];
                            } else {
                              vErrors.push(err40);
                            }
                            errors++;
                          }
                        }
                        if (data17.criterion !== void 0) {
                          if (typeof data17.criterion !== "string") {
                            const err41 = { instancePath: instancePath + "/goals/" + i0 + "/checks/" + i3 + "/criterion", schemaPath: "#/definitions/BrowserAssistantCheck/properties/criterion/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err41];
                            } else {
                              vErrors.push(err41);
                            }
                            errors++;
                          }
                        }
                        if (data17.executable !== void 0) {
                          if (typeof data17.executable !== "string") {
                            const err42 = { instancePath: instancePath + "/goals/" + i0 + "/checks/" + i3 + "/executable", schemaPath: "#/definitions/BrowserAssistantCheck/properties/executable/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err42];
                            } else {
                              vErrors.push(err42);
                            }
                            errors++;
                          }
                        }
                        if (data17.args !== void 0) {
                          let data20 = data17.args;
                          if (Array.isArray(data20)) {
                            const len4 = data20.length;
                            for (let i4 = 0; i4 < len4; i4++) {
                              if (typeof data20[i4] !== "string") {
                                const err43 = { instancePath: instancePath + "/goals/" + i0 + "/checks/" + i3 + "/args/" + i4, schemaPath: "#/definitions/BrowserAssistantCheck/properties/args/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err43];
                                } else {
                                  vErrors.push(err43);
                                }
                                errors++;
                              }
                            }
                          } else {
                            const err44 = { instancePath: instancePath + "/goals/" + i0 + "/checks/" + i3 + "/args", schemaPath: "#/definitions/BrowserAssistantCheck/properties/args/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                            if (vErrors === null) {
                              vErrors = [err44];
                            } else {
                              vErrors.push(err44);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err45 = { instancePath: instancePath + "/goals/" + i0 + "/checks/" + i3, schemaPath: "#/definitions/BrowserAssistantCheck/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err45];
                        } else {
                          vErrors.push(err45);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err46 = { instancePath: instancePath + "/goals/" + i0 + "/checks", schemaPath: "#/properties/goals/items/properties/checks/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err46];
                    } else {
                      vErrors.push(err46);
                    }
                    errors++;
                  }
                }
                if (data3.evidence !== void 0) {
                  let data22 = data3.evidence;
                  if (Array.isArray(data22)) {
                    const len5 = data22.length;
                    for (let i5 = 0; i5 < len5; i5++) {
                      let data23 = data22[i5];
                      if (data23 && typeof data23 == "object" && !Array.isArray(data23)) {
                        if (data23.criterion === void 0) {
                          const err47 = { instancePath: instancePath + "/goals/" + i0 + "/evidence/" + i5, schemaPath: "#/properties/goals/items/properties/evidence/items/required", keyword: "required", params: { missingProperty: "criterion" }, message: "must have required property 'criterion'" };
                          if (vErrors === null) {
                            vErrors = [err47];
                          } else {
                            vErrors.push(err47);
                          }
                          errors++;
                        }
                        if (data23.passed === void 0) {
                          const err48 = { instancePath: instancePath + "/goals/" + i0 + "/evidence/" + i5, schemaPath: "#/properties/goals/items/properties/evidence/items/required", keyword: "required", params: { missingProperty: "passed" }, message: "must have required property 'passed'" };
                          if (vErrors === null) {
                            vErrors = [err48];
                          } else {
                            vErrors.push(err48);
                          }
                          errors++;
                        }
                        if (data23.evidence === void 0) {
                          const err49 = { instancePath: instancePath + "/goals/" + i0 + "/evidence/" + i5, schemaPath: "#/properties/goals/items/properties/evidence/items/required", keyword: "required", params: { missingProperty: "evidence" }, message: "must have required property 'evidence'" };
                          if (vErrors === null) {
                            vErrors = [err49];
                          } else {
                            vErrors.push(err49);
                          }
                          errors++;
                        }
                        for (const key4 in data23) {
                          if (!(key4 === "criterion" || key4 === "passed" || key4 === "evidence")) {
                            const err50 = { instancePath: instancePath + "/goals/" + i0 + "/evidence/" + i5, schemaPath: "#/properties/goals/items/properties/evidence/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key4 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err50];
                            } else {
                              vErrors.push(err50);
                            }
                            errors++;
                          }
                        }
                        if (data23.criterion !== void 0) {
                          if (typeof data23.criterion !== "string") {
                            const err51 = { instancePath: instancePath + "/goals/" + i0 + "/evidence/" + i5 + "/criterion", schemaPath: "#/properties/goals/items/properties/evidence/items/properties/criterion/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err51];
                            } else {
                              vErrors.push(err51);
                            }
                            errors++;
                          }
                        }
                        if (data23.passed !== void 0) {
                          if (typeof data23.passed !== "boolean") {
                            const err52 = { instancePath: instancePath + "/goals/" + i0 + "/evidence/" + i5 + "/passed", schemaPath: "#/properties/goals/items/properties/evidence/items/properties/passed/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                            if (vErrors === null) {
                              vErrors = [err52];
                            } else {
                              vErrors.push(err52);
                            }
                            errors++;
                          }
                        }
                        if (data23.evidence !== void 0) {
                          if (typeof data23.evidence !== "string") {
                            const err53 = { instancePath: instancePath + "/goals/" + i0 + "/evidence/" + i5 + "/evidence", schemaPath: "#/properties/goals/items/properties/evidence/items/properties/evidence/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err53];
                            } else {
                              vErrors.push(err53);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err54 = { instancePath: instancePath + "/goals/" + i0 + "/evidence/" + i5, schemaPath: "#/properties/goals/items/properties/evidence/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err54];
                        } else {
                          vErrors.push(err54);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err55 = { instancePath: instancePath + "/goals/" + i0 + "/evidence", schemaPath: "#/properties/goals/items/properties/evidence/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err55];
                    } else {
                      vErrors.push(err55);
                    }
                    errors++;
                  }
                }
                if (data3.model !== void 0) {
                  let data27 = data3.model;
                  const _errs62 = errors;
                  let valid18 = false;
                  const _errs63 = errors;
                  if (data27 && typeof data27 == "object" && !Array.isArray(data27)) {
                    if (data27.name === void 0) {
                      const err56 = { instancePath: instancePath + "/goals/" + i0 + "/model", schemaPath: "#/properties/goals/items/properties/model/anyOf/0/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                      if (vErrors === null) {
                        vErrors = [err56];
                      } else {
                        vErrors.push(err56);
                      }
                      errors++;
                    }
                    if (data27.modelId === void 0) {
                      const err57 = { instancePath: instancePath + "/goals/" + i0 + "/model", schemaPath: "#/properties/goals/items/properties/model/anyOf/0/required", keyword: "required", params: { missingProperty: "modelId" }, message: "must have required property 'modelId'" };
                      if (vErrors === null) {
                        vErrors = [err57];
                      } else {
                        vErrors.push(err57);
                      }
                      errors++;
                    }
                    for (const key5 in data27) {
                      if (!(key5 === "name" || key5 === "modelId")) {
                        const err58 = { instancePath: instancePath + "/goals/" + i0 + "/model", schemaPath: "#/properties/goals/items/properties/model/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key5 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err58];
                        } else {
                          vErrors.push(err58);
                        }
                        errors++;
                      }
                    }
                    if (data27.name !== void 0) {
                      if (typeof data27.name !== "string") {
                        const err59 = { instancePath: instancePath + "/goals/" + i0 + "/model/name", schemaPath: "#/properties/goals/items/properties/model/anyOf/0/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err59];
                        } else {
                          vErrors.push(err59);
                        }
                        errors++;
                      }
                    }
                    if (data27.modelId !== void 0) {
                      if (typeof data27.modelId !== "string") {
                        const err60 = { instancePath: instancePath + "/goals/" + i0 + "/model/modelId", schemaPath: "#/properties/goals/items/properties/model/anyOf/0/properties/modelId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err60];
                        } else {
                          vErrors.push(err60);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err61 = { instancePath: instancePath + "/goals/" + i0 + "/model", schemaPath: "#/properties/goals/items/properties/model/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err61];
                    } else {
                      vErrors.push(err61);
                    }
                    errors++;
                  }
                  var _valid0 = _errs63 === errors;
                  valid18 = valid18 || _valid0;
                  if (!valid18) {
                    const _errs70 = errors;
                    if (data27 !== null) {
                      const err62 = { instancePath: instancePath + "/goals/" + i0 + "/model", schemaPath: "#/properties/goals/items/properties/model/anyOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
                      if (vErrors === null) {
                        vErrors = [err62];
                      } else {
                        vErrors.push(err62);
                      }
                      errors++;
                    }
                    var _valid0 = _errs70 === errors;
                    valid18 = valid18 || _valid0;
                  }
                  if (!valid18) {
                    const err63 = { instancePath: instancePath + "/goals/" + i0 + "/model", schemaPath: "#/properties/goals/items/properties/model/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                    if (vErrors === null) {
                      vErrors = [err63];
                    } else {
                      vErrors.push(err63);
                    }
                    errors++;
                  } else {
                    errors = _errs62;
                    if (vErrors !== null) {
                      if (_errs62) {
                        vErrors.length = _errs62;
                      } else {
                        vErrors = null;
                      }
                    }
                  }
                }
                if (data3.workers !== void 0) {
                  let data30 = data3.workers;
                  if (Array.isArray(data30)) {
                    const len6 = data30.length;
                    for (let i6 = 0; i6 < len6; i6++) {
                      let data31 = data30[i6];
                      if (data31 && typeof data31 == "object" && !Array.isArray(data31)) {
                        if (data31.delegationId === void 0) {
                          const err64 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6, schemaPath: "#/properties/goals/items/properties/workers/items/required", keyword: "required", params: { missingProperty: "delegationId" }, message: "must have required property 'delegationId'" };
                          if (vErrors === null) {
                            vErrors = [err64];
                          } else {
                            vErrors.push(err64);
                          }
                          errors++;
                        }
                        if (data31.responsibility === void 0) {
                          const err65 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6, schemaPath: "#/properties/goals/items/properties/workers/items/required", keyword: "required", params: { missingProperty: "responsibility" }, message: "must have required property 'responsibility'" };
                          if (vErrors === null) {
                            vErrors = [err65];
                          } else {
                            vErrors.push(err65);
                          }
                          errors++;
                        }
                        if (data31.state === void 0) {
                          const err66 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6, schemaPath: "#/properties/goals/items/properties/workers/items/required", keyword: "required", params: { missingProperty: "state" }, message: "must have required property 'state'" };
                          if (vErrors === null) {
                            vErrors = [err66];
                          } else {
                            vErrors.push(err66);
                          }
                          errors++;
                        }
                        if (data31.report === void 0) {
                          const err67 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6, schemaPath: "#/properties/goals/items/properties/workers/items/required", keyword: "required", params: { missingProperty: "report" }, message: "must have required property 'report'" };
                          if (vErrors === null) {
                            vErrors = [err67];
                          } else {
                            vErrors.push(err67);
                          }
                          errors++;
                        }
                        if (data31.control === void 0) {
                          const err68 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6, schemaPath: "#/properties/goals/items/properties/workers/items/required", keyword: "required", params: { missingProperty: "control" }, message: "must have required property 'control'" };
                          if (vErrors === null) {
                            vErrors = [err68];
                          } else {
                            vErrors.push(err68);
                          }
                          errors++;
                        }
                        for (const key6 in data31) {
                          if (!(key6 === "delegationId" || key6 === "responsibility" || key6 === "state" || key6 === "report" || key6 === "control")) {
                            const err69 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6, schemaPath: "#/properties/goals/items/properties/workers/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key6 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err69];
                            } else {
                              vErrors.push(err69);
                            }
                            errors++;
                          }
                        }
                        if (data31.delegationId !== void 0) {
                          if (typeof data31.delegationId !== "string") {
                            const err70 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/delegationId", schemaPath: "#/properties/goals/items/properties/workers/items/properties/delegationId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err70];
                            } else {
                              vErrors.push(err70);
                            }
                            errors++;
                          }
                        }
                        if (data31.responsibility !== void 0) {
                          if (typeof data31.responsibility !== "string") {
                            const err71 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/responsibility", schemaPath: "#/properties/goals/items/properties/workers/items/properties/responsibility/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err71];
                            } else {
                              vErrors.push(err71);
                            }
                            errors++;
                          }
                        }
                        if (data31.state !== void 0) {
                          let data34 = data31.state;
                          if (typeof data34 !== "string") {
                            const err72 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/state", schemaPath: "#/properties/goals/items/properties/workers/items/properties/state/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err72];
                            } else {
                              vErrors.push(err72);
                            }
                            errors++;
                          }
                          if (!(data34 === "available" || data34 === "running" || data34 === "waiting" || data34 === "idle" || data34 === "paused")) {
                            const err73 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/state", schemaPath: "#/properties/goals/items/properties/workers/items/properties/state/enum", keyword: "enum", params: { allowedValues: schema12.properties.goals.items.properties.workers.items.properties.state.enum }, message: "must be equal to one of the allowed values" };
                            if (vErrors === null) {
                              vErrors = [err73];
                            } else {
                              vErrors.push(err73);
                            }
                            errors++;
                          }
                        }
                        if (data31.report !== void 0) {
                          let data35 = data31.report;
                          const _errs84 = errors;
                          let valid23 = false;
                          const _errs85 = errors;
                          if (data35 && typeof data35 == "object" && !Array.isArray(data35)) {
                            if (data35.runId === void 0) {
                              const err74 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/report", schemaPath: "#/properties/goals/items/properties/workers/items/properties/report/anyOf/0/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                              if (vErrors === null) {
                                vErrors = [err74];
                              } else {
                                vErrors.push(err74);
                              }
                              errors++;
                            }
                            if (data35.summary === void 0) {
                              const err75 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/report", schemaPath: "#/properties/goals/items/properties/workers/items/properties/report/anyOf/0/required", keyword: "required", params: { missingProperty: "summary" }, message: "must have required property 'summary'" };
                              if (vErrors === null) {
                                vErrors = [err75];
                              } else {
                                vErrors.push(err75);
                              }
                              errors++;
                            }
                            if (data35.position === void 0) {
                              const err76 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/report", schemaPath: "#/properties/goals/items/properties/workers/items/properties/report/anyOf/0/required", keyword: "required", params: { missingProperty: "position" }, message: "must have required property 'position'" };
                              if (vErrors === null) {
                                vErrors = [err76];
                              } else {
                                vErrors.push(err76);
                              }
                              errors++;
                            }
                            for (const key7 in data35) {
                              if (!(key7 === "runId" || key7 === "summary" || key7 === "position")) {
                                const err77 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/report", schemaPath: "#/properties/goals/items/properties/workers/items/properties/report/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key7 }, message: "must NOT have additional properties" };
                                if (vErrors === null) {
                                  vErrors = [err77];
                                } else {
                                  vErrors.push(err77);
                                }
                                errors++;
                              }
                            }
                            if (data35.runId !== void 0) {
                              if (typeof data35.runId !== "string") {
                                const err78 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/report/runId", schemaPath: "#/properties/goals/items/properties/workers/items/properties/report/anyOf/0/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err78];
                                } else {
                                  vErrors.push(err78);
                                }
                                errors++;
                              }
                            }
                            if (data35.summary !== void 0) {
                              if (typeof data35.summary !== "string") {
                                const err79 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/report/summary", schemaPath: "#/properties/goals/items/properties/workers/items/properties/report/anyOf/0/properties/summary/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err79];
                                } else {
                                  vErrors.push(err79);
                                }
                                errors++;
                              }
                            }
                            if (data35.position !== void 0) {
                              if (typeof data35.position !== "string") {
                                const err80 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/report/position", schemaPath: "#/properties/goals/items/properties/workers/items/properties/report/anyOf/0/properties/position/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err80];
                                } else {
                                  vErrors.push(err80);
                                }
                                errors++;
                              }
                            }
                          } else {
                            const err81 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/report", schemaPath: "#/properties/goals/items/properties/workers/items/properties/report/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                            if (vErrors === null) {
                              vErrors = [err81];
                            } else {
                              vErrors.push(err81);
                            }
                            errors++;
                          }
                          var _valid1 = _errs85 === errors;
                          valid23 = valid23 || _valid1;
                          if (!valid23) {
                            const _errs94 = errors;
                            if (data35 !== null) {
                              const err82 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/report", schemaPath: "#/properties/goals/items/properties/workers/items/properties/report/anyOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
                              if (vErrors === null) {
                                vErrors = [err82];
                              } else {
                                vErrors.push(err82);
                              }
                              errors++;
                            }
                            var _valid1 = _errs94 === errors;
                            valid23 = valid23 || _valid1;
                          }
                          if (!valid23) {
                            const err83 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/report", schemaPath: "#/properties/goals/items/properties/workers/items/properties/report/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                            if (vErrors === null) {
                              vErrors = [err83];
                            } else {
                              vErrors.push(err83);
                            }
                            errors++;
                          } else {
                            errors = _errs84;
                            if (vErrors !== null) {
                              if (_errs84) {
                                vErrors.length = _errs84;
                              } else {
                                vErrors = null;
                              }
                            }
                          }
                        }
                        if (data31.control !== void 0) {
                          let data39 = data31.control;
                          const _errs97 = errors;
                          let valid25 = false;
                          const _errs98 = errors;
                          if (data39 && typeof data39 == "object" && !Array.isArray(data39)) {
                            if (data39.runId === void 0) {
                              const err84 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/control", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                              if (vErrors === null) {
                                vErrors = [err84];
                              } else {
                                vErrors.push(err84);
                              }
                              errors++;
                            }
                            if (data39.generation === void 0) {
                              const err85 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/control", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                              if (vErrors === null) {
                                vErrors = [err85];
                              } else {
                                vErrors.push(err85);
                              }
                              errors++;
                            }
                            if (data39.unknown === void 0) {
                              const err86 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/control", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/required", keyword: "required", params: { missingProperty: "unknown" }, message: "must have required property 'unknown'" };
                              if (vErrors === null) {
                                vErrors = [err86];
                              } else {
                                vErrors.push(err86);
                              }
                              errors++;
                            }
                            for (const key8 in data39) {
                              if (!(key8 === "runId" || key8 === "generation" || key8 === "unknown")) {
                                const err87 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/control", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key8 }, message: "must NOT have additional properties" };
                                if (vErrors === null) {
                                  vErrors = [err87];
                                } else {
                                  vErrors.push(err87);
                                }
                                errors++;
                              }
                            }
                            if (data39.runId !== void 0) {
                              if (typeof data39.runId !== "string") {
                                const err88 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/control/runId", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err88];
                                } else {
                                  vErrors.push(err88);
                                }
                                errors++;
                              }
                            }
                            if (data39.generation !== void 0) {
                              if (typeof data39.generation !== "string") {
                                const err89 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/control/generation", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err89];
                                } else {
                                  vErrors.push(err89);
                                }
                                errors++;
                              }
                            }
                            if (data39.unknown !== void 0) {
                              let data42 = data39.unknown;
                              const _errs106 = errors;
                              let valid27 = false;
                              const _errs107 = errors;
                              if (data42 && typeof data42 == "object" && !Array.isArray(data42)) {
                                if (data42.revision === void 0) {
                                  const err90 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/control/unknown", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/properties/unknown/anyOf/0/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
                                  if (vErrors === null) {
                                    vErrors = [err90];
                                  } else {
                                    vErrors.push(err90);
                                  }
                                  errors++;
                                }
                                if (data42.operationId === void 0) {
                                  const err91 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/control/unknown", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/properties/unknown/anyOf/0/required", keyword: "required", params: { missingProperty: "operationId" }, message: "must have required property 'operationId'" };
                                  if (vErrors === null) {
                                    vErrors = [err91];
                                  } else {
                                    vErrors.push(err91);
                                  }
                                  errors++;
                                }
                                if (data42.tool === void 0) {
                                  const err92 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/control/unknown", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/properties/unknown/anyOf/0/required", keyword: "required", params: { missingProperty: "tool" }, message: "must have required property 'tool'" };
                                  if (vErrors === null) {
                                    vErrors = [err92];
                                  } else {
                                    vErrors.push(err92);
                                  }
                                  errors++;
                                }
                                for (const key9 in data42) {
                                  if (!(key9 === "revision" || key9 === "operationId" || key9 === "tool" || key9 === "targetHint")) {
                                    const err93 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/control/unknown", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/properties/unknown/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key9 }, message: "must NOT have additional properties" };
                                    if (vErrors === null) {
                                      vErrors = [err93];
                                    } else {
                                      vErrors.push(err93);
                                    }
                                    errors++;
                                  }
                                }
                                if (data42.revision !== void 0) {
                                  let data43 = data42.revision;
                                  if (!(typeof data43 == "number" && isFinite(data43))) {
                                    const err94 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/control/unknown/revision", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/properties/unknown/anyOf/0/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                                    if (vErrors === null) {
                                      vErrors = [err94];
                                    } else {
                                      vErrors.push(err94);
                                    }
                                    errors++;
                                  }
                                }
                                if (data42.operationId !== void 0) {
                                  if (typeof data42.operationId !== "string") {
                                    const err95 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/control/unknown/operationId", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/properties/unknown/anyOf/0/properties/operationId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err95];
                                    } else {
                                      vErrors.push(err95);
                                    }
                                    errors++;
                                  }
                                }
                                if (data42.tool !== void 0) {
                                  if (typeof data42.tool !== "string") {
                                    const err96 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/control/unknown/tool", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/properties/unknown/anyOf/0/properties/tool/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err96];
                                    } else {
                                      vErrors.push(err96);
                                    }
                                    errors++;
                                  }
                                }
                                if (data42.targetHint !== void 0) {
                                  if (typeof data42.targetHint !== "string") {
                                    const err97 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/control/unknown/targetHint", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/properties/unknown/anyOf/0/properties/targetHint/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err97];
                                    } else {
                                      vErrors.push(err97);
                                    }
                                    errors++;
                                  }
                                }
                              } else {
                                const err98 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/control/unknown", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/properties/unknown/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                if (vErrors === null) {
                                  vErrors = [err98];
                                } else {
                                  vErrors.push(err98);
                                }
                                errors++;
                              }
                              var _valid3 = _errs107 === errors;
                              valid27 = valid27 || _valid3;
                              if (!valid27) {
                                const _errs118 = errors;
                                if (data42 !== null) {
                                  const err99 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/control/unknown", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/properties/unknown/anyOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
                                  if (vErrors === null) {
                                    vErrors = [err99];
                                  } else {
                                    vErrors.push(err99);
                                  }
                                  errors++;
                                }
                                var _valid3 = _errs118 === errors;
                                valid27 = valid27 || _valid3;
                              }
                              if (!valid27) {
                                const err100 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/control/unknown", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/properties/unknown/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                                if (vErrors === null) {
                                  vErrors = [err100];
                                } else {
                                  vErrors.push(err100);
                                }
                                errors++;
                              } else {
                                errors = _errs106;
                                if (vErrors !== null) {
                                  if (_errs106) {
                                    vErrors.length = _errs106;
                                  } else {
                                    vErrors = null;
                                  }
                                }
                              }
                            }
                          } else {
                            const err101 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/control", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                            if (vErrors === null) {
                              vErrors = [err101];
                            } else {
                              vErrors.push(err101);
                            }
                            errors++;
                          }
                          var _valid2 = _errs98 === errors;
                          valid25 = valid25 || _valid2;
                          if (!valid25) {
                            const _errs120 = errors;
                            if (data39 !== null) {
                              const err102 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/control", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
                              if (vErrors === null) {
                                vErrors = [err102];
                              } else {
                                vErrors.push(err102);
                              }
                              errors++;
                            }
                            var _valid2 = _errs120 === errors;
                            valid25 = valid25 || _valid2;
                          }
                          if (!valid25) {
                            const err103 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6 + "/control", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                            if (vErrors === null) {
                              vErrors = [err103];
                            } else {
                              vErrors.push(err103);
                            }
                            errors++;
                          } else {
                            errors = _errs97;
                            if (vErrors !== null) {
                              if (_errs97) {
                                vErrors.length = _errs97;
                              } else {
                                vErrors = null;
                              }
                            }
                          }
                        }
                      } else {
                        const err104 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i6, schemaPath: "#/properties/goals/items/properties/workers/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err104];
                        } else {
                          vErrors.push(err104);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err105 = { instancePath: instancePath + "/goals/" + i0 + "/workers", schemaPath: "#/properties/goals/items/properties/workers/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err105];
                    } else {
                      vErrors.push(err105);
                    }
                    errors++;
                  }
                }
                if (data3.verdict !== void 0) {
                  let data47 = data3.verdict;
                  if (typeof data47 !== "string") {
                    const err106 = { instancePath: instancePath + "/goals/" + i0 + "/verdict", schemaPath: "#/properties/goals/items/properties/verdict/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err106];
                    } else {
                      vErrors.push(err106);
                    }
                    errors++;
                  }
                  if (!(data47 === "unreviewed" || data47 === "pending" || data47 === "failed" || data47 === "stale" || data47 === "accepted")) {
                    const err107 = { instancePath: instancePath + "/goals/" + i0 + "/verdict", schemaPath: "#/properties/goals/items/properties/verdict/enum", keyword: "enum", params: { allowedValues: schema12.properties.goals.items.properties.verdict.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err107];
                    } else {
                      vErrors.push(err107);
                    }
                    errors++;
                  }
                }
                if (data3.decisions !== void 0) {
                  let data48 = data3.decisions;
                  if (Array.isArray(data48)) {
                    const len7 = data48.length;
                    for (let i7 = 0; i7 < len7; i7++) {
                      let data49 = data48[i7];
                      if (data49 && typeof data49 == "object" && !Array.isArray(data49)) {
                        if (data49.decisionId === void 0) {
                          const err108 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7, schemaPath: "#/properties/goals/items/properties/decisions/items/required", keyword: "required", params: { missingProperty: "decisionId" }, message: "must have required property 'decisionId'" };
                          if (vErrors === null) {
                            vErrors = [err108];
                          } else {
                            vErrors.push(err108);
                          }
                          errors++;
                        }
                        if (data49.delegationId === void 0) {
                          const err109 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7, schemaPath: "#/properties/goals/items/properties/decisions/items/required", keyword: "required", params: { missingProperty: "delegationId" }, message: "must have required property 'delegationId'" };
                          if (vErrors === null) {
                            vErrors = [err109];
                          } else {
                            vErrors.push(err109);
                          }
                          errors++;
                        }
                        if (data49.impact === void 0) {
                          const err110 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7, schemaPath: "#/properties/goals/items/properties/decisions/items/required", keyword: "required", params: { missingProperty: "impact" }, message: "must have required property 'impact'" };
                          if (vErrors === null) {
                            vErrors = [err110];
                          } else {
                            vErrors.push(err110);
                          }
                          errors++;
                        }
                        if (data49.proposal === void 0) {
                          const err111 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7, schemaPath: "#/properties/goals/items/properties/decisions/items/required", keyword: "required", params: { missingProperty: "proposal" }, message: "must have required property 'proposal'" };
                          if (vErrors === null) {
                            vErrors = [err111];
                          } else {
                            vErrors.push(err111);
                          }
                          errors++;
                        }
                        if (data49.state === void 0) {
                          const err112 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7, schemaPath: "#/properties/goals/items/properties/decisions/items/required", keyword: "required", params: { missingProperty: "state" }, message: "must have required property 'state'" };
                          if (vErrors === null) {
                            vErrors = [err112];
                          } else {
                            vErrors.push(err112);
                          }
                          errors++;
                        }
                        for (const key10 in data49) {
                          if (!(key10 === "decisionId" || key10 === "delegationId" || key10 === "impact" || key10 === "proposal" || key10 === "state")) {
                            const err113 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7, schemaPath: "#/properties/goals/items/properties/decisions/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key10 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err113];
                            } else {
                              vErrors.push(err113);
                            }
                            errors++;
                          }
                        }
                        if (data49.decisionId !== void 0) {
                          if (typeof data49.decisionId !== "string") {
                            const err114 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7 + "/decisionId", schemaPath: "#/properties/goals/items/properties/decisions/items/properties/decisionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err114];
                            } else {
                              vErrors.push(err114);
                            }
                            errors++;
                          }
                        }
                        if (data49.delegationId !== void 0) {
                          if (typeof data49.delegationId !== "string") {
                            const err115 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7 + "/delegationId", schemaPath: "#/properties/goals/items/properties/decisions/items/properties/delegationId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err115];
                            } else {
                              vErrors.push(err115);
                            }
                            errors++;
                          }
                        }
                        if (data49.impact !== void 0) {
                          if (typeof data49.impact !== "string") {
                            const err116 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7 + "/impact", schemaPath: "#/properties/goals/items/properties/decisions/items/properties/impact/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err116];
                            } else {
                              vErrors.push(err116);
                            }
                            errors++;
                          }
                        }
                        if (data49.proposal !== void 0) {
                          let data53 = data49.proposal;
                          const _errs137 = errors;
                          let valid33 = false;
                          const _errs138 = errors;
                          if (data53 && typeof data53 == "object" && !Array.isArray(data53)) {
                            if (data53.kind === void 0) {
                              const err117 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7 + "/proposal", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/0/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                              if (vErrors === null) {
                                vErrors = [err117];
                              } else {
                                vErrors.push(err117);
                              }
                              errors++;
                            }
                            if (data53.additionalRequests === void 0) {
                              const err118 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7 + "/proposal", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/0/required", keyword: "required", params: { missingProperty: "additionalRequests" }, message: "must have required property 'additionalRequests'" };
                              if (vErrors === null) {
                                vErrors = [err118];
                              } else {
                                vErrors.push(err118);
                              }
                              errors++;
                            }
                            for (const key11 in data53) {
                              if (!(key11 === "kind" || key11 === "additionalRequests")) {
                                const err119 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7 + "/proposal", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key11 }, message: "must NOT have additional properties" };
                                if (vErrors === null) {
                                  vErrors = [err119];
                                } else {
                                  vErrors.push(err119);
                                }
                                errors++;
                              }
                            }
                            if (data53.kind !== void 0) {
                              let data54 = data53.kind;
                              if (typeof data54 !== "string") {
                                const err120 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7 + "/proposal/kind", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/0/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err120];
                                } else {
                                  vErrors.push(err120);
                                }
                                errors++;
                              }
                              if ("budget" !== data54) {
                                const err121 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7 + "/proposal/kind", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/0/properties/kind/const", keyword: "const", params: { allowedValue: "budget" }, message: "must be equal to constant" };
                                if (vErrors === null) {
                                  vErrors = [err121];
                                } else {
                                  vErrors.push(err121);
                                }
                                errors++;
                              }
                            }
                            if (data53.additionalRequests !== void 0) {
                              let data55 = data53.additionalRequests;
                              if (!(typeof data55 == "number" && isFinite(data55))) {
                                const err122 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7 + "/proposal/additionalRequests", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/0/properties/additionalRequests/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                                if (vErrors === null) {
                                  vErrors = [err122];
                                } else {
                                  vErrors.push(err122);
                                }
                                errors++;
                              }
                            }
                          } else {
                            const err123 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7 + "/proposal", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                            if (vErrors === null) {
                              vErrors = [err123];
                            } else {
                              vErrors.push(err123);
                            }
                            errors++;
                          }
                          var _valid4 = _errs138 === errors;
                          valid33 = valid33 || _valid4;
                          if (!valid33) {
                            const _errs145 = errors;
                            if (data53 && typeof data53 == "object" && !Array.isArray(data53)) {
                              if (data53.kind === void 0) {
                                const err124 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7 + "/proposal", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/1/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                                if (vErrors === null) {
                                  vErrors = [err124];
                                } else {
                                  vErrors.push(err124);
                                }
                                errors++;
                              }
                              if (data53.acceptanceCriteria === void 0) {
                                const err125 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7 + "/proposal", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/1/required", keyword: "required", params: { missingProperty: "acceptanceCriteria" }, message: "must have required property 'acceptanceCriteria'" };
                                if (vErrors === null) {
                                  vErrors = [err125];
                                } else {
                                  vErrors.push(err125);
                                }
                                errors++;
                              }
                              for (const key12 in data53) {
                                if (!(key12 === "kind" || key12 === "acceptanceCriteria")) {
                                  const err126 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7 + "/proposal", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key12 }, message: "must NOT have additional properties" };
                                  if (vErrors === null) {
                                    vErrors = [err126];
                                  } else {
                                    vErrors.push(err126);
                                  }
                                  errors++;
                                }
                              }
                              if (data53.kind !== void 0) {
                                let data56 = data53.kind;
                                if (typeof data56 !== "string") {
                                  const err127 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7 + "/proposal/kind", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/1/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err127];
                                  } else {
                                    vErrors.push(err127);
                                  }
                                  errors++;
                                }
                                if ("criteria" !== data56) {
                                  const err128 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7 + "/proposal/kind", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/1/properties/kind/const", keyword: "const", params: { allowedValue: "criteria" }, message: "must be equal to constant" };
                                  if (vErrors === null) {
                                    vErrors = [err128];
                                  } else {
                                    vErrors.push(err128);
                                  }
                                  errors++;
                                }
                              }
                              if (data53.acceptanceCriteria !== void 0) {
                                let data57 = data53.acceptanceCriteria;
                                if (Array.isArray(data57)) {
                                  const len8 = data57.length;
                                  for (let i8 = 0; i8 < len8; i8++) {
                                    if (typeof data57[i8] !== "string") {
                                      const err129 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7 + "/proposal/acceptanceCriteria/" + i8, schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/1/properties/acceptanceCriteria/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err129];
                                      } else {
                                        vErrors.push(err129);
                                      }
                                      errors++;
                                    }
                                  }
                                } else {
                                  const err130 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7 + "/proposal/acceptanceCriteria", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/1/properties/acceptanceCriteria/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                                  if (vErrors === null) {
                                    vErrors = [err130];
                                  } else {
                                    vErrors.push(err130);
                                  }
                                  errors++;
                                }
                              }
                            } else {
                              const err131 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7 + "/proposal", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                              if (vErrors === null) {
                                vErrors = [err131];
                              } else {
                                vErrors.push(err131);
                              }
                              errors++;
                            }
                            var _valid4 = _errs145 === errors;
                            valid33 = valid33 || _valid4;
                            if (!valid33) {
                              const _errs154 = errors;
                              if (data53 && typeof data53 == "object" && !Array.isArray(data53)) {
                                if (data53.kind === void 0) {
                                  const err132 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7 + "/proposal", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/2/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                                  if (vErrors === null) {
                                    vErrors = [err132];
                                  } else {
                                    vErrors.push(err132);
                                  }
                                  errors++;
                                }
                                if (data53.operationId === void 0) {
                                  const err133 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7 + "/proposal", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/2/required", keyword: "required", params: { missingProperty: "operationId" }, message: "must have required property 'operationId'" };
                                  if (vErrors === null) {
                                    vErrors = [err133];
                                  } else {
                                    vErrors.push(err133);
                                  }
                                  errors++;
                                }
                                if (data53.tool === void 0) {
                                  const err134 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7 + "/proposal", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/2/required", keyword: "required", params: { missingProperty: "tool" }, message: "must have required property 'tool'" };
                                  if (vErrors === null) {
                                    vErrors = [err134];
                                  } else {
                                    vErrors.push(err134);
                                  }
                                  errors++;
                                }
                                if (data53.scope === void 0) {
                                  const err135 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7 + "/proposal", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/2/required", keyword: "required", params: { missingProperty: "scope" }, message: "must have required property 'scope'" };
                                  if (vErrors === null) {
                                    vErrors = [err135];
                                  } else {
                                    vErrors.push(err135);
                                  }
                                  errors++;
                                }
                                for (const key13 in data53) {
                                  if (!(key13 === "kind" || key13 === "operationId" || key13 === "tool" || key13 === "scope")) {
                                    const err136 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7 + "/proposal", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key13 }, message: "must NOT have additional properties" };
                                    if (vErrors === null) {
                                      vErrors = [err136];
                                    } else {
                                      vErrors.push(err136);
                                    }
                                    errors++;
                                  }
                                }
                                if (data53.kind !== void 0) {
                                  let data59 = data53.kind;
                                  if (typeof data59 !== "string") {
                                    const err137 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7 + "/proposal/kind", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/2/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err137];
                                    } else {
                                      vErrors.push(err137);
                                    }
                                    errors++;
                                  }
                                  if ("permission" !== data59) {
                                    const err138 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7 + "/proposal/kind", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/2/properties/kind/const", keyword: "const", params: { allowedValue: "permission" }, message: "must be equal to constant" };
                                    if (vErrors === null) {
                                      vErrors = [err138];
                                    } else {
                                      vErrors.push(err138);
                                    }
                                    errors++;
                                  }
                                }
                                if (data53.operationId !== void 0) {
                                  if (typeof data53.operationId !== "string") {
                                    const err139 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7 + "/proposal/operationId", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/2/properties/operationId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err139];
                                    } else {
                                      vErrors.push(err139);
                                    }
                                    errors++;
                                  }
                                }
                                if (data53.tool !== void 0) {
                                  if (typeof data53.tool !== "string") {
                                    const err140 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7 + "/proposal/tool", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/2/properties/tool/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err140];
                                    } else {
                                      vErrors.push(err140);
                                    }
                                    errors++;
                                  }
                                }
                                if (data53.scope !== void 0) {
                                  if (typeof data53.scope !== "string") {
                                    const err141 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7 + "/proposal/scope", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/2/properties/scope/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err141];
                                    } else {
                                      vErrors.push(err141);
                                    }
                                    errors++;
                                  }
                                }
                              } else {
                                const err142 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7 + "/proposal", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                if (vErrors === null) {
                                  vErrors = [err142];
                                } else {
                                  vErrors.push(err142);
                                }
                                errors++;
                              }
                              var _valid4 = _errs154 === errors;
                              valid33 = valid33 || _valid4;
                            }
                          }
                          if (!valid33) {
                            const err143 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7 + "/proposal", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                            if (vErrors === null) {
                              vErrors = [err143];
                            } else {
                              vErrors.push(err143);
                            }
                            errors++;
                          } else {
                            errors = _errs137;
                            if (vErrors !== null) {
                              if (_errs137) {
                                vErrors.length = _errs137;
                              } else {
                                vErrors = null;
                              }
                            }
                          }
                        }
                        if (data49.state !== void 0) {
                          let data63 = data49.state;
                          if (typeof data63 !== "string") {
                            const err144 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7 + "/state", schemaPath: "#/properties/goals/items/properties/decisions/items/properties/state/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err144];
                            } else {
                              vErrors.push(err144);
                            }
                            errors++;
                          }
                          if (!(data63 === "pending" || data63 === "approved" || data63 === "declined")) {
                            const err145 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7 + "/state", schemaPath: "#/properties/goals/items/properties/decisions/items/properties/state/enum", keyword: "enum", params: { allowedValues: schema12.properties.goals.items.properties.decisions.items.properties.state.enum }, message: "must be equal to one of the allowed values" };
                            if (vErrors === null) {
                              vErrors = [err145];
                            } else {
                              vErrors.push(err145);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err146 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i7, schemaPath: "#/properties/goals/items/properties/decisions/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err146];
                        } else {
                          vErrors.push(err146);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err147 = { instancePath: instancePath + "/goals/" + i0 + "/decisions", schemaPath: "#/properties/goals/items/properties/decisions/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err147];
                    } else {
                      vErrors.push(err147);
                    }
                    errors++;
                  }
                }
              } else {
                const err148 = { instancePath: instancePath + "/goals/" + i0, schemaPath: "#/properties/goals/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err148];
                } else {
                  vErrors.push(err148);
                }
                errors++;
              }
            }
          } else {
            const err149 = { instancePath: instancePath + "/goals", schemaPath: "#/properties/goals/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err149];
            } else {
              vErrors.push(err149);
            }
            errors++;
          }
        }
      } else {
        const err150 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err150];
        } else {
          vErrors.push(err150);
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
export default require_BrowserAssistantSnapshot_validator();
