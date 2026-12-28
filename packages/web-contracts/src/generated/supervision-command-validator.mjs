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
    var schema12 = { "anyOf": [{ "type": "object", "properties": { "kind": { "type": "string", "const": "control" }, "environmentId": { "type": "string" }, "goalId": { "type": "string" }, "delegationId": { "type": ["string", "null"] }, "revision": { "type": "number" }, "action": { "type": "string", "enum": ["pause", "resume", "cancel"] } }, "required": ["kind", "environmentId", "goalId", "delegationId", "revision", "action"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "original" }, "environmentId": { "type": "string" }, "proposalId": { "type": "string" }, "revision": { "type": "number" }, "goalId": { "type": "string" }, "goalRevision": { "type": "number" }, "choice": { "type": "string", "enum": ["continue", "cancel"] } }, "required": ["kind", "environmentId", "proposalId", "revision", "goalId", "goalRevision", "choice"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "proposal" }, "environmentId": { "type": "string" }, "proposalId": { "type": "string" }, "revision": { "type": "number" }, "approve": { "type": "boolean" } }, "required": ["kind", "environmentId", "proposalId", "revision", "approve"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "exploration" }, "environmentId": { "type": "string" }, "grantId": { "type": "string" }, "revision": { "type": "number" }, "approve": { "type": "boolean" } }, "required": ["kind", "environmentId", "grantId", "revision", "approve"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "draft" }, "environmentId": { "type": "string" }, "revision": { "type": "number" }, "brief": { "$ref": "#/definitions/SupervisionBrief" } }, "required": ["kind", "environmentId", "revision", "brief"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "ask" }, "environmentId": { "type": "string" }, "revision": { "type": "number" }, "message": { "type": "string" }, "messageId": { "type": "string" }, "topicId": { "type": "string" }, "goalId": { "type": "string" }, "revise": { "type": "object", "properties": { "id": { "type": "string" }, "revision": { "type": "number" } }, "required": ["id", "revision"], "additionalProperties": false } }, "required": ["kind", "environmentId", "revision", "message"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "confirm" }, "environmentId": { "type": "string" }, "revision": { "type": "number" }, "requestId": { "type": "string" }, "brief": { "$ref": "#/definitions/SupervisionBrief" } }, "required": ["kind", "environmentId", "revision", "requestId", "brief"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "answer" }, "environmentId": { "type": "string" }, "goalId": { "type": "string" }, "decisionId": { "type": "string" }, "revision": { "type": "number" }, "approve": { "type": "boolean" } }, "required": ["kind", "environmentId", "goalId", "decisionId", "revision", "approve"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "connection" }, "protocol": { "type": "string", "const": "responses" }, "label": { "type": "string" }, "endpoint": { "type": "string" }, "secret": { "type": "string" }, "id": { "type": "string" }, "revision": { "type": "number" } }, "required": ["kind", "protocol", "label", "endpoint", "secret"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "models" }, "id": { "type": "string" }, "previous": { "$ref": "#/definitions/SupervisionRoles" }, "bindings": { "$ref": "#/definitions/SupervisionRoles" } }, "required": ["kind", "id", "previous", "bindings"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "environment" }, "name": { "type": "string" }, "root": { "type": "string" }, "workers": { "type": "number" }, "bindings": { "$ref": "#/definitions/SupervisionRoles" } }, "required": ["kind", "name", "root", "workers", "bindings"], "additionalProperties": false }], "description": "Desktop \u7BA1\u7406\u547D\u4EE4\uFF1B\u53EA\u6709\u5199\u5165\u8FDE\u63A5\u65F6\u63A5\u6536\u79D8\u5BC6\uFF0C\u8BFB\u53D6\u6295\u5F71\u6C38\u4E0D\u56DE\u4F20\u3002" };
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
          if (data.goalId === void 0) {
            const err20 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
            if (vErrors === null) {
              vErrors = [err20];
            } else {
              vErrors.push(err20);
            }
            errors++;
          }
          if (data.goalRevision === void 0) {
            const err21 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "goalRevision" }, message: "must have required property 'goalRevision'" };
            if (vErrors === null) {
              vErrors = [err21];
            } else {
              vErrors.push(err21);
            }
            errors++;
          }
          if (data.choice === void 0) {
            const err22 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "choice" }, message: "must have required property 'choice'" };
            if (vErrors === null) {
              vErrors = [err22];
            } else {
              vErrors.push(err22);
            }
            errors++;
          }
          for (const key1 in data) {
            if (!(key1 === "kind" || key1 === "environmentId" || key1 === "proposalId" || key1 === "revision" || key1 === "goalId" || key1 === "goalRevision" || key1 === "choice")) {
              const err23 = { instancePath, schemaPath: "#/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
              if (vErrors === null) {
                vErrors = [err23];
              } else {
                vErrors.push(err23);
              }
              errors++;
            }
          }
          if (data.kind !== void 0) {
            let data6 = data.kind;
            if (typeof data6 !== "string") {
              const err24 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/1/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err24];
              } else {
                vErrors.push(err24);
              }
              errors++;
            }
            if ("original" !== data6) {
              const err25 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/1/properties/kind/const", keyword: "const", params: { allowedValue: "original" }, message: "must be equal to constant" };
              if (vErrors === null) {
                vErrors = [err25];
              } else {
                vErrors.push(err25);
              }
              errors++;
            }
          }
          if (data.environmentId !== void 0) {
            if (typeof data.environmentId !== "string") {
              const err26 = { instancePath: instancePath + "/environmentId", schemaPath: "#/anyOf/1/properties/environmentId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err26];
              } else {
                vErrors.push(err26);
              }
              errors++;
            }
          }
          if (data.proposalId !== void 0) {
            if (typeof data.proposalId !== "string") {
              const err27 = { instancePath: instancePath + "/proposalId", schemaPath: "#/anyOf/1/properties/proposalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err27];
              } else {
                vErrors.push(err27);
              }
              errors++;
            }
          }
          if (data.revision !== void 0) {
            let data9 = data.revision;
            if (!(typeof data9 == "number" && isFinite(data9))) {
              const err28 = { instancePath: instancePath + "/revision", schemaPath: "#/anyOf/1/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
              if (vErrors === null) {
                vErrors = [err28];
              } else {
                vErrors.push(err28);
              }
              errors++;
            }
          }
          if (data.goalId !== void 0) {
            if (typeof data.goalId !== "string") {
              const err29 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/1/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err29];
              } else {
                vErrors.push(err29);
              }
              errors++;
            }
          }
          if (data.goalRevision !== void 0) {
            let data11 = data.goalRevision;
            if (!(typeof data11 == "number" && isFinite(data11))) {
              const err30 = { instancePath: instancePath + "/goalRevision", schemaPath: "#/anyOf/1/properties/goalRevision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
              if (vErrors === null) {
                vErrors = [err30];
              } else {
                vErrors.push(err30);
              }
              errors++;
            }
          }
          if (data.choice !== void 0) {
            let data12 = data.choice;
            if (typeof data12 !== "string") {
              const err31 = { instancePath: instancePath + "/choice", schemaPath: "#/anyOf/1/properties/choice/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err31];
              } else {
                vErrors.push(err31);
              }
              errors++;
            }
            if (!(data12 === "continue" || data12 === "cancel")) {
              const err32 = { instancePath: instancePath + "/choice", schemaPath: "#/anyOf/1/properties/choice/enum", keyword: "enum", params: { allowedValues: schema12.anyOf[1].properties.choice.enum }, message: "must be equal to one of the allowed values" };
              if (vErrors === null) {
                vErrors = [err32];
              } else {
                vErrors.push(err32);
              }
              errors++;
            }
          }
        } else {
          const err33 = { instancePath, schemaPath: "#/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err33];
          } else {
            vErrors.push(err33);
          }
          errors++;
        }
        var _valid0 = _errs16 === errors;
        valid0 = valid0 || _valid0;
        if (!valid0) {
          const _errs33 = errors;
          if (data && typeof data == "object" && !Array.isArray(data)) {
            if (data.kind === void 0) {
              const err34 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
              if (vErrors === null) {
                vErrors = [err34];
              } else {
                vErrors.push(err34);
              }
              errors++;
            }
            if (data.environmentId === void 0) {
              const err35 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "environmentId" }, message: "must have required property 'environmentId'" };
              if (vErrors === null) {
                vErrors = [err35];
              } else {
                vErrors.push(err35);
              }
              errors++;
            }
            if (data.proposalId === void 0) {
              const err36 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "proposalId" }, message: "must have required property 'proposalId'" };
              if (vErrors === null) {
                vErrors = [err36];
              } else {
                vErrors.push(err36);
              }
              errors++;
            }
            if (data.revision === void 0) {
              const err37 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
              if (vErrors === null) {
                vErrors = [err37];
              } else {
                vErrors.push(err37);
              }
              errors++;
            }
            if (data.approve === void 0) {
              const err38 = { instancePath, schemaPath: "#/anyOf/2/required", keyword: "required", params: { missingProperty: "approve" }, message: "must have required property 'approve'" };
              if (vErrors === null) {
                vErrors = [err38];
              } else {
                vErrors.push(err38);
              }
              errors++;
            }
            for (const key2 in data) {
              if (!(key2 === "kind" || key2 === "environmentId" || key2 === "proposalId" || key2 === "revision" || key2 === "approve")) {
                const err39 = { instancePath, schemaPath: "#/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err39];
                } else {
                  vErrors.push(err39);
                }
                errors++;
              }
            }
            if (data.kind !== void 0) {
              let data13 = data.kind;
              if (typeof data13 !== "string") {
                const err40 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/2/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err40];
                } else {
                  vErrors.push(err40);
                }
                errors++;
              }
              if ("proposal" !== data13) {
                const err41 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/2/properties/kind/const", keyword: "const", params: { allowedValue: "proposal" }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err41];
                } else {
                  vErrors.push(err41);
                }
                errors++;
              }
            }
            if (data.environmentId !== void 0) {
              if (typeof data.environmentId !== "string") {
                const err42 = { instancePath: instancePath + "/environmentId", schemaPath: "#/anyOf/2/properties/environmentId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err42];
                } else {
                  vErrors.push(err42);
                }
                errors++;
              }
            }
            if (data.proposalId !== void 0) {
              if (typeof data.proposalId !== "string") {
                const err43 = { instancePath: instancePath + "/proposalId", schemaPath: "#/anyOf/2/properties/proposalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err43];
                } else {
                  vErrors.push(err43);
                }
                errors++;
              }
            }
            if (data.revision !== void 0) {
              let data16 = data.revision;
              if (!(typeof data16 == "number" && isFinite(data16))) {
                const err44 = { instancePath: instancePath + "/revision", schemaPath: "#/anyOf/2/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err44];
                } else {
                  vErrors.push(err44);
                }
                errors++;
              }
            }
            if (data.approve !== void 0) {
              if (typeof data.approve !== "boolean") {
                const err45 = { instancePath: instancePath + "/approve", schemaPath: "#/anyOf/2/properties/approve/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                if (vErrors === null) {
                  vErrors = [err45];
                } else {
                  vErrors.push(err45);
                }
                errors++;
              }
            }
          } else {
            const err46 = { instancePath, schemaPath: "#/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err46];
            } else {
              vErrors.push(err46);
            }
            errors++;
          }
          var _valid0 = _errs33 === errors;
          valid0 = valid0 || _valid0;
          if (!valid0) {
            const _errs46 = errors;
            if (data && typeof data == "object" && !Array.isArray(data)) {
              if (data.kind === void 0) {
                const err47 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                if (vErrors === null) {
                  vErrors = [err47];
                } else {
                  vErrors.push(err47);
                }
                errors++;
              }
              if (data.environmentId === void 0) {
                const err48 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "environmentId" }, message: "must have required property 'environmentId'" };
                if (vErrors === null) {
                  vErrors = [err48];
                } else {
                  vErrors.push(err48);
                }
                errors++;
              }
              if (data.grantId === void 0) {
                const err49 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "grantId" }, message: "must have required property 'grantId'" };
                if (vErrors === null) {
                  vErrors = [err49];
                } else {
                  vErrors.push(err49);
                }
                errors++;
              }
              if (data.revision === void 0) {
                const err50 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
                if (vErrors === null) {
                  vErrors = [err50];
                } else {
                  vErrors.push(err50);
                }
                errors++;
              }
              if (data.approve === void 0) {
                const err51 = { instancePath, schemaPath: "#/anyOf/3/required", keyword: "required", params: { missingProperty: "approve" }, message: "must have required property 'approve'" };
                if (vErrors === null) {
                  vErrors = [err51];
                } else {
                  vErrors.push(err51);
                }
                errors++;
              }
              for (const key3 in data) {
                if (!(key3 === "kind" || key3 === "environmentId" || key3 === "grantId" || key3 === "revision" || key3 === "approve")) {
                  const err52 = { instancePath, schemaPath: "#/anyOf/3/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err52];
                  } else {
                    vErrors.push(err52);
                  }
                  errors++;
                }
              }
              if (data.kind !== void 0) {
                let data18 = data.kind;
                if (typeof data18 !== "string") {
                  const err53 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/3/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err53];
                  } else {
                    vErrors.push(err53);
                  }
                  errors++;
                }
                if ("exploration" !== data18) {
                  const err54 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/3/properties/kind/const", keyword: "const", params: { allowedValue: "exploration" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err54];
                  } else {
                    vErrors.push(err54);
                  }
                  errors++;
                }
              }
              if (data.environmentId !== void 0) {
                if (typeof data.environmentId !== "string") {
                  const err55 = { instancePath: instancePath + "/environmentId", schemaPath: "#/anyOf/3/properties/environmentId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err55];
                  } else {
                    vErrors.push(err55);
                  }
                  errors++;
                }
              }
              if (data.grantId !== void 0) {
                if (typeof data.grantId !== "string") {
                  const err56 = { instancePath: instancePath + "/grantId", schemaPath: "#/anyOf/3/properties/grantId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err56];
                  } else {
                    vErrors.push(err56);
                  }
                  errors++;
                }
              }
              if (data.revision !== void 0) {
                let data21 = data.revision;
                if (!(typeof data21 == "number" && isFinite(data21))) {
                  const err57 = { instancePath: instancePath + "/revision", schemaPath: "#/anyOf/3/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                  if (vErrors === null) {
                    vErrors = [err57];
                  } else {
                    vErrors.push(err57);
                  }
                  errors++;
                }
              }
              if (data.approve !== void 0) {
                if (typeof data.approve !== "boolean") {
                  const err58 = { instancePath: instancePath + "/approve", schemaPath: "#/anyOf/3/properties/approve/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                  if (vErrors === null) {
                    vErrors = [err58];
                  } else {
                    vErrors.push(err58);
                  }
                  errors++;
                }
              }
            } else {
              const err59 = { instancePath, schemaPath: "#/anyOf/3/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err59];
              } else {
                vErrors.push(err59);
              }
              errors++;
            }
            var _valid0 = _errs46 === errors;
            valid0 = valid0 || _valid0;
            if (!valid0) {
              const _errs59 = errors;
              if (data && typeof data == "object" && !Array.isArray(data)) {
                if (data.kind === void 0) {
                  const err60 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                  if (vErrors === null) {
                    vErrors = [err60];
                  } else {
                    vErrors.push(err60);
                  }
                  errors++;
                }
                if (data.environmentId === void 0) {
                  const err61 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "environmentId" }, message: "must have required property 'environmentId'" };
                  if (vErrors === null) {
                    vErrors = [err61];
                  } else {
                    vErrors.push(err61);
                  }
                  errors++;
                }
                if (data.revision === void 0) {
                  const err62 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
                  if (vErrors === null) {
                    vErrors = [err62];
                  } else {
                    vErrors.push(err62);
                  }
                  errors++;
                }
                if (data.brief === void 0) {
                  const err63 = { instancePath, schemaPath: "#/anyOf/4/required", keyword: "required", params: { missingProperty: "brief" }, message: "must have required property 'brief'" };
                  if (vErrors === null) {
                    vErrors = [err63];
                  } else {
                    vErrors.push(err63);
                  }
                  errors++;
                }
                for (const key4 in data) {
                  if (!(key4 === "kind" || key4 === "environmentId" || key4 === "revision" || key4 === "brief")) {
                    const err64 = { instancePath, schemaPath: "#/anyOf/4/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key4 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err64];
                    } else {
                      vErrors.push(err64);
                    }
                    errors++;
                  }
                }
                if (data.kind !== void 0) {
                  let data23 = data.kind;
                  if (typeof data23 !== "string") {
                    const err65 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/4/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err65];
                    } else {
                      vErrors.push(err65);
                    }
                    errors++;
                  }
                  if ("draft" !== data23) {
                    const err66 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/4/properties/kind/const", keyword: "const", params: { allowedValue: "draft" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err66];
                    } else {
                      vErrors.push(err66);
                    }
                    errors++;
                  }
                }
                if (data.environmentId !== void 0) {
                  if (typeof data.environmentId !== "string") {
                    const err67 = { instancePath: instancePath + "/environmentId", schemaPath: "#/anyOf/4/properties/environmentId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err67];
                    } else {
                      vErrors.push(err67);
                    }
                    errors++;
                  }
                }
                if (data.revision !== void 0) {
                  let data25 = data.revision;
                  if (!(typeof data25 == "number" && isFinite(data25))) {
                    const err68 = { instancePath: instancePath + "/revision", schemaPath: "#/anyOf/4/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err68];
                    } else {
                      vErrors.push(err68);
                    }
                    errors++;
                  }
                }
                if (data.brief !== void 0) {
                  let data26 = data.brief;
                  if (data26 && typeof data26 == "object" && !Array.isArray(data26)) {
                    if (data26.objective === void 0) {
                      const err69 = { instancePath: instancePath + "/brief", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "objective" }, message: "must have required property 'objective'" };
                      if (vErrors === null) {
                        vErrors = [err69];
                      } else {
                        vErrors.push(err69);
                      }
                      errors++;
                    }
                    if (data26.files === void 0) {
                      const err70 = { instancePath: instancePath + "/brief", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "files" }, message: "must have required property 'files'" };
                      if (vErrors === null) {
                        vErrors = [err70];
                      } else {
                        vErrors.push(err70);
                      }
                      errors++;
                    }
                    if (data26.maxTurns === void 0) {
                      const err71 = { instancePath: instancePath + "/brief", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "maxTurns" }, message: "must have required property 'maxTurns'" };
                      if (vErrors === null) {
                        vErrors = [err71];
                      } else {
                        vErrors.push(err71);
                      }
                      errors++;
                    }
                    if (data26.checks === void 0) {
                      const err72 = { instancePath: instancePath + "/brief", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "checks" }, message: "must have required property 'checks'" };
                      if (vErrors === null) {
                        vErrors = [err72];
                      } else {
                        vErrors.push(err72);
                      }
                      errors++;
                    }
                    for (const key5 in data26) {
                      if (!(key5 === "objective" || key5 === "files" || key5 === "maxTurns" || key5 === "checks")) {
                        const err73 = { instancePath: instancePath + "/brief", schemaPath: "#/definitions/SupervisionBrief/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key5 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err73];
                        } else {
                          vErrors.push(err73);
                        }
                        errors++;
                      }
                    }
                    if (data26.objective !== void 0) {
                      if (typeof data26.objective !== "string") {
                        const err74 = { instancePath: instancePath + "/brief/objective", schemaPath: "#/definitions/SupervisionBrief/properties/objective/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err74];
                        } else {
                          vErrors.push(err74);
                        }
                        errors++;
                      }
                    }
                    if (data26.files !== void 0) {
                      let data28 = data26.files;
                      if (Array.isArray(data28)) {
                        const len0 = data28.length;
                        for (let i0 = 0; i0 < len0; i0++) {
                          if (typeof data28[i0] !== "string") {
                            const err75 = { instancePath: instancePath + "/brief/files/" + i0, schemaPath: "#/definitions/SupervisionBrief/properties/files/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err75];
                            } else {
                              vErrors.push(err75);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err76 = { instancePath: instancePath + "/brief/files", schemaPath: "#/definitions/SupervisionBrief/properties/files/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                        if (vErrors === null) {
                          vErrors = [err76];
                        } else {
                          vErrors.push(err76);
                        }
                        errors++;
                      }
                    }
                    if (data26.maxTurns !== void 0) {
                      let data30 = data26.maxTurns;
                      if (!(typeof data30 == "number" && isFinite(data30))) {
                        const err77 = { instancePath: instancePath + "/brief/maxTurns", schemaPath: "#/definitions/SupervisionBrief/properties/maxTurns/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                        if (vErrors === null) {
                          vErrors = [err77];
                        } else {
                          vErrors.push(err77);
                        }
                        errors++;
                      }
                    }
                    if (data26.checks !== void 0) {
                      let data31 = data26.checks;
                      if (Array.isArray(data31)) {
                        const len1 = data31.length;
                        for (let i1 = 0; i1 < len1; i1++) {
                          let data32 = data31[i1];
                          if (data32 && typeof data32 == "object" && !Array.isArray(data32)) {
                            if (data32.criterion === void 0) {
                              const err78 = { instancePath: instancePath + "/brief/checks/" + i1, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "criterion" }, message: "must have required property 'criterion'" };
                              if (vErrors === null) {
                                vErrors = [err78];
                              } else {
                                vErrors.push(err78);
                              }
                              errors++;
                            }
                            if (data32.executable === void 0) {
                              const err79 = { instancePath: instancePath + "/brief/checks/" + i1, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "executable" }, message: "must have required property 'executable'" };
                              if (vErrors === null) {
                                vErrors = [err79];
                              } else {
                                vErrors.push(err79);
                              }
                              errors++;
                            }
                            if (data32.args === void 0) {
                              const err80 = { instancePath: instancePath + "/brief/checks/" + i1, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "args" }, message: "must have required property 'args'" };
                              if (vErrors === null) {
                                vErrors = [err80];
                              } else {
                                vErrors.push(err80);
                              }
                              errors++;
                            }
                            for (const key6 in data32) {
                              if (!(key6 === "criterion" || key6 === "executable" || key6 === "args")) {
                                const err81 = { instancePath: instancePath + "/brief/checks/" + i1, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key6 }, message: "must NOT have additional properties" };
                                if (vErrors === null) {
                                  vErrors = [err81];
                                } else {
                                  vErrors.push(err81);
                                }
                                errors++;
                              }
                            }
                            if (data32.criterion !== void 0) {
                              if (typeof data32.criterion !== "string") {
                                const err82 = { instancePath: instancePath + "/brief/checks/" + i1 + "/criterion", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/criterion/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err82];
                                } else {
                                  vErrors.push(err82);
                                }
                                errors++;
                              }
                            }
                            if (data32.executable !== void 0) {
                              if (typeof data32.executable !== "string") {
                                const err83 = { instancePath: instancePath + "/brief/checks/" + i1 + "/executable", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/executable/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err83];
                                } else {
                                  vErrors.push(err83);
                                }
                                errors++;
                              }
                            }
                            if (data32.args !== void 0) {
                              let data35 = data32.args;
                              if (Array.isArray(data35)) {
                                const len2 = data35.length;
                                for (let i2 = 0; i2 < len2; i2++) {
                                  if (typeof data35[i2] !== "string") {
                                    const err84 = { instancePath: instancePath + "/brief/checks/" + i1 + "/args/" + i2, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/args/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err84];
                                    } else {
                                      vErrors.push(err84);
                                    }
                                    errors++;
                                  }
                                }
                              } else {
                                const err85 = { instancePath: instancePath + "/brief/checks/" + i1 + "/args", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/args/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                                if (vErrors === null) {
                                  vErrors = [err85];
                                } else {
                                  vErrors.push(err85);
                                }
                                errors++;
                              }
                            }
                          } else {
                            const err86 = { instancePath: instancePath + "/brief/checks/" + i1, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                            if (vErrors === null) {
                              vErrors = [err86];
                            } else {
                              vErrors.push(err86);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err87 = { instancePath: instancePath + "/brief/checks", schemaPath: "#/definitions/SupervisionBrief/properties/checks/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                        if (vErrors === null) {
                          vErrors = [err87];
                        } else {
                          vErrors.push(err87);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err88 = { instancePath: instancePath + "/brief", schemaPath: "#/definitions/SupervisionBrief/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err88];
                    } else {
                      vErrors.push(err88);
                    }
                    errors++;
                  }
                }
              } else {
                const err89 = { instancePath, schemaPath: "#/anyOf/4/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err89];
                } else {
                  vErrors.push(err89);
                }
                errors++;
              }
              var _valid0 = _errs59 === errors;
              valid0 = valid0 || _valid0;
              if (!valid0) {
                const _errs93 = errors;
                if (data && typeof data == "object" && !Array.isArray(data)) {
                  if (data.kind === void 0) {
                    const err90 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                    if (vErrors === null) {
                      vErrors = [err90];
                    } else {
                      vErrors.push(err90);
                    }
                    errors++;
                  }
                  if (data.environmentId === void 0) {
                    const err91 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "environmentId" }, message: "must have required property 'environmentId'" };
                    if (vErrors === null) {
                      vErrors = [err91];
                    } else {
                      vErrors.push(err91);
                    }
                    errors++;
                  }
                  if (data.revision === void 0) {
                    const err92 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
                    if (vErrors === null) {
                      vErrors = [err92];
                    } else {
                      vErrors.push(err92);
                    }
                    errors++;
                  }
                  if (data.message === void 0) {
                    const err93 = { instancePath, schemaPath: "#/anyOf/5/required", keyword: "required", params: { missingProperty: "message" }, message: "must have required property 'message'" };
                    if (vErrors === null) {
                      vErrors = [err93];
                    } else {
                      vErrors.push(err93);
                    }
                    errors++;
                  }
                  for (const key7 in data) {
                    if (!(key7 === "kind" || key7 === "environmentId" || key7 === "revision" || key7 === "message" || key7 === "messageId" || key7 === "topicId" || key7 === "goalId" || key7 === "revise")) {
                      const err94 = { instancePath, schemaPath: "#/anyOf/5/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key7 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err94];
                      } else {
                        vErrors.push(err94);
                      }
                      errors++;
                    }
                  }
                  if (data.kind !== void 0) {
                    let data37 = data.kind;
                    if (typeof data37 !== "string") {
                      const err95 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/5/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err95];
                      } else {
                        vErrors.push(err95);
                      }
                      errors++;
                    }
                    if ("ask" !== data37) {
                      const err96 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/5/properties/kind/const", keyword: "const", params: { allowedValue: "ask" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err96];
                      } else {
                        vErrors.push(err96);
                      }
                      errors++;
                    }
                  }
                  if (data.environmentId !== void 0) {
                    if (typeof data.environmentId !== "string") {
                      const err97 = { instancePath: instancePath + "/environmentId", schemaPath: "#/anyOf/5/properties/environmentId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err97];
                      } else {
                        vErrors.push(err97);
                      }
                      errors++;
                    }
                  }
                  if (data.revision !== void 0) {
                    let data39 = data.revision;
                    if (!(typeof data39 == "number" && isFinite(data39))) {
                      const err98 = { instancePath: instancePath + "/revision", schemaPath: "#/anyOf/5/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                      if (vErrors === null) {
                        vErrors = [err98];
                      } else {
                        vErrors.push(err98);
                      }
                      errors++;
                    }
                  }
                  if (data.message !== void 0) {
                    if (typeof data.message !== "string") {
                      const err99 = { instancePath: instancePath + "/message", schemaPath: "#/anyOf/5/properties/message/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err99];
                      } else {
                        vErrors.push(err99);
                      }
                      errors++;
                    }
                  }
                  if (data.messageId !== void 0) {
                    if (typeof data.messageId !== "string") {
                      const err100 = { instancePath: instancePath + "/messageId", schemaPath: "#/anyOf/5/properties/messageId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err100];
                      } else {
                        vErrors.push(err100);
                      }
                      errors++;
                    }
                  }
                  if (data.topicId !== void 0) {
                    if (typeof data.topicId !== "string") {
                      const err101 = { instancePath: instancePath + "/topicId", schemaPath: "#/anyOf/5/properties/topicId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err101];
                      } else {
                        vErrors.push(err101);
                      }
                      errors++;
                    }
                  }
                  if (data.goalId !== void 0) {
                    if (typeof data.goalId !== "string") {
                      const err102 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/5/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err102];
                      } else {
                        vErrors.push(err102);
                      }
                      errors++;
                    }
                  }
                  if (data.revise !== void 0) {
                    let data44 = data.revise;
                    if (data44 && typeof data44 == "object" && !Array.isArray(data44)) {
                      if (data44.id === void 0) {
                        const err103 = { instancePath: instancePath + "/revise", schemaPath: "#/anyOf/5/properties/revise/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                        if (vErrors === null) {
                          vErrors = [err103];
                        } else {
                          vErrors.push(err103);
                        }
                        errors++;
                      }
                      if (data44.revision === void 0) {
                        const err104 = { instancePath: instancePath + "/revise", schemaPath: "#/anyOf/5/properties/revise/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
                        if (vErrors === null) {
                          vErrors = [err104];
                        } else {
                          vErrors.push(err104);
                        }
                        errors++;
                      }
                      for (const key8 in data44) {
                        if (!(key8 === "id" || key8 === "revision")) {
                          const err105 = { instancePath: instancePath + "/revise", schemaPath: "#/anyOf/5/properties/revise/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key8 }, message: "must NOT have additional properties" };
                          if (vErrors === null) {
                            vErrors = [err105];
                          } else {
                            vErrors.push(err105);
                          }
                          errors++;
                        }
                      }
                      if (data44.id !== void 0) {
                        if (typeof data44.id !== "string") {
                          const err106 = { instancePath: instancePath + "/revise/id", schemaPath: "#/anyOf/5/properties/revise/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err106];
                          } else {
                            vErrors.push(err106);
                          }
                          errors++;
                        }
                      }
                      if (data44.revision !== void 0) {
                        let data46 = data44.revision;
                        if (!(typeof data46 == "number" && isFinite(data46))) {
                          const err107 = { instancePath: instancePath + "/revise/revision", schemaPath: "#/anyOf/5/properties/revise/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                          if (vErrors === null) {
                            vErrors = [err107];
                          } else {
                            vErrors.push(err107);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err108 = { instancePath: instancePath + "/revise", schemaPath: "#/anyOf/5/properties/revise/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                      if (vErrors === null) {
                        vErrors = [err108];
                      } else {
                        vErrors.push(err108);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err109 = { instancePath, schemaPath: "#/anyOf/5/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err109];
                  } else {
                    vErrors.push(err109);
                  }
                  errors++;
                }
                var _valid0 = _errs93 === errors;
                valid0 = valid0 || _valid0;
                if (!valid0) {
                  const _errs117 = errors;
                  if (data && typeof data == "object" && !Array.isArray(data)) {
                    if (data.kind === void 0) {
                      const err110 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                      if (vErrors === null) {
                        vErrors = [err110];
                      } else {
                        vErrors.push(err110);
                      }
                      errors++;
                    }
                    if (data.environmentId === void 0) {
                      const err111 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "environmentId" }, message: "must have required property 'environmentId'" };
                      if (vErrors === null) {
                        vErrors = [err111];
                      } else {
                        vErrors.push(err111);
                      }
                      errors++;
                    }
                    if (data.revision === void 0) {
                      const err112 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
                      if (vErrors === null) {
                        vErrors = [err112];
                      } else {
                        vErrors.push(err112);
                      }
                      errors++;
                    }
                    if (data.requestId === void 0) {
                      const err113 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "requestId" }, message: "must have required property 'requestId'" };
                      if (vErrors === null) {
                        vErrors = [err113];
                      } else {
                        vErrors.push(err113);
                      }
                      errors++;
                    }
                    if (data.brief === void 0) {
                      const err114 = { instancePath, schemaPath: "#/anyOf/6/required", keyword: "required", params: { missingProperty: "brief" }, message: "must have required property 'brief'" };
                      if (vErrors === null) {
                        vErrors = [err114];
                      } else {
                        vErrors.push(err114);
                      }
                      errors++;
                    }
                    for (const key9 in data) {
                      if (!(key9 === "kind" || key9 === "environmentId" || key9 === "revision" || key9 === "requestId" || key9 === "brief")) {
                        const err115 = { instancePath, schemaPath: "#/anyOf/6/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key9 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err115];
                        } else {
                          vErrors.push(err115);
                        }
                        errors++;
                      }
                    }
                    if (data.kind !== void 0) {
                      let data47 = data.kind;
                      if (typeof data47 !== "string") {
                        const err116 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/6/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err116];
                        } else {
                          vErrors.push(err116);
                        }
                        errors++;
                      }
                      if ("confirm" !== data47) {
                        const err117 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/6/properties/kind/const", keyword: "const", params: { allowedValue: "confirm" }, message: "must be equal to constant" };
                        if (vErrors === null) {
                          vErrors = [err117];
                        } else {
                          vErrors.push(err117);
                        }
                        errors++;
                      }
                    }
                    if (data.environmentId !== void 0) {
                      if (typeof data.environmentId !== "string") {
                        const err118 = { instancePath: instancePath + "/environmentId", schemaPath: "#/anyOf/6/properties/environmentId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err118];
                        } else {
                          vErrors.push(err118);
                        }
                        errors++;
                      }
                    }
                    if (data.revision !== void 0) {
                      let data49 = data.revision;
                      if (!(typeof data49 == "number" && isFinite(data49))) {
                        const err119 = { instancePath: instancePath + "/revision", schemaPath: "#/anyOf/6/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                        if (vErrors === null) {
                          vErrors = [err119];
                        } else {
                          vErrors.push(err119);
                        }
                        errors++;
                      }
                    }
                    if (data.requestId !== void 0) {
                      if (typeof data.requestId !== "string") {
                        const err120 = { instancePath: instancePath + "/requestId", schemaPath: "#/anyOf/6/properties/requestId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err120];
                        } else {
                          vErrors.push(err120);
                        }
                        errors++;
                      }
                    }
                    if (data.brief !== void 0) {
                      let data51 = data.brief;
                      if (data51 && typeof data51 == "object" && !Array.isArray(data51)) {
                        if (data51.objective === void 0) {
                          const err121 = { instancePath: instancePath + "/brief", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "objective" }, message: "must have required property 'objective'" };
                          if (vErrors === null) {
                            vErrors = [err121];
                          } else {
                            vErrors.push(err121);
                          }
                          errors++;
                        }
                        if (data51.files === void 0) {
                          const err122 = { instancePath: instancePath + "/brief", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "files" }, message: "must have required property 'files'" };
                          if (vErrors === null) {
                            vErrors = [err122];
                          } else {
                            vErrors.push(err122);
                          }
                          errors++;
                        }
                        if (data51.maxTurns === void 0) {
                          const err123 = { instancePath: instancePath + "/brief", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "maxTurns" }, message: "must have required property 'maxTurns'" };
                          if (vErrors === null) {
                            vErrors = [err123];
                          } else {
                            vErrors.push(err123);
                          }
                          errors++;
                        }
                        if (data51.checks === void 0) {
                          const err124 = { instancePath: instancePath + "/brief", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "checks" }, message: "must have required property 'checks'" };
                          if (vErrors === null) {
                            vErrors = [err124];
                          } else {
                            vErrors.push(err124);
                          }
                          errors++;
                        }
                        for (const key10 in data51) {
                          if (!(key10 === "objective" || key10 === "files" || key10 === "maxTurns" || key10 === "checks")) {
                            const err125 = { instancePath: instancePath + "/brief", schemaPath: "#/definitions/SupervisionBrief/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key10 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err125];
                            } else {
                              vErrors.push(err125);
                            }
                            errors++;
                          }
                        }
                        if (data51.objective !== void 0) {
                          if (typeof data51.objective !== "string") {
                            const err126 = { instancePath: instancePath + "/brief/objective", schemaPath: "#/definitions/SupervisionBrief/properties/objective/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err126];
                            } else {
                              vErrors.push(err126);
                            }
                            errors++;
                          }
                        }
                        if (data51.files !== void 0) {
                          let data53 = data51.files;
                          if (Array.isArray(data53)) {
                            const len3 = data53.length;
                            for (let i3 = 0; i3 < len3; i3++) {
                              if (typeof data53[i3] !== "string") {
                                const err127 = { instancePath: instancePath + "/brief/files/" + i3, schemaPath: "#/definitions/SupervisionBrief/properties/files/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err127];
                                } else {
                                  vErrors.push(err127);
                                }
                                errors++;
                              }
                            }
                          } else {
                            const err128 = { instancePath: instancePath + "/brief/files", schemaPath: "#/definitions/SupervisionBrief/properties/files/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                            if (vErrors === null) {
                              vErrors = [err128];
                            } else {
                              vErrors.push(err128);
                            }
                            errors++;
                          }
                        }
                        if (data51.maxTurns !== void 0) {
                          let data55 = data51.maxTurns;
                          if (!(typeof data55 == "number" && isFinite(data55))) {
                            const err129 = { instancePath: instancePath + "/brief/maxTurns", schemaPath: "#/definitions/SupervisionBrief/properties/maxTurns/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                            if (vErrors === null) {
                              vErrors = [err129];
                            } else {
                              vErrors.push(err129);
                            }
                            errors++;
                          }
                        }
                        if (data51.checks !== void 0) {
                          let data56 = data51.checks;
                          if (Array.isArray(data56)) {
                            const len4 = data56.length;
                            for (let i4 = 0; i4 < len4; i4++) {
                              let data57 = data56[i4];
                              if (data57 && typeof data57 == "object" && !Array.isArray(data57)) {
                                if (data57.criterion === void 0) {
                                  const err130 = { instancePath: instancePath + "/brief/checks/" + i4, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "criterion" }, message: "must have required property 'criterion'" };
                                  if (vErrors === null) {
                                    vErrors = [err130];
                                  } else {
                                    vErrors.push(err130);
                                  }
                                  errors++;
                                }
                                if (data57.executable === void 0) {
                                  const err131 = { instancePath: instancePath + "/brief/checks/" + i4, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "executable" }, message: "must have required property 'executable'" };
                                  if (vErrors === null) {
                                    vErrors = [err131];
                                  } else {
                                    vErrors.push(err131);
                                  }
                                  errors++;
                                }
                                if (data57.args === void 0) {
                                  const err132 = { instancePath: instancePath + "/brief/checks/" + i4, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "args" }, message: "must have required property 'args'" };
                                  if (vErrors === null) {
                                    vErrors = [err132];
                                  } else {
                                    vErrors.push(err132);
                                  }
                                  errors++;
                                }
                                for (const key11 in data57) {
                                  if (!(key11 === "criterion" || key11 === "executable" || key11 === "args")) {
                                    const err133 = { instancePath: instancePath + "/brief/checks/" + i4, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key11 }, message: "must NOT have additional properties" };
                                    if (vErrors === null) {
                                      vErrors = [err133];
                                    } else {
                                      vErrors.push(err133);
                                    }
                                    errors++;
                                  }
                                }
                                if (data57.criterion !== void 0) {
                                  if (typeof data57.criterion !== "string") {
                                    const err134 = { instancePath: instancePath + "/brief/checks/" + i4 + "/criterion", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/criterion/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err134];
                                    } else {
                                      vErrors.push(err134);
                                    }
                                    errors++;
                                  }
                                }
                                if (data57.executable !== void 0) {
                                  if (typeof data57.executable !== "string") {
                                    const err135 = { instancePath: instancePath + "/brief/checks/" + i4 + "/executable", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/executable/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err135];
                                    } else {
                                      vErrors.push(err135);
                                    }
                                    errors++;
                                  }
                                }
                                if (data57.args !== void 0) {
                                  let data60 = data57.args;
                                  if (Array.isArray(data60)) {
                                    const len5 = data60.length;
                                    for (let i5 = 0; i5 < len5; i5++) {
                                      if (typeof data60[i5] !== "string") {
                                        const err136 = { instancePath: instancePath + "/brief/checks/" + i4 + "/args/" + i5, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/args/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                        if (vErrors === null) {
                                          vErrors = [err136];
                                        } else {
                                          vErrors.push(err136);
                                        }
                                        errors++;
                                      }
                                    }
                                  } else {
                                    const err137 = { instancePath: instancePath + "/brief/checks/" + i4 + "/args", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/args/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                                    if (vErrors === null) {
                                      vErrors = [err137];
                                    } else {
                                      vErrors.push(err137);
                                    }
                                    errors++;
                                  }
                                }
                              } else {
                                const err138 = { instancePath: instancePath + "/brief/checks/" + i4, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                if (vErrors === null) {
                                  vErrors = [err138];
                                } else {
                                  vErrors.push(err138);
                                }
                                errors++;
                              }
                            }
                          } else {
                            const err139 = { instancePath: instancePath + "/brief/checks", schemaPath: "#/definitions/SupervisionBrief/properties/checks/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                            if (vErrors === null) {
                              vErrors = [err139];
                            } else {
                              vErrors.push(err139);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err140 = { instancePath: instancePath + "/brief", schemaPath: "#/definitions/SupervisionBrief/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err140];
                        } else {
                          vErrors.push(err140);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err141 = { instancePath, schemaPath: "#/anyOf/6/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err141];
                    } else {
                      vErrors.push(err141);
                    }
                    errors++;
                  }
                  var _valid0 = _errs117 === errors;
                  valid0 = valid0 || _valid0;
                  if (!valid0) {
                    const _errs153 = errors;
                    if (data && typeof data == "object" && !Array.isArray(data)) {
                      if (data.kind === void 0) {
                        const err142 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                        if (vErrors === null) {
                          vErrors = [err142];
                        } else {
                          vErrors.push(err142);
                        }
                        errors++;
                      }
                      if (data.environmentId === void 0) {
                        const err143 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "environmentId" }, message: "must have required property 'environmentId'" };
                        if (vErrors === null) {
                          vErrors = [err143];
                        } else {
                          vErrors.push(err143);
                        }
                        errors++;
                      }
                      if (data.goalId === void 0) {
                        const err144 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
                        if (vErrors === null) {
                          vErrors = [err144];
                        } else {
                          vErrors.push(err144);
                        }
                        errors++;
                      }
                      if (data.decisionId === void 0) {
                        const err145 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "decisionId" }, message: "must have required property 'decisionId'" };
                        if (vErrors === null) {
                          vErrors = [err145];
                        } else {
                          vErrors.push(err145);
                        }
                        errors++;
                      }
                      if (data.revision === void 0) {
                        const err146 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
                        if (vErrors === null) {
                          vErrors = [err146];
                        } else {
                          vErrors.push(err146);
                        }
                        errors++;
                      }
                      if (data.approve === void 0) {
                        const err147 = { instancePath, schemaPath: "#/anyOf/7/required", keyword: "required", params: { missingProperty: "approve" }, message: "must have required property 'approve'" };
                        if (vErrors === null) {
                          vErrors = [err147];
                        } else {
                          vErrors.push(err147);
                        }
                        errors++;
                      }
                      for (const key12 in data) {
                        if (!(key12 === "kind" || key12 === "environmentId" || key12 === "goalId" || key12 === "decisionId" || key12 === "revision" || key12 === "approve")) {
                          const err148 = { instancePath, schemaPath: "#/anyOf/7/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key12 }, message: "must NOT have additional properties" };
                          if (vErrors === null) {
                            vErrors = [err148];
                          } else {
                            vErrors.push(err148);
                          }
                          errors++;
                        }
                      }
                      if (data.kind !== void 0) {
                        let data62 = data.kind;
                        if (typeof data62 !== "string") {
                          const err149 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/7/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err149];
                          } else {
                            vErrors.push(err149);
                          }
                          errors++;
                        }
                        if ("answer" !== data62) {
                          const err150 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/7/properties/kind/const", keyword: "const", params: { allowedValue: "answer" }, message: "must be equal to constant" };
                          if (vErrors === null) {
                            vErrors = [err150];
                          } else {
                            vErrors.push(err150);
                          }
                          errors++;
                        }
                      }
                      if (data.environmentId !== void 0) {
                        if (typeof data.environmentId !== "string") {
                          const err151 = { instancePath: instancePath + "/environmentId", schemaPath: "#/anyOf/7/properties/environmentId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err151];
                          } else {
                            vErrors.push(err151);
                          }
                          errors++;
                        }
                      }
                      if (data.goalId !== void 0) {
                        if (typeof data.goalId !== "string") {
                          const err152 = { instancePath: instancePath + "/goalId", schemaPath: "#/anyOf/7/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err152];
                          } else {
                            vErrors.push(err152);
                          }
                          errors++;
                        }
                      }
                      if (data.decisionId !== void 0) {
                        if (typeof data.decisionId !== "string") {
                          const err153 = { instancePath: instancePath + "/decisionId", schemaPath: "#/anyOf/7/properties/decisionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err153];
                          } else {
                            vErrors.push(err153);
                          }
                          errors++;
                        }
                      }
                      if (data.revision !== void 0) {
                        let data66 = data.revision;
                        if (!(typeof data66 == "number" && isFinite(data66))) {
                          const err154 = { instancePath: instancePath + "/revision", schemaPath: "#/anyOf/7/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                          if (vErrors === null) {
                            vErrors = [err154];
                          } else {
                            vErrors.push(err154);
                          }
                          errors++;
                        }
                      }
                      if (data.approve !== void 0) {
                        if (typeof data.approve !== "boolean") {
                          const err155 = { instancePath: instancePath + "/approve", schemaPath: "#/anyOf/7/properties/approve/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                          if (vErrors === null) {
                            vErrors = [err155];
                          } else {
                            vErrors.push(err155);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err156 = { instancePath, schemaPath: "#/anyOf/7/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                      if (vErrors === null) {
                        vErrors = [err156];
                      } else {
                        vErrors.push(err156);
                      }
                      errors++;
                    }
                    var _valid0 = _errs153 === errors;
                    valid0 = valid0 || _valid0;
                    if (!valid0) {
                      const _errs168 = errors;
                      if (data && typeof data == "object" && !Array.isArray(data)) {
                        if (data.kind === void 0) {
                          const err157 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                          if (vErrors === null) {
                            vErrors = [err157];
                          } else {
                            vErrors.push(err157);
                          }
                          errors++;
                        }
                        if (data.protocol === void 0) {
                          const err158 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "protocol" }, message: "must have required property 'protocol'" };
                          if (vErrors === null) {
                            vErrors = [err158];
                          } else {
                            vErrors.push(err158);
                          }
                          errors++;
                        }
                        if (data.label === void 0) {
                          const err159 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "label" }, message: "must have required property 'label'" };
                          if (vErrors === null) {
                            vErrors = [err159];
                          } else {
                            vErrors.push(err159);
                          }
                          errors++;
                        }
                        if (data.endpoint === void 0) {
                          const err160 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "endpoint" }, message: "must have required property 'endpoint'" };
                          if (vErrors === null) {
                            vErrors = [err160];
                          } else {
                            vErrors.push(err160);
                          }
                          errors++;
                        }
                        if (data.secret === void 0) {
                          const err161 = { instancePath, schemaPath: "#/anyOf/8/required", keyword: "required", params: { missingProperty: "secret" }, message: "must have required property 'secret'" };
                          if (vErrors === null) {
                            vErrors = [err161];
                          } else {
                            vErrors.push(err161);
                          }
                          errors++;
                        }
                        for (const key13 in data) {
                          if (!(key13 === "kind" || key13 === "protocol" || key13 === "label" || key13 === "endpoint" || key13 === "secret" || key13 === "id" || key13 === "revision")) {
                            const err162 = { instancePath, schemaPath: "#/anyOf/8/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key13 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err162];
                            } else {
                              vErrors.push(err162);
                            }
                            errors++;
                          }
                        }
                        if (data.kind !== void 0) {
                          let data68 = data.kind;
                          if (typeof data68 !== "string") {
                            const err163 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/8/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err163];
                            } else {
                              vErrors.push(err163);
                            }
                            errors++;
                          }
                          if ("connection" !== data68) {
                            const err164 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/8/properties/kind/const", keyword: "const", params: { allowedValue: "connection" }, message: "must be equal to constant" };
                            if (vErrors === null) {
                              vErrors = [err164];
                            } else {
                              vErrors.push(err164);
                            }
                            errors++;
                          }
                        }
                        if (data.protocol !== void 0) {
                          let data69 = data.protocol;
                          if (typeof data69 !== "string") {
                            const err165 = { instancePath: instancePath + "/protocol", schemaPath: "#/anyOf/8/properties/protocol/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err165];
                            } else {
                              vErrors.push(err165);
                            }
                            errors++;
                          }
                          if ("responses" !== data69) {
                            const err166 = { instancePath: instancePath + "/protocol", schemaPath: "#/anyOf/8/properties/protocol/const", keyword: "const", params: { allowedValue: "responses" }, message: "must be equal to constant" };
                            if (vErrors === null) {
                              vErrors = [err166];
                            } else {
                              vErrors.push(err166);
                            }
                            errors++;
                          }
                        }
                        if (data.label !== void 0) {
                          if (typeof data.label !== "string") {
                            const err167 = { instancePath: instancePath + "/label", schemaPath: "#/anyOf/8/properties/label/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err167];
                            } else {
                              vErrors.push(err167);
                            }
                            errors++;
                          }
                        }
                        if (data.endpoint !== void 0) {
                          if (typeof data.endpoint !== "string") {
                            const err168 = { instancePath: instancePath + "/endpoint", schemaPath: "#/anyOf/8/properties/endpoint/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err168];
                            } else {
                              vErrors.push(err168);
                            }
                            errors++;
                          }
                        }
                        if (data.secret !== void 0) {
                          if (typeof data.secret !== "string") {
                            const err169 = { instancePath: instancePath + "/secret", schemaPath: "#/anyOf/8/properties/secret/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err169];
                            } else {
                              vErrors.push(err169);
                            }
                            errors++;
                          }
                        }
                        if (data.id !== void 0) {
                          if (typeof data.id !== "string") {
                            const err170 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/8/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err170];
                            } else {
                              vErrors.push(err170);
                            }
                            errors++;
                          }
                        }
                        if (data.revision !== void 0) {
                          let data74 = data.revision;
                          if (!(typeof data74 == "number" && isFinite(data74))) {
                            const err171 = { instancePath: instancePath + "/revision", schemaPath: "#/anyOf/8/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                            if (vErrors === null) {
                              vErrors = [err171];
                            } else {
                              vErrors.push(err171);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err172 = { instancePath, schemaPath: "#/anyOf/8/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err172];
                        } else {
                          vErrors.push(err172);
                        }
                        errors++;
                      }
                      var _valid0 = _errs168 === errors;
                      valid0 = valid0 || _valid0;
                      if (!valid0) {
                        const _errs185 = errors;
                        if (data && typeof data == "object" && !Array.isArray(data)) {
                          if (data.kind === void 0) {
                            const err173 = { instancePath, schemaPath: "#/anyOf/9/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                            if (vErrors === null) {
                              vErrors = [err173];
                            } else {
                              vErrors.push(err173);
                            }
                            errors++;
                          }
                          if (data.id === void 0) {
                            const err174 = { instancePath, schemaPath: "#/anyOf/9/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                            if (vErrors === null) {
                              vErrors = [err174];
                            } else {
                              vErrors.push(err174);
                            }
                            errors++;
                          }
                          if (data.previous === void 0) {
                            const err175 = { instancePath, schemaPath: "#/anyOf/9/required", keyword: "required", params: { missingProperty: "previous" }, message: "must have required property 'previous'" };
                            if (vErrors === null) {
                              vErrors = [err175];
                            } else {
                              vErrors.push(err175);
                            }
                            errors++;
                          }
                          if (data.bindings === void 0) {
                            const err176 = { instancePath, schemaPath: "#/anyOf/9/required", keyword: "required", params: { missingProperty: "bindings" }, message: "must have required property 'bindings'" };
                            if (vErrors === null) {
                              vErrors = [err176];
                            } else {
                              vErrors.push(err176);
                            }
                            errors++;
                          }
                          for (const key14 in data) {
                            if (!(key14 === "kind" || key14 === "id" || key14 === "previous" || key14 === "bindings")) {
                              const err177 = { instancePath, schemaPath: "#/anyOf/9/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key14 }, message: "must NOT have additional properties" };
                              if (vErrors === null) {
                                vErrors = [err177];
                              } else {
                                vErrors.push(err177);
                              }
                              errors++;
                            }
                          }
                          if (data.kind !== void 0) {
                            let data75 = data.kind;
                            if (typeof data75 !== "string") {
                              const err178 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/9/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err178];
                              } else {
                                vErrors.push(err178);
                              }
                              errors++;
                            }
                            if ("models" !== data75) {
                              const err179 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/9/properties/kind/const", keyword: "const", params: { allowedValue: "models" }, message: "must be equal to constant" };
                              if (vErrors === null) {
                                vErrors = [err179];
                              } else {
                                vErrors.push(err179);
                              }
                              errors++;
                            }
                          }
                          if (data.id !== void 0) {
                            if (typeof data.id !== "string") {
                              const err180 = { instancePath: instancePath + "/id", schemaPath: "#/anyOf/9/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                              if (vErrors === null) {
                                vErrors = [err180];
                              } else {
                                vErrors.push(err180);
                              }
                              errors++;
                            }
                          }
                          if (data.previous !== void 0) {
                            if (!validate12(data.previous, { instancePath: instancePath + "/previous", parentData: data, parentDataProperty: "previous", rootData })) {
                              vErrors = vErrors === null ? validate12.errors : vErrors.concat(validate12.errors);
                              errors = vErrors.length;
                            }
                          }
                          if (data.bindings !== void 0) {
                            if (!validate12(data.bindings, { instancePath: instancePath + "/bindings", parentData: data, parentDataProperty: "bindings", rootData })) {
                              vErrors = vErrors === null ? validate12.errors : vErrors.concat(validate12.errors);
                              errors = vErrors.length;
                            }
                          }
                        } else {
                          const err181 = { instancePath, schemaPath: "#/anyOf/9/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                          if (vErrors === null) {
                            vErrors = [err181];
                          } else {
                            vErrors.push(err181);
                          }
                          errors++;
                        }
                        var _valid0 = _errs185 === errors;
                        valid0 = valid0 || _valid0;
                        if (!valid0) {
                          const _errs194 = errors;
                          if (data && typeof data == "object" && !Array.isArray(data)) {
                            if (data.kind === void 0) {
                              const err182 = { instancePath, schemaPath: "#/anyOf/10/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                              if (vErrors === null) {
                                vErrors = [err182];
                              } else {
                                vErrors.push(err182);
                              }
                              errors++;
                            }
                            if (data.name === void 0) {
                              const err183 = { instancePath, schemaPath: "#/anyOf/10/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                              if (vErrors === null) {
                                vErrors = [err183];
                              } else {
                                vErrors.push(err183);
                              }
                              errors++;
                            }
                            if (data.root === void 0) {
                              const err184 = { instancePath, schemaPath: "#/anyOf/10/required", keyword: "required", params: { missingProperty: "root" }, message: "must have required property 'root'" };
                              if (vErrors === null) {
                                vErrors = [err184];
                              } else {
                                vErrors.push(err184);
                              }
                              errors++;
                            }
                            if (data.workers === void 0) {
                              const err185 = { instancePath, schemaPath: "#/anyOf/10/required", keyword: "required", params: { missingProperty: "workers" }, message: "must have required property 'workers'" };
                              if (vErrors === null) {
                                vErrors = [err185];
                              } else {
                                vErrors.push(err185);
                              }
                              errors++;
                            }
                            if (data.bindings === void 0) {
                              const err186 = { instancePath, schemaPath: "#/anyOf/10/required", keyword: "required", params: { missingProperty: "bindings" }, message: "must have required property 'bindings'" };
                              if (vErrors === null) {
                                vErrors = [err186];
                              } else {
                                vErrors.push(err186);
                              }
                              errors++;
                            }
                            for (const key15 in data) {
                              if (!(key15 === "kind" || key15 === "name" || key15 === "root" || key15 === "workers" || key15 === "bindings")) {
                                const err187 = { instancePath, schemaPath: "#/anyOf/10/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key15 }, message: "must NOT have additional properties" };
                                if (vErrors === null) {
                                  vErrors = [err187];
                                } else {
                                  vErrors.push(err187);
                                }
                                errors++;
                              }
                            }
                            if (data.kind !== void 0) {
                              let data79 = data.kind;
                              if (typeof data79 !== "string") {
                                const err188 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/10/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err188];
                                } else {
                                  vErrors.push(err188);
                                }
                                errors++;
                              }
                              if ("environment" !== data79) {
                                const err189 = { instancePath: instancePath + "/kind", schemaPath: "#/anyOf/10/properties/kind/const", keyword: "const", params: { allowedValue: "environment" }, message: "must be equal to constant" };
                                if (vErrors === null) {
                                  vErrors = [err189];
                                } else {
                                  vErrors.push(err189);
                                }
                                errors++;
                              }
                            }
                            if (data.name !== void 0) {
                              if (typeof data.name !== "string") {
                                const err190 = { instancePath: instancePath + "/name", schemaPath: "#/anyOf/10/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err190];
                                } else {
                                  vErrors.push(err190);
                                }
                                errors++;
                              }
                            }
                            if (data.root !== void 0) {
                              if (typeof data.root !== "string") {
                                const err191 = { instancePath: instancePath + "/root", schemaPath: "#/anyOf/10/properties/root/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err191];
                                } else {
                                  vErrors.push(err191);
                                }
                                errors++;
                              }
                            }
                            if (data.workers !== void 0) {
                              let data82 = data.workers;
                              if (!(typeof data82 == "number" && isFinite(data82))) {
                                const err192 = { instancePath: instancePath + "/workers", schemaPath: "#/anyOf/10/properties/workers/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                                if (vErrors === null) {
                                  vErrors = [err192];
                                } else {
                                  vErrors.push(err192);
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
                            const err193 = { instancePath, schemaPath: "#/anyOf/10/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                            if (vErrors === null) {
                              vErrors = [err193];
                            } else {
                              vErrors.push(err193);
                            }
                            errors++;
                          }
                          var _valid0 = _errs194 === errors;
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
      if (!valid0) {
        const err194 = { instancePath, schemaPath: "#/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
        if (vErrors === null) {
          vErrors = [err194];
        } else {
          vErrors.push(err194);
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
