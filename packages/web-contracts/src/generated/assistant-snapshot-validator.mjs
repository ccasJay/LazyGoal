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
    var schema12 = { "type": "object", "properties": { "environmentId": { "type": "string" }, "goals": { "type": "array", "items": { "type": "object", "properties": { "goalId": { "type": "string" }, "objective": { "type": "string" }, "acceptanceCriteria": { "type": "array", "items": { "type": "string" } }, "usedRequests": { "type": "number" }, "maxRequests": { "type": "number" }, "blocked": { "type": "boolean" }, "execution": { "type": "string", "enum": ["queued", "running", "idle", "needs_attention"] }, "candidates": { "type": "array", "items": { "type": "object", "properties": { "repositoryId": { "type": "string" }, "commit": { "type": "string" } }, "required": ["repositoryId", "commit"], "additionalProperties": false } }, "model": { "anyOf": [{ "type": "object", "properties": { "name": { "type": "string" }, "modelId": { "type": "string" } }, "required": ["name", "modelId"], "additionalProperties": false }, { "type": "null" }] }, "workers": { "type": "array", "items": { "type": "object", "properties": { "delegationId": { "type": "string" }, "responsibility": { "type": "string" }, "state": { "type": "string", "enum": ["available", "running", "waiting", "idle", "paused"] }, "control": { "anyOf": [{ "type": "object", "properties": { "runId": { "type": "string" }, "generation": { "type": "string" }, "unknown": { "anyOf": [{ "type": "object", "properties": { "revision": { "type": "number" }, "operationId": { "type": "string" }, "tool": { "type": "string" }, "targetHint": { "type": "string" } }, "required": ["revision", "operationId", "tool"], "additionalProperties": false }, { "type": "null" }] } }, "required": ["runId", "generation", "unknown"], "additionalProperties": false }, { "type": "null" }] } }, "required": ["delegationId", "responsibility", "state", "control"], "additionalProperties": false } }, "verdict": { "type": "string", "enum": ["unreviewed", "pending", "failed", "stale", "accepted"] }, "decisions": { "type": "array", "items": { "type": "object", "properties": { "decisionId": { "type": "string" }, "delegationId": { "type": "string" }, "impact": { "type": "string" }, "proposal": { "$ref": "#/definitions/BrowserAssistantProposal" }, "state": { "type": "string", "enum": ["pending", "approved", "declined"] } }, "required": ["decisionId", "delegationId", "impact", "proposal", "state"], "additionalProperties": false } } }, "required": ["goalId", "objective", "acceptanceCriteria", "usedRequests", "maxRequests", "blocked", "execution", "candidates", "model", "workers", "verdict", "decisions"], "additionalProperties": false } } }, "required": ["environmentId", "goals"], "additionalProperties": false, "description": "\u6309\u73AF\u5883\u8BFB\u53D6\u7684\u5DE5\u4F5C\u4E0E\u51B3\u5B9A\uFF0C\u4E0D\u5E26\u6A21\u578B\u6D88\u606F\u3001\u51ED\u8BC1\u6216\u5176\u4ED6 Goal \u7684\u79C1\u6709\u4E0A\u4E0B\u6587\u3002" };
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
        if (data.goals === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "goals" }, message: "must have required property 'goals'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "environmentId" || key0 === "goals")) {
            const err2 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
        }
        if (data.environmentId !== void 0) {
          if (typeof data.environmentId !== "string") {
            const err3 = { instancePath: instancePath + "/environmentId", schemaPath: "#/properties/environmentId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
        }
        if (data.goals !== void 0) {
          let data1 = data.goals;
          if (Array.isArray(data1)) {
            const len0 = data1.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data2 = data1[i0];
              if (data2 && typeof data2 == "object" && !Array.isArray(data2)) {
                if (data2.goalId === void 0) {
                  const err4 = { instancePath: instancePath + "/goals/" + i0, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                  if (vErrors === null) {
                    vErrors = [err4];
                  } else {
                    vErrors.push(err4);
                  }
                  errors++;
                }
                if (data2.objective === void 0) {
                  const err5 = { instancePath: instancePath + "/goals/" + i0, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "objective" }, message: "must have required property 'objective'" };
                  if (vErrors === null) {
                    vErrors = [err5];
                  } else {
                    vErrors.push(err5);
                  }
                  errors++;
                }
                if (data2.acceptanceCriteria === void 0) {
                  const err6 = { instancePath: instancePath + "/goals/" + i0, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "acceptanceCriteria" }, message: "must have required property 'acceptanceCriteria'" };
                  if (vErrors === null) {
                    vErrors = [err6];
                  } else {
                    vErrors.push(err6);
                  }
                  errors++;
                }
                if (data2.usedRequests === void 0) {
                  const err7 = { instancePath: instancePath + "/goals/" + i0, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "usedRequests" }, message: "must have required property 'usedRequests'" };
                  if (vErrors === null) {
                    vErrors = [err7];
                  } else {
                    vErrors.push(err7);
                  }
                  errors++;
                }
                if (data2.maxRequests === void 0) {
                  const err8 = { instancePath: instancePath + "/goals/" + i0, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "maxRequests" }, message: "must have required property 'maxRequests'" };
                  if (vErrors === null) {
                    vErrors = [err8];
                  } else {
                    vErrors.push(err8);
                  }
                  errors++;
                }
                if (data2.blocked === void 0) {
                  const err9 = { instancePath: instancePath + "/goals/" + i0, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "blocked" }, message: "must have required property 'blocked'" };
                  if (vErrors === null) {
                    vErrors = [err9];
                  } else {
                    vErrors.push(err9);
                  }
                  errors++;
                }
                if (data2.execution === void 0) {
                  const err10 = { instancePath: instancePath + "/goals/" + i0, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "execution" }, message: "must have required property 'execution'" };
                  if (vErrors === null) {
                    vErrors = [err10];
                  } else {
                    vErrors.push(err10);
                  }
                  errors++;
                }
                if (data2.candidates === void 0) {
                  const err11 = { instancePath: instancePath + "/goals/" + i0, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "candidates" }, message: "must have required property 'candidates'" };
                  if (vErrors === null) {
                    vErrors = [err11];
                  } else {
                    vErrors.push(err11);
                  }
                  errors++;
                }
                if (data2.model === void 0) {
                  const err12 = { instancePath: instancePath + "/goals/" + i0, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "model" }, message: "must have required property 'model'" };
                  if (vErrors === null) {
                    vErrors = [err12];
                  } else {
                    vErrors.push(err12);
                  }
                  errors++;
                }
                if (data2.workers === void 0) {
                  const err13 = { instancePath: instancePath + "/goals/" + i0, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "workers" }, message: "must have required property 'workers'" };
                  if (vErrors === null) {
                    vErrors = [err13];
                  } else {
                    vErrors.push(err13);
                  }
                  errors++;
                }
                if (data2.verdict === void 0) {
                  const err14 = { instancePath: instancePath + "/goals/" + i0, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "verdict" }, message: "must have required property 'verdict'" };
                  if (vErrors === null) {
                    vErrors = [err14];
                  } else {
                    vErrors.push(err14);
                  }
                  errors++;
                }
                if (data2.decisions === void 0) {
                  const err15 = { instancePath: instancePath + "/goals/" + i0, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "decisions" }, message: "must have required property 'decisions'" };
                  if (vErrors === null) {
                    vErrors = [err15];
                  } else {
                    vErrors.push(err15);
                  }
                  errors++;
                }
                for (const key1 in data2) {
                  if (!func2.call(schema12.properties.goals.items.properties, key1)) {
                    const err16 = { instancePath: instancePath + "/goals/" + i0, schemaPath: "#/properties/goals/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err16];
                    } else {
                      vErrors.push(err16);
                    }
                    errors++;
                  }
                }
                if (data2.goalId !== void 0) {
                  if (typeof data2.goalId !== "string") {
                    const err17 = { instancePath: instancePath + "/goals/" + i0 + "/goalId", schemaPath: "#/properties/goals/items/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err17];
                    } else {
                      vErrors.push(err17);
                    }
                    errors++;
                  }
                }
                if (data2.objective !== void 0) {
                  if (typeof data2.objective !== "string") {
                    const err18 = { instancePath: instancePath + "/goals/" + i0 + "/objective", schemaPath: "#/properties/goals/items/properties/objective/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err18];
                    } else {
                      vErrors.push(err18);
                    }
                    errors++;
                  }
                }
                if (data2.acceptanceCriteria !== void 0) {
                  let data5 = data2.acceptanceCriteria;
                  if (Array.isArray(data5)) {
                    const len1 = data5.length;
                    for (let i1 = 0; i1 < len1; i1++) {
                      if (typeof data5[i1] !== "string") {
                        const err19 = { instancePath: instancePath + "/goals/" + i0 + "/acceptanceCriteria/" + i1, schemaPath: "#/properties/goals/items/properties/acceptanceCriteria/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err19];
                        } else {
                          vErrors.push(err19);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err20 = { instancePath: instancePath + "/goals/" + i0 + "/acceptanceCriteria", schemaPath: "#/properties/goals/items/properties/acceptanceCriteria/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err20];
                    } else {
                      vErrors.push(err20);
                    }
                    errors++;
                  }
                }
                if (data2.usedRequests !== void 0) {
                  let data7 = data2.usedRequests;
                  if (!(typeof data7 == "number" && isFinite(data7))) {
                    const err21 = { instancePath: instancePath + "/goals/" + i0 + "/usedRequests", schemaPath: "#/properties/goals/items/properties/usedRequests/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err21];
                    } else {
                      vErrors.push(err21);
                    }
                    errors++;
                  }
                }
                if (data2.maxRequests !== void 0) {
                  let data8 = data2.maxRequests;
                  if (!(typeof data8 == "number" && isFinite(data8))) {
                    const err22 = { instancePath: instancePath + "/goals/" + i0 + "/maxRequests", schemaPath: "#/properties/goals/items/properties/maxRequests/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err22];
                    } else {
                      vErrors.push(err22);
                    }
                    errors++;
                  }
                }
                if (data2.blocked !== void 0) {
                  if (typeof data2.blocked !== "boolean") {
                    const err23 = { instancePath: instancePath + "/goals/" + i0 + "/blocked", schemaPath: "#/properties/goals/items/properties/blocked/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                    if (vErrors === null) {
                      vErrors = [err23];
                    } else {
                      vErrors.push(err23);
                    }
                    errors++;
                  }
                }
                if (data2.execution !== void 0) {
                  let data10 = data2.execution;
                  if (typeof data10 !== "string") {
                    const err24 = { instancePath: instancePath + "/goals/" + i0 + "/execution", schemaPath: "#/properties/goals/items/properties/execution/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err24];
                    } else {
                      vErrors.push(err24);
                    }
                    errors++;
                  }
                  if (!(data10 === "queued" || data10 === "running" || data10 === "idle" || data10 === "needs_attention")) {
                    const err25 = { instancePath: instancePath + "/goals/" + i0 + "/execution", schemaPath: "#/properties/goals/items/properties/execution/enum", keyword: "enum", params: { allowedValues: schema12.properties.goals.items.properties.execution.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err25];
                    } else {
                      vErrors.push(err25);
                    }
                    errors++;
                  }
                }
                if (data2.candidates !== void 0) {
                  let data11 = data2.candidates;
                  if (Array.isArray(data11)) {
                    const len2 = data11.length;
                    for (let i2 = 0; i2 < len2; i2++) {
                      let data12 = data11[i2];
                      if (data12 && typeof data12 == "object" && !Array.isArray(data12)) {
                        if (data12.repositoryId === void 0) {
                          const err26 = { instancePath: instancePath + "/goals/" + i0 + "/candidates/" + i2, schemaPath: "#/properties/goals/items/properties/candidates/items/required", keyword: "required", params: { missingProperty: "repositoryId" }, message: "must have required property 'repositoryId'" };
                          if (vErrors === null) {
                            vErrors = [err26];
                          } else {
                            vErrors.push(err26);
                          }
                          errors++;
                        }
                        if (data12.commit === void 0) {
                          const err27 = { instancePath: instancePath + "/goals/" + i0 + "/candidates/" + i2, schemaPath: "#/properties/goals/items/properties/candidates/items/required", keyword: "required", params: { missingProperty: "commit" }, message: "must have required property 'commit'" };
                          if (vErrors === null) {
                            vErrors = [err27];
                          } else {
                            vErrors.push(err27);
                          }
                          errors++;
                        }
                        for (const key2 in data12) {
                          if (!(key2 === "repositoryId" || key2 === "commit")) {
                            const err28 = { instancePath: instancePath + "/goals/" + i0 + "/candidates/" + i2, schemaPath: "#/properties/goals/items/properties/candidates/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err28];
                            } else {
                              vErrors.push(err28);
                            }
                            errors++;
                          }
                        }
                        if (data12.repositoryId !== void 0) {
                          if (typeof data12.repositoryId !== "string") {
                            const err29 = { instancePath: instancePath + "/goals/" + i0 + "/candidates/" + i2 + "/repositoryId", schemaPath: "#/properties/goals/items/properties/candidates/items/properties/repositoryId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err29];
                            } else {
                              vErrors.push(err29);
                            }
                            errors++;
                          }
                        }
                        if (data12.commit !== void 0) {
                          if (typeof data12.commit !== "string") {
                            const err30 = { instancePath: instancePath + "/goals/" + i0 + "/candidates/" + i2 + "/commit", schemaPath: "#/properties/goals/items/properties/candidates/items/properties/commit/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err30];
                            } else {
                              vErrors.push(err30);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err31 = { instancePath: instancePath + "/goals/" + i0 + "/candidates/" + i2, schemaPath: "#/properties/goals/items/properties/candidates/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err31];
                        } else {
                          vErrors.push(err31);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err32 = { instancePath: instancePath + "/goals/" + i0 + "/candidates", schemaPath: "#/properties/goals/items/properties/candidates/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err32];
                    } else {
                      vErrors.push(err32);
                    }
                    errors++;
                  }
                }
                if (data2.model !== void 0) {
                  let data15 = data2.model;
                  const _errs35 = errors;
                  let valid9 = false;
                  const _errs36 = errors;
                  if (data15 && typeof data15 == "object" && !Array.isArray(data15)) {
                    if (data15.name === void 0) {
                      const err33 = { instancePath: instancePath + "/goals/" + i0 + "/model", schemaPath: "#/properties/goals/items/properties/model/anyOf/0/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                      if (vErrors === null) {
                        vErrors = [err33];
                      } else {
                        vErrors.push(err33);
                      }
                      errors++;
                    }
                    if (data15.modelId === void 0) {
                      const err34 = { instancePath: instancePath + "/goals/" + i0 + "/model", schemaPath: "#/properties/goals/items/properties/model/anyOf/0/required", keyword: "required", params: { missingProperty: "modelId" }, message: "must have required property 'modelId'" };
                      if (vErrors === null) {
                        vErrors = [err34];
                      } else {
                        vErrors.push(err34);
                      }
                      errors++;
                    }
                    for (const key3 in data15) {
                      if (!(key3 === "name" || key3 === "modelId")) {
                        const err35 = { instancePath: instancePath + "/goals/" + i0 + "/model", schemaPath: "#/properties/goals/items/properties/model/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err35];
                        } else {
                          vErrors.push(err35);
                        }
                        errors++;
                      }
                    }
                    if (data15.name !== void 0) {
                      if (typeof data15.name !== "string") {
                        const err36 = { instancePath: instancePath + "/goals/" + i0 + "/model/name", schemaPath: "#/properties/goals/items/properties/model/anyOf/0/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err36];
                        } else {
                          vErrors.push(err36);
                        }
                        errors++;
                      }
                    }
                    if (data15.modelId !== void 0) {
                      if (typeof data15.modelId !== "string") {
                        const err37 = { instancePath: instancePath + "/goals/" + i0 + "/model/modelId", schemaPath: "#/properties/goals/items/properties/model/anyOf/0/properties/modelId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err37];
                        } else {
                          vErrors.push(err37);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err38 = { instancePath: instancePath + "/goals/" + i0 + "/model", schemaPath: "#/properties/goals/items/properties/model/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err38];
                    } else {
                      vErrors.push(err38);
                    }
                    errors++;
                  }
                  var _valid0 = _errs36 === errors;
                  valid9 = valid9 || _valid0;
                  if (!valid9) {
                    const _errs43 = errors;
                    if (data15 !== null) {
                      const err39 = { instancePath: instancePath + "/goals/" + i0 + "/model", schemaPath: "#/properties/goals/items/properties/model/anyOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
                      if (vErrors === null) {
                        vErrors = [err39];
                      } else {
                        vErrors.push(err39);
                      }
                      errors++;
                    }
                    var _valid0 = _errs43 === errors;
                    valid9 = valid9 || _valid0;
                  }
                  if (!valid9) {
                    const err40 = { instancePath: instancePath + "/goals/" + i0 + "/model", schemaPath: "#/properties/goals/items/properties/model/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                    if (vErrors === null) {
                      vErrors = [err40];
                    } else {
                      vErrors.push(err40);
                    }
                    errors++;
                  } else {
                    errors = _errs35;
                    if (vErrors !== null) {
                      if (_errs35) {
                        vErrors.length = _errs35;
                      } else {
                        vErrors = null;
                      }
                    }
                  }
                }
                if (data2.workers !== void 0) {
                  let data18 = data2.workers;
                  if (Array.isArray(data18)) {
                    const len3 = data18.length;
                    for (let i3 = 0; i3 < len3; i3++) {
                      let data19 = data18[i3];
                      if (data19 && typeof data19 == "object" && !Array.isArray(data19)) {
                        if (data19.delegationId === void 0) {
                          const err41 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i3, schemaPath: "#/properties/goals/items/properties/workers/items/required", keyword: "required", params: { missingProperty: "delegationId" }, message: "must have required property 'delegationId'" };
                          if (vErrors === null) {
                            vErrors = [err41];
                          } else {
                            vErrors.push(err41);
                          }
                          errors++;
                        }
                        if (data19.responsibility === void 0) {
                          const err42 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i3, schemaPath: "#/properties/goals/items/properties/workers/items/required", keyword: "required", params: { missingProperty: "responsibility" }, message: "must have required property 'responsibility'" };
                          if (vErrors === null) {
                            vErrors = [err42];
                          } else {
                            vErrors.push(err42);
                          }
                          errors++;
                        }
                        if (data19.state === void 0) {
                          const err43 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i3, schemaPath: "#/properties/goals/items/properties/workers/items/required", keyword: "required", params: { missingProperty: "state" }, message: "must have required property 'state'" };
                          if (vErrors === null) {
                            vErrors = [err43];
                          } else {
                            vErrors.push(err43);
                          }
                          errors++;
                        }
                        if (data19.control === void 0) {
                          const err44 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i3, schemaPath: "#/properties/goals/items/properties/workers/items/required", keyword: "required", params: { missingProperty: "control" }, message: "must have required property 'control'" };
                          if (vErrors === null) {
                            vErrors = [err44];
                          } else {
                            vErrors.push(err44);
                          }
                          errors++;
                        }
                        for (const key4 in data19) {
                          if (!(key4 === "delegationId" || key4 === "responsibility" || key4 === "state" || key4 === "control")) {
                            const err45 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i3, schemaPath: "#/properties/goals/items/properties/workers/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key4 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err45];
                            } else {
                              vErrors.push(err45);
                            }
                            errors++;
                          }
                        }
                        if (data19.delegationId !== void 0) {
                          if (typeof data19.delegationId !== "string") {
                            const err46 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i3 + "/delegationId", schemaPath: "#/properties/goals/items/properties/workers/items/properties/delegationId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err46];
                            } else {
                              vErrors.push(err46);
                            }
                            errors++;
                          }
                        }
                        if (data19.responsibility !== void 0) {
                          if (typeof data19.responsibility !== "string") {
                            const err47 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i3 + "/responsibility", schemaPath: "#/properties/goals/items/properties/workers/items/properties/responsibility/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err47];
                            } else {
                              vErrors.push(err47);
                            }
                            errors++;
                          }
                        }
                        if (data19.state !== void 0) {
                          let data22 = data19.state;
                          if (typeof data22 !== "string") {
                            const err48 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i3 + "/state", schemaPath: "#/properties/goals/items/properties/workers/items/properties/state/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err48];
                            } else {
                              vErrors.push(err48);
                            }
                            errors++;
                          }
                          if (!(data22 === "available" || data22 === "running" || data22 === "waiting" || data22 === "idle" || data22 === "paused")) {
                            const err49 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i3 + "/state", schemaPath: "#/properties/goals/items/properties/workers/items/properties/state/enum", keyword: "enum", params: { allowedValues: schema12.properties.goals.items.properties.workers.items.properties.state.enum }, message: "must be equal to one of the allowed values" };
                            if (vErrors === null) {
                              vErrors = [err49];
                            } else {
                              vErrors.push(err49);
                            }
                            errors++;
                          }
                        }
                        if (data19.control !== void 0) {
                          let data23 = data19.control;
                          const _errs57 = errors;
                          let valid14 = false;
                          const _errs58 = errors;
                          if (data23 && typeof data23 == "object" && !Array.isArray(data23)) {
                            if (data23.runId === void 0) {
                              const err50 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i3 + "/control", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                              if (vErrors === null) {
                                vErrors = [err50];
                              } else {
                                vErrors.push(err50);
                              }
                              errors++;
                            }
                            if (data23.generation === void 0) {
                              const err51 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i3 + "/control", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/required", keyword: "required", params: { missingProperty: "generation" }, message: "must have required property 'generation'" };
                              if (vErrors === null) {
                                vErrors = [err51];
                              } else {
                                vErrors.push(err51);
                              }
                              errors++;
                            }
                            if (data23.unknown === void 0) {
                              const err52 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i3 + "/control", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/required", keyword: "required", params: { missingProperty: "unknown" }, message: "must have required property 'unknown'" };
                              if (vErrors === null) {
                                vErrors = [err52];
                              } else {
                                vErrors.push(err52);
                              }
                              errors++;
                            }
                            for (const key5 in data23) {
                              if (!(key5 === "runId" || key5 === "generation" || key5 === "unknown")) {
                                const err53 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i3 + "/control", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key5 }, message: "must NOT have additional properties" };
                                if (vErrors === null) {
                                  vErrors = [err53];
                                } else {
                                  vErrors.push(err53);
                                }
                                errors++;
                              }
                            }
                            if (data23.runId !== void 0) {
                              if (typeof data23.runId !== "string") {
                                const err54 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i3 + "/control/runId", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err54];
                                } else {
                                  vErrors.push(err54);
                                }
                                errors++;
                              }
                            }
                            if (data23.generation !== void 0) {
                              if (typeof data23.generation !== "string") {
                                const err55 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i3 + "/control/generation", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/properties/generation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err55];
                                } else {
                                  vErrors.push(err55);
                                }
                                errors++;
                              }
                            }
                            if (data23.unknown !== void 0) {
                              let data26 = data23.unknown;
                              const _errs66 = errors;
                              let valid16 = false;
                              const _errs67 = errors;
                              if (data26 && typeof data26 == "object" && !Array.isArray(data26)) {
                                if (data26.revision === void 0) {
                                  const err56 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i3 + "/control/unknown", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/properties/unknown/anyOf/0/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
                                  if (vErrors === null) {
                                    vErrors = [err56];
                                  } else {
                                    vErrors.push(err56);
                                  }
                                  errors++;
                                }
                                if (data26.operationId === void 0) {
                                  const err57 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i3 + "/control/unknown", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/properties/unknown/anyOf/0/required", keyword: "required", params: { missingProperty: "operationId" }, message: "must have required property 'operationId'" };
                                  if (vErrors === null) {
                                    vErrors = [err57];
                                  } else {
                                    vErrors.push(err57);
                                  }
                                  errors++;
                                }
                                if (data26.tool === void 0) {
                                  const err58 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i3 + "/control/unknown", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/properties/unknown/anyOf/0/required", keyword: "required", params: { missingProperty: "tool" }, message: "must have required property 'tool'" };
                                  if (vErrors === null) {
                                    vErrors = [err58];
                                  } else {
                                    vErrors.push(err58);
                                  }
                                  errors++;
                                }
                                for (const key6 in data26) {
                                  if (!(key6 === "revision" || key6 === "operationId" || key6 === "tool" || key6 === "targetHint")) {
                                    const err59 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i3 + "/control/unknown", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/properties/unknown/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key6 }, message: "must NOT have additional properties" };
                                    if (vErrors === null) {
                                      vErrors = [err59];
                                    } else {
                                      vErrors.push(err59);
                                    }
                                    errors++;
                                  }
                                }
                                if (data26.revision !== void 0) {
                                  let data27 = data26.revision;
                                  if (!(typeof data27 == "number" && isFinite(data27))) {
                                    const err60 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i3 + "/control/unknown/revision", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/properties/unknown/anyOf/0/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                                    if (vErrors === null) {
                                      vErrors = [err60];
                                    } else {
                                      vErrors.push(err60);
                                    }
                                    errors++;
                                  }
                                }
                                if (data26.operationId !== void 0) {
                                  if (typeof data26.operationId !== "string") {
                                    const err61 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i3 + "/control/unknown/operationId", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/properties/unknown/anyOf/0/properties/operationId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err61];
                                    } else {
                                      vErrors.push(err61);
                                    }
                                    errors++;
                                  }
                                }
                                if (data26.tool !== void 0) {
                                  if (typeof data26.tool !== "string") {
                                    const err62 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i3 + "/control/unknown/tool", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/properties/unknown/anyOf/0/properties/tool/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err62];
                                    } else {
                                      vErrors.push(err62);
                                    }
                                    errors++;
                                  }
                                }
                                if (data26.targetHint !== void 0) {
                                  if (typeof data26.targetHint !== "string") {
                                    const err63 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i3 + "/control/unknown/targetHint", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/properties/unknown/anyOf/0/properties/targetHint/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err63];
                                    } else {
                                      vErrors.push(err63);
                                    }
                                    errors++;
                                  }
                                }
                              } else {
                                const err64 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i3 + "/control/unknown", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/properties/unknown/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                if (vErrors === null) {
                                  vErrors = [err64];
                                } else {
                                  vErrors.push(err64);
                                }
                                errors++;
                              }
                              var _valid2 = _errs67 === errors;
                              valid16 = valid16 || _valid2;
                              if (!valid16) {
                                const _errs78 = errors;
                                if (data26 !== null) {
                                  const err65 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i3 + "/control/unknown", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/properties/unknown/anyOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
                                  if (vErrors === null) {
                                    vErrors = [err65];
                                  } else {
                                    vErrors.push(err65);
                                  }
                                  errors++;
                                }
                                var _valid2 = _errs78 === errors;
                                valid16 = valid16 || _valid2;
                              }
                              if (!valid16) {
                                const err66 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i3 + "/control/unknown", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/properties/unknown/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                                if (vErrors === null) {
                                  vErrors = [err66];
                                } else {
                                  vErrors.push(err66);
                                }
                                errors++;
                              } else {
                                errors = _errs66;
                                if (vErrors !== null) {
                                  if (_errs66) {
                                    vErrors.length = _errs66;
                                  } else {
                                    vErrors = null;
                                  }
                                }
                              }
                            }
                          } else {
                            const err67 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i3 + "/control", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                            if (vErrors === null) {
                              vErrors = [err67];
                            } else {
                              vErrors.push(err67);
                            }
                            errors++;
                          }
                          var _valid1 = _errs58 === errors;
                          valid14 = valid14 || _valid1;
                          if (!valid14) {
                            const _errs80 = errors;
                            if (data23 !== null) {
                              const err68 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i3 + "/control", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
                              if (vErrors === null) {
                                vErrors = [err68];
                              } else {
                                vErrors.push(err68);
                              }
                              errors++;
                            }
                            var _valid1 = _errs80 === errors;
                            valid14 = valid14 || _valid1;
                          }
                          if (!valid14) {
                            const err69 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i3 + "/control", schemaPath: "#/properties/goals/items/properties/workers/items/properties/control/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                            if (vErrors === null) {
                              vErrors = [err69];
                            } else {
                              vErrors.push(err69);
                            }
                            errors++;
                          } else {
                            errors = _errs57;
                            if (vErrors !== null) {
                              if (_errs57) {
                                vErrors.length = _errs57;
                              } else {
                                vErrors = null;
                              }
                            }
                          }
                        }
                      } else {
                        const err70 = { instancePath: instancePath + "/goals/" + i0 + "/workers/" + i3, schemaPath: "#/properties/goals/items/properties/workers/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err70];
                        } else {
                          vErrors.push(err70);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err71 = { instancePath: instancePath + "/goals/" + i0 + "/workers", schemaPath: "#/properties/goals/items/properties/workers/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err71];
                    } else {
                      vErrors.push(err71);
                    }
                    errors++;
                  }
                }
                if (data2.verdict !== void 0) {
                  let data31 = data2.verdict;
                  if (typeof data31 !== "string") {
                    const err72 = { instancePath: instancePath + "/goals/" + i0 + "/verdict", schemaPath: "#/properties/goals/items/properties/verdict/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err72];
                    } else {
                      vErrors.push(err72);
                    }
                    errors++;
                  }
                  if (!(data31 === "unreviewed" || data31 === "pending" || data31 === "failed" || data31 === "stale" || data31 === "accepted")) {
                    const err73 = { instancePath: instancePath + "/goals/" + i0 + "/verdict", schemaPath: "#/properties/goals/items/properties/verdict/enum", keyword: "enum", params: { allowedValues: schema12.properties.goals.items.properties.verdict.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err73];
                    } else {
                      vErrors.push(err73);
                    }
                    errors++;
                  }
                }
                if (data2.decisions !== void 0) {
                  let data32 = data2.decisions;
                  if (Array.isArray(data32)) {
                    const len4 = data32.length;
                    for (let i4 = 0; i4 < len4; i4++) {
                      let data33 = data32[i4];
                      if (data33 && typeof data33 == "object" && !Array.isArray(data33)) {
                        if (data33.decisionId === void 0) {
                          const err74 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4, schemaPath: "#/properties/goals/items/properties/decisions/items/required", keyword: "required", params: { missingProperty: "decisionId" }, message: "must have required property 'decisionId'" };
                          if (vErrors === null) {
                            vErrors = [err74];
                          } else {
                            vErrors.push(err74);
                          }
                          errors++;
                        }
                        if (data33.delegationId === void 0) {
                          const err75 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4, schemaPath: "#/properties/goals/items/properties/decisions/items/required", keyword: "required", params: { missingProperty: "delegationId" }, message: "must have required property 'delegationId'" };
                          if (vErrors === null) {
                            vErrors = [err75];
                          } else {
                            vErrors.push(err75);
                          }
                          errors++;
                        }
                        if (data33.impact === void 0) {
                          const err76 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4, schemaPath: "#/properties/goals/items/properties/decisions/items/required", keyword: "required", params: { missingProperty: "impact" }, message: "must have required property 'impact'" };
                          if (vErrors === null) {
                            vErrors = [err76];
                          } else {
                            vErrors.push(err76);
                          }
                          errors++;
                        }
                        if (data33.proposal === void 0) {
                          const err77 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4, schemaPath: "#/properties/goals/items/properties/decisions/items/required", keyword: "required", params: { missingProperty: "proposal" }, message: "must have required property 'proposal'" };
                          if (vErrors === null) {
                            vErrors = [err77];
                          } else {
                            vErrors.push(err77);
                          }
                          errors++;
                        }
                        if (data33.state === void 0) {
                          const err78 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4, schemaPath: "#/properties/goals/items/properties/decisions/items/required", keyword: "required", params: { missingProperty: "state" }, message: "must have required property 'state'" };
                          if (vErrors === null) {
                            vErrors = [err78];
                          } else {
                            vErrors.push(err78);
                          }
                          errors++;
                        }
                        for (const key7 in data33) {
                          if (!(key7 === "decisionId" || key7 === "delegationId" || key7 === "impact" || key7 === "proposal" || key7 === "state")) {
                            const err79 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4, schemaPath: "#/properties/goals/items/properties/decisions/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key7 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err79];
                            } else {
                              vErrors.push(err79);
                            }
                            errors++;
                          }
                        }
                        if (data33.decisionId !== void 0) {
                          if (typeof data33.decisionId !== "string") {
                            const err80 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4 + "/decisionId", schemaPath: "#/properties/goals/items/properties/decisions/items/properties/decisionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err80];
                            } else {
                              vErrors.push(err80);
                            }
                            errors++;
                          }
                        }
                        if (data33.delegationId !== void 0) {
                          if (typeof data33.delegationId !== "string") {
                            const err81 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4 + "/delegationId", schemaPath: "#/properties/goals/items/properties/decisions/items/properties/delegationId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err81];
                            } else {
                              vErrors.push(err81);
                            }
                            errors++;
                          }
                        }
                        if (data33.impact !== void 0) {
                          if (typeof data33.impact !== "string") {
                            const err82 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4 + "/impact", schemaPath: "#/properties/goals/items/properties/decisions/items/properties/impact/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err82];
                            } else {
                              vErrors.push(err82);
                            }
                            errors++;
                          }
                        }
                        if (data33.proposal !== void 0) {
                          let data37 = data33.proposal;
                          const _errs97 = errors;
                          let valid22 = false;
                          const _errs98 = errors;
                          if (data37 && typeof data37 == "object" && !Array.isArray(data37)) {
                            if (data37.kind === void 0) {
                              const err83 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4 + "/proposal", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/0/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                              if (vErrors === null) {
                                vErrors = [err83];
                              } else {
                                vErrors.push(err83);
                              }
                              errors++;
                            }
                            if (data37.additionalRequests === void 0) {
                              const err84 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4 + "/proposal", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/0/required", keyword: "required", params: { missingProperty: "additionalRequests" }, message: "must have required property 'additionalRequests'" };
                              if (vErrors === null) {
                                vErrors = [err84];
                              } else {
                                vErrors.push(err84);
                              }
                              errors++;
                            }
                            for (const key8 in data37) {
                              if (!(key8 === "kind" || key8 === "additionalRequests")) {
                                const err85 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4 + "/proposal", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key8 }, message: "must NOT have additional properties" };
                                if (vErrors === null) {
                                  vErrors = [err85];
                                } else {
                                  vErrors.push(err85);
                                }
                                errors++;
                              }
                            }
                            if (data37.kind !== void 0) {
                              let data38 = data37.kind;
                              if (typeof data38 !== "string") {
                                const err86 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4 + "/proposal/kind", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/0/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err86];
                                } else {
                                  vErrors.push(err86);
                                }
                                errors++;
                              }
                              if ("budget" !== data38) {
                                const err87 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4 + "/proposal/kind", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/0/properties/kind/const", keyword: "const", params: { allowedValue: "budget" }, message: "must be equal to constant" };
                                if (vErrors === null) {
                                  vErrors = [err87];
                                } else {
                                  vErrors.push(err87);
                                }
                                errors++;
                              }
                            }
                            if (data37.additionalRequests !== void 0) {
                              let data39 = data37.additionalRequests;
                              if (!(typeof data39 == "number" && isFinite(data39))) {
                                const err88 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4 + "/proposal/additionalRequests", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/0/properties/additionalRequests/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                                if (vErrors === null) {
                                  vErrors = [err88];
                                } else {
                                  vErrors.push(err88);
                                }
                                errors++;
                              }
                            }
                          } else {
                            const err89 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4 + "/proposal", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                            if (vErrors === null) {
                              vErrors = [err89];
                            } else {
                              vErrors.push(err89);
                            }
                            errors++;
                          }
                          var _valid3 = _errs98 === errors;
                          valid22 = valid22 || _valid3;
                          if (!valid22) {
                            const _errs105 = errors;
                            if (data37 && typeof data37 == "object" && !Array.isArray(data37)) {
                              if (data37.kind === void 0) {
                                const err90 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4 + "/proposal", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/1/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                                if (vErrors === null) {
                                  vErrors = [err90];
                                } else {
                                  vErrors.push(err90);
                                }
                                errors++;
                              }
                              if (data37.acceptanceCriteria === void 0) {
                                const err91 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4 + "/proposal", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/1/required", keyword: "required", params: { missingProperty: "acceptanceCriteria" }, message: "must have required property 'acceptanceCriteria'" };
                                if (vErrors === null) {
                                  vErrors = [err91];
                                } else {
                                  vErrors.push(err91);
                                }
                                errors++;
                              }
                              for (const key9 in data37) {
                                if (!(key9 === "kind" || key9 === "acceptanceCriteria")) {
                                  const err92 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4 + "/proposal", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key9 }, message: "must NOT have additional properties" };
                                  if (vErrors === null) {
                                    vErrors = [err92];
                                  } else {
                                    vErrors.push(err92);
                                  }
                                  errors++;
                                }
                              }
                              if (data37.kind !== void 0) {
                                let data40 = data37.kind;
                                if (typeof data40 !== "string") {
                                  const err93 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4 + "/proposal/kind", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/1/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err93];
                                  } else {
                                    vErrors.push(err93);
                                  }
                                  errors++;
                                }
                                if ("criteria" !== data40) {
                                  const err94 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4 + "/proposal/kind", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/1/properties/kind/const", keyword: "const", params: { allowedValue: "criteria" }, message: "must be equal to constant" };
                                  if (vErrors === null) {
                                    vErrors = [err94];
                                  } else {
                                    vErrors.push(err94);
                                  }
                                  errors++;
                                }
                              }
                              if (data37.acceptanceCriteria !== void 0) {
                                let data41 = data37.acceptanceCriteria;
                                if (Array.isArray(data41)) {
                                  const len5 = data41.length;
                                  for (let i5 = 0; i5 < len5; i5++) {
                                    if (typeof data41[i5] !== "string") {
                                      const err95 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4 + "/proposal/acceptanceCriteria/" + i5, schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/1/properties/acceptanceCriteria/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err95];
                                      } else {
                                        vErrors.push(err95);
                                      }
                                      errors++;
                                    }
                                  }
                                } else {
                                  const err96 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4 + "/proposal/acceptanceCriteria", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/1/properties/acceptanceCriteria/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                                  if (vErrors === null) {
                                    vErrors = [err96];
                                  } else {
                                    vErrors.push(err96);
                                  }
                                  errors++;
                                }
                              }
                            } else {
                              const err97 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4 + "/proposal", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                              if (vErrors === null) {
                                vErrors = [err97];
                              } else {
                                vErrors.push(err97);
                              }
                              errors++;
                            }
                            var _valid3 = _errs105 === errors;
                            valid22 = valid22 || _valid3;
                            if (!valid22) {
                              const _errs114 = errors;
                              if (data37 && typeof data37 == "object" && !Array.isArray(data37)) {
                                if (data37.kind === void 0) {
                                  const err98 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4 + "/proposal", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/2/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                                  if (vErrors === null) {
                                    vErrors = [err98];
                                  } else {
                                    vErrors.push(err98);
                                  }
                                  errors++;
                                }
                                if (data37.operationId === void 0) {
                                  const err99 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4 + "/proposal", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/2/required", keyword: "required", params: { missingProperty: "operationId" }, message: "must have required property 'operationId'" };
                                  if (vErrors === null) {
                                    vErrors = [err99];
                                  } else {
                                    vErrors.push(err99);
                                  }
                                  errors++;
                                }
                                if (data37.tool === void 0) {
                                  const err100 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4 + "/proposal", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/2/required", keyword: "required", params: { missingProperty: "tool" }, message: "must have required property 'tool'" };
                                  if (vErrors === null) {
                                    vErrors = [err100];
                                  } else {
                                    vErrors.push(err100);
                                  }
                                  errors++;
                                }
                                if (data37.scope === void 0) {
                                  const err101 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4 + "/proposal", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/2/required", keyword: "required", params: { missingProperty: "scope" }, message: "must have required property 'scope'" };
                                  if (vErrors === null) {
                                    vErrors = [err101];
                                  } else {
                                    vErrors.push(err101);
                                  }
                                  errors++;
                                }
                                for (const key10 in data37) {
                                  if (!(key10 === "kind" || key10 === "operationId" || key10 === "tool" || key10 === "scope")) {
                                    const err102 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4 + "/proposal", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key10 }, message: "must NOT have additional properties" };
                                    if (vErrors === null) {
                                      vErrors = [err102];
                                    } else {
                                      vErrors.push(err102);
                                    }
                                    errors++;
                                  }
                                }
                                if (data37.kind !== void 0) {
                                  let data43 = data37.kind;
                                  if (typeof data43 !== "string") {
                                    const err103 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4 + "/proposal/kind", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/2/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err103];
                                    } else {
                                      vErrors.push(err103);
                                    }
                                    errors++;
                                  }
                                  if ("permission" !== data43) {
                                    const err104 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4 + "/proposal/kind", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/2/properties/kind/const", keyword: "const", params: { allowedValue: "permission" }, message: "must be equal to constant" };
                                    if (vErrors === null) {
                                      vErrors = [err104];
                                    } else {
                                      vErrors.push(err104);
                                    }
                                    errors++;
                                  }
                                }
                                if (data37.operationId !== void 0) {
                                  if (typeof data37.operationId !== "string") {
                                    const err105 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4 + "/proposal/operationId", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/2/properties/operationId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err105];
                                    } else {
                                      vErrors.push(err105);
                                    }
                                    errors++;
                                  }
                                }
                                if (data37.tool !== void 0) {
                                  if (typeof data37.tool !== "string") {
                                    const err106 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4 + "/proposal/tool", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/2/properties/tool/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err106];
                                    } else {
                                      vErrors.push(err106);
                                    }
                                    errors++;
                                  }
                                }
                                if (data37.scope !== void 0) {
                                  if (typeof data37.scope !== "string") {
                                    const err107 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4 + "/proposal/scope", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/2/properties/scope/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err107];
                                    } else {
                                      vErrors.push(err107);
                                    }
                                    errors++;
                                  }
                                }
                              } else {
                                const err108 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4 + "/proposal", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                if (vErrors === null) {
                                  vErrors = [err108];
                                } else {
                                  vErrors.push(err108);
                                }
                                errors++;
                              }
                              var _valid3 = _errs114 === errors;
                              valid22 = valid22 || _valid3;
                            }
                          }
                          if (!valid22) {
                            const err109 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4 + "/proposal", schemaPath: "#/definitions/BrowserAssistantProposal/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                            if (vErrors === null) {
                              vErrors = [err109];
                            } else {
                              vErrors.push(err109);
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
                        if (data33.state !== void 0) {
                          let data47 = data33.state;
                          if (typeof data47 !== "string") {
                            const err110 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4 + "/state", schemaPath: "#/properties/goals/items/properties/decisions/items/properties/state/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err110];
                            } else {
                              vErrors.push(err110);
                            }
                            errors++;
                          }
                          if (!(data47 === "pending" || data47 === "approved" || data47 === "declined")) {
                            const err111 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4 + "/state", schemaPath: "#/properties/goals/items/properties/decisions/items/properties/state/enum", keyword: "enum", params: { allowedValues: schema12.properties.goals.items.properties.decisions.items.properties.state.enum }, message: "must be equal to one of the allowed values" };
                            if (vErrors === null) {
                              vErrors = [err111];
                            } else {
                              vErrors.push(err111);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err112 = { instancePath: instancePath + "/goals/" + i0 + "/decisions/" + i4, schemaPath: "#/properties/goals/items/properties/decisions/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err112];
                        } else {
                          vErrors.push(err112);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err113 = { instancePath: instancePath + "/goals/" + i0 + "/decisions", schemaPath: "#/properties/goals/items/properties/decisions/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err113];
                    } else {
                      vErrors.push(err113);
                    }
                    errors++;
                  }
                }
              } else {
                const err114 = { instancePath: instancePath + "/goals/" + i0, schemaPath: "#/properties/goals/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err114];
                } else {
                  vErrors.push(err114);
                }
                errors++;
              }
            }
          } else {
            const err115 = { instancePath: instancePath + "/goals", schemaPath: "#/properties/goals/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err115];
            } else {
              vErrors.push(err115);
            }
            errors++;
          }
        }
      } else {
        const err116 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err116];
        } else {
          vErrors.push(err116);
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
