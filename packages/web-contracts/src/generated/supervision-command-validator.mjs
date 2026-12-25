var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// SupervisionCommand-validator.cjs
var require_SupervisionCommand_validator = __commonJS({
  "SupervisionCommand-validator.cjs"(exports, module) {
    module.exports = validate10;
    module.exports.default = validate10;
    var schema12 = { "anyOf": [{ "type": "object", "properties": { "kind": { "type": "string", "const": "control" }, "environmentId": { "type": "string" }, "goalId": { "type": "string" }, "delegationId": { "type": ["string", "null"] }, "revision": { "type": "number" }, "action": { "type": "string", "enum": ["pause", "resume", "cancel"] } }, "required": ["kind", "environmentId", "goalId", "delegationId", "revision", "action"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "proposal" }, "environmentId": { "type": "string" }, "proposalId": { "type": "string" }, "revision": { "type": "number" }, "approve": { "type": "boolean" } }, "required": ["kind", "environmentId", "proposalId", "revision", "approve"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "exploration" }, "environmentId": { "type": "string" }, "grantId": { "type": "string" }, "revision": { "type": "number" }, "approve": { "type": "boolean" } }, "required": ["kind", "environmentId", "grantId", "revision", "approve"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "draft" }, "environmentId": { "type": "string" }, "revision": { "type": "number" }, "brief": { "$ref": "#/definitions/SupervisionBrief" } }, "required": ["kind", "environmentId", "revision", "brief"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "ask" }, "environmentId": { "type": "string" }, "revision": { "type": "number" }, "message": { "type": "string" }, "messageId": { "type": "string" }, "topicId": { "type": "string" }, "goalId": { "type": "string" }, "revise": { "type": "object", "properties": { "id": { "type": "string" }, "revision": { "type": "number" } }, "required": ["id", "revision"], "additionalProperties": false } }, "required": ["kind", "environmentId", "revision", "message"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "confirm" }, "environmentId": { "type": "string" }, "revision": { "type": "number" }, "requestId": { "type": "string" }, "brief": { "$ref": "#/definitions/SupervisionBrief" } }, "required": ["kind", "environmentId", "revision", "requestId", "brief"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "answer" }, "environmentId": { "type": "string" }, "goalId": { "type": "string" }, "decisionId": { "type": "string" }, "revision": { "type": "number" }, "approve": { "type": "boolean" } }, "required": ["kind", "environmentId", "goalId", "decisionId", "revision", "approve"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "connection" }, "protocol": { "type": "string", "const": "responses" }, "label": { "type": "string" }, "endpoint": { "type": "string" }, "secret": { "type": "string" }, "id": { "type": "string" }, "revision": { "type": "number" } }, "required": ["kind", "protocol", "label", "endpoint", "secret"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "environment" }, "name": { "type": "string" }, "root": { "type": "string" }, "workers": { "type": "number" }, "bindings": { "$ref": "#/definitions/SupervisionRoles" } }, "required": ["kind", "name", "root", "workers", "bindings"], "additionalProperties": false }], "description": "Desktop \u7BA1\u7406\u547D\u4EE4\uFF1B\u53EA\u6709\u5199\u5165\u8FDE\u63A5\u65F6\u63A5\u6536\u79D8\u5BC6\uFF0C\u8BFB\u53D6\u6295\u5F71\u6C38\u4E0D\u56DE\u4F20\u3002" };
    function validate12(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.assistant === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "assistant" }, message: "must have required property 'assistant'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.supervisor === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "supervisor" }, message: "must have required property 'supervisor'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.worker === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "worker" }, message: "must have required property 'worker'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.verifier === void 0) {
          const err3 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "verifier" }, message: "must have required property 'verifier'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "assistant" || key0 === "supervisor" || key0 === "worker" || key0 === "verifier")) {
            const err4 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
        }
        if (data.assistant !== void 0) {
          let data0 = data.assistant;
          if (data0 && typeof data0 == "object" && !Array.isArray(data0)) {
            if (data0.connectionId === void 0) {
              const err5 = { instancePath: instancePath + "/assistant", schemaPath: "#/definitions/SupervisionBinding/required", keyword: "required", params: { missingProperty: "connectionId" }, message: "must have required property 'connectionId'" };
              if (vErrors === null) {
                vErrors = [err5];
              } else {
                vErrors.push(err5);
              }
              errors++;
            }
            if (data0.revision === void 0) {
              const err6 = { instancePath: instancePath + "/assistant", schemaPath: "#/definitions/SupervisionBinding/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
              if (vErrors === null) {
                vErrors = [err6];
              } else {
                vErrors.push(err6);
              }
              errors++;
            }
            if (data0.modelId === void 0) {
              const err7 = { instancePath: instancePath + "/assistant", schemaPath: "#/definitions/SupervisionBinding/required", keyword: "required", params: { missingProperty: "modelId" }, message: "must have required property 'modelId'" };
              if (vErrors === null) {
                vErrors = [err7];
              } else {
                vErrors.push(err7);
              }
              errors++;
            }
            if (data0.runtimeId === void 0) {
              const err8 = { instancePath: instancePath + "/assistant", schemaPath: "#/definitions/SupervisionBinding/required", keyword: "required", params: { missingProperty: "runtimeId" }, message: "must have required property 'runtimeId'" };
              if (vErrors === null) {
                vErrors = [err8];
              } else {
                vErrors.push(err8);
              }
              errors++;
            }
            if (data0.profileId === void 0) {
              const err9 = { instancePath: instancePath + "/assistant", schemaPath: "#/definitions/SupervisionBinding/required", keyword: "required", params: { missingProperty: "profileId" }, message: "must have required property 'profileId'" };
              if (vErrors === null) {
                vErrors = [err9];
              } else {
                vErrors.push(err9);
              }
              errors++;
            }
            for (const key1 in data0) {
              if (!(key1 === "connectionId" || key1 === "revision" || key1 === "modelId" || key1 === "runtimeId" || key1 === "profileId")) {
                const err10 = { instancePath: instancePath + "/assistant", schemaPath: "#/definitions/SupervisionBinding/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err10];
                } else {
                  vErrors.push(err10);
                }
                errors++;
              }
            }
            if (data0.connectionId !== void 0) {
              if (typeof data0.connectionId !== "string") {
                const err11 = { instancePath: instancePath + "/assistant/connectionId", schemaPath: "#/definitions/SupervisionBinding/properties/connectionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err11];
                } else {
                  vErrors.push(err11);
                }
                errors++;
              }
            }
            if (data0.revision !== void 0) {
              let data2 = data0.revision;
              if (!(typeof data2 == "number" && isFinite(data2))) {
                const err12 = { instancePath: instancePath + "/assistant/revision", schemaPath: "#/definitions/SupervisionBinding/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err12];
                } else {
                  vErrors.push(err12);
                }
                errors++;
              }
            }
            if (data0.modelId !== void 0) {
              if (typeof data0.modelId !== "string") {
                const err13 = { instancePath: instancePath + "/assistant/modelId", schemaPath: "#/definitions/SupervisionBinding/properties/modelId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err13];
                } else {
                  vErrors.push(err13);
                }
                errors++;
              }
            }
            if (data0.runtimeId !== void 0) {
              let data4 = data0.runtimeId;
              if (typeof data4 !== "string") {
                const err14 = { instancePath: instancePath + "/assistant/runtimeId", schemaPath: "#/definitions/SupervisionBinding/properties/runtimeId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err14];
                } else {
                  vErrors.push(err14);
                }
                errors++;
              }
              if ("codex" !== data4) {
                const err15 = { instancePath: instancePath + "/assistant/runtimeId", schemaPath: "#/definitions/SupervisionBinding/properties/runtimeId/const", keyword: "const", params: { allowedValue: "codex" }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err15];
                } else {
                  vErrors.push(err15);
                }
                errors++;
              }
            }
            if (data0.profileId !== void 0) {
              if (typeof data0.profileId !== "string") {
                const err16 = { instancePath: instancePath + "/assistant/profileId", schemaPath: "#/definitions/SupervisionBinding/properties/profileId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err16];
                } else {
                  vErrors.push(err16);
                }
                errors++;
              }
            }
          } else {
            const err17 = { instancePath: instancePath + "/assistant", schemaPath: "#/definitions/SupervisionBinding/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err17];
            } else {
              vErrors.push(err17);
            }
            errors++;
          }
        }
        if (data.supervisor !== void 0) {
          let data6 = data.supervisor;
          if (data6 && typeof data6 == "object" && !Array.isArray(data6)) {
            if (data6.connectionId === void 0) {
              const err18 = { instancePath: instancePath + "/supervisor", schemaPath: "#/definitions/SupervisionBinding/required", keyword: "required", params: { missingProperty: "connectionId" }, message: "must have required property 'connectionId'" };
              if (vErrors === null) {
                vErrors = [err18];
              } else {
                vErrors.push(err18);
              }
              errors++;
            }
            if (data6.revision === void 0) {
              const err19 = { instancePath: instancePath + "/supervisor", schemaPath: "#/definitions/SupervisionBinding/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
              if (vErrors === null) {
                vErrors = [err19];
              } else {
                vErrors.push(err19);
              }
              errors++;
            }
            if (data6.modelId === void 0) {
              const err20 = { instancePath: instancePath + "/supervisor", schemaPath: "#/definitions/SupervisionBinding/required", keyword: "required", params: { missingProperty: "modelId" }, message: "must have required property 'modelId'" };
              if (vErrors === null) {
                vErrors = [err20];
              } else {
                vErrors.push(err20);
              }
              errors++;
            }
            if (data6.runtimeId === void 0) {
              const err21 = { instancePath: instancePath + "/supervisor", schemaPath: "#/definitions/SupervisionBinding/required", keyword: "required", params: { missingProperty: "runtimeId" }, message: "must have required property 'runtimeId'" };
              if (vErrors === null) {
                vErrors = [err21];
              } else {
                vErrors.push(err21);
              }
              errors++;
            }
            if (data6.profileId === void 0) {
              const err22 = { instancePath: instancePath + "/supervisor", schemaPath: "#/definitions/SupervisionBinding/required", keyword: "required", params: { missingProperty: "profileId" }, message: "must have required property 'profileId'" };
              if (vErrors === null) {
                vErrors = [err22];
              } else {
                vErrors.push(err22);
              }
              errors++;
            }
            for (const key2 in data6) {
              if (!(key2 === "connectionId" || key2 === "revision" || key2 === "modelId" || key2 === "runtimeId" || key2 === "profileId")) {
                const err23 = { instancePath: instancePath + "/supervisor", schemaPath: "#/definitions/SupervisionBinding/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err23];
                } else {
                  vErrors.push(err23);
                }
                errors++;
              }
            }
            if (data6.connectionId !== void 0) {
              if (typeof data6.connectionId !== "string") {
                const err24 = { instancePath: instancePath + "/supervisor/connectionId", schemaPath: "#/definitions/SupervisionBinding/properties/connectionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err24];
                } else {
                  vErrors.push(err24);
                }
                errors++;
              }
            }
            if (data6.revision !== void 0) {
              let data8 = data6.revision;
              if (!(typeof data8 == "number" && isFinite(data8))) {
                const err25 = { instancePath: instancePath + "/supervisor/revision", schemaPath: "#/definitions/SupervisionBinding/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err25];
                } else {
                  vErrors.push(err25);
                }
                errors++;
              }
            }
            if (data6.modelId !== void 0) {
              if (typeof data6.modelId !== "string") {
                const err26 = { instancePath: instancePath + "/supervisor/modelId", schemaPath: "#/definitions/SupervisionBinding/properties/modelId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err26];
                } else {
                  vErrors.push(err26);
                }
                errors++;
              }
            }
            if (data6.runtimeId !== void 0) {
              let data10 = data6.runtimeId;
              if (typeof data10 !== "string") {
                const err27 = { instancePath: instancePath + "/supervisor/runtimeId", schemaPath: "#/definitions/SupervisionBinding/properties/runtimeId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err27];
                } else {
                  vErrors.push(err27);
                }
                errors++;
              }
              if ("codex" !== data10) {
                const err28 = { instancePath: instancePath + "/supervisor/runtimeId", schemaPath: "#/definitions/SupervisionBinding/properties/runtimeId/const", keyword: "const", params: { allowedValue: "codex" }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err28];
                } else {
                  vErrors.push(err28);
                }
                errors++;
              }
            }
            if (data6.profileId !== void 0) {
              if (typeof data6.profileId !== "string") {
                const err29 = { instancePath: instancePath + "/supervisor/profileId", schemaPath: "#/definitions/SupervisionBinding/properties/profileId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err29];
                } else {
                  vErrors.push(err29);
                }
                errors++;
              }
            }
          } else {
            const err30 = { instancePath: instancePath + "/supervisor", schemaPath: "#/definitions/SupervisionBinding/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err30];
            } else {
              vErrors.push(err30);
            }
            errors++;
          }
        }
        if (data.worker !== void 0) {
          let data12 = data.worker;
          if (data12 && typeof data12 == "object" && !Array.isArray(data12)) {
            if (data12.connectionId === void 0) {
              const err31 = { instancePath: instancePath + "/worker", schemaPath: "#/definitions/SupervisionBinding/required", keyword: "required", params: { missingProperty: "connectionId" }, message: "must have required property 'connectionId'" };
              if (vErrors === null) {
                vErrors = [err31];
              } else {
                vErrors.push(err31);
              }
              errors++;
            }
            if (data12.revision === void 0) {
              const err32 = { instancePath: instancePath + "/worker", schemaPath: "#/definitions/SupervisionBinding/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
              if (vErrors === null) {
                vErrors = [err32];
              } else {
                vErrors.push(err32);
              }
              errors++;
            }
            if (data12.modelId === void 0) {
              const err33 = { instancePath: instancePath + "/worker", schemaPath: "#/definitions/SupervisionBinding/required", keyword: "required", params: { missingProperty: "modelId" }, message: "must have required property 'modelId'" };
              if (vErrors === null) {
                vErrors = [err33];
              } else {
                vErrors.push(err33);
              }
              errors++;
            }
            if (data12.runtimeId === void 0) {
              const err34 = { instancePath: instancePath + "/worker", schemaPath: "#/definitions/SupervisionBinding/required", keyword: "required", params: { missingProperty: "runtimeId" }, message: "must have required property 'runtimeId'" };
              if (vErrors === null) {
                vErrors = [err34];
              } else {
                vErrors.push(err34);
              }
              errors++;
            }
            if (data12.profileId === void 0) {
              const err35 = { instancePath: instancePath + "/worker", schemaPath: "#/definitions/SupervisionBinding/required", keyword: "required", params: { missingProperty: "profileId" }, message: "must have required property 'profileId'" };
              if (vErrors === null) {
                vErrors = [err35];
              } else {
                vErrors.push(err35);
              }
              errors++;
            }
            for (const key3 in data12) {
              if (!(key3 === "connectionId" || key3 === "revision" || key3 === "modelId" || key3 === "runtimeId" || key3 === "profileId")) {
                const err36 = { instancePath: instancePath + "/worker", schemaPath: "#/definitions/SupervisionBinding/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err36];
                } else {
                  vErrors.push(err36);
                }
                errors++;
              }
            }
            if (data12.connectionId !== void 0) {
              if (typeof data12.connectionId !== "string") {
                const err37 = { instancePath: instancePath + "/worker/connectionId", schemaPath: "#/definitions/SupervisionBinding/properties/connectionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err37];
                } else {
                  vErrors.push(err37);
                }
                errors++;
              }
            }
            if (data12.revision !== void 0) {
              let data14 = data12.revision;
              if (!(typeof data14 == "number" && isFinite(data14))) {
                const err38 = { instancePath: instancePath + "/worker/revision", schemaPath: "#/definitions/SupervisionBinding/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err38];
                } else {
                  vErrors.push(err38);
                }
                errors++;
              }
            }
            if (data12.modelId !== void 0) {
              if (typeof data12.modelId !== "string") {
                const err39 = { instancePath: instancePath + "/worker/modelId", schemaPath: "#/definitions/SupervisionBinding/properties/modelId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err39];
                } else {
                  vErrors.push(err39);
                }
                errors++;
              }
            }
            if (data12.runtimeId !== void 0) {
              let data16 = data12.runtimeId;
              if (typeof data16 !== "string") {
                const err40 = { instancePath: instancePath + "/worker/runtimeId", schemaPath: "#/definitions/SupervisionBinding/properties/runtimeId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err40];
                } else {
                  vErrors.push(err40);
                }
                errors++;
              }
              if ("codex" !== data16) {
                const err41 = { instancePath: instancePath + "/worker/runtimeId", schemaPath: "#/definitions/SupervisionBinding/properties/runtimeId/const", keyword: "const", params: { allowedValue: "codex" }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err41];
                } else {
                  vErrors.push(err41);
                }
                errors++;
              }
            }
            if (data12.profileId !== void 0) {
              if (typeof data12.profileId !== "string") {
                const err42 = { instancePath: instancePath + "/worker/profileId", schemaPath: "#/definitions/SupervisionBinding/properties/profileId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err42];
                } else {
                  vErrors.push(err42);
                }
                errors++;
              }
            }
          } else {
            const err43 = { instancePath: instancePath + "/worker", schemaPath: "#/definitions/SupervisionBinding/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err43];
            } else {
              vErrors.push(err43);
            }
            errors++;
          }
        }
        if (data.verifier !== void 0) {
          let data18 = data.verifier;
          if (data18 && typeof data18 == "object" && !Array.isArray(data18)) {
            if (data18.connectionId === void 0) {
              const err44 = { instancePath: instancePath + "/verifier", schemaPath: "#/definitions/SupervisionBinding/required", keyword: "required", params: { missingProperty: "connectionId" }, message: "must have required property 'connectionId'" };
              if (vErrors === null) {
                vErrors = [err44];
              } else {
                vErrors.push(err44);
              }
              errors++;
            }
            if (data18.revision === void 0) {
              const err45 = { instancePath: instancePath + "/verifier", schemaPath: "#/definitions/SupervisionBinding/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
              if (vErrors === null) {
                vErrors = [err45];
              } else {
                vErrors.push(err45);
              }
              errors++;
            }
            if (data18.modelId === void 0) {
              const err46 = { instancePath: instancePath + "/verifier", schemaPath: "#/definitions/SupervisionBinding/required", keyword: "required", params: { missingProperty: "modelId" }, message: "must have required property 'modelId'" };
              if (vErrors === null) {
                vErrors = [err46];
              } else {
                vErrors.push(err46);
              }
              errors++;
            }
            if (data18.runtimeId === void 0) {
              const err47 = { instancePath: instancePath + "/verifier", schemaPath: "#/definitions/SupervisionBinding/required", keyword: "required", params: { missingProperty: "runtimeId" }, message: "must have required property 'runtimeId'" };
              if (vErrors === null) {
                vErrors = [err47];
              } else {
                vErrors.push(err47);
              }
              errors++;
            }
            if (data18.profileId === void 0) {
              const err48 = { instancePath: instancePath + "/verifier", schemaPath: "#/definitions/SupervisionBinding/required", keyword: "required", params: { missingProperty: "profileId" }, message: "must have required property 'profileId'" };
              if (vErrors === null) {
                vErrors = [err48];
              } else {
                vErrors.push(err48);
              }
              errors++;
            }
            for (const key4 in data18) {
              if (!(key4 === "connectionId" || key4 === "revision" || key4 === "modelId" || key4 === "runtimeId" || key4 === "profileId")) {
                const err49 = { instancePath: instancePath + "/verifier", schemaPath: "#/definitions/SupervisionBinding/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key4 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err49];
                } else {
                  vErrors.push(err49);
                }
                errors++;
              }
            }
            if (data18.connectionId !== void 0) {
              if (typeof data18.connectionId !== "string") {
                const err50 = { instancePath: instancePath + "/verifier/connectionId", schemaPath: "#/definitions/SupervisionBinding/properties/connectionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err50];
                } else {
                  vErrors.push(err50);
                }
                errors++;
              }
            }
            if (data18.revision !== void 0) {
              let data20 = data18.revision;
              if (!(typeof data20 == "number" && isFinite(data20))) {
                const err51 = { instancePath: instancePath + "/verifier/revision", schemaPath: "#/definitions/SupervisionBinding/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err51];
                } else {
                  vErrors.push(err51);
                }
                errors++;
              }
            }
            if (data18.modelId !== void 0) {
              if (typeof data18.modelId !== "string") {
                const err52 = { instancePath: instancePath + "/verifier/modelId", schemaPath: "#/definitions/SupervisionBinding/properties/modelId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err52];
                } else {
                  vErrors.push(err52);
                }
                errors++;
              }
            }
            if (data18.runtimeId !== void 0) {
              let data22 = data18.runtimeId;
              if (typeof data22 !== "string") {
                const err53 = { instancePath: instancePath + "/verifier/runtimeId", schemaPath: "#/definitions/SupervisionBinding/properties/runtimeId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err53];
                } else {
                  vErrors.push(err53);
                }
                errors++;
              }
              if ("codex" !== data22) {
                const err54 = { instancePath: instancePath + "/verifier/runtimeId", schemaPath: "#/definitions/SupervisionBinding/properties/runtimeId/const", keyword: "const", params: { allowedValue: "codex" }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err54];
                } else {
                  vErrors.push(err54);
                }
                errors++;
              }
            }
            if (data18.profileId !== void 0) {
              if (typeof data18.profileId !== "string") {
                const err55 = { instancePath: instancePath + "/verifier/profileId", schemaPath: "#/definitions/SupervisionBinding/properties/profileId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err55];
                } else {
                  vErrors.push(err55);
                }
                errors++;
              }
            }
          } else {
            const err56 = { instancePath: instancePath + "/verifier", schemaPath: "#/definitions/SupervisionBinding/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err56];
            } else {
              vErrors.push(err56);
            }
            errors++;
          }
        }
      } else {
        const err57 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err57];
        } else {
          vErrors.push(err57);
        }
        errors++;
      }
      validate12.errors = vErrors;
      return errors === 0;
    }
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
        if (data.environmentId === void 0) {
          const err1 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "environmentId" }, message: "must have required property 'environmentId'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.goalId === void 0) {
          const err2 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.delegationId === void 0) {
          const err3 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "delegationId" }, message: "must have required property 'delegationId'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        if (data.revision === void 0) {
          const err4 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
          if (vErrors === null) {
            vErrors = [err4];
          } else {
            vErrors.push(err4);
          }
          errors++;
        }
        if (data.action === void 0) {
          const err5 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "action" }, message: "must have required property 'action'" };
          if (vErrors === null) {
            vErrors = [err5];
          } else {
            vErrors.push(err5);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "kind" || key0 === "environmentId" || key0 === "goalId" || key0 === "delegationId" || key0 === "revision" || key0 === "action")) {
            const err6 = { instancePath, schemaPath: "#/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
        }
        if (data.kind !== void 0) {
          let data0 = data.kind;
          if (typeof data0 !== "string") {
            const err7 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/0/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
          if ("control" !== data0) {
            const err8 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/0/properties/kind/const", keyword: "const", params: { allowedValue: "control" }, message: "must be equal to constant" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
        }
        if (data.environmentId !== void 0) {
          if (typeof data.environmentId !== "string") {
            const err9 = { instancePath: instancePath + "/environmentId", schemaPath: "#/anyOf/0/properties/environmentId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err9];
            } else {
              vErrors.push(err9);
            }
            errors++;
          }
        }
        if (data.goalId !== void 0) {
          if (typeof data.goalId !== "string") {
            const err10 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/0/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err10];
            } else {
              vErrors.push(err10);
            }
            errors++;
          }
        }
        if (data.delegationId !== void 0) {
          let data3 = data.delegationId;
          if (typeof data3 !== "string" && data3 !== null) {
            const err11 = { instancePath: instancePath + "/delegationId", schemaPath: "#/anyOf/0/properties/delegationId/type", keyword: "type", params: { type: schema12.anyOf[0].properties.delegationId.type }, message: "must be string,null" };
            if (vErrors === null) {
              vErrors = [err11];
            } else {
              vErrors.push(err11);
            }
            errors++;
          }
        }
        if (data.revision !== void 0) {
          let data4 = data.revision;
          if (!(typeof data4 == "number" && isFinite(data4))) {
            const err12 = { instancePath: instancePath + "/revision", schemaPath: "#/anyOf/0/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
            if (vErrors === null) {
              vErrors = [err12];
            } else {
              vErrors.push(err12);
            }
            errors++;
          }
        }
        if (data.action !== void 0) {
          let data5 = data.action;
          if (typeof data5 !== "string") {
            const err13 = { instancePath: instancePath + "/action", schemaPath: "#/anyOf/0/properties/action/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err13];
            } else {
              vErrors.push(err13);
            }
            errors++;
          }
          if (!(data5 === "pause" || data5 === "resume" || data5 === "cancel")) {
            const err14 = { instancePath: instancePath + "/action", schemaPath: "#/anyOf/0/properties/action/enum", keyword: "enum", params: { allowedValues: schema12.anyOf[0].properties.action.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err14];
            } else {
              vErrors.push(err14);
            }
            errors++;
          }
        }
      } else {
        const err15 = { instancePath, schemaPath: "#/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err15];
        } else {
          vErrors.push(err15);
        }
        errors++;
      }
      var _valid0 = _errs1 === errors;
      valid0 = valid0 || _valid0;
      if (!valid0) {
        const _errs16 = errors;
        if (data && typeof data == "object" && !Array.isArray(data)) {
          if (data.kind === void 0) {
            const err16 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
            if (vErrors === null) {
              vErrors = [err16];
            } else {
              vErrors.push(err16);
            }
            errors++;
          }
          if (data.environmentId === void 0) {
            const err17 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "environmentId" }, message: "must have required property 'environmentId'" };
            if (vErrors === null) {
              vErrors = [err17];
            } else {
              vErrors.push(err17);
            }
            errors++;
          }
          if (data.proposalId === void 0) {
            const err18 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "proposalId" }, message: "must have required property 'proposalId'" };
            if (vErrors === null) {
              vErrors = [err18];
            } else {
              vErrors.push(err18);
            }
            errors++;
          }
          if (data.revision === void 0) {
            const err19 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
            if (vErrors === null) {
              vErrors = [err19];
            } else {
              vErrors.push(err19);
            }
            errors++;
          }
          if (data.approve === void 0) {
            const err20 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "approve" }, message: "must have required property 'approve'" };
            if (vErrors === null) {
              vErrors = [err20];
            } else {
              vErrors.push(err20);
            }
            errors++;
          }
          for (const key1 in data) {
            if (!(key1 === "kind" || key1 === "environmentId" || key1 === "proposalId" || key1 === "revision" || key1 === "approve")) {
              const err21 = { instancePath, schemaPath: "#/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
              if (vErrors === null) {
                vErrors = [err21];
              } else {
                vErrors.push(err21);
              }
              errors++;
            }
          }
          if (data.kind !== void 0) {
            let data6 = data.kind;
            if (typeof data6 !== "string") {
              const err22 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/1/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err22];
              } else {
                vErrors.push(err22);
              }
              errors++;
            }
            if ("proposal" !== data6) {
              const err23 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/1/properties/kind/const", keyword: "const", params: { allowedValue: "proposal" }, message: "must be equal to constant" };
              if (vErrors === null) {
                vErrors = [err23];
              } else {
                vErrors.push(err23);
              }
              errors++;
            }
          }
          if (data.environmentId !== void 0) {
            if (typeof data.environmentId !== "string") {
              const err24 = { instancePath: instancePath + "/environmentId", schemaPath: "#/anyOf/1/properties/environmentId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err24];
              } else {
                vErrors.push(err24);
              }
              errors++;
            }
          }
          if (data.proposalId !== void 0) {
            if (typeof data.proposalId !== "string") {
              const err25 = { instancePath: instancePath + "/proposalId", schemaPath: "#/anyOf/1/properties/proposalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err25];
              } else {
                vErrors.push(err25);
              }
              errors++;
            }
          }
          if (data.revision !== void 0) {
            let data9 = data.revision;
            if (!(typeof data9 == "number" && isFinite(data9))) {
              const err26 = { instancePath: instancePath + "/revision", schemaPath: "#/anyOf/1/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
              if (vErrors === null) {
                vErrors = [err26];
              } else {
                vErrors.push(err26);
              }
              errors++;
            }
          }
          if (data.approve !== void 0) {
            if (typeof data.approve !== "boolean") {
              const err27 = { instancePath: instancePath + "/approve", schemaPath: "#/anyOf/1/properties/approve/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
              if (vErrors === null) {
                vErrors = [err27];
              } else {
                vErrors.push(err27);
              }
              errors++;
            }
          }
        } else {
          const err28 = { instancePath, schemaPath: "#/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err28];
          } else {
            vErrors.push(err28);
          }
          errors++;
        }
        var _valid0 = _errs16 === errors;
        valid0 = valid0 || _valid0;
        if (!valid0) {
          const _errs29 = errors;
          if (data && typeof data == "object" && !Array.isArray(data)) {
            if (data.kind === void 0) {
              const err29 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
              if (vErrors === null) {
                vErrors = [err29];
              } else {
                vErrors.push(err29);
              }
              errors++;
            }
            if (data.environmentId === void 0) {
              const err30 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "environmentId" }, message: "must have required property 'environmentId'" };
              if (vErrors === null) {
                vErrors = [err30];
              } else {
                vErrors.push(err30);
              }
              errors++;
            }
            if (data.grantId === void 0) {
              const err31 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "grantId" }, message: "must have required property 'grantId'" };
              if (vErrors === null) {
                vErrors = [err31];
              } else {
                vErrors.push(err31);
              }
              errors++;
            }
            if (data.revision === void 0) {
              const err32 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
              if (vErrors === null) {
                vErrors = [err32];
              } else {
                vErrors.push(err32);
              }
              errors++;
            }
            if (data.approve === void 0) {
              const err33 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "approve" }, message: "must have required property 'approve'" };
              if (vErrors === null) {
                vErrors = [err33];
              } else {
                vErrors.push(err33);
              }
              errors++;
            }
            for (const key2 in data) {
              if (!(key2 === "kind" || key2 === "environmentId" || key2 === "grantId" || key2 === "revision" || key2 === "approve")) {
                const err34 = { instancePath, schemaPath: "#/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err34];
                } else {
                  vErrors.push(err34);
                }
                errors++;
              }
            }
            if (data.kind !== void 0) {
              let data11 = data.kind;
              if (typeof data11 !== "string") {
                const err35 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/2/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err35];
                } else {
                  vErrors.push(err35);
                }
                errors++;
              }
              if ("exploration" !== data11) {
                const err36 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/2/properties/kind/const", keyword: "const", params: { allowedValue: "exploration" }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err36];
                } else {
                  vErrors.push(err36);
                }
                errors++;
              }
            }
            if (data.environmentId !== void 0) {
              if (typeof data.environmentId !== "string") {
                const err37 = { instancePath: instancePath + "/environmentId", schemaPath: "#/anyOf/2/properties/environmentId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err37];
                } else {
                  vErrors.push(err37);
                }
                errors++;
              }
            }
            if (data.grantId !== void 0) {
              if (typeof data.grantId !== "string") {
                const err38 = { instancePath: instancePath + "/grantId", schemaPath: "#/anyOf/2/properties/grantId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err38];
                } else {
                  vErrors.push(err38);
                }
                errors++;
              }
            }
            if (data.revision !== void 0) {
              let data14 = data.revision;
              if (!(typeof data14 == "number" && isFinite(data14))) {
                const err39 = { instancePath: instancePath + "/revision", schemaPath: "#/anyOf/2/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err39];
                } else {
                  vErrors.push(err39);
                }
                errors++;
              }
            }
            if (data.approve !== void 0) {
              if (typeof data.approve !== "boolean") {
                const err40 = { instancePath: instancePath + "/approve", schemaPath: "#/anyOf/2/properties/approve/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                if (vErrors === null) {
                  vErrors = [err40];
                } else {
                  vErrors.push(err40);
                }
                errors++;
              }
            }
          } else {
            const err41 = { instancePath, schemaPath: "#/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err41];
            } else {
              vErrors.push(err41);
            }
            errors++;
          }
          var _valid0 = _errs29 === errors;
          valid0 = valid0 || _valid0;
          if (!valid0) {
            const _errs42 = errors;
            if (data && typeof data == "object" && !Array.isArray(data)) {
              if (data.kind === void 0) {
                const err42 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                if (vErrors === null) {
                  vErrors = [err42];
                } else {
                  vErrors.push(err42);
                }
                errors++;
              }
              if (data.environmentId === void 0) {
                const err43 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "environmentId" }, message: "must have required property 'environmentId'" };
                if (vErrors === null) {
                  vErrors = [err43];
                } else {
                  vErrors.push(err43);
                }
                errors++;
              }
              if (data.revision === void 0) {
                const err44 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
                if (vErrors === null) {
                  vErrors = [err44];
                } else {
                  vErrors.push(err44);
                }
                errors++;
              }
              if (data.brief === void 0) {
                const err45 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "brief" }, message: "must have required property 'brief'" };
                if (vErrors === null) {
                  vErrors = [err45];
                } else {
                  vErrors.push(err45);
                }
                errors++;
              }
              for (const key3 in data) {
                if (!(key3 === "kind" || key3 === "environmentId" || key3 === "revision" || key3 === "brief")) {
                  const err46 = { instancePath, schemaPath: "#/anyOf/3/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err46];
                  } else {
                    vErrors.push(err46);
                  }
                  errors++;
                }
              }
              if (data.kind !== void 0) {
                let data16 = data.kind;
                if (typeof data16 !== "string") {
                  const err47 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/3/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err47];
                  } else {
                    vErrors.push(err47);
                  }
                  errors++;
                }
                if ("draft" !== data16) {
                  const err48 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/3/properties/kind/const", keyword: "const", params: { allowedValue: "draft" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err48];
                  } else {
                    vErrors.push(err48);
                  }
                  errors++;
                }
              }
              if (data.environmentId !== void 0) {
                if (typeof data.environmentId !== "string") {
                  const err49 = { instancePath: instancePath + "/environmentId", schemaPath: "#/anyOf/3/properties/environmentId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err49];
                  } else {
                    vErrors.push(err49);
                  }
                  errors++;
                }
              }
              if (data.revision !== void 0) {
                let data18 = data.revision;
                if (!(typeof data18 == "number" && isFinite(data18))) {
                  const err50 = { instancePath: instancePath + "/revision", schemaPath: "#/anyOf/3/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                  if (vErrors === null) {
                    vErrors = [err50];
                  } else {
                    vErrors.push(err50);
                  }
                  errors++;
                }
              }
              if (data.brief !== void 0) {
                let data19 = data.brief;
                if (data19 && typeof data19 == "object" && !Array.isArray(data19)) {
                  if (data19.objective === void 0) {
                    const err51 = { instancePath: instancePath + "/brief", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "objective" }, message: "must have required property 'objective'" };
                    if (vErrors === null) {
                      vErrors = [err51];
                    } else {
                      vErrors.push(err51);
                    }
                    errors++;
                  }
                  if (data19.files === void 0) {
                    const err52 = { instancePath: instancePath + "/brief", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "files" }, message: "must have required property 'files'" };
                    if (vErrors === null) {
                      vErrors = [err52];
                    } else {
                      vErrors.push(err52);
                    }
                    errors++;
                  }
                  if (data19.maxTurns === void 0) {
                    const err53 = { instancePath: instancePath + "/brief", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "maxTurns" }, message: "must have required property 'maxTurns'" };
                    if (vErrors === null) {
                      vErrors = [err53];
                    } else {
                      vErrors.push(err53);
                    }
                    errors++;
                  }
                  if (data19.checks === void 0) {
                    const err54 = { instancePath: instancePath + "/brief", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "checks" }, message: "must have required property 'checks'" };
                    if (vErrors === null) {
                      vErrors = [err54];
                    } else {
                      vErrors.push(err54);
                    }
                    errors++;
                  }
                  for (const key4 in data19) {
                    if (!(key4 === "objective" || key4 === "files" || key4 === "maxTurns" || key4 === "checks")) {
                      const err55 = { instancePath: instancePath + "/brief", schemaPath: "#/definitions/SupervisionBrief/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key4 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err55];
                      } else {
                        vErrors.push(err55);
                      }
                      errors++;
                    }
                  }
                  if (data19.objective !== void 0) {
                    if (typeof data19.objective !== "string") {
                      const err56 = { instancePath: instancePath + "/brief/objective", schemaPath: "#/definitions/SupervisionBrief/properties/objective/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err56];
                      } else {
                        vErrors.push(err56);
                      }
                      errors++;
                    }
                  }
                  if (data19.files !== void 0) {
                    let data21 = data19.files;
                    if (Array.isArray(data21)) {
                      const len0 = data21.length;
                      for (let i0 = 0; i0 < len0; i0++) {
                        if (typeof data21[i0] !== "string") {
                          const err57 = { instancePath: instancePath + "/brief/files/" + i0, schemaPath: "#/definitions/SupervisionBrief/properties/files/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err57];
                          } else {
                            vErrors.push(err57);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err58 = { instancePath: instancePath + "/brief/files", schemaPath: "#/definitions/SupervisionBrief/properties/files/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                      if (vErrors === null) {
                        vErrors = [err58];
                      } else {
                        vErrors.push(err58);
                      }
                      errors++;
                    }
                  }
                  if (data19.maxTurns !== void 0) {
                    let data23 = data19.maxTurns;
                    if (!(typeof data23 == "number" && isFinite(data23))) {
                      const err59 = { instancePath: instancePath + "/brief/maxTurns", schemaPath: "#/definitions/SupervisionBrief/properties/maxTurns/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                      if (vErrors === null) {
                        vErrors = [err59];
                      } else {
                        vErrors.push(err59);
                      }
                      errors++;
                    }
                  }
                  if (data19.checks !== void 0) {
                    let data24 = data19.checks;
                    if (Array.isArray(data24)) {
                      const len1 = data24.length;
                      for (let i1 = 0; i1 < len1; i1++) {
                        let data25 = data24[i1];
                        if (data25 && typeof data25 == "object" && !Array.isArray(data25)) {
                          if (data25.criterion === void 0) {
                            const err60 = { instancePath: instancePath + "/brief/checks/" + i1, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "criterion" }, message: "must have required property 'criterion'" };
                            if (vErrors === null) {
                              vErrors = [err60];
                            } else {
                              vErrors.push(err60);
                            }
                            errors++;
                          }
                          if (data25.executable === void 0) {
                            const err61 = { instancePath: instancePath + "/brief/checks/" + i1, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "executable" }, message: "must have required property 'executable'" };
                            if (vErrors === null) {
                              vErrors = [err61];
                            } else {
                              vErrors.push(err61);
                            }
                            errors++;
                          }
                          if (data25.args === void 0) {
                            const err62 = { instancePath: instancePath + "/brief/checks/" + i1, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "args" }, message: "must have required property 'args'" };
                            if (vErrors === null) {
                              vErrors = [err62];
                            } else {
                              vErrors.push(err62);
                            }
                            errors++;
                          }
                          for (const key5 in data25) {
                            if (!(key5 === "criterion" || key5 === "executable" || key5 === "args")) {
                              const err63 = { instancePath: instancePath + "/brief/checks/" + i1, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key5 }, message: "must NOT have additional properties" };
                              if (vErrors === null) {
                                vErrors = [err63];
                              } else {
                                vErrors.push(err63);
                              }
                              errors++;
                            }
                          }
                          if (data25.criterion !== void 0) {
                            if (typeof data25.criterion !== "string") {
                              const err64 = { instancePath: instancePath + "/brief/checks/" + i1 + "/criterion", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/criterion/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err64];
                              } else {
                                vErrors.push(err64);
                              }
                              errors++;
                            }
                          }
                          if (data25.executable !== void 0) {
                            if (typeof data25.executable !== "string") {
                              const err65 = { instancePath: instancePath + "/brief/checks/" + i1 + "/executable", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/executable/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err65];
                              } else {
                                vErrors.push(err65);
                              }
                              errors++;
                            }
                          }
                          if (data25.args !== void 0) {
                            let data28 = data25.args;
                            if (Array.isArray(data28)) {
                              const len2 = data28.length;
                              for (let i2 = 0; i2 < len2; i2++) {
                                if (typeof data28[i2] !== "string") {
                                  const err66 = { instancePath: instancePath + "/brief/checks/" + i1 + "/args/" + i2, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/args/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err66];
                                  } else {
                                    vErrors.push(err66);
                                  }
                                  errors++;
                                }
                              }
                            } else {
                              const err67 = { instancePath: instancePath + "/brief/checks/" + i1 + "/args", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/args/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                              if (vErrors === null) {
                                vErrors = [err67];
                              } else {
                                vErrors.push(err67);
                              }
                              errors++;
                            }
                          }
                        } else {
                          const err68 = { instancePath: instancePath + "/brief/checks/" + i1, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                          if (vErrors === null) {
                            vErrors = [err68];
                          } else {
                            vErrors.push(err68);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err69 = { instancePath: instancePath + "/brief/checks", schemaPath: "#/definitions/SupervisionBrief/properties/checks/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                      if (vErrors === null) {
                        vErrors = [err69];
                      } else {
                        vErrors.push(err69);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err70 = { instancePath: instancePath + "/brief", schemaPath: "#/definitions/SupervisionBrief/type", keyword: "type", params: { type: "object" }, message: "must be object" };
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
            var _valid0 = _errs42 === errors;
            valid0 = valid0 || _valid0;
            if (!valid0) {
              const _errs76 = errors;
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
                if (data.environmentId === void 0) {
                  const err73 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "environmentId" }, message: "must have required property 'environmentId'" };
                  if (vErrors === null) {
                    vErrors = [err73];
                  } else {
                    vErrors.push(err73);
                  }
                  errors++;
                }
                if (data.revision === void 0) {
                  const err74 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
                  if (vErrors === null) {
                    vErrors = [err74];
                  } else {
                    vErrors.push(err74);
                  }
                  errors++;
                }
                if (data.message === void 0) {
                  const err75 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "message" }, message: "must have required property 'message'" };
                  if (vErrors === null) {
                    vErrors = [err75];
                  } else {
                    vErrors.push(err75);
                  }
                  errors++;
                }
                for (const key6 in data) {
                  if (!(key6 === "kind" || key6 === "environmentId" || key6 === "revision" || key6 === "message" || key6 === "messageId" || key6 === "topicId" || key6 === "goalId" || key6 === "revise")) {
                    const err76 = { instancePath, schemaPath: "#/anyOf/4/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key6 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err76];
                    } else {
                      vErrors.push(err76);
                    }
                    errors++;
                  }
                }
                if (data.kind !== void 0) {
                  let data30 = data.kind;
                  if (typeof data30 !== "string") {
                    const err77 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/4/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err77];
                    } else {
                      vErrors.push(err77);
                    }
                    errors++;
                  }
                  if ("ask" !== data30) {
                    const err78 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/4/properties/kind/const", keyword: "const", params: { allowedValue: "ask" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err78];
                    } else {
                      vErrors.push(err78);
                    }
                    errors++;
                  }
                }
                if (data.environmentId !== void 0) {
                  if (typeof data.environmentId !== "string") {
                    const err79 = { instancePath: instancePath + "/environmentId", schemaPath: "#/anyOf/4/properties/environmentId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err79];
                    } else {
                      vErrors.push(err79);
                    }
                    errors++;
                  }
                }
                if (data.revision !== void 0) {
                  let data32 = data.revision;
                  if (!(typeof data32 == "number" && isFinite(data32))) {
                    const err80 = { instancePath: instancePath + "/revision", schemaPath: "#/anyOf/4/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err80];
                    } else {
                      vErrors.push(err80);
                    }
                    errors++;
                  }
                }
                if (data.message !== void 0) {
                  if (typeof data.message !== "string") {
                    const err81 = { instancePath: instancePath + "/message", schemaPath: "#/anyOf/4/properties/message/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err81];
                    } else {
                      vErrors.push(err81);
                    }
                    errors++;
                  }
                }
                if (data.messageId !== void 0) {
                  if (typeof data.messageId !== "string") {
                    const err82 = { instancePath: instancePath + "/messageId", schemaPath: "#/anyOf/4/properties/messageId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err82];
                    } else {
                      vErrors.push(err82);
                    }
                    errors++;
                  }
                }
                if (data.topicId !== void 0) {
                  if (typeof data.topicId !== "string") {
                    const err83 = { instancePath: instancePath + "/topicId", schemaPath: "#/anyOf/4/properties/topicId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err83];
                    } else {
                      vErrors.push(err83);
                    }
                    errors++;
                  }
                }
                if (data.goalId !== void 0) {
                  if (typeof data.goalId !== "string") {
                    const err84 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/4/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err84];
                    } else {
                      vErrors.push(err84);
                    }
                    errors++;
                  }
                }
                if (data.revise !== void 0) {
                  let data37 = data.revise;
                  if (data37 && typeof data37 == "object" && !Array.isArray(data37)) {
                    if (data37.id === void 0) {
                      const err85 = { instancePath: instancePath + "/revise", schemaPath: "#/anyOf/4/properties/revise/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                      if (vErrors === null) {
                        vErrors = [err85];
                      } else {
                        vErrors.push(err85);
                      }
                      errors++;
                    }
                    if (data37.revision === void 0) {
                      const err86 = { instancePath: instancePath + "/revise", schemaPath: "#/anyOf/4/properties/revise/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
                      if (vErrors === null) {
                        vErrors = [err86];
                      } else {
                        vErrors.push(err86);
                      }
                      errors++;
                    }
                    for (const key7 in data37) {
                      if (!(key7 === "id" || key7 === "revision")) {
                        const err87 = { instancePath: instancePath + "/revise", schemaPath: "#/anyOf/4/properties/revise/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key7 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err87];
                        } else {
                          vErrors.push(err87);
                        }
                        errors++;
                      }
                    }
                    if (data37.id !== void 0) {
                      if (typeof data37.id !== "string") {
                        const err88 = { instancePath: instancePath + "/revise/id", schemaPath: "#/anyOf/4/properties/revise/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err88];
                        } else {
                          vErrors.push(err88);
                        }
                        errors++;
                      }
                    }
                    if (data37.revision !== void 0) {
                      let data39 = data37.revision;
                      if (!(typeof data39 == "number" && isFinite(data39))) {
                        const err89 = { instancePath: instancePath + "/revise/revision", schemaPath: "#/anyOf/4/properties/revise/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                        if (vErrors === null) {
                          vErrors = [err89];
                        } else {
                          vErrors.push(err89);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err90 = { instancePath: instancePath + "/revise", schemaPath: "#/anyOf/4/properties/revise/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err90];
                    } else {
                      vErrors.push(err90);
                    }
                    errors++;
                  }
                }
              } else {
                const err91 = { instancePath, schemaPath: "#/anyOf/4/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err91];
                } else {
                  vErrors.push(err91);
                }
                errors++;
              }
              var _valid0 = _errs76 === errors;
              valid0 = valid0 || _valid0;
              if (!valid0) {
                const _errs100 = errors;
                if (data && typeof data == "object" && !Array.isArray(data)) {
                  if (data.kind === void 0) {
                    const err92 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                    if (vErrors === null) {
                      vErrors = [err92];
                    } else {
                      vErrors.push(err92);
                    }
                    errors++;
                  }
                  if (data.environmentId === void 0) {
                    const err93 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "environmentId" }, message: "must have required property 'environmentId'" };
                    if (vErrors === null) {
                      vErrors = [err93];
                    } else {
                      vErrors.push(err93);
                    }
                    errors++;
                  }
                  if (data.revision === void 0) {
                    const err94 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
                    if (vErrors === null) {
                      vErrors = [err94];
                    } else {
                      vErrors.push(err94);
                    }
                    errors++;
                  }
                  if (data.requestId === void 0) {
                    const err95 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "requestId" }, message: "must have required property 'requestId'" };
                    if (vErrors === null) {
                      vErrors = [err95];
                    } else {
                      vErrors.push(err95);
                    }
                    errors++;
                  }
                  if (data.brief === void 0) {
                    const err96 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "brief" }, message: "must have required property 'brief'" };
                    if (vErrors === null) {
                      vErrors = [err96];
                    } else {
                      vErrors.push(err96);
                    }
                    errors++;
                  }
                  for (const key8 in data) {
                    if (!(key8 === "kind" || key8 === "environmentId" || key8 === "revision" || key8 === "requestId" || key8 === "brief")) {
                      const err97 = { instancePath, schemaPath: "#/anyOf/5/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key8 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err97];
                      } else {
                        vErrors.push(err97);
                      }
                      errors++;
                    }
                  }
                  if (data.kind !== void 0) {
                    let data40 = data.kind;
                    if (typeof data40 !== "string") {
                      const err98 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/5/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err98];
                      } else {
                        vErrors.push(err98);
                      }
                      errors++;
                    }
                    if ("confirm" !== data40) {
                      const err99 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/5/properties/kind/const", keyword: "const", params: { allowedValue: "confirm" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err99];
                      } else {
                        vErrors.push(err99);
                      }
                      errors++;
                    }
                  }
                  if (data.environmentId !== void 0) {
                    if (typeof data.environmentId !== "string") {
                      const err100 = { instancePath: instancePath + "/environmentId", schemaPath: "#/anyOf/5/properties/environmentId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err100];
                      } else {
                        vErrors.push(err100);
                      }
                      errors++;
                    }
                  }
                  if (data.revision !== void 0) {
                    let data42 = data.revision;
                    if (!(typeof data42 == "number" && isFinite(data42))) {
                      const err101 = { instancePath: instancePath + "/revision", schemaPath: "#/anyOf/5/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                      if (vErrors === null) {
                        vErrors = [err101];
                      } else {
                        vErrors.push(err101);
                      }
                      errors++;
                    }
                  }
                  if (data.requestId !== void 0) {
                    if (typeof data.requestId !== "string") {
                      const err102 = { instancePath: instancePath + "/requestId", schemaPath: "#/anyOf/5/properties/requestId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err102];
                      } else {
                        vErrors.push(err102);
                      }
                      errors++;
                    }
                  }
                  if (data.brief !== void 0) {
                    let data44 = data.brief;
                    if (data44 && typeof data44 == "object" && !Array.isArray(data44)) {
                      if (data44.objective === void 0) {
                        const err103 = { instancePath: instancePath + "/brief", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "objective" }, message: "must have required property 'objective'" };
                        if (vErrors === null) {
                          vErrors = [err103];
                        } else {
                          vErrors.push(err103);
                        }
                        errors++;
                      }
                      if (data44.files === void 0) {
                        const err104 = { instancePath: instancePath + "/brief", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "files" }, message: "must have required property 'files'" };
                        if (vErrors === null) {
                          vErrors = [err104];
                        } else {
                          vErrors.push(err104);
                        }
                        errors++;
                      }
                      if (data44.maxTurns === void 0) {
                        const err105 = { instancePath: instancePath + "/brief", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "maxTurns" }, message: "must have required property 'maxTurns'" };
                        if (vErrors === null) {
                          vErrors = [err105];
                        } else {
                          vErrors.push(err105);
                        }
                        errors++;
                      }
                      if (data44.checks === void 0) {
                        const err106 = { instancePath: instancePath + "/brief", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "checks" }, message: "must have required property 'checks'" };
                        if (vErrors === null) {
                          vErrors = [err106];
                        } else {
                          vErrors.push(err106);
                        }
                        errors++;
                      }
                      for (const key9 in data44) {
                        if (!(key9 === "objective" || key9 === "files" || key9 === "maxTurns" || key9 === "checks")) {
                          const err107 = { instancePath: instancePath + "/brief", schemaPath: "#/definitions/SupervisionBrief/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key9 }, message: "must NOT have additional properties" };
                          if (vErrors === null) {
                            vErrors = [err107];
                          } else {
                            vErrors.push(err107);
                          }
                          errors++;
                        }
                      }
                      if (data44.objective !== void 0) {
                        if (typeof data44.objective !== "string") {
                          const err108 = { instancePath: instancePath + "/brief/objective", schemaPath: "#/definitions/SupervisionBrief/properties/objective/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err108];
                          } else {
                            vErrors.push(err108);
                          }
                          errors++;
                        }
                      }
                      if (data44.files !== void 0) {
                        let data46 = data44.files;
                        if (Array.isArray(data46)) {
                          const len3 = data46.length;
                          for (let i3 = 0; i3 < len3; i3++) {
                            if (typeof data46[i3] !== "string") {
                              const err109 = { instancePath: instancePath + "/brief/files/" + i3, schemaPath: "#/definitions/SupervisionBrief/properties/files/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err109];
                              } else {
                                vErrors.push(err109);
                              }
                              errors++;
                            }
                          }
                        } else {
                          const err110 = { instancePath: instancePath + "/brief/files", schemaPath: "#/definitions/SupervisionBrief/properties/files/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                          if (vErrors === null) {
                            vErrors = [err110];
                          } else {
                            vErrors.push(err110);
                          }
                          errors++;
                        }
                      }
                      if (data44.maxTurns !== void 0) {
                        let data48 = data44.maxTurns;
                        if (!(typeof data48 == "number" && isFinite(data48))) {
                          const err111 = { instancePath: instancePath + "/brief/maxTurns", schemaPath: "#/definitions/SupervisionBrief/properties/maxTurns/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                          if (vErrors === null) {
                            vErrors = [err111];
                          } else {
                            vErrors.push(err111);
                          }
                          errors++;
                        }
                      }
                      if (data44.checks !== void 0) {
                        let data49 = data44.checks;
                        if (Array.isArray(data49)) {
                          const len4 = data49.length;
                          for (let i4 = 0; i4 < len4; i4++) {
                            let data50 = data49[i4];
                            if (data50 && typeof data50 == "object" && !Array.isArray(data50)) {
                              if (data50.criterion === void 0) {
                                const err112 = { instancePath: instancePath + "/brief/checks/" + i4, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "criterion" }, message: "must have required property 'criterion'" };
                                if (vErrors === null) {
                                  vErrors = [err112];
                                } else {
                                  vErrors.push(err112);
                                }
                                errors++;
                              }
                              if (data50.executable === void 0) {
                                const err113 = { instancePath: instancePath + "/brief/checks/" + i4, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "executable" }, message: "must have required property 'executable'" };
                                if (vErrors === null) {
                                  vErrors = [err113];
                                } else {
                                  vErrors.push(err113);
                                }
                                errors++;
                              }
                              if (data50.args === void 0) {
                                const err114 = { instancePath: instancePath + "/brief/checks/" + i4, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "args" }, message: "must have required property 'args'" };
                                if (vErrors === null) {
                                  vErrors = [err114];
                                } else {
                                  vErrors.push(err114);
                                }
                                errors++;
                              }
                              for (const key10 in data50) {
                                if (!(key10 === "criterion" || key10 === "executable" || key10 === "args")) {
                                  const err115 = { instancePath: instancePath + "/brief/checks/" + i4, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key10 }, message: "must NOT have additional properties" };
                                  if (vErrors === null) {
                                    vErrors = [err115];
                                  } else {
                                    vErrors.push(err115);
                                  }
                                  errors++;
                                }
                              }
                              if (data50.criterion !== void 0) {
                                if (typeof data50.criterion !== "string") {
                                  const err116 = { instancePath: instancePath + "/brief/checks/" + i4 + "/criterion", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/criterion/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err116];
                                  } else {
                                    vErrors.push(err116);
                                  }
                                  errors++;
                                }
                              }
                              if (data50.executable !== void 0) {
                                if (typeof data50.executable !== "string") {
                                  const err117 = { instancePath: instancePath + "/brief/checks/" + i4 + "/executable", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/executable/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err117];
                                  } else {
                                    vErrors.push(err117);
                                  }
                                  errors++;
                                }
                              }
                              if (data50.args !== void 0) {
                                let data53 = data50.args;
                                if (Array.isArray(data53)) {
                                  const len5 = data53.length;
                                  for (let i5 = 0; i5 < len5; i5++) {
                                    if (typeof data53[i5] !== "string") {
                                      const err118 = { instancePath: instancePath + "/brief/checks/" + i4 + "/args/" + i5, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/args/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                      if (vErrors === null) {
                                        vErrors = [err118];
                                      } else {
                                        vErrors.push(err118);
                                      }
                                      errors++;
                                    }
                                  }
                                } else {
                                  const err119 = { instancePath: instancePath + "/brief/checks/" + i4 + "/args", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/args/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                                  if (vErrors === null) {
                                    vErrors = [err119];
                                  } else {
                                    vErrors.push(err119);
                                  }
                                  errors++;
                                }
                              }
                            } else {
                              const err120 = { instancePath: instancePath + "/brief/checks/" + i4, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                              if (vErrors === null) {
                                vErrors = [err120];
                              } else {
                                vErrors.push(err120);
                              }
                              errors++;
                            }
                          }
                        } else {
                          const err121 = { instancePath: instancePath + "/brief/checks", schemaPath: "#/definitions/SupervisionBrief/properties/checks/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                          if (vErrors === null) {
                            vErrors = [err121];
                          } else {
                            vErrors.push(err121);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err122 = { instancePath: instancePath + "/brief", schemaPath: "#/definitions/SupervisionBrief/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                      if (vErrors === null) {
                        vErrors = [err122];
                      } else {
                        vErrors.push(err122);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err123 = { instancePath, schemaPath: "#/anyOf/5/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err123];
                  } else {
                    vErrors.push(err123);
                  }
                  errors++;
                }
                var _valid0 = _errs100 === errors;
                valid0 = valid0 || _valid0;
                if (!valid0) {
                  const _errs136 = errors;
                  if (data && typeof data == "object" && !Array.isArray(data)) {
                    if (data.kind === void 0) {
                      const err124 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                      if (vErrors === null) {
                        vErrors = [err124];
                      } else {
                        vErrors.push(err124);
                      }
                      errors++;
                    }
                    if (data.environmentId === void 0) {
                      const err125 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "environmentId" }, message: "must have required property 'environmentId'" };
                      if (vErrors === null) {
                        vErrors = [err125];
                      } else {
                        vErrors.push(err125);
                      }
                      errors++;
                    }
                    if (data.goalId === void 0) {
                      const err126 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                      if (vErrors === null) {
                        vErrors = [err126];
                      } else {
                        vErrors.push(err126);
                      }
                      errors++;
                    }
                    if (data.decisionId === void 0) {
                      const err127 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "decisionId" }, message: "must have required property 'decisionId'" };
                      if (vErrors === null) {
                        vErrors = [err127];
                      } else {
                        vErrors.push(err127);
                      }
                      errors++;
                    }
                    if (data.revision === void 0) {
                      const err128 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
                      if (vErrors === null) {
                        vErrors = [err128];
                      } else {
                        vErrors.push(err128);
                      }
                      errors++;
                    }
                    if (data.approve === void 0) {
                      const err129 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "approve" }, message: "must have required property 'approve'" };
                      if (vErrors === null) {
                        vErrors = [err129];
                      } else {
                        vErrors.push(err129);
                      }
                      errors++;
                    }
                    for (const key11 in data) {
                      if (!(key11 === "kind" || key11 === "environmentId" || key11 === "goalId" || key11 === "decisionId" || key11 === "revision" || key11 === "approve")) {
                        const err130 = { instancePath, schemaPath: "#/anyOf/6/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key11 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err130];
                        } else {
                          vErrors.push(err130);
                        }
                        errors++;
                      }
                    }
                    if (data.kind !== void 0) {
                      let data55 = data.kind;
                      if (typeof data55 !== "string") {
                        const err131 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/6/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err131];
                        } else {
                          vErrors.push(err131);
                        }
                        errors++;
                      }
                      if ("answer" !== data55) {
                        const err132 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/6/properties/kind/const", keyword: "const", params: { allowedValue: "answer" }, message: "must be equal to constant" };
                        if (vErrors === null) {
                          vErrors = [err132];
                        } else {
                          vErrors.push(err132);
                        }
                        errors++;
                      }
                    }
                    if (data.environmentId !== void 0) {
                      if (typeof data.environmentId !== "string") {
                        const err133 = { instancePath: instancePath + "/environmentId", schemaPath: "#/anyOf/6/properties/environmentId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err133];
                        } else {
                          vErrors.push(err133);
                        }
                        errors++;
                      }
                    }
                    if (data.goalId !== void 0) {
                      if (typeof data.goalId !== "string") {
                        const err134 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/6/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err134];
                        } else {
                          vErrors.push(err134);
                        }
                        errors++;
                      }
                    }
                    if (data.decisionId !== void 0) {
                      if (typeof data.decisionId !== "string") {
                        const err135 = { instancePath: instancePath + "/decisionId", schemaPath: "#/anyOf/6/properties/decisionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err135];
                        } else {
                          vErrors.push(err135);
                        }
                        errors++;
                      }
                    }
                    if (data.revision !== void 0) {
                      let data59 = data.revision;
                      if (!(typeof data59 == "number" && isFinite(data59))) {
                        const err136 = { instancePath: instancePath + "/revision", schemaPath: "#/anyOf/6/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                        if (vErrors === null) {
                          vErrors = [err136];
                        } else {
                          vErrors.push(err136);
                        }
                        errors++;
                      }
                    }
                    if (data.approve !== void 0) {
                      if (typeof data.approve !== "boolean") {
                        const err137 = { instancePath: instancePath + "/approve", schemaPath: "#/anyOf/6/properties/approve/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                        if (vErrors === null) {
                          vErrors = [err137];
                        } else {
                          vErrors.push(err137);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err138 = { instancePath, schemaPath: "#/anyOf/6/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err138];
                    } else {
                      vErrors.push(err138);
                    }
                    errors++;
                  }
                  var _valid0 = _errs136 === errors;
                  valid0 = valid0 || _valid0;
                  if (!valid0) {
                    const _errs151 = errors;
                    if (data && typeof data == "object" && !Array.isArray(data)) {
                      if (data.kind === void 0) {
                        const err139 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                        if (vErrors === null) {
                          vErrors = [err139];
                        } else {
                          vErrors.push(err139);
                        }
                        errors++;
                      }
                      if (data.protocol === void 0) {
                        const err140 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "protocol" }, message: "must have required property 'protocol'" };
                        if (vErrors === null) {
                          vErrors = [err140];
                        } else {
                          vErrors.push(err140);
                        }
                        errors++;
                      }
                      if (data.label === void 0) {
                        const err141 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "label" }, message: "must have required property 'label'" };
                        if (vErrors === null) {
                          vErrors = [err141];
                        } else {
                          vErrors.push(err141);
                        }
                        errors++;
                      }
                      if (data.endpoint === void 0) {
                        const err142 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "endpoint" }, message: "must have required property 'endpoint'" };
                        if (vErrors === null) {
                          vErrors = [err142];
                        } else {
                          vErrors.push(err142);
                        }
                        errors++;
                      }
                      if (data.secret === void 0) {
                        const err143 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "secret" }, message: "must have required property 'secret'" };
                        if (vErrors === null) {
                          vErrors = [err143];
                        } else {
                          vErrors.push(err143);
                        }
                        errors++;
                      }
                      for (const key12 in data) {
                        if (!(key12 === "kind" || key12 === "protocol" || key12 === "label" || key12 === "endpoint" || key12 === "secret" || key12 === "id" || key12 === "revision")) {
                          const err144 = { instancePath, schemaPath: "#/anyOf/7/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key12 }, message: "must NOT have additional properties" };
                          if (vErrors === null) {
                            vErrors = [err144];
                          } else {
                            vErrors.push(err144);
                          }
                          errors++;
                        }
                      }
                      if (data.kind !== void 0) {
                        let data61 = data.kind;
                        if (typeof data61 !== "string") {
                          const err145 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/7/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err145];
                          } else {
                            vErrors.push(err145);
                          }
                          errors++;
                        }
                        if ("connection" !== data61) {
                          const err146 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/7/properties/kind/const", keyword: "const", params: { allowedValue: "connection" }, message: "must be equal to constant" };
                          if (vErrors === null) {
                            vErrors = [err146];
                          } else {
                            vErrors.push(err146);
                          }
                          errors++;
                        }
                      }
                      if (data.protocol !== void 0) {
                        let data62 = data.protocol;
                        if (typeof data62 !== "string") {
                          const err147 = { instancePath: instancePath + "/protocol", schemaPath: "#/anyOf/7/properties/protocol/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err147];
                          } else {
                            vErrors.push(err147);
                          }
                          errors++;
                        }
                        if ("responses" !== data62) {
                          const err148 = { instancePath: instancePath + "/protocol", schemaPath: "#/anyOf/7/properties/protocol/const", keyword: "const", params: { allowedValue: "responses" }, message: "must be equal to constant" };
                          if (vErrors === null) {
                            vErrors = [err148];
                          } else {
                            vErrors.push(err148);
                          }
                          errors++;
                        }
                      }
                      if (data.label !== void 0) {
                        if (typeof data.label !== "string") {
                          const err149 = { instancePath: instancePath + "/label", schemaPath: "#/anyOf/7/properties/label/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err149];
                          } else {
                            vErrors.push(err149);
                          }
                          errors++;
                        }
                      }
                      if (data.endpoint !== void 0) {
                        if (typeof data.endpoint !== "string") {
                          const err150 = { instancePath: instancePath + "/endpoint", schemaPath: "#/anyOf/7/properties/endpoint/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err150];
                          } else {
                            vErrors.push(err150);
                          }
                          errors++;
                        }
                      }
                      if (data.secret !== void 0) {
                        if (typeof data.secret !== "string") {
                          const err151 = { instancePath: instancePath + "/secret", schemaPath: "#/anyOf/7/properties/secret/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err151];
                          } else {
                            vErrors.push(err151);
                          }
                          errors++;
                        }
                      }
                      if (data.id !== void 0) {
                        if (typeof data.id !== "string") {
                          const err152 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/7/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err152];
                          } else {
                            vErrors.push(err152);
                          }
                          errors++;
                        }
                      }
                      if (data.revision !== void 0) {
                        let data67 = data.revision;
                        if (!(typeof data67 == "number" && isFinite(data67))) {
                          const err153 = { instancePath: instancePath + "/revision", schemaPath: "#/anyOf/7/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                          if (vErrors === null) {
                            vErrors = [err153];
                          } else {
                            vErrors.push(err153);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err154 = { instancePath, schemaPath: "#/anyOf/7/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                      if (vErrors === null) {
                        vErrors = [err154];
                      } else {
                        vErrors.push(err154);
                      }
                      errors++;
                    }
                    var _valid0 = _errs151 === errors;
                    valid0 = valid0 || _valid0;
                    if (!valid0) {
                      const _errs168 = errors;
                      if (data && typeof data == "object" && !Array.isArray(data)) {
                        if (data.kind === void 0) {
                          const err155 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                          if (vErrors === null) {
                            vErrors = [err155];
                          } else {
                            vErrors.push(err155);
                          }
                          errors++;
                        }
                        if (data.name === void 0) {
                          const err156 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                          if (vErrors === null) {
                            vErrors = [err156];
                          } else {
                            vErrors.push(err156);
                          }
                          errors++;
                        }
                        if (data.root === void 0) {
                          const err157 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "root" }, message: "must have required property 'root'" };
                          if (vErrors === null) {
                            vErrors = [err157];
                          } else {
                            vErrors.push(err157);
                          }
                          errors++;
                        }
                        if (data.workers === void 0) {
                          const err158 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "workers" }, message: "must have required property 'workers'" };
                          if (vErrors === null) {
                            vErrors = [err158];
                          } else {
                            vErrors.push(err158);
                          }
                          errors++;
                        }
                        if (data.bindings === void 0) {
                          const err159 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "bindings" }, message: "must have required property 'bindings'" };
                          if (vErrors === null) {
                            vErrors = [err159];
                          } else {
                            vErrors.push(err159);
                          }
                          errors++;
                        }
                        for (const key13 in data) {
                          if (!(key13 === "kind" || key13 === "name" || key13 === "root" || key13 === "workers" || key13 === "bindings")) {
                            const err160 = { instancePath, schemaPath: "#/anyOf/8/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key13 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err160];
                            } else {
                              vErrors.push(err160);
                            }
                            errors++;
                          }
                        }
                        if (data.kind !== void 0) {
                          let data68 = data.kind;
                          if (typeof data68 !== "string") {
                            const err161 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/8/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err161];
                            } else {
                              vErrors.push(err161);
                            }
                            errors++;
                          }
                          if ("environment" !== data68) {
                            const err162 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/8/properties/kind/const", keyword: "const", params: { allowedValue: "environment" }, message: "must be equal to constant" };
                            if (vErrors === null) {
                              vErrors = [err162];
                            } else {
                              vErrors.push(err162);
                            }
                            errors++;
                          }
                        }
                        if (data.name !== void 0) {
                          if (typeof data.name !== "string") {
                            const err163 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/8/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err163];
                            } else {
                              vErrors.push(err163);
                            }
                            errors++;
                          }
                        }
                        if (data.root !== void 0) {
                          if (typeof data.root !== "string") {
                            const err164 = { instancePath: instancePath + "/root", schemaPath: "#/anyOf/8/properties/root/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err164];
                            } else {
                              vErrors.push(err164);
                            }
                            errors++;
                          }
                        }
                        if (data.workers !== void 0) {
                          let data71 = data.workers;
                          if (!(typeof data71 == "number" && isFinite(data71))) {
                            const err165 = { instancePath: instancePath + "/workers", schemaPath: "#/anyOf/8/properties/workers/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                            if (vErrors === null) {
                              vErrors = [err165];
                            } else {
                              vErrors.push(err165);
                            }
                            errors++;
                          }
                        }
                        if (data.bindings !== void 0) {
                          if (!validate12(data.bindings, { instancePath: instancePath + "/bindings", parentData: data, parentDataProperty: "bindings", rootData })) {
                            vErrors = vErrors === null ? validate12.errors : vErrors.concat(validate12.errors);
                            errors = vErrors.length;
                          }
                        }
                      } else {
                        const err166 = { instancePath, schemaPath: "#/anyOf/8/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err166];
                        } else {
                          vErrors.push(err166);
                        }
                        errors++;
                      }
                      var _valid0 = _errs168 === errors;
                      valid0 = valid0 || _valid0;
                    }
                  }
                }
              }
            }
          }
        }
      }
      if (!valid0) {
        const err167 = { instancePath, schemaPath: "#/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
        if (vErrors === null) {
          vErrors = [err167];
        } else {
          vErrors.push(err167);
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
export default require_SupervisionCommand_validator();
