var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// SupervisionSnapshot-validator.cjs
var require_SupervisionSnapshot_validator = __commonJS({
  "SupervisionSnapshot-validator.cjs"(exports, module) {
    module.exports = validate10;
    module.exports.default = validate10;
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
    var schema19 = { "type": "object", "properties": { "proposals": { "type": "array", "items": { "type": "object", "properties": { "id": { "type": "string" }, "topicId": { "type": "string" }, "revision": { "type": "number" }, "state": { "type": "string", "enum": ["pending", "revising", "declined", "started", "expired"] }, "brief": { "$ref": "#/definitions/SupervisionBrief" }, "repository": { "$ref": "#/definitions/SupervisionRepository" }, "bindings": { "$ref": "#/definitions/SupervisionRoles" }, "destinations": { "type": "array", "items": { "type": "object", "properties": { "role": { "type": "string" }, "modelId": { "type": "string" }, "connectionId": { "type": "string" }, "revision": { "type": "number" }, "endpoint": { "type": "string" } }, "required": ["role", "modelId", "connectionId", "revision", "endpoint"], "additionalProperties": false } }, "goalId": { "type": "string" } }, "required": ["id", "topicId", "revision", "state", "brief", "repository", "bindings", "destinations"], "additionalProperties": false } }, "explorations": { "type": "array", "items": { "type": "object", "properties": { "id": { "type": "string" }, "topicId": { "type": "string" }, "revision": { "type": "number" }, "state": { "type": "string", "enum": ["pending", "approved", "declined", "expired"] }, "paths": { "type": "array", "items": { "type": "string" } }, "repository": { "$ref": "#/definitions/SupervisionRepository" }, "binding": { "$ref": "#/definitions/SupervisionBinding" }, "endpoint": { "type": "string" }, "reason": { "type": "string" } }, "required": ["id", "topicId", "revision", "state", "paths", "repository", "binding", "endpoint", "reason"], "additionalProperties": false } }, "revision": { "type": "number" }, "draft": { "$ref": "#/definitions/SupervisionBrief" }, "messages": { "type": "array", "items": { "type": "object", "properties": { "id": { "type": "string" }, "topicId": { "type": "string" }, "goalId": { "type": "string" }, "speaker": { "type": "string", "enum": ["user", "assistant", "host"] }, "text": { "type": "string" } }, "required": ["speaker", "text"], "additionalProperties": false } }, "goals": { "type": "array", "items": { "type": "object", "properties": { "id": { "type": "string" }, "brief": { "$ref": "#/definitions/SupervisionBrief" }, "revision": { "type": "number" }, "state": { "type": "string" }, "used": { "type": "number" }, "reserved": { "type": "number" }, "remaining": { "type": "number" }, "reason": { "type": "string" }, "decisions": { "type": "array", "items": { "type": "object", "properties": { "id": { "type": "string" }, "revision": { "type": "number" }, "detail": { "type": "string" }, "state": { "type": "string" } }, "required": ["id", "revision", "detail", "state"], "additionalProperties": false } }, "delegations": { "type": "array", "items": { "type": "object", "properties": { "id": { "type": "string" }, "instruction": { "type": "string" }, "state": { "type": "string" }, "version": { "type": "string" }, "revision": { "type": "number" } }, "required": ["id", "instruction", "state", "version", "revision"], "additionalProperties": false } }, "candidate": { "type": "string" }, "evidence": { "type": "array", "items": { "type": "string" } } }, "required": ["id", "brief", "revision", "state", "used", "reserved", "remaining", "reason", "decisions", "delegations", "candidate", "evidence"], "additionalProperties": false } } }, "required": ["revision", "messages", "goals"], "additionalProperties": false, "description": "\u8349\u7A3F\u4FEE\u8BA2\u53EA\u5728\u6240\u5C5E\u73AF\u5883\u5185\u9012\u589E\u3002\u63D0\u4EA4\u540E\u4FDD\u7559\u4FEE\u8BA2\uFF0C\u65E7\u786E\u8BA4\u4E0D\u80FD\u6D88\u8D39\u53E6\u4E00\u4EFD\u8349\u7A3F\u3002" };
    var func2 = Object.prototype.hasOwnProperty;
    function validate14(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.revision === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.messages === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "messages" }, message: "must have required property 'messages'" };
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
          if (!(key0 === "proposals" || key0 === "explorations" || key0 === "revision" || key0 === "draft" || key0 === "messages" || key0 === "goals")) {
            const err3 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
        }
        if (data.proposals !== void 0) {
          let data0 = data.proposals;
          if (Array.isArray(data0)) {
            const len0 = data0.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data1 = data0[i0];
              if (data1 && typeof data1 == "object" && !Array.isArray(data1)) {
                if (data1.id === void 0) {
                  const err4 = { instancePath: instancePath + "/proposals/" + i0, schemaPath: "#/properties/proposals/items/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                  if (vErrors === null) {
                    vErrors = [err4];
                  } else {
                    vErrors.push(err4);
                  }
                  errors++;
                }
                if (data1.topicId === void 0) {
                  const err5 = { instancePath: instancePath + "/proposals/" + i0, schemaPath: "#/properties/proposals/items/required", keyword: "required", params: { missingProperty: "topicId" }, message: "must have required property 'topicId'" };
                  if (vErrors === null) {
                    vErrors = [err5];
                  } else {
                    vErrors.push(err5);
                  }
                  errors++;
                }
                if (data1.revision === void 0) {
                  const err6 = { instancePath: instancePath + "/proposals/" + i0, schemaPath: "#/properties/proposals/items/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
                  if (vErrors === null) {
                    vErrors = [err6];
                  } else {
                    vErrors.push(err6);
                  }
                  errors++;
                }
                if (data1.state === void 0) {
                  const err7 = { instancePath: instancePath + "/proposals/" + i0, schemaPath: "#/properties/proposals/items/required", keyword: "required", params: { missingProperty: "state" }, message: "must have required property 'state'" };
                  if (vErrors === null) {
                    vErrors = [err7];
                  } else {
                    vErrors.push(err7);
                  }
                  errors++;
                }
                if (data1.brief === void 0) {
                  const err8 = { instancePath: instancePath + "/proposals/" + i0, schemaPath: "#/properties/proposals/items/required", keyword: "required", params: { missingProperty: "brief" }, message: "must have required property 'brief'" };
                  if (vErrors === null) {
                    vErrors = [err8];
                  } else {
                    vErrors.push(err8);
                  }
                  errors++;
                }
                if (data1.repository === void 0) {
                  const err9 = { instancePath: instancePath + "/proposals/" + i0, schemaPath: "#/properties/proposals/items/required", keyword: "required", params: { missingProperty: "repository" }, message: "must have required property 'repository'" };
                  if (vErrors === null) {
                    vErrors = [err9];
                  } else {
                    vErrors.push(err9);
                  }
                  errors++;
                }
                if (data1.bindings === void 0) {
                  const err10 = { instancePath: instancePath + "/proposals/" + i0, schemaPath: "#/properties/proposals/items/required", keyword: "required", params: { missingProperty: "bindings" }, message: "must have required property 'bindings'" };
                  if (vErrors === null) {
                    vErrors = [err10];
                  } else {
                    vErrors.push(err10);
                  }
                  errors++;
                }
                if (data1.destinations === void 0) {
                  const err11 = { instancePath: instancePath + "/proposals/" + i0, schemaPath: "#/properties/proposals/items/required", keyword: "required", params: { missingProperty: "destinations" }, message: "must have required property 'destinations'" };
                  if (vErrors === null) {
                    vErrors = [err11];
                  } else {
                    vErrors.push(err11);
                  }
                  errors++;
                }
                for (const key1 in data1) {
                  if (!func2.call(schema19.properties.proposals.items.properties, key1)) {
                    const err12 = { instancePath: instancePath + "/proposals/" + i0, schemaPath: "#/properties/proposals/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err12];
                    } else {
                      vErrors.push(err12);
                    }
                    errors++;
                  }
                }
                if (data1.id !== void 0) {
                  if (typeof data1.id !== "string") {
                    const err13 = { instancePath: instancePath + "/proposals/" + i0 + "/id", schemaPath: "#/properties/proposals/items/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err13];
                    } else {
                      vErrors.push(err13);
                    }
                    errors++;
                  }
                }
                if (data1.topicId !== void 0) {
                  if (typeof data1.topicId !== "string") {
                    const err14 = { instancePath: instancePath + "/proposals/" + i0 + "/topicId", schemaPath: "#/properties/proposals/items/properties/topicId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err14];
                    } else {
                      vErrors.push(err14);
                    }
                    errors++;
                  }
                }
                if (data1.revision !== void 0) {
                  let data4 = data1.revision;
                  if (!(typeof data4 == "number" && isFinite(data4))) {
                    const err15 = { instancePath: instancePath + "/proposals/" + i0 + "/revision", schemaPath: "#/properties/proposals/items/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err15];
                    } else {
                      vErrors.push(err15);
                    }
                    errors++;
                  }
                }
                if (data1.state !== void 0) {
                  let data5 = data1.state;
                  if (typeof data5 !== "string") {
                    const err16 = { instancePath: instancePath + "/proposals/" + i0 + "/state", schemaPath: "#/properties/proposals/items/properties/state/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err16];
                    } else {
                      vErrors.push(err16);
                    }
                    errors++;
                  }
                  if (!(data5 === "pending" || data5 === "revising" || data5 === "declined" || data5 === "started" || data5 === "expired")) {
                    const err17 = { instancePath: instancePath + "/proposals/" + i0 + "/state", schemaPath: "#/properties/proposals/items/properties/state/enum", keyword: "enum", params: { allowedValues: schema19.properties.proposals.items.properties.state.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err17];
                    } else {
                      vErrors.push(err17);
                    }
                    errors++;
                  }
                }
                if (data1.brief !== void 0) {
                  let data6 = data1.brief;
                  if (data6 && typeof data6 == "object" && !Array.isArray(data6)) {
                    if (data6.objective === void 0) {
                      const err18 = { instancePath: instancePath + "/proposals/" + i0 + "/brief", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "objective" }, message: "must have required property 'objective'" };
                      if (vErrors === null) {
                        vErrors = [err18];
                      } else {
                        vErrors.push(err18);
                      }
                      errors++;
                    }
                    if (data6.files === void 0) {
                      const err19 = { instancePath: instancePath + "/proposals/" + i0 + "/brief", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "files" }, message: "must have required property 'files'" };
                      if (vErrors === null) {
                        vErrors = [err19];
                      } else {
                        vErrors.push(err19);
                      }
                      errors++;
                    }
                    if (data6.maxTurns === void 0) {
                      const err20 = { instancePath: instancePath + "/proposals/" + i0 + "/brief", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "maxTurns" }, message: "must have required property 'maxTurns'" };
                      if (vErrors === null) {
                        vErrors = [err20];
                      } else {
                        vErrors.push(err20);
                      }
                      errors++;
                    }
                    if (data6.checks === void 0) {
                      const err21 = { instancePath: instancePath + "/proposals/" + i0 + "/brief", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "checks" }, message: "must have required property 'checks'" };
                      if (vErrors === null) {
                        vErrors = [err21];
                      } else {
                        vErrors.push(err21);
                      }
                      errors++;
                    }
                    for (const key2 in data6) {
                      if (!(key2 === "objective" || key2 === "files" || key2 === "maxTurns" || key2 === "checks")) {
                        const err22 = { instancePath: instancePath + "/proposals/" + i0 + "/brief", schemaPath: "#/definitions/SupervisionBrief/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err22];
                        } else {
                          vErrors.push(err22);
                        }
                        errors++;
                      }
                    }
                    if (data6.objective !== void 0) {
                      if (typeof data6.objective !== "string") {
                        const err23 = { instancePath: instancePath + "/proposals/" + i0 + "/brief/objective", schemaPath: "#/definitions/SupervisionBrief/properties/objective/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err23];
                        } else {
                          vErrors.push(err23);
                        }
                        errors++;
                      }
                    }
                    if (data6.files !== void 0) {
                      let data8 = data6.files;
                      if (Array.isArray(data8)) {
                        const len1 = data8.length;
                        for (let i1 = 0; i1 < len1; i1++) {
                          if (typeof data8[i1] !== "string") {
                            const err24 = { instancePath: instancePath + "/proposals/" + i0 + "/brief/files/" + i1, schemaPath: "#/definitions/SupervisionBrief/properties/files/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err24];
                            } else {
                              vErrors.push(err24);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err25 = { instancePath: instancePath + "/proposals/" + i0 + "/brief/files", schemaPath: "#/definitions/SupervisionBrief/properties/files/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                        if (vErrors === null) {
                          vErrors = [err25];
                        } else {
                          vErrors.push(err25);
                        }
                        errors++;
                      }
                    }
                    if (data6.maxTurns !== void 0) {
                      let data10 = data6.maxTurns;
                      if (!(typeof data10 == "number" && isFinite(data10))) {
                        const err26 = { instancePath: instancePath + "/proposals/" + i0 + "/brief/maxTurns", schemaPath: "#/definitions/SupervisionBrief/properties/maxTurns/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                        if (vErrors === null) {
                          vErrors = [err26];
                        } else {
                          vErrors.push(err26);
                        }
                        errors++;
                      }
                    }
                    if (data6.checks !== void 0) {
                      let data11 = data6.checks;
                      if (Array.isArray(data11)) {
                        const len2 = data11.length;
                        for (let i2 = 0; i2 < len2; i2++) {
                          let data12 = data11[i2];
                          if (data12 && typeof data12 == "object" && !Array.isArray(data12)) {
                            if (data12.criterion === void 0) {
                              const err27 = { instancePath: instancePath + "/proposals/" + i0 + "/brief/checks/" + i2, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "criterion" }, message: "must have required property 'criterion'" };
                              if (vErrors === null) {
                                vErrors = [err27];
                              } else {
                                vErrors.push(err27);
                              }
                              errors++;
                            }
                            if (data12.executable === void 0) {
                              const err28 = { instancePath: instancePath + "/proposals/" + i0 + "/brief/checks/" + i2, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "executable" }, message: "must have required property 'executable'" };
                              if (vErrors === null) {
                                vErrors = [err28];
                              } else {
                                vErrors.push(err28);
                              }
                              errors++;
                            }
                            if (data12.args === void 0) {
                              const err29 = { instancePath: instancePath + "/proposals/" + i0 + "/brief/checks/" + i2, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "args" }, message: "must have required property 'args'" };
                              if (vErrors === null) {
                                vErrors = [err29];
                              } else {
                                vErrors.push(err29);
                              }
                              errors++;
                            }
                            for (const key3 in data12) {
                              if (!(key3 === "criterion" || key3 === "executable" || key3 === "args")) {
                                const err30 = { instancePath: instancePath + "/proposals/" + i0 + "/brief/checks/" + i2, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                                if (vErrors === null) {
                                  vErrors = [err30];
                                } else {
                                  vErrors.push(err30);
                                }
                                errors++;
                              }
                            }
                            if (data12.criterion !== void 0) {
                              if (typeof data12.criterion !== "string") {
                                const err31 = { instancePath: instancePath + "/proposals/" + i0 + "/brief/checks/" + i2 + "/criterion", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/criterion/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err31];
                                } else {
                                  vErrors.push(err31);
                                }
                                errors++;
                              }
                            }
                            if (data12.executable !== void 0) {
                              if (typeof data12.executable !== "string") {
                                const err32 = { instancePath: instancePath + "/proposals/" + i0 + "/brief/checks/" + i2 + "/executable", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/executable/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err32];
                                } else {
                                  vErrors.push(err32);
                                }
                                errors++;
                              }
                            }
                            if (data12.args !== void 0) {
                              let data15 = data12.args;
                              if (Array.isArray(data15)) {
                                const len3 = data15.length;
                                for (let i3 = 0; i3 < len3; i3++) {
                                  if (typeof data15[i3] !== "string") {
                                    const err33 = { instancePath: instancePath + "/proposals/" + i0 + "/brief/checks/" + i2 + "/args/" + i3, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/args/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err33];
                                    } else {
                                      vErrors.push(err33);
                                    }
                                    errors++;
                                  }
                                }
                              } else {
                                const err34 = { instancePath: instancePath + "/proposals/" + i0 + "/brief/checks/" + i2 + "/args", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/args/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                                if (vErrors === null) {
                                  vErrors = [err34];
                                } else {
                                  vErrors.push(err34);
                                }
                                errors++;
                              }
                            }
                          } else {
                            const err35 = { instancePath: instancePath + "/proposals/" + i0 + "/brief/checks/" + i2, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                            if (vErrors === null) {
                              vErrors = [err35];
                            } else {
                              vErrors.push(err35);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err36 = { instancePath: instancePath + "/proposals/" + i0 + "/brief/checks", schemaPath: "#/definitions/SupervisionBrief/properties/checks/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                        if (vErrors === null) {
                          vErrors = [err36];
                        } else {
                          vErrors.push(err36);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err37 = { instancePath: instancePath + "/proposals/" + i0 + "/brief", schemaPath: "#/definitions/SupervisionBrief/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err37];
                    } else {
                      vErrors.push(err37);
                    }
                    errors++;
                  }
                }
                if (data1.repository !== void 0) {
                  let data17 = data1.repository;
                  if (data17 && typeof data17 == "object" && !Array.isArray(data17)) {
                    if (data17.root === void 0) {
                      const err38 = { instancePath: instancePath + "/proposals/" + i0 + "/repository", schemaPath: "#/definitions/SupervisionRepository/required", keyword: "required", params: { missingProperty: "root" }, message: "must have required property 'root'" };
                      if (vErrors === null) {
                        vErrors = [err38];
                      } else {
                        vErrors.push(err38);
                      }
                      errors++;
                    }
                    if (data17.device === void 0) {
                      const err39 = { instancePath: instancePath + "/proposals/" + i0 + "/repository", schemaPath: "#/definitions/SupervisionRepository/required", keyword: "required", params: { missingProperty: "device" }, message: "must have required property 'device'" };
                      if (vErrors === null) {
                        vErrors = [err39];
                      } else {
                        vErrors.push(err39);
                      }
                      errors++;
                    }
                    if (data17.inode === void 0) {
                      const err40 = { instancePath: instancePath + "/proposals/" + i0 + "/repository", schemaPath: "#/definitions/SupervisionRepository/required", keyword: "required", params: { missingProperty: "inode" }, message: "must have required property 'inode'" };
                      if (vErrors === null) {
                        vErrors = [err40];
                      } else {
                        vErrors.push(err40);
                      }
                      errors++;
                    }
                    if (data17.gitDir === void 0) {
                      const err41 = { instancePath: instancePath + "/proposals/" + i0 + "/repository", schemaPath: "#/definitions/SupervisionRepository/required", keyword: "required", params: { missingProperty: "gitDir" }, message: "must have required property 'gitDir'" };
                      if (vErrors === null) {
                        vErrors = [err41];
                      } else {
                        vErrors.push(err41);
                      }
                      errors++;
                    }
                    if (data17.gitDevice === void 0) {
                      const err42 = { instancePath: instancePath + "/proposals/" + i0 + "/repository", schemaPath: "#/definitions/SupervisionRepository/required", keyword: "required", params: { missingProperty: "gitDevice" }, message: "must have required property 'gitDevice'" };
                      if (vErrors === null) {
                        vErrors = [err42];
                      } else {
                        vErrors.push(err42);
                      }
                      errors++;
                    }
                    if (data17.gitInode === void 0) {
                      const err43 = { instancePath: instancePath + "/proposals/" + i0 + "/repository", schemaPath: "#/definitions/SupervisionRepository/required", keyword: "required", params: { missingProperty: "gitInode" }, message: "must have required property 'gitInode'" };
                      if (vErrors === null) {
                        vErrors = [err43];
                      } else {
                        vErrors.push(err43);
                      }
                      errors++;
                    }
                    if (data17.baseline === void 0) {
                      const err44 = { instancePath: instancePath + "/proposals/" + i0 + "/repository", schemaPath: "#/definitions/SupervisionRepository/required", keyword: "required", params: { missingProperty: "baseline" }, message: "must have required property 'baseline'" };
                      if (vErrors === null) {
                        vErrors = [err44];
                      } else {
                        vErrors.push(err44);
                      }
                      errors++;
                    }
                    for (const key4 in data17) {
                      if (!(key4 === "root" || key4 === "device" || key4 === "inode" || key4 === "gitDir" || key4 === "gitDevice" || key4 === "gitInode" || key4 === "baseline")) {
                        const err45 = { instancePath: instancePath + "/proposals/" + i0 + "/repository", schemaPath: "#/definitions/SupervisionRepository/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key4 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err45];
                        } else {
                          vErrors.push(err45);
                        }
                        errors++;
                      }
                    }
                    if (data17.root !== void 0) {
                      if (typeof data17.root !== "string") {
                        const err46 = { instancePath: instancePath + "/proposals/" + i0 + "/repository/root", schemaPath: "#/definitions/SupervisionRepository/properties/root/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err46];
                        } else {
                          vErrors.push(err46);
                        }
                        errors++;
                      }
                    }
                    if (data17.device !== void 0) {
                      if (typeof data17.device !== "string") {
                        const err47 = { instancePath: instancePath + "/proposals/" + i0 + "/repository/device", schemaPath: "#/definitions/SupervisionRepository/properties/device/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err47];
                        } else {
                          vErrors.push(err47);
                        }
                        errors++;
                      }
                    }
                    if (data17.inode !== void 0) {
                      if (typeof data17.inode !== "string") {
                        const err48 = { instancePath: instancePath + "/proposals/" + i0 + "/repository/inode", schemaPath: "#/definitions/SupervisionRepository/properties/inode/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err48];
                        } else {
                          vErrors.push(err48);
                        }
                        errors++;
                      }
                    }
                    if (data17.gitDir !== void 0) {
                      if (typeof data17.gitDir !== "string") {
                        const err49 = { instancePath: instancePath + "/proposals/" + i0 + "/repository/gitDir", schemaPath: "#/definitions/SupervisionRepository/properties/gitDir/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err49];
                        } else {
                          vErrors.push(err49);
                        }
                        errors++;
                      }
                    }
                    if (data17.gitDevice !== void 0) {
                      if (typeof data17.gitDevice !== "string") {
                        const err50 = { instancePath: instancePath + "/proposals/" + i0 + "/repository/gitDevice", schemaPath: "#/definitions/SupervisionRepository/properties/gitDevice/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err50];
                        } else {
                          vErrors.push(err50);
                        }
                        errors++;
                      }
                    }
                    if (data17.gitInode !== void 0) {
                      if (typeof data17.gitInode !== "string") {
                        const err51 = { instancePath: instancePath + "/proposals/" + i0 + "/repository/gitInode", schemaPath: "#/definitions/SupervisionRepository/properties/gitInode/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err51];
                        } else {
                          vErrors.push(err51);
                        }
                        errors++;
                      }
                    }
                    if (data17.baseline !== void 0) {
                      if (typeof data17.baseline !== "string") {
                        const err52 = { instancePath: instancePath + "/proposals/" + i0 + "/repository/baseline", schemaPath: "#/definitions/SupervisionRepository/properties/baseline/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err52];
                        } else {
                          vErrors.push(err52);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err53 = { instancePath: instancePath + "/proposals/" + i0 + "/repository", schemaPath: "#/definitions/SupervisionRepository/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err53];
                    } else {
                      vErrors.push(err53);
                    }
                    errors++;
                  }
                }
                if (data1.bindings !== void 0) {
                  if (!validate12(data1.bindings, { instancePath: instancePath + "/proposals/" + i0 + "/bindings", parentData: data1, parentDataProperty: "bindings", rootData })) {
                    vErrors = vErrors === null ? validate12.errors : vErrors.concat(validate12.errors);
                    errors = vErrors.length;
                  }
                }
                if (data1.destinations !== void 0) {
                  let data26 = data1.destinations;
                  if (Array.isArray(data26)) {
                    const len4 = data26.length;
                    for (let i4 = 0; i4 < len4; i4++) {
                      let data27 = data26[i4];
                      if (data27 && typeof data27 == "object" && !Array.isArray(data27)) {
                        if (data27.role === void 0) {
                          const err54 = { instancePath: instancePath + "/proposals/" + i0 + "/destinations/" + i4, schemaPath: "#/properties/proposals/items/properties/destinations/items/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
                          if (vErrors === null) {
                            vErrors = [err54];
                          } else {
                            vErrors.push(err54);
                          }
                          errors++;
                        }
                        if (data27.modelId === void 0) {
                          const err55 = { instancePath: instancePath + "/proposals/" + i0 + "/destinations/" + i4, schemaPath: "#/properties/proposals/items/properties/destinations/items/required", keyword: "required", params: { missingProperty: "modelId" }, message: "must have required property 'modelId'" };
                          if (vErrors === null) {
                            vErrors = [err55];
                          } else {
                            vErrors.push(err55);
                          }
                          errors++;
                        }
                        if (data27.connectionId === void 0) {
                          const err56 = { instancePath: instancePath + "/proposals/" + i0 + "/destinations/" + i4, schemaPath: "#/properties/proposals/items/properties/destinations/items/required", keyword: "required", params: { missingProperty: "connectionId" }, message: "must have required property 'connectionId'" };
                          if (vErrors === null) {
                            vErrors = [err56];
                          } else {
                            vErrors.push(err56);
                          }
                          errors++;
                        }
                        if (data27.revision === void 0) {
                          const err57 = { instancePath: instancePath + "/proposals/" + i0 + "/destinations/" + i4, schemaPath: "#/properties/proposals/items/properties/destinations/items/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
                          if (vErrors === null) {
                            vErrors = [err57];
                          } else {
                            vErrors.push(err57);
                          }
                          errors++;
                        }
                        if (data27.endpoint === void 0) {
                          const err58 = { instancePath: instancePath + "/proposals/" + i0 + "/destinations/" + i4, schemaPath: "#/properties/proposals/items/properties/destinations/items/required", keyword: "required", params: { missingProperty: "endpoint" }, message: "must have required property 'endpoint'" };
                          if (vErrors === null) {
                            vErrors = [err58];
                          } else {
                            vErrors.push(err58);
                          }
                          errors++;
                        }
                        for (const key5 in data27) {
                          if (!(key5 === "role" || key5 === "modelId" || key5 === "connectionId" || key5 === "revision" || key5 === "endpoint")) {
                            const err59 = { instancePath: instancePath + "/proposals/" + i0 + "/destinations/" + i4, schemaPath: "#/properties/proposals/items/properties/destinations/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key5 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err59];
                            } else {
                              vErrors.push(err59);
                            }
                            errors++;
                          }
                        }
                        if (data27.role !== void 0) {
                          if (typeof data27.role !== "string") {
                            const err60 = { instancePath: instancePath + "/proposals/" + i0 + "/destinations/" + i4 + "/role", schemaPath: "#/properties/proposals/items/properties/destinations/items/properties/role/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err60];
                            } else {
                              vErrors.push(err60);
                            }
                            errors++;
                          }
                        }
                        if (data27.modelId !== void 0) {
                          if (typeof data27.modelId !== "string") {
                            const err61 = { instancePath: instancePath + "/proposals/" + i0 + "/destinations/" + i4 + "/modelId", schemaPath: "#/properties/proposals/items/properties/destinations/items/properties/modelId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err61];
                            } else {
                              vErrors.push(err61);
                            }
                            errors++;
                          }
                        }
                        if (data27.connectionId !== void 0) {
                          if (typeof data27.connectionId !== "string") {
                            const err62 = { instancePath: instancePath + "/proposals/" + i0 + "/destinations/" + i4 + "/connectionId", schemaPath: "#/properties/proposals/items/properties/destinations/items/properties/connectionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err62];
                            } else {
                              vErrors.push(err62);
                            }
                            errors++;
                          }
                        }
                        if (data27.revision !== void 0) {
                          let data31 = data27.revision;
                          if (!(typeof data31 == "number" && isFinite(data31))) {
                            const err63 = { instancePath: instancePath + "/proposals/" + i0 + "/destinations/" + i4 + "/revision", schemaPath: "#/properties/proposals/items/properties/destinations/items/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                            if (vErrors === null) {
                              vErrors = [err63];
                            } else {
                              vErrors.push(err63);
                            }
                            errors++;
                          }
                        }
                        if (data27.endpoint !== void 0) {
                          if (typeof data27.endpoint !== "string") {
                            const err64 = { instancePath: instancePath + "/proposals/" + i0 + "/destinations/" + i4 + "/endpoint", schemaPath: "#/properties/proposals/items/properties/destinations/items/properties/endpoint/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err64];
                            } else {
                              vErrors.push(err64);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err65 = { instancePath: instancePath + "/proposals/" + i0 + "/destinations/" + i4, schemaPath: "#/properties/proposals/items/properties/destinations/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err65];
                        } else {
                          vErrors.push(err65);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err66 = { instancePath: instancePath + "/proposals/" + i0 + "/destinations", schemaPath: "#/properties/proposals/items/properties/destinations/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err66];
                    } else {
                      vErrors.push(err66);
                    }
                    errors++;
                  }
                }
                if (data1.goalId !== void 0) {
                  if (typeof data1.goalId !== "string") {
                    const err67 = { instancePath: instancePath + "/proposals/" + i0 + "/goalId", schemaPath: "#/properties/proposals/items/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err67];
                    } else {
                      vErrors.push(err67);
                    }
                    errors++;
                  }
                }
              } else {
                const err68 = { instancePath: instancePath + "/proposals/" + i0, schemaPath: "#/properties/proposals/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err68];
                } else {
                  vErrors.push(err68);
                }
                errors++;
              }
            }
          } else {
            const err69 = { instancePath: instancePath + "/proposals", schemaPath: "#/properties/proposals/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err69];
            } else {
              vErrors.push(err69);
            }
            errors++;
          }
        }
        if (data.explorations !== void 0) {
          let data34 = data.explorations;
          if (Array.isArray(data34)) {
            const len5 = data34.length;
            for (let i5 = 0; i5 < len5; i5++) {
              let data35 = data34[i5];
              if (data35 && typeof data35 == "object" && !Array.isArray(data35)) {
                if (data35.id === void 0) {
                  const err70 = { instancePath: instancePath + "/explorations/" + i5, schemaPath: "#/properties/explorations/items/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                  if (vErrors === null) {
                    vErrors = [err70];
                  } else {
                    vErrors.push(err70);
                  }
                  errors++;
                }
                if (data35.topicId === void 0) {
                  const err71 = { instancePath: instancePath + "/explorations/" + i5, schemaPath: "#/properties/explorations/items/required", keyword: "required", params: { missingProperty: "topicId" }, message: "must have required property 'topicId'" };
                  if (vErrors === null) {
                    vErrors = [err71];
                  } else {
                    vErrors.push(err71);
                  }
                  errors++;
                }
                if (data35.revision === void 0) {
                  const err72 = { instancePath: instancePath + "/explorations/" + i5, schemaPath: "#/properties/explorations/items/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
                  if (vErrors === null) {
                    vErrors = [err72];
                  } else {
                    vErrors.push(err72);
                  }
                  errors++;
                }
                if (data35.state === void 0) {
                  const err73 = { instancePath: instancePath + "/explorations/" + i5, schemaPath: "#/properties/explorations/items/required", keyword: "required", params: { missingProperty: "state" }, message: "must have required property 'state'" };
                  if (vErrors === null) {
                    vErrors = [err73];
                  } else {
                    vErrors.push(err73);
                  }
                  errors++;
                }
                if (data35.paths === void 0) {
                  const err74 = { instancePath: instancePath + "/explorations/" + i5, schemaPath: "#/properties/explorations/items/required", keyword: "required", params: { missingProperty: "paths" }, message: "must have required property 'paths'" };
                  if (vErrors === null) {
                    vErrors = [err74];
                  } else {
                    vErrors.push(err74);
                  }
                  errors++;
                }
                if (data35.repository === void 0) {
                  const err75 = { instancePath: instancePath + "/explorations/" + i5, schemaPath: "#/properties/explorations/items/required", keyword: "required", params: { missingProperty: "repository" }, message: "must have required property 'repository'" };
                  if (vErrors === null) {
                    vErrors = [err75];
                  } else {
                    vErrors.push(err75);
                  }
                  errors++;
                }
                if (data35.binding === void 0) {
                  const err76 = { instancePath: instancePath + "/explorations/" + i5, schemaPath: "#/properties/explorations/items/required", keyword: "required", params: { missingProperty: "binding" }, message: "must have required property 'binding'" };
                  if (vErrors === null) {
                    vErrors = [err76];
                  } else {
                    vErrors.push(err76);
                  }
                  errors++;
                }
                if (data35.endpoint === void 0) {
                  const err77 = { instancePath: instancePath + "/explorations/" + i5, schemaPath: "#/properties/explorations/items/required", keyword: "required", params: { missingProperty: "endpoint" }, message: "must have required property 'endpoint'" };
                  if (vErrors === null) {
                    vErrors = [err77];
                  } else {
                    vErrors.push(err77);
                  }
                  errors++;
                }
                if (data35.reason === void 0) {
                  const err78 = { instancePath: instancePath + "/explorations/" + i5, schemaPath: "#/properties/explorations/items/required", keyword: "required", params: { missingProperty: "reason" }, message: "must have required property 'reason'" };
                  if (vErrors === null) {
                    vErrors = [err78];
                  } else {
                    vErrors.push(err78);
                  }
                  errors++;
                }
                for (const key6 in data35) {
                  if (!func2.call(schema19.properties.explorations.items.properties, key6)) {
                    const err79 = { instancePath: instancePath + "/explorations/" + i5, schemaPath: "#/properties/explorations/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key6 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err79];
                    } else {
                      vErrors.push(err79);
                    }
                    errors++;
                  }
                }
                if (data35.id !== void 0) {
                  if (typeof data35.id !== "string") {
                    const err80 = { instancePath: instancePath + "/explorations/" + i5 + "/id", schemaPath: "#/properties/explorations/items/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err80];
                    } else {
                      vErrors.push(err80);
                    }
                    errors++;
                  }
                }
                if (data35.topicId !== void 0) {
                  if (typeof data35.topicId !== "string") {
                    const err81 = { instancePath: instancePath + "/explorations/" + i5 + "/topicId", schemaPath: "#/properties/explorations/items/properties/topicId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err81];
                    } else {
                      vErrors.push(err81);
                    }
                    errors++;
                  }
                }
                if (data35.revision !== void 0) {
                  let data38 = data35.revision;
                  if (!(typeof data38 == "number" && isFinite(data38))) {
                    const err82 = { instancePath: instancePath + "/explorations/" + i5 + "/revision", schemaPath: "#/properties/explorations/items/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err82];
                    } else {
                      vErrors.push(err82);
                    }
                    errors++;
                  }
                }
                if (data35.state !== void 0) {
                  let data39 = data35.state;
                  if (typeof data39 !== "string") {
                    const err83 = { instancePath: instancePath + "/explorations/" + i5 + "/state", schemaPath: "#/properties/explorations/items/properties/state/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err83];
                    } else {
                      vErrors.push(err83);
                    }
                    errors++;
                  }
                  if (!(data39 === "pending" || data39 === "approved" || data39 === "declined" || data39 === "expired")) {
                    const err84 = { instancePath: instancePath + "/explorations/" + i5 + "/state", schemaPath: "#/properties/explorations/items/properties/state/enum", keyword: "enum", params: { allowedValues: schema19.properties.explorations.items.properties.state.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err84];
                    } else {
                      vErrors.push(err84);
                    }
                    errors++;
                  }
                }
                if (data35.paths !== void 0) {
                  let data40 = data35.paths;
                  if (Array.isArray(data40)) {
                    const len6 = data40.length;
                    for (let i6 = 0; i6 < len6; i6++) {
                      if (typeof data40[i6] !== "string") {
                        const err85 = { instancePath: instancePath + "/explorations/" + i5 + "/paths/" + i6, schemaPath: "#/properties/explorations/items/properties/paths/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err85];
                        } else {
                          vErrors.push(err85);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err86 = { instancePath: instancePath + "/explorations/" + i5 + "/paths", schemaPath: "#/properties/explorations/items/properties/paths/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err86];
                    } else {
                      vErrors.push(err86);
                    }
                    errors++;
                  }
                }
                if (data35.repository !== void 0) {
                  let data42 = data35.repository;
                  if (data42 && typeof data42 == "object" && !Array.isArray(data42)) {
                    if (data42.root === void 0) {
                      const err87 = { instancePath: instancePath + "/explorations/" + i5 + "/repository", schemaPath: "#/definitions/SupervisionRepository/required", keyword: "required", params: { missingProperty: "root" }, message: "must have required property 'root'" };
                      if (vErrors === null) {
                        vErrors = [err87];
                      } else {
                        vErrors.push(err87);
                      }
                      errors++;
                    }
                    if (data42.device === void 0) {
                      const err88 = { instancePath: instancePath + "/explorations/" + i5 + "/repository", schemaPath: "#/definitions/SupervisionRepository/required", keyword: "required", params: { missingProperty: "device" }, message: "must have required property 'device'" };
                      if (vErrors === null) {
                        vErrors = [err88];
                      } else {
                        vErrors.push(err88);
                      }
                      errors++;
                    }
                    if (data42.inode === void 0) {
                      const err89 = { instancePath: instancePath + "/explorations/" + i5 + "/repository", schemaPath: "#/definitions/SupervisionRepository/required", keyword: "required", params: { missingProperty: "inode" }, message: "must have required property 'inode'" };
                      if (vErrors === null) {
                        vErrors = [err89];
                      } else {
                        vErrors.push(err89);
                      }
                      errors++;
                    }
                    if (data42.gitDir === void 0) {
                      const err90 = { instancePath: instancePath + "/explorations/" + i5 + "/repository", schemaPath: "#/definitions/SupervisionRepository/required", keyword: "required", params: { missingProperty: "gitDir" }, message: "must have required property 'gitDir'" };
                      if (vErrors === null) {
                        vErrors = [err90];
                      } else {
                        vErrors.push(err90);
                      }
                      errors++;
                    }
                    if (data42.gitDevice === void 0) {
                      const err91 = { instancePath: instancePath + "/explorations/" + i5 + "/repository", schemaPath: "#/definitions/SupervisionRepository/required", keyword: "required", params: { missingProperty: "gitDevice" }, message: "must have required property 'gitDevice'" };
                      if (vErrors === null) {
                        vErrors = [err91];
                      } else {
                        vErrors.push(err91);
                      }
                      errors++;
                    }
                    if (data42.gitInode === void 0) {
                      const err92 = { instancePath: instancePath + "/explorations/" + i5 + "/repository", schemaPath: "#/definitions/SupervisionRepository/required", keyword: "required", params: { missingProperty: "gitInode" }, message: "must have required property 'gitInode'" };
                      if (vErrors === null) {
                        vErrors = [err92];
                      } else {
                        vErrors.push(err92);
                      }
                      errors++;
                    }
                    if (data42.baseline === void 0) {
                      const err93 = { instancePath: instancePath + "/explorations/" + i5 + "/repository", schemaPath: "#/definitions/SupervisionRepository/required", keyword: "required", params: { missingProperty: "baseline" }, message: "must have required property 'baseline'" };
                      if (vErrors === null) {
                        vErrors = [err93];
                      } else {
                        vErrors.push(err93);
                      }
                      errors++;
                    }
                    for (const key7 in data42) {
                      if (!(key7 === "root" || key7 === "device" || key7 === "inode" || key7 === "gitDir" || key7 === "gitDevice" || key7 === "gitInode" || key7 === "baseline")) {
                        const err94 = { instancePath: instancePath + "/explorations/" + i5 + "/repository", schemaPath: "#/definitions/SupervisionRepository/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key7 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err94];
                        } else {
                          vErrors.push(err94);
                        }
                        errors++;
                      }
                    }
                    if (data42.root !== void 0) {
                      if (typeof data42.root !== "string") {
                        const err95 = { instancePath: instancePath + "/explorations/" + i5 + "/repository/root", schemaPath: "#/definitions/SupervisionRepository/properties/root/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err95];
                        } else {
                          vErrors.push(err95);
                        }
                        errors++;
                      }
                    }
                    if (data42.device !== void 0) {
                      if (typeof data42.device !== "string") {
                        const err96 = { instancePath: instancePath + "/explorations/" + i5 + "/repository/device", schemaPath: "#/definitions/SupervisionRepository/properties/device/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err96];
                        } else {
                          vErrors.push(err96);
                        }
                        errors++;
                      }
                    }
                    if (data42.inode !== void 0) {
                      if (typeof data42.inode !== "string") {
                        const err97 = { instancePath: instancePath + "/explorations/" + i5 + "/repository/inode", schemaPath: "#/definitions/SupervisionRepository/properties/inode/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err97];
                        } else {
                          vErrors.push(err97);
                        }
                        errors++;
                      }
                    }
                    if (data42.gitDir !== void 0) {
                      if (typeof data42.gitDir !== "string") {
                        const err98 = { instancePath: instancePath + "/explorations/" + i5 + "/repository/gitDir", schemaPath: "#/definitions/SupervisionRepository/properties/gitDir/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err98];
                        } else {
                          vErrors.push(err98);
                        }
                        errors++;
                      }
                    }
                    if (data42.gitDevice !== void 0) {
                      if (typeof data42.gitDevice !== "string") {
                        const err99 = { instancePath: instancePath + "/explorations/" + i5 + "/repository/gitDevice", schemaPath: "#/definitions/SupervisionRepository/properties/gitDevice/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err99];
                        } else {
                          vErrors.push(err99);
                        }
                        errors++;
                      }
                    }
                    if (data42.gitInode !== void 0) {
                      if (typeof data42.gitInode !== "string") {
                        const err100 = { instancePath: instancePath + "/explorations/" + i5 + "/repository/gitInode", schemaPath: "#/definitions/SupervisionRepository/properties/gitInode/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err100];
                        } else {
                          vErrors.push(err100);
                        }
                        errors++;
                      }
                    }
                    if (data42.baseline !== void 0) {
                      if (typeof data42.baseline !== "string") {
                        const err101 = { instancePath: instancePath + "/explorations/" + i5 + "/repository/baseline", schemaPath: "#/definitions/SupervisionRepository/properties/baseline/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err101];
                        } else {
                          vErrors.push(err101);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err102 = { instancePath: instancePath + "/explorations/" + i5 + "/repository", schemaPath: "#/definitions/SupervisionRepository/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err102];
                    } else {
                      vErrors.push(err102);
                    }
                    errors++;
                  }
                }
                if (data35.binding !== void 0) {
                  let data50 = data35.binding;
                  if (data50 && typeof data50 == "object" && !Array.isArray(data50)) {
                    if (data50.connectionId === void 0) {
                      const err103 = { instancePath: instancePath + "/explorations/" + i5 + "/binding", schemaPath: "#/definitions/SupervisionBinding/required", keyword: "required", params: { missingProperty: "connectionId" }, message: "must have required property 'connectionId'" };
                      if (vErrors === null) {
                        vErrors = [err103];
                      } else {
                        vErrors.push(err103);
                      }
                      errors++;
                    }
                    if (data50.revision === void 0) {
                      const err104 = { instancePath: instancePath + "/explorations/" + i5 + "/binding", schemaPath: "#/definitions/SupervisionBinding/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
                      if (vErrors === null) {
                        vErrors = [err104];
                      } else {
                        vErrors.push(err104);
                      }
                      errors++;
                    }
                    if (data50.modelId === void 0) {
                      const err105 = { instancePath: instancePath + "/explorations/" + i5 + "/binding", schemaPath: "#/definitions/SupervisionBinding/required", keyword: "required", params: { missingProperty: "modelId" }, message: "must have required property 'modelId'" };
                      if (vErrors === null) {
                        vErrors = [err105];
                      } else {
                        vErrors.push(err105);
                      }
                      errors++;
                    }
                    if (data50.runtimeId === void 0) {
                      const err106 = { instancePath: instancePath + "/explorations/" + i5 + "/binding", schemaPath: "#/definitions/SupervisionBinding/required", keyword: "required", params: { missingProperty: "runtimeId" }, message: "must have required property 'runtimeId'" };
                      if (vErrors === null) {
                        vErrors = [err106];
                      } else {
                        vErrors.push(err106);
                      }
                      errors++;
                    }
                    if (data50.profileId === void 0) {
                      const err107 = { instancePath: instancePath + "/explorations/" + i5 + "/binding", schemaPath: "#/definitions/SupervisionBinding/required", keyword: "required", params: { missingProperty: "profileId" }, message: "must have required property 'profileId'" };
                      if (vErrors === null) {
                        vErrors = [err107];
                      } else {
                        vErrors.push(err107);
                      }
                      errors++;
                    }
                    for (const key8 in data50) {
                      if (!(key8 === "connectionId" || key8 === "revision" || key8 === "modelId" || key8 === "runtimeId" || key8 === "profileId")) {
                        const err108 = { instancePath: instancePath + "/explorations/" + i5 + "/binding", schemaPath: "#/definitions/SupervisionBinding/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key8 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err108];
                        } else {
                          vErrors.push(err108);
                        }
                        errors++;
                      }
                    }
                    if (data50.connectionId !== void 0) {
                      if (typeof data50.connectionId !== "string") {
                        const err109 = { instancePath: instancePath + "/explorations/" + i5 + "/binding/connectionId", schemaPath: "#/definitions/SupervisionBinding/properties/connectionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err109];
                        } else {
                          vErrors.push(err109);
                        }
                        errors++;
                      }
                    }
                    if (data50.revision !== void 0) {
                      let data52 = data50.revision;
                      if (!(typeof data52 == "number" && isFinite(data52))) {
                        const err110 = { instancePath: instancePath + "/explorations/" + i5 + "/binding/revision", schemaPath: "#/definitions/SupervisionBinding/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                        if (vErrors === null) {
                          vErrors = [err110];
                        } else {
                          vErrors.push(err110);
                        }
                        errors++;
                      }
                    }
                    if (data50.modelId !== void 0) {
                      if (typeof data50.modelId !== "string") {
                        const err111 = { instancePath: instancePath + "/explorations/" + i5 + "/binding/modelId", schemaPath: "#/definitions/SupervisionBinding/properties/modelId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err111];
                        } else {
                          vErrors.push(err111);
                        }
                        errors++;
                      }
                    }
                    if (data50.runtimeId !== void 0) {
                      let data54 = data50.runtimeId;
                      if (typeof data54 !== "string") {
                        const err112 = { instancePath: instancePath + "/explorations/" + i5 + "/binding/runtimeId", schemaPath: "#/definitions/SupervisionBinding/properties/runtimeId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err112];
                        } else {
                          vErrors.push(err112);
                        }
                        errors++;
                      }
                      if ("codex" !== data54) {
                        const err113 = { instancePath: instancePath + "/explorations/" + i5 + "/binding/runtimeId", schemaPath: "#/definitions/SupervisionBinding/properties/runtimeId/const", keyword: "const", params: { allowedValue: "codex" }, message: "must be equal to constant" };
                        if (vErrors === null) {
                          vErrors = [err113];
                        } else {
                          vErrors.push(err113);
                        }
                        errors++;
                      }
                    }
                    if (data50.profileId !== void 0) {
                      if (typeof data50.profileId !== "string") {
                        const err114 = { instancePath: instancePath + "/explorations/" + i5 + "/binding/profileId", schemaPath: "#/definitions/SupervisionBinding/properties/profileId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err114];
                        } else {
                          vErrors.push(err114);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err115 = { instancePath: instancePath + "/explorations/" + i5 + "/binding", schemaPath: "#/definitions/SupervisionBinding/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err115];
                    } else {
                      vErrors.push(err115);
                    }
                    errors++;
                  }
                }
                if (data35.endpoint !== void 0) {
                  if (typeof data35.endpoint !== "string") {
                    const err116 = { instancePath: instancePath + "/explorations/" + i5 + "/endpoint", schemaPath: "#/properties/explorations/items/properties/endpoint/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err116];
                    } else {
                      vErrors.push(err116);
                    }
                    errors++;
                  }
                }
                if (data35.reason !== void 0) {
                  if (typeof data35.reason !== "string") {
                    const err117 = { instancePath: instancePath + "/explorations/" + i5 + "/reason", schemaPath: "#/properties/explorations/items/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err117];
                    } else {
                      vErrors.push(err117);
                    }
                    errors++;
                  }
                }
              } else {
                const err118 = { instancePath: instancePath + "/explorations/" + i5, schemaPath: "#/properties/explorations/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err118];
                } else {
                  vErrors.push(err118);
                }
                errors++;
              }
            }
          } else {
            const err119 = { instancePath: instancePath + "/explorations", schemaPath: "#/properties/explorations/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err119];
            } else {
              vErrors.push(err119);
            }
            errors++;
          }
        }
        if (data.revision !== void 0) {
          let data58 = data.revision;
          if (!(typeof data58 == "number" && isFinite(data58))) {
            const err120 = { instancePath: instancePath + "/revision", schemaPath: "#/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
            if (vErrors === null) {
              vErrors = [err120];
            } else {
              vErrors.push(err120);
            }
            errors++;
          }
        }
        if (data.draft !== void 0) {
          let data59 = data.draft;
          if (data59 && typeof data59 == "object" && !Array.isArray(data59)) {
            if (data59.objective === void 0) {
              const err121 = { instancePath: instancePath + "/draft", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "objective" }, message: "must have required property 'objective'" };
              if (vErrors === null) {
                vErrors = [err121];
              } else {
                vErrors.push(err121);
              }
              errors++;
            }
            if (data59.files === void 0) {
              const err122 = { instancePath: instancePath + "/draft", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "files" }, message: "must have required property 'files'" };
              if (vErrors === null) {
                vErrors = [err122];
              } else {
                vErrors.push(err122);
              }
              errors++;
            }
            if (data59.maxTurns === void 0) {
              const err123 = { instancePath: instancePath + "/draft", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "maxTurns" }, message: "must have required property 'maxTurns'" };
              if (vErrors === null) {
                vErrors = [err123];
              } else {
                vErrors.push(err123);
              }
              errors++;
            }
            if (data59.checks === void 0) {
              const err124 = { instancePath: instancePath + "/draft", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "checks" }, message: "must have required property 'checks'" };
              if (vErrors === null) {
                vErrors = [err124];
              } else {
                vErrors.push(err124);
              }
              errors++;
            }
            for (const key9 in data59) {
              if (!(key9 === "objective" || key9 === "files" || key9 === "maxTurns" || key9 === "checks")) {
                const err125 = { instancePath: instancePath + "/draft", schemaPath: "#/definitions/SupervisionBrief/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key9 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err125];
                } else {
                  vErrors.push(err125);
                }
                errors++;
              }
            }
            if (data59.objective !== void 0) {
              if (typeof data59.objective !== "string") {
                const err126 = { instancePath: instancePath + "/draft/objective", schemaPath: "#/definitions/SupervisionBrief/properties/objective/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err126];
                } else {
                  vErrors.push(err126);
                }
                errors++;
              }
            }
            if (data59.files !== void 0) {
              let data61 = data59.files;
              if (Array.isArray(data61)) {
                const len7 = data61.length;
                for (let i7 = 0; i7 < len7; i7++) {
                  if (typeof data61[i7] !== "string") {
                    const err127 = { instancePath: instancePath + "/draft/files/" + i7, schemaPath: "#/definitions/SupervisionBrief/properties/files/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err127];
                    } else {
                      vErrors.push(err127);
                    }
                    errors++;
                  }
                }
              } else {
                const err128 = { instancePath: instancePath + "/draft/files", schemaPath: "#/definitions/SupervisionBrief/properties/files/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                if (vErrors === null) {
                  vErrors = [err128];
                } else {
                  vErrors.push(err128);
                }
                errors++;
              }
            }
            if (data59.maxTurns !== void 0) {
              let data63 = data59.maxTurns;
              if (!(typeof data63 == "number" && isFinite(data63))) {
                const err129 = { instancePath: instancePath + "/draft/maxTurns", schemaPath: "#/definitions/SupervisionBrief/properties/maxTurns/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err129];
                } else {
                  vErrors.push(err129);
                }
                errors++;
              }
            }
            if (data59.checks !== void 0) {
              let data64 = data59.checks;
              if (Array.isArray(data64)) {
                const len8 = data64.length;
                for (let i8 = 0; i8 < len8; i8++) {
                  let data65 = data64[i8];
                  if (data65 && typeof data65 == "object" && !Array.isArray(data65)) {
                    if (data65.criterion === void 0) {
                      const err130 = { instancePath: instancePath + "/draft/checks/" + i8, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "criterion" }, message: "must have required property 'criterion'" };
                      if (vErrors === null) {
                        vErrors = [err130];
                      } else {
                        vErrors.push(err130);
                      }
                      errors++;
                    }
                    if (data65.executable === void 0) {
                      const err131 = { instancePath: instancePath + "/draft/checks/" + i8, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "executable" }, message: "must have required property 'executable'" };
                      if (vErrors === null) {
                        vErrors = [err131];
                      } else {
                        vErrors.push(err131);
                      }
                      errors++;
                    }
                    if (data65.args === void 0) {
                      const err132 = { instancePath: instancePath + "/draft/checks/" + i8, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "args" }, message: "must have required property 'args'" };
                      if (vErrors === null) {
                        vErrors = [err132];
                      } else {
                        vErrors.push(err132);
                      }
                      errors++;
                    }
                    for (const key10 in data65) {
                      if (!(key10 === "criterion" || key10 === "executable" || key10 === "args")) {
                        const err133 = { instancePath: instancePath + "/draft/checks/" + i8, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key10 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err133];
                        } else {
                          vErrors.push(err133);
                        }
                        errors++;
                      }
                    }
                    if (data65.criterion !== void 0) {
                      if (typeof data65.criterion !== "string") {
                        const err134 = { instancePath: instancePath + "/draft/checks/" + i8 + "/criterion", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/criterion/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err134];
                        } else {
                          vErrors.push(err134);
                        }
                        errors++;
                      }
                    }
                    if (data65.executable !== void 0) {
                      if (typeof data65.executable !== "string") {
                        const err135 = { instancePath: instancePath + "/draft/checks/" + i8 + "/executable", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/executable/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err135];
                        } else {
                          vErrors.push(err135);
                        }
                        errors++;
                      }
                    }
                    if (data65.args !== void 0) {
                      let data68 = data65.args;
                      if (Array.isArray(data68)) {
                        const len9 = data68.length;
                        for (let i9 = 0; i9 < len9; i9++) {
                          if (typeof data68[i9] !== "string") {
                            const err136 = { instancePath: instancePath + "/draft/checks/" + i8 + "/args/" + i9, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/args/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err136];
                            } else {
                              vErrors.push(err136);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err137 = { instancePath: instancePath + "/draft/checks/" + i8 + "/args", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/args/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                        if (vErrors === null) {
                          vErrors = [err137];
                        } else {
                          vErrors.push(err137);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err138 = { instancePath: instancePath + "/draft/checks/" + i8, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err138];
                    } else {
                      vErrors.push(err138);
                    }
                    errors++;
                  }
                }
              } else {
                const err139 = { instancePath: instancePath + "/draft/checks", schemaPath: "#/definitions/SupervisionBrief/properties/checks/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                if (vErrors === null) {
                  vErrors = [err139];
                } else {
                  vErrors.push(err139);
                }
                errors++;
              }
            }
          } else {
            const err140 = { instancePath: instancePath + "/draft", schemaPath: "#/definitions/SupervisionBrief/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err140];
            } else {
              vErrors.push(err140);
            }
            errors++;
          }
        }
        if (data.messages !== void 0) {
          let data70 = data.messages;
          if (Array.isArray(data70)) {
            const len10 = data70.length;
            for (let i10 = 0; i10 < len10; i10++) {
              let data71 = data70[i10];
              if (data71 && typeof data71 == "object" && !Array.isArray(data71)) {
                if (data71.speaker === void 0) {
                  const err141 = { instancePath: instancePath + "/messages/" + i10, schemaPath: "#/properties/messages/items/required", keyword: "required", params: { missingProperty: "speaker" }, message: "must have required property 'speaker'" };
                  if (vErrors === null) {
                    vErrors = [err141];
                  } else {
                    vErrors.push(err141);
                  }
                  errors++;
                }
                if (data71.text === void 0) {
                  const err142 = { instancePath: instancePath + "/messages/" + i10, schemaPath: "#/properties/messages/items/required", keyword: "required", params: { missingProperty: "text" }, message: "must have required property 'text'" };
                  if (vErrors === null) {
                    vErrors = [err142];
                  } else {
                    vErrors.push(err142);
                  }
                  errors++;
                }
                for (const key11 in data71) {
                  if (!(key11 === "id" || key11 === "topicId" || key11 === "goalId" || key11 === "speaker" || key11 === "text")) {
                    const err143 = { instancePath: instancePath + "/messages/" + i10, schemaPath: "#/properties/messages/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key11 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err143];
                    } else {
                      vErrors.push(err143);
                    }
                    errors++;
                  }
                }
                if (data71.id !== void 0) {
                  if (typeof data71.id !== "string") {
                    const err144 = { instancePath: instancePath + "/messages/" + i10 + "/id", schemaPath: "#/properties/messages/items/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err144];
                    } else {
                      vErrors.push(err144);
                    }
                    errors++;
                  }
                }
                if (data71.topicId !== void 0) {
                  if (typeof data71.topicId !== "string") {
                    const err145 = { instancePath: instancePath + "/messages/" + i10 + "/topicId", schemaPath: "#/properties/messages/items/properties/topicId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err145];
                    } else {
                      vErrors.push(err145);
                    }
                    errors++;
                  }
                }
                if (data71.goalId !== void 0) {
                  if (typeof data71.goalId !== "string") {
                    const err146 = { instancePath: instancePath + "/messages/" + i10 + "/goalId", schemaPath: "#/properties/messages/items/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err146];
                    } else {
                      vErrors.push(err146);
                    }
                    errors++;
                  }
                }
                if (data71.speaker !== void 0) {
                  let data75 = data71.speaker;
                  if (typeof data75 !== "string") {
                    const err147 = { instancePath: instancePath + "/messages/" + i10 + "/speaker", schemaPath: "#/properties/messages/items/properties/speaker/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err147];
                    } else {
                      vErrors.push(err147);
                    }
                    errors++;
                  }
                  if (!(data75 === "user" || data75 === "assistant" || data75 === "host")) {
                    const err148 = { instancePath: instancePath + "/messages/" + i10 + "/speaker", schemaPath: "#/properties/messages/items/properties/speaker/enum", keyword: "enum", params: { allowedValues: schema19.properties.messages.items.properties.speaker.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err148];
                    } else {
                      vErrors.push(err148);
                    }
                    errors++;
                  }
                }
                if (data71.text !== void 0) {
                  if (typeof data71.text !== "string") {
                    const err149 = { instancePath: instancePath + "/messages/" + i10 + "/text", schemaPath: "#/properties/messages/items/properties/text/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err149];
                    } else {
                      vErrors.push(err149);
                    }
                    errors++;
                  }
                }
              } else {
                const err150 = { instancePath: instancePath + "/messages/" + i10, schemaPath: "#/properties/messages/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err150];
                } else {
                  vErrors.push(err150);
                }
                errors++;
              }
            }
          } else {
            const err151 = { instancePath: instancePath + "/messages", schemaPath: "#/properties/messages/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err151];
            } else {
              vErrors.push(err151);
            }
            errors++;
          }
        }
        if (data.goals !== void 0) {
          let data77 = data.goals;
          if (Array.isArray(data77)) {
            const len11 = data77.length;
            for (let i11 = 0; i11 < len11; i11++) {
              let data78 = data77[i11];
              if (data78 && typeof data78 == "object" && !Array.isArray(data78)) {
                if (data78.id === void 0) {
                  const err152 = { instancePath: instancePath + "/goals/" + i11, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                  if (vErrors === null) {
                    vErrors = [err152];
                  } else {
                    vErrors.push(err152);
                  }
                  errors++;
                }
                if (data78.brief === void 0) {
                  const err153 = { instancePath: instancePath + "/goals/" + i11, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "brief" }, message: "must have required property 'brief'" };
                  if (vErrors === null) {
                    vErrors = [err153];
                  } else {
                    vErrors.push(err153);
                  }
                  errors++;
                }
                if (data78.revision === void 0) {
                  const err154 = { instancePath: instancePath + "/goals/" + i11, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
                  if (vErrors === null) {
                    vErrors = [err154];
                  } else {
                    vErrors.push(err154);
                  }
                  errors++;
                }
                if (data78.state === void 0) {
                  const err155 = { instancePath: instancePath + "/goals/" + i11, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "state" }, message: "must have required property 'state'" };
                  if (vErrors === null) {
                    vErrors = [err155];
                  } else {
                    vErrors.push(err155);
                  }
                  errors++;
                }
                if (data78.used === void 0) {
                  const err156 = { instancePath: instancePath + "/goals/" + i11, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "used" }, message: "must have required property 'used'" };
                  if (vErrors === null) {
                    vErrors = [err156];
                  } else {
                    vErrors.push(err156);
                  }
                  errors++;
                }
                if (data78.reserved === void 0) {
                  const err157 = { instancePath: instancePath + "/goals/" + i11, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "reserved" }, message: "must have required property 'reserved'" };
                  if (vErrors === null) {
                    vErrors = [err157];
                  } else {
                    vErrors.push(err157);
                  }
                  errors++;
                }
                if (data78.remaining === void 0) {
                  const err158 = { instancePath: instancePath + "/goals/" + i11, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "remaining" }, message: "must have required property 'remaining'" };
                  if (vErrors === null) {
                    vErrors = [err158];
                  } else {
                    vErrors.push(err158);
                  }
                  errors++;
                }
                if (data78.reason === void 0) {
                  const err159 = { instancePath: instancePath + "/goals/" + i11, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "reason" }, message: "must have required property 'reason'" };
                  if (vErrors === null) {
                    vErrors = [err159];
                  } else {
                    vErrors.push(err159);
                  }
                  errors++;
                }
                if (data78.decisions === void 0) {
                  const err160 = { instancePath: instancePath + "/goals/" + i11, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "decisions" }, message: "must have required property 'decisions'" };
                  if (vErrors === null) {
                    vErrors = [err160];
                  } else {
                    vErrors.push(err160);
                  }
                  errors++;
                }
                if (data78.delegations === void 0) {
                  const err161 = { instancePath: instancePath + "/goals/" + i11, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "delegations" }, message: "must have required property 'delegations'" };
                  if (vErrors === null) {
                    vErrors = [err161];
                  } else {
                    vErrors.push(err161);
                  }
                  errors++;
                }
                if (data78.candidate === void 0) {
                  const err162 = { instancePath: instancePath + "/goals/" + i11, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "candidate" }, message: "must have required property 'candidate'" };
                  if (vErrors === null) {
                    vErrors = [err162];
                  } else {
                    vErrors.push(err162);
                  }
                  errors++;
                }
                if (data78.evidence === void 0) {
                  const err163 = { instancePath: instancePath + "/goals/" + i11, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "evidence" }, message: "must have required property 'evidence'" };
                  if (vErrors === null) {
                    vErrors = [err163];
                  } else {
                    vErrors.push(err163);
                  }
                  errors++;
                }
                for (const key12 in data78) {
                  if (!func2.call(schema19.properties.goals.items.properties, key12)) {
                    const err164 = { instancePath: instancePath + "/goals/" + i11, schemaPath: "#/properties/goals/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key12 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err164];
                    } else {
                      vErrors.push(err164);
                    }
                    errors++;
                  }
                }
                if (data78.id !== void 0) {
                  if (typeof data78.id !== "string") {
                    const err165 = { instancePath: instancePath + "/goals/" + i11 + "/id", schemaPath: "#/properties/goals/items/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err165];
                    } else {
                      vErrors.push(err165);
                    }
                    errors++;
                  }
                }
                if (data78.brief !== void 0) {
                  let data80 = data78.brief;
                  if (data80 && typeof data80 == "object" && !Array.isArray(data80)) {
                    if (data80.objective === void 0) {
                      const err166 = { instancePath: instancePath + "/goals/" + i11 + "/brief", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "objective" }, message: "must have required property 'objective'" };
                      if (vErrors === null) {
                        vErrors = [err166];
                      } else {
                        vErrors.push(err166);
                      }
                      errors++;
                    }
                    if (data80.files === void 0) {
                      const err167 = { instancePath: instancePath + "/goals/" + i11 + "/brief", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "files" }, message: "must have required property 'files'" };
                      if (vErrors === null) {
                        vErrors = [err167];
                      } else {
                        vErrors.push(err167);
                      }
                      errors++;
                    }
                    if (data80.maxTurns === void 0) {
                      const err168 = { instancePath: instancePath + "/goals/" + i11 + "/brief", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "maxTurns" }, message: "must have required property 'maxTurns'" };
                      if (vErrors === null) {
                        vErrors = [err168];
                      } else {
                        vErrors.push(err168);
                      }
                      errors++;
                    }
                    if (data80.checks === void 0) {
                      const err169 = { instancePath: instancePath + "/goals/" + i11 + "/brief", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "checks" }, message: "must have required property 'checks'" };
                      if (vErrors === null) {
                        vErrors = [err169];
                      } else {
                        vErrors.push(err169);
                      }
                      errors++;
                    }
                    for (const key13 in data80) {
                      if (!(key13 === "objective" || key13 === "files" || key13 === "maxTurns" || key13 === "checks")) {
                        const err170 = { instancePath: instancePath + "/goals/" + i11 + "/brief", schemaPath: "#/definitions/SupervisionBrief/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key13 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err170];
                        } else {
                          vErrors.push(err170);
                        }
                        errors++;
                      }
                    }
                    if (data80.objective !== void 0) {
                      if (typeof data80.objective !== "string") {
                        const err171 = { instancePath: instancePath + "/goals/" + i11 + "/brief/objective", schemaPath: "#/definitions/SupervisionBrief/properties/objective/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err171];
                        } else {
                          vErrors.push(err171);
                        }
                        errors++;
                      }
                    }
                    if (data80.files !== void 0) {
                      let data82 = data80.files;
                      if (Array.isArray(data82)) {
                        const len12 = data82.length;
                        for (let i12 = 0; i12 < len12; i12++) {
                          if (typeof data82[i12] !== "string") {
                            const err172 = { instancePath: instancePath + "/goals/" + i11 + "/brief/files/" + i12, schemaPath: "#/definitions/SupervisionBrief/properties/files/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err172];
                            } else {
                              vErrors.push(err172);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err173 = { instancePath: instancePath + "/goals/" + i11 + "/brief/files", schemaPath: "#/definitions/SupervisionBrief/properties/files/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                        if (vErrors === null) {
                          vErrors = [err173];
                        } else {
                          vErrors.push(err173);
                        }
                        errors++;
                      }
                    }
                    if (data80.maxTurns !== void 0) {
                      let data84 = data80.maxTurns;
                      if (!(typeof data84 == "number" && isFinite(data84))) {
                        const err174 = { instancePath: instancePath + "/goals/" + i11 + "/brief/maxTurns", schemaPath: "#/definitions/SupervisionBrief/properties/maxTurns/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                        if (vErrors === null) {
                          vErrors = [err174];
                        } else {
                          vErrors.push(err174);
                        }
                        errors++;
                      }
                    }
                    if (data80.checks !== void 0) {
                      let data85 = data80.checks;
                      if (Array.isArray(data85)) {
                        const len13 = data85.length;
                        for (let i13 = 0; i13 < len13; i13++) {
                          let data86 = data85[i13];
                          if (data86 && typeof data86 == "object" && !Array.isArray(data86)) {
                            if (data86.criterion === void 0) {
                              const err175 = { instancePath: instancePath + "/goals/" + i11 + "/brief/checks/" + i13, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "criterion" }, message: "must have required property 'criterion'" };
                              if (vErrors === null) {
                                vErrors = [err175];
                              } else {
                                vErrors.push(err175);
                              }
                              errors++;
                            }
                            if (data86.executable === void 0) {
                              const err176 = { instancePath: instancePath + "/goals/" + i11 + "/brief/checks/" + i13, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "executable" }, message: "must have required property 'executable'" };
                              if (vErrors === null) {
                                vErrors = [err176];
                              } else {
                                vErrors.push(err176);
                              }
                              errors++;
                            }
                            if (data86.args === void 0) {
                              const err177 = { instancePath: instancePath + "/goals/" + i11 + "/brief/checks/" + i13, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "args" }, message: "must have required property 'args'" };
                              if (vErrors === null) {
                                vErrors = [err177];
                              } else {
                                vErrors.push(err177);
                              }
                              errors++;
                            }
                            for (const key14 in data86) {
                              if (!(key14 === "criterion" || key14 === "executable" || key14 === "args")) {
                                const err178 = { instancePath: instancePath + "/goals/" + i11 + "/brief/checks/" + i13, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key14 }, message: "must NOT have additional properties" };
                                if (vErrors === null) {
                                  vErrors = [err178];
                                } else {
                                  vErrors.push(err178);
                                }
                                errors++;
                              }
                            }
                            if (data86.criterion !== void 0) {
                              if (typeof data86.criterion !== "string") {
                                const err179 = { instancePath: instancePath + "/goals/" + i11 + "/brief/checks/" + i13 + "/criterion", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/criterion/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err179];
                                } else {
                                  vErrors.push(err179);
                                }
                                errors++;
                              }
                            }
                            if (data86.executable !== void 0) {
                              if (typeof data86.executable !== "string") {
                                const err180 = { instancePath: instancePath + "/goals/" + i11 + "/brief/checks/" + i13 + "/executable", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/executable/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err180];
                                } else {
                                  vErrors.push(err180);
                                }
                                errors++;
                              }
                            }
                            if (data86.args !== void 0) {
                              let data89 = data86.args;
                              if (Array.isArray(data89)) {
                                const len14 = data89.length;
                                for (let i14 = 0; i14 < len14; i14++) {
                                  if (typeof data89[i14] !== "string") {
                                    const err181 = { instancePath: instancePath + "/goals/" + i11 + "/brief/checks/" + i13 + "/args/" + i14, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/args/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err181];
                                    } else {
                                      vErrors.push(err181);
                                    }
                                    errors++;
                                  }
                                }
                              } else {
                                const err182 = { instancePath: instancePath + "/goals/" + i11 + "/brief/checks/" + i13 + "/args", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/args/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                                if (vErrors === null) {
                                  vErrors = [err182];
                                } else {
                                  vErrors.push(err182);
                                }
                                errors++;
                              }
                            }
                          } else {
                            const err183 = { instancePath: instancePath + "/goals/" + i11 + "/brief/checks/" + i13, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                            if (vErrors === null) {
                              vErrors = [err183];
                            } else {
                              vErrors.push(err183);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err184 = { instancePath: instancePath + "/goals/" + i11 + "/brief/checks", schemaPath: "#/definitions/SupervisionBrief/properties/checks/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                        if (vErrors === null) {
                          vErrors = [err184];
                        } else {
                          vErrors.push(err184);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err185 = { instancePath: instancePath + "/goals/" + i11 + "/brief", schemaPath: "#/definitions/SupervisionBrief/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err185];
                    } else {
                      vErrors.push(err185);
                    }
                    errors++;
                  }
                }
                if (data78.revision !== void 0) {
                  let data91 = data78.revision;
                  if (!(typeof data91 == "number" && isFinite(data91))) {
                    const err186 = { instancePath: instancePath + "/goals/" + i11 + "/revision", schemaPath: "#/properties/goals/items/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err186];
                    } else {
                      vErrors.push(err186);
                    }
                    errors++;
                  }
                }
                if (data78.state !== void 0) {
                  if (typeof data78.state !== "string") {
                    const err187 = { instancePath: instancePath + "/goals/" + i11 + "/state", schemaPath: "#/properties/goals/items/properties/state/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err187];
                    } else {
                      vErrors.push(err187);
                    }
                    errors++;
                  }
                }
                if (data78.used !== void 0) {
                  let data93 = data78.used;
                  if (!(typeof data93 == "number" && isFinite(data93))) {
                    const err188 = { instancePath: instancePath + "/goals/" + i11 + "/used", schemaPath: "#/properties/goals/items/properties/used/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err188];
                    } else {
                      vErrors.push(err188);
                    }
                    errors++;
                  }
                }
                if (data78.reserved !== void 0) {
                  let data94 = data78.reserved;
                  if (!(typeof data94 == "number" && isFinite(data94))) {
                    const err189 = { instancePath: instancePath + "/goals/" + i11 + "/reserved", schemaPath: "#/properties/goals/items/properties/reserved/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err189];
                    } else {
                      vErrors.push(err189);
                    }
                    errors++;
                  }
                }
                if (data78.remaining !== void 0) {
                  let data95 = data78.remaining;
                  if (!(typeof data95 == "number" && isFinite(data95))) {
                    const err190 = { instancePath: instancePath + "/goals/" + i11 + "/remaining", schemaPath: "#/properties/goals/items/properties/remaining/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err190];
                    } else {
                      vErrors.push(err190);
                    }
                    errors++;
                  }
                }
                if (data78.reason !== void 0) {
                  if (typeof data78.reason !== "string") {
                    const err191 = { instancePath: instancePath + "/goals/" + i11 + "/reason", schemaPath: "#/properties/goals/items/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err191];
                    } else {
                      vErrors.push(err191);
                    }
                    errors++;
                  }
                }
                if (data78.decisions !== void 0) {
                  let data97 = data78.decisions;
                  if (Array.isArray(data97)) {
                    const len15 = data97.length;
                    for (let i15 = 0; i15 < len15; i15++) {
                      let data98 = data97[i15];
                      if (data98 && typeof data98 == "object" && !Array.isArray(data98)) {
                        if (data98.id === void 0) {
                          const err192 = { instancePath: instancePath + "/goals/" + i11 + "/decisions/" + i15, schemaPath: "#/properties/goals/items/properties/decisions/items/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                          if (vErrors === null) {
                            vErrors = [err192];
                          } else {
                            vErrors.push(err192);
                          }
                          errors++;
                        }
                        if (data98.revision === void 0) {
                          const err193 = { instancePath: instancePath + "/goals/" + i11 + "/decisions/" + i15, schemaPath: "#/properties/goals/items/properties/decisions/items/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
                          if (vErrors === null) {
                            vErrors = [err193];
                          } else {
                            vErrors.push(err193);
                          }
                          errors++;
                        }
                        if (data98.detail === void 0) {
                          const err194 = { instancePath: instancePath + "/goals/" + i11 + "/decisions/" + i15, schemaPath: "#/properties/goals/items/properties/decisions/items/required", keyword: "required", params: { missingProperty: "detail" }, message: "must have required property 'detail'" };
                          if (vErrors === null) {
                            vErrors = [err194];
                          } else {
                            vErrors.push(err194);
                          }
                          errors++;
                        }
                        if (data98.state === void 0) {
                          const err195 = { instancePath: instancePath + "/goals/" + i11 + "/decisions/" + i15, schemaPath: "#/properties/goals/items/properties/decisions/items/required", keyword: "required", params: { missingProperty: "state" }, message: "must have required property 'state'" };
                          if (vErrors === null) {
                            vErrors = [err195];
                          } else {
                            vErrors.push(err195);
                          }
                          errors++;
                        }
                        for (const key15 in data98) {
                          if (!(key15 === "id" || key15 === "revision" || key15 === "detail" || key15 === "state")) {
                            const err196 = { instancePath: instancePath + "/goals/" + i11 + "/decisions/" + i15, schemaPath: "#/properties/goals/items/properties/decisions/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key15 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err196];
                            } else {
                              vErrors.push(err196);
                            }
                            errors++;
                          }
                        }
                        if (data98.id !== void 0) {
                          if (typeof data98.id !== "string") {
                            const err197 = { instancePath: instancePath + "/goals/" + i11 + "/decisions/" + i15 + "/id", schemaPath: "#/properties/goals/items/properties/decisions/items/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err197];
                            } else {
                              vErrors.push(err197);
                            }
                            errors++;
                          }
                        }
                        if (data98.revision !== void 0) {
                          let data100 = data98.revision;
                          if (!(typeof data100 == "number" && isFinite(data100))) {
                            const err198 = { instancePath: instancePath + "/goals/" + i11 + "/decisions/" + i15 + "/revision", schemaPath: "#/properties/goals/items/properties/decisions/items/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                            if (vErrors === null) {
                              vErrors = [err198];
                            } else {
                              vErrors.push(err198);
                            }
                            errors++;
                          }
                        }
                        if (data98.detail !== void 0) {
                          if (typeof data98.detail !== "string") {
                            const err199 = { instancePath: instancePath + "/goals/" + i11 + "/decisions/" + i15 + "/detail", schemaPath: "#/properties/goals/items/properties/decisions/items/properties/detail/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err199];
                            } else {
                              vErrors.push(err199);
                            }
                            errors++;
                          }
                        }
                        if (data98.state !== void 0) {
                          if (typeof data98.state !== "string") {
                            const err200 = { instancePath: instancePath + "/goals/" + i11 + "/decisions/" + i15 + "/state", schemaPath: "#/properties/goals/items/properties/decisions/items/properties/state/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err200];
                            } else {
                              vErrors.push(err200);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err201 = { instancePath: instancePath + "/goals/" + i11 + "/decisions/" + i15, schemaPath: "#/properties/goals/items/properties/decisions/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err201];
                        } else {
                          vErrors.push(err201);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err202 = { instancePath: instancePath + "/goals/" + i11 + "/decisions", schemaPath: "#/properties/goals/items/properties/decisions/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err202];
                    } else {
                      vErrors.push(err202);
                    }
                    errors++;
                  }
                }
                if (data78.delegations !== void 0) {
                  let data103 = data78.delegations;
                  if (Array.isArray(data103)) {
                    const len16 = data103.length;
                    for (let i16 = 0; i16 < len16; i16++) {
                      let data104 = data103[i16];
                      if (data104 && typeof data104 == "object" && !Array.isArray(data104)) {
                        if (data104.id === void 0) {
                          const err203 = { instancePath: instancePath + "/goals/" + i11 + "/delegations/" + i16, schemaPath: "#/properties/goals/items/properties/delegations/items/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                          if (vErrors === null) {
                            vErrors = [err203];
                          } else {
                            vErrors.push(err203);
                          }
                          errors++;
                        }
                        if (data104.instruction === void 0) {
                          const err204 = { instancePath: instancePath + "/goals/" + i11 + "/delegations/" + i16, schemaPath: "#/properties/goals/items/properties/delegations/items/required", keyword: "required", params: { missingProperty: "instruction" }, message: "must have required property 'instruction'" };
                          if (vErrors === null) {
                            vErrors = [err204];
                          } else {
                            vErrors.push(err204);
                          }
                          errors++;
                        }
                        if (data104.state === void 0) {
                          const err205 = { instancePath: instancePath + "/goals/" + i11 + "/delegations/" + i16, schemaPath: "#/properties/goals/items/properties/delegations/items/required", keyword: "required", params: { missingProperty: "state" }, message: "must have required property 'state'" };
                          if (vErrors === null) {
                            vErrors = [err205];
                          } else {
                            vErrors.push(err205);
                          }
                          errors++;
                        }
                        if (data104.version === void 0) {
                          const err206 = { instancePath: instancePath + "/goals/" + i11 + "/delegations/" + i16, schemaPath: "#/properties/goals/items/properties/delegations/items/required", keyword: "required", params: { missingProperty: "version" }, message: "must have required property 'version'" };
                          if (vErrors === null) {
                            vErrors = [err206];
                          } else {
                            vErrors.push(err206);
                          }
                          errors++;
                        }
                        if (data104.revision === void 0) {
                          const err207 = { instancePath: instancePath + "/goals/" + i11 + "/delegations/" + i16, schemaPath: "#/properties/goals/items/properties/delegations/items/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
                          if (vErrors === null) {
                            vErrors = [err207];
                          } else {
                            vErrors.push(err207);
                          }
                          errors++;
                        }
                        for (const key16 in data104) {
                          if (!(key16 === "id" || key16 === "instruction" || key16 === "state" || key16 === "version" || key16 === "revision")) {
                            const err208 = { instancePath: instancePath + "/goals/" + i11 + "/delegations/" + i16, schemaPath: "#/properties/goals/items/properties/delegations/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key16 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err208];
                            } else {
                              vErrors.push(err208);
                            }
                            errors++;
                          }
                        }
                        if (data104.id !== void 0) {
                          if (typeof data104.id !== "string") {
                            const err209 = { instancePath: instancePath + "/goals/" + i11 + "/delegations/" + i16 + "/id", schemaPath: "#/properties/goals/items/properties/delegations/items/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err209];
                            } else {
                              vErrors.push(err209);
                            }
                            errors++;
                          }
                        }
                        if (data104.instruction !== void 0) {
                          if (typeof data104.instruction !== "string") {
                            const err210 = { instancePath: instancePath + "/goals/" + i11 + "/delegations/" + i16 + "/instruction", schemaPath: "#/properties/goals/items/properties/delegations/items/properties/instruction/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err210];
                            } else {
                              vErrors.push(err210);
                            }
                            errors++;
                          }
                        }
                        if (data104.state !== void 0) {
                          if (typeof data104.state !== "string") {
                            const err211 = { instancePath: instancePath + "/goals/" + i11 + "/delegations/" + i16 + "/state", schemaPath: "#/properties/goals/items/properties/delegations/items/properties/state/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err211];
                            } else {
                              vErrors.push(err211);
                            }
                            errors++;
                          }
                        }
                        if (data104.version !== void 0) {
                          if (typeof data104.version !== "string") {
                            const err212 = { instancePath: instancePath + "/goals/" + i11 + "/delegations/" + i16 + "/version", schemaPath: "#/properties/goals/items/properties/delegations/items/properties/version/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err212];
                            } else {
                              vErrors.push(err212);
                            }
                            errors++;
                          }
                        }
                        if (data104.revision !== void 0) {
                          let data109 = data104.revision;
                          if (!(typeof data109 == "number" && isFinite(data109))) {
                            const err213 = { instancePath: instancePath + "/goals/" + i11 + "/delegations/" + i16 + "/revision", schemaPath: "#/properties/goals/items/properties/delegations/items/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                            if (vErrors === null) {
                              vErrors = [err213];
                            } else {
                              vErrors.push(err213);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err214 = { instancePath: instancePath + "/goals/" + i11 + "/delegations/" + i16, schemaPath: "#/properties/goals/items/properties/delegations/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err214];
                        } else {
                          vErrors.push(err214);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err215 = { instancePath: instancePath + "/goals/" + i11 + "/delegations", schemaPath: "#/properties/goals/items/properties/delegations/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err215];
                    } else {
                      vErrors.push(err215);
                    }
                    errors++;
                  }
                }
                if (data78.candidate !== void 0) {
                  if (typeof data78.candidate !== "string") {
                    const err216 = { instancePath: instancePath + "/goals/" + i11 + "/candidate", schemaPath: "#/properties/goals/items/properties/candidate/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err216];
                    } else {
                      vErrors.push(err216);
                    }
                    errors++;
                  }
                }
                if (data78.evidence !== void 0) {
                  let data111 = data78.evidence;
                  if (Array.isArray(data111)) {
                    const len17 = data111.length;
                    for (let i17 = 0; i17 < len17; i17++) {
                      if (typeof data111[i17] !== "string") {
                        const err217 = { instancePath: instancePath + "/goals/" + i11 + "/evidence/" + i17, schemaPath: "#/properties/goals/items/properties/evidence/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err217];
                        } else {
                          vErrors.push(err217);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err218 = { instancePath: instancePath + "/goals/" + i11 + "/evidence", schemaPath: "#/properties/goals/items/properties/evidence/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err218];
                    } else {
                      vErrors.push(err218);
                    }
                    errors++;
                  }
                }
              } else {
                const err219 = { instancePath: instancePath + "/goals/" + i11, schemaPath: "#/properties/goals/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err219];
                } else {
                  vErrors.push(err219);
                }
                errors++;
              }
            }
          } else {
            const err220 = { instancePath: instancePath + "/goals", schemaPath: "#/properties/goals/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err220];
            } else {
              vErrors.push(err220);
            }
            errors++;
          }
        }
      } else {
        const err221 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err221];
        } else {
          vErrors.push(err221);
        }
        errors++;
      }
      validate14.errors = vErrors;
      return errors === 0;
    }
    function validate11(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.connections === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "connections" }, message: "must have required property 'connections'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.environments === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "environments" }, message: "must have required property 'environments'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "connections" || key0 === "environments")) {
            const err2 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
        }
        if (data.connections !== void 0) {
          let data0 = data.connections;
          if (Array.isArray(data0)) {
            const len0 = data0.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data1 = data0[i0];
              if (data1 && typeof data1 == "object" && !Array.isArray(data1)) {
                if (data1.id === void 0) {
                  const err3 = { instancePath: instancePath + "/connections/" + i0, schemaPath: "#/properties/connections/items/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                  if (vErrors === null) {
                    vErrors = [err3];
                  } else {
                    vErrors.push(err3);
                  }
                  errors++;
                }
                if (data1.label === void 0) {
                  const err4 = { instancePath: instancePath + "/connections/" + i0, schemaPath: "#/properties/connections/items/required", keyword: "required", params: { missingProperty: "label" }, message: "must have required property 'label'" };
                  if (vErrors === null) {
                    vErrors = [err4];
                  } else {
                    vErrors.push(err4);
                  }
                  errors++;
                }
                if (data1.endpoint === void 0) {
                  const err5 = { instancePath: instancePath + "/connections/" + i0, schemaPath: "#/properties/connections/items/required", keyword: "required", params: { missingProperty: "endpoint" }, message: "must have required property 'endpoint'" };
                  if (vErrors === null) {
                    vErrors = [err5];
                  } else {
                    vErrors.push(err5);
                  }
                  errors++;
                }
                if (data1.revision === void 0) {
                  const err6 = { instancePath: instancePath + "/connections/" + i0, schemaPath: "#/properties/connections/items/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
                  if (vErrors === null) {
                    vErrors = [err6];
                  } else {
                    vErrors.push(err6);
                  }
                  errors++;
                }
                for (const key1 in data1) {
                  if (!(key1 === "id" || key1 === "label" || key1 === "endpoint" || key1 === "revision")) {
                    const err7 = { instancePath: instancePath + "/connections/" + i0, schemaPath: "#/properties/connections/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err7];
                    } else {
                      vErrors.push(err7);
                    }
                    errors++;
                  }
                }
                if (data1.id !== void 0) {
                  if (typeof data1.id !== "string") {
                    const err8 = { instancePath: instancePath + "/connections/" + i0 + "/id", schemaPath: "#/properties/connections/items/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err8];
                    } else {
                      vErrors.push(err8);
                    }
                    errors++;
                  }
                }
                if (data1.label !== void 0) {
                  if (typeof data1.label !== "string") {
                    const err9 = { instancePath: instancePath + "/connections/" + i0 + "/label", schemaPath: "#/properties/connections/items/properties/label/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err9];
                    } else {
                      vErrors.push(err9);
                    }
                    errors++;
                  }
                }
                if (data1.endpoint !== void 0) {
                  if (typeof data1.endpoint !== "string") {
                    const err10 = { instancePath: instancePath + "/connections/" + i0 + "/endpoint", schemaPath: "#/properties/connections/items/properties/endpoint/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err10];
                    } else {
                      vErrors.push(err10);
                    }
                    errors++;
                  }
                }
                if (data1.revision !== void 0) {
                  let data5 = data1.revision;
                  if (!(typeof data5 == "number" && isFinite(data5))) {
                    const err11 = { instancePath: instancePath + "/connections/" + i0 + "/revision", schemaPath: "#/properties/connections/items/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err11];
                    } else {
                      vErrors.push(err11);
                    }
                    errors++;
                  }
                }
              } else {
                const err12 = { instancePath: instancePath + "/connections/" + i0, schemaPath: "#/properties/connections/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err12];
                } else {
                  vErrors.push(err12);
                }
                errors++;
              }
            }
          } else {
            const err13 = { instancePath: instancePath + "/connections", schemaPath: "#/properties/connections/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err13];
            } else {
              vErrors.push(err13);
            }
            errors++;
          }
        }
        if (data.environments !== void 0) {
          let data6 = data.environments;
          if (Array.isArray(data6)) {
            const len1 = data6.length;
            for (let i1 = 0; i1 < len1; i1++) {
              let data7 = data6[i1];
              if (data7 && typeof data7 == "object" && !Array.isArray(data7)) {
                if (data7.id === void 0) {
                  const err14 = { instancePath: instancePath + "/environments/" + i1, schemaPath: "#/properties/environments/items/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                  if (vErrors === null) {
                    vErrors = [err14];
                  } else {
                    vErrors.push(err14);
                  }
                  errors++;
                }
                if (data7.supervisor === void 0) {
                  const err15 = { instancePath: instancePath + "/environments/" + i1, schemaPath: "#/properties/environments/items/required", keyword: "required", params: { missingProperty: "supervisor" }, message: "must have required property 'supervisor'" };
                  if (vErrors === null) {
                    vErrors = [err15];
                  } else {
                    vErrors.push(err15);
                  }
                  errors++;
                }
                if (data7.name === void 0) {
                  const err16 = { instancePath: instancePath + "/environments/" + i1, schemaPath: "#/properties/environments/items/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                  if (vErrors === null) {
                    vErrors = [err16];
                  } else {
                    vErrors.push(err16);
                  }
                  errors++;
                }
                if (data7.repository === void 0) {
                  const err17 = { instancePath: instancePath + "/environments/" + i1, schemaPath: "#/properties/environments/items/required", keyword: "required", params: { missingProperty: "repository" }, message: "must have required property 'repository'" };
                  if (vErrors === null) {
                    vErrors = [err17];
                  } else {
                    vErrors.push(err17);
                  }
                  errors++;
                }
                if (data7.bindings === void 0) {
                  const err18 = { instancePath: instancePath + "/environments/" + i1, schemaPath: "#/properties/environments/items/required", keyword: "required", params: { missingProperty: "bindings" }, message: "must have required property 'bindings'" };
                  if (vErrors === null) {
                    vErrors = [err18];
                  } else {
                    vErrors.push(err18);
                  }
                  errors++;
                }
                if (data7.workers === void 0) {
                  const err19 = { instancePath: instancePath + "/environments/" + i1, schemaPath: "#/properties/environments/items/required", keyword: "required", params: { missingProperty: "workers" }, message: "must have required property 'workers'" };
                  if (vErrors === null) {
                    vErrors = [err19];
                  } else {
                    vErrors.push(err19);
                  }
                  errors++;
                }
                if (data7.desk === void 0) {
                  const err20 = { instancePath: instancePath + "/environments/" + i1, schemaPath: "#/properties/environments/items/required", keyword: "required", params: { missingProperty: "desk" }, message: "must have required property 'desk'" };
                  if (vErrors === null) {
                    vErrors = [err20];
                  } else {
                    vErrors.push(err20);
                  }
                  errors++;
                }
                for (const key2 in data7) {
                  if (!(key2 === "id" || key2 === "supervisor" || key2 === "name" || key2 === "repository" || key2 === "bindings" || key2 === "workers" || key2 === "desk")) {
                    const err21 = { instancePath: instancePath + "/environments/" + i1, schemaPath: "#/properties/environments/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err21];
                    } else {
                      vErrors.push(err21);
                    }
                    errors++;
                  }
                }
                if (data7.id !== void 0) {
                  if (typeof data7.id !== "string") {
                    const err22 = { instancePath: instancePath + "/environments/" + i1 + "/id", schemaPath: "#/properties/environments/items/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err22];
                    } else {
                      vErrors.push(err22);
                    }
                    errors++;
                  }
                }
                if (data7.supervisor !== void 0) {
                  if (typeof data7.supervisor !== "string") {
                    const err23 = { instancePath: instancePath + "/environments/" + i1 + "/supervisor", schemaPath: "#/properties/environments/items/properties/supervisor/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err23];
                    } else {
                      vErrors.push(err23);
                    }
                    errors++;
                  }
                }
                if (data7.name !== void 0) {
                  if (typeof data7.name !== "string") {
                    const err24 = { instancePath: instancePath + "/environments/" + i1 + "/name", schemaPath: "#/properties/environments/items/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err24];
                    } else {
                      vErrors.push(err24);
                    }
                    errors++;
                  }
                }
                if (data7.repository !== void 0) {
                  let data11 = data7.repository;
                  if (data11 && typeof data11 == "object" && !Array.isArray(data11)) {
                    if (data11.root === void 0) {
                      const err25 = { instancePath: instancePath + "/environments/" + i1 + "/repository", schemaPath: "#/definitions/SupervisionRepository/required", keyword: "required", params: { missingProperty: "root" }, message: "must have required property 'root'" };
                      if (vErrors === null) {
                        vErrors = [err25];
                      } else {
                        vErrors.push(err25);
                      }
                      errors++;
                    }
                    if (data11.device === void 0) {
                      const err26 = { instancePath: instancePath + "/environments/" + i1 + "/repository", schemaPath: "#/definitions/SupervisionRepository/required", keyword: "required", params: { missingProperty: "device" }, message: "must have required property 'device'" };
                      if (vErrors === null) {
                        vErrors = [err26];
                      } else {
                        vErrors.push(err26);
                      }
                      errors++;
                    }
                    if (data11.inode === void 0) {
                      const err27 = { instancePath: instancePath + "/environments/" + i1 + "/repository", schemaPath: "#/definitions/SupervisionRepository/required", keyword: "required", params: { missingProperty: "inode" }, message: "must have required property 'inode'" };
                      if (vErrors === null) {
                        vErrors = [err27];
                      } else {
                        vErrors.push(err27);
                      }
                      errors++;
                    }
                    if (data11.gitDir === void 0) {
                      const err28 = { instancePath: instancePath + "/environments/" + i1 + "/repository", schemaPath: "#/definitions/SupervisionRepository/required", keyword: "required", params: { missingProperty: "gitDir" }, message: "must have required property 'gitDir'" };
                      if (vErrors === null) {
                        vErrors = [err28];
                      } else {
                        vErrors.push(err28);
                      }
                      errors++;
                    }
                    if (data11.gitDevice === void 0) {
                      const err29 = { instancePath: instancePath + "/environments/" + i1 + "/repository", schemaPath: "#/definitions/SupervisionRepository/required", keyword: "required", params: { missingProperty: "gitDevice" }, message: "must have required property 'gitDevice'" };
                      if (vErrors === null) {
                        vErrors = [err29];
                      } else {
                        vErrors.push(err29);
                      }
                      errors++;
                    }
                    if (data11.gitInode === void 0) {
                      const err30 = { instancePath: instancePath + "/environments/" + i1 + "/repository", schemaPath: "#/definitions/SupervisionRepository/required", keyword: "required", params: { missingProperty: "gitInode" }, message: "must have required property 'gitInode'" };
                      if (vErrors === null) {
                        vErrors = [err30];
                      } else {
                        vErrors.push(err30);
                      }
                      errors++;
                    }
                    if (data11.baseline === void 0) {
                      const err31 = { instancePath: instancePath + "/environments/" + i1 + "/repository", schemaPath: "#/definitions/SupervisionRepository/required", keyword: "required", params: { missingProperty: "baseline" }, message: "must have required property 'baseline'" };
                      if (vErrors === null) {
                        vErrors = [err31];
                      } else {
                        vErrors.push(err31);
                      }
                      errors++;
                    }
                    for (const key3 in data11) {
                      if (!(key3 === "root" || key3 === "device" || key3 === "inode" || key3 === "gitDir" || key3 === "gitDevice" || key3 === "gitInode" || key3 === "baseline")) {
                        const err32 = { instancePath: instancePath + "/environments/" + i1 + "/repository", schemaPath: "#/definitions/SupervisionRepository/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err32];
                        } else {
                          vErrors.push(err32);
                        }
                        errors++;
                      }
                    }
                    if (data11.root !== void 0) {
                      if (typeof data11.root !== "string") {
                        const err33 = { instancePath: instancePath + "/environments/" + i1 + "/repository/root", schemaPath: "#/definitions/SupervisionRepository/properties/root/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err33];
                        } else {
                          vErrors.push(err33);
                        }
                        errors++;
                      }
                    }
                    if (data11.device !== void 0) {
                      if (typeof data11.device !== "string") {
                        const err34 = { instancePath: instancePath + "/environments/" + i1 + "/repository/device", schemaPath: "#/definitions/SupervisionRepository/properties/device/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err34];
                        } else {
                          vErrors.push(err34);
                        }
                        errors++;
                      }
                    }
                    if (data11.inode !== void 0) {
                      if (typeof data11.inode !== "string") {
                        const err35 = { instancePath: instancePath + "/environments/" + i1 + "/repository/inode", schemaPath: "#/definitions/SupervisionRepository/properties/inode/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err35];
                        } else {
                          vErrors.push(err35);
                        }
                        errors++;
                      }
                    }
                    if (data11.gitDir !== void 0) {
                      if (typeof data11.gitDir !== "string") {
                        const err36 = { instancePath: instancePath + "/environments/" + i1 + "/repository/gitDir", schemaPath: "#/definitions/SupervisionRepository/properties/gitDir/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err36];
                        } else {
                          vErrors.push(err36);
                        }
                        errors++;
                      }
                    }
                    if (data11.gitDevice !== void 0) {
                      if (typeof data11.gitDevice !== "string") {
                        const err37 = { instancePath: instancePath + "/environments/" + i1 + "/repository/gitDevice", schemaPath: "#/definitions/SupervisionRepository/properties/gitDevice/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err37];
                        } else {
                          vErrors.push(err37);
                        }
                        errors++;
                      }
                    }
                    if (data11.gitInode !== void 0) {
                      if (typeof data11.gitInode !== "string") {
                        const err38 = { instancePath: instancePath + "/environments/" + i1 + "/repository/gitInode", schemaPath: "#/definitions/SupervisionRepository/properties/gitInode/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err38];
                        } else {
                          vErrors.push(err38);
                        }
                        errors++;
                      }
                    }
                    if (data11.baseline !== void 0) {
                      if (typeof data11.baseline !== "string") {
                        const err39 = { instancePath: instancePath + "/environments/" + i1 + "/repository/baseline", schemaPath: "#/definitions/SupervisionRepository/properties/baseline/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err39];
                        } else {
                          vErrors.push(err39);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err40 = { instancePath: instancePath + "/environments/" + i1 + "/repository", schemaPath: "#/definitions/SupervisionRepository/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err40];
                    } else {
                      vErrors.push(err40);
                    }
                    errors++;
                  }
                }
                if (data7.bindings !== void 0) {
                  if (!validate12(data7.bindings, { instancePath: instancePath + "/environments/" + i1 + "/bindings", parentData: data7, parentDataProperty: "bindings", rootData })) {
                    vErrors = vErrors === null ? validate12.errors : vErrors.concat(validate12.errors);
                    errors = vErrors.length;
                  }
                }
                if (data7.workers !== void 0) {
                  let data20 = data7.workers;
                  if (!(typeof data20 == "number" && isFinite(data20))) {
                    const err41 = { instancePath: instancePath + "/environments/" + i1 + "/workers", schemaPath: "#/properties/environments/items/properties/workers/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err41];
                    } else {
                      vErrors.push(err41);
                    }
                    errors++;
                  }
                }
                if (data7.desk !== void 0) {
                  if (!validate14(data7.desk, { instancePath: instancePath + "/environments/" + i1 + "/desk", parentData: data7, parentDataProperty: "desk", rootData })) {
                    vErrors = vErrors === null ? validate14.errors : vErrors.concat(validate14.errors);
                    errors = vErrors.length;
                  }
                }
              } else {
                const err42 = { instancePath: instancePath + "/environments/" + i1, schemaPath: "#/properties/environments/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err42];
                } else {
                  vErrors.push(err42);
                }
                errors++;
              }
            }
          } else {
            const err43 = { instancePath: instancePath + "/environments", schemaPath: "#/properties/environments/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err43];
            } else {
              vErrors.push(err43);
            }
            errors++;
          }
        }
      } else {
        const err44 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err44];
        } else {
          vErrors.push(err44);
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
export default require_SupervisionSnapshot_validator();
