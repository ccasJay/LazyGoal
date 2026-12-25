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
    var schema19 = { "type": "object", "properties": { "explorations": { "type": "array", "items": { "type": "object", "properties": { "id": { "type": "string" }, "topicId": { "type": "string" }, "revision": { "type": "number" }, "state": { "type": "string", "enum": ["pending", "approved", "declined", "expired"] }, "paths": { "type": "array", "items": { "type": "string" } }, "repository": { "$ref": "#/definitions/SupervisionRepository" }, "binding": { "$ref": "#/definitions/SupervisionBinding" }, "endpoint": { "type": "string" }, "reason": { "type": "string" } }, "required": ["id", "topicId", "revision", "state", "paths", "repository", "binding", "endpoint", "reason"], "additionalProperties": false } }, "revision": { "type": "number" }, "draft": { "$ref": "#/definitions/SupervisionBrief" }, "messages": { "type": "array", "items": { "type": "object", "properties": { "id": { "type": "string" }, "topicId": { "type": "string" }, "goalId": { "type": "string" }, "speaker": { "type": "string", "enum": ["user", "assistant", "host"] }, "text": { "type": "string" } }, "required": ["speaker", "text"], "additionalProperties": false } }, "goals": { "type": "array", "items": { "type": "object", "properties": { "id": { "type": "string" }, "brief": { "$ref": "#/definitions/SupervisionBrief" }, "revision": { "type": "number" }, "state": { "type": "string" }, "used": { "type": "number" }, "reserved": { "type": "number" }, "remaining": { "type": "number" }, "reason": { "type": "string" }, "decisions": { "type": "array", "items": { "type": "object", "properties": { "id": { "type": "string" }, "revision": { "type": "number" }, "detail": { "type": "string" }, "state": { "type": "string" } }, "required": ["id", "revision", "detail", "state"], "additionalProperties": false } }, "delegations": { "type": "array", "items": { "type": "object", "properties": { "id": { "type": "string" }, "instruction": { "type": "string" }, "state": { "type": "string" }, "version": { "type": "string" }, "revision": { "type": "number" } }, "required": ["id", "instruction", "state", "version", "revision"], "additionalProperties": false } }, "candidate": { "type": "string" }, "evidence": { "type": "array", "items": { "type": "string" } } }, "required": ["id", "brief", "revision", "state", "used", "reserved", "remaining", "reason", "decisions", "delegations", "candidate", "evidence"], "additionalProperties": false } } }, "required": ["revision", "messages", "goals"], "additionalProperties": false, "description": "\u8349\u7A3F\u4FEE\u8BA2\u53EA\u5728\u6240\u5C5E\u73AF\u5883\u5185\u9012\u589E\u3002\u63D0\u4EA4\u540E\u4FDD\u7559\u4FEE\u8BA2\uFF0C\u65E7\u786E\u8BA4\u4E0D\u80FD\u6D88\u8D39\u53E6\u4E00\u4EFD\u8349\u7A3F\u3002" };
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
          if (!(key0 === "explorations" || key0 === "revision" || key0 === "draft" || key0 === "messages" || key0 === "goals")) {
            const err3 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
        }
        if (data.explorations !== void 0) {
          let data0 = data.explorations;
          if (Array.isArray(data0)) {
            const len0 = data0.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data1 = data0[i0];
              if (data1 && typeof data1 == "object" && !Array.isArray(data1)) {
                if (data1.id === void 0) {
                  const err4 = { instancePath: instancePath + "/explorations/" + i0, schemaPath: "#/properties/explorations/items/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                  if (vErrors === null) {
                    vErrors = [err4];
                  } else {
                    vErrors.push(err4);
                  }
                  errors++;
                }
                if (data1.topicId === void 0) {
                  const err5 = { instancePath: instancePath + "/explorations/" + i0, schemaPath: "#/properties/explorations/items/required", keyword: "required", params: { missingProperty: "topicId" }, message: "must have required property 'topicId'" };
                  if (vErrors === null) {
                    vErrors = [err5];
                  } else {
                    vErrors.push(err5);
                  }
                  errors++;
                }
                if (data1.revision === void 0) {
                  const err6 = { instancePath: instancePath + "/explorations/" + i0, schemaPath: "#/properties/explorations/items/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
                  if (vErrors === null) {
                    vErrors = [err6];
                  } else {
                    vErrors.push(err6);
                  }
                  errors++;
                }
                if (data1.state === void 0) {
                  const err7 = { instancePath: instancePath + "/explorations/" + i0, schemaPath: "#/properties/explorations/items/required", keyword: "required", params: { missingProperty: "state" }, message: "must have required property 'state'" };
                  if (vErrors === null) {
                    vErrors = [err7];
                  } else {
                    vErrors.push(err7);
                  }
                  errors++;
                }
                if (data1.paths === void 0) {
                  const err8 = { instancePath: instancePath + "/explorations/" + i0, schemaPath: "#/properties/explorations/items/required", keyword: "required", params: { missingProperty: "paths" }, message: "must have required property 'paths'" };
                  if (vErrors === null) {
                    vErrors = [err8];
                  } else {
                    vErrors.push(err8);
                  }
                  errors++;
                }
                if (data1.repository === void 0) {
                  const err9 = { instancePath: instancePath + "/explorations/" + i0, schemaPath: "#/properties/explorations/items/required", keyword: "required", params: { missingProperty: "repository" }, message: "must have required property 'repository'" };
                  if (vErrors === null) {
                    vErrors = [err9];
                  } else {
                    vErrors.push(err9);
                  }
                  errors++;
                }
                if (data1.binding === void 0) {
                  const err10 = { instancePath: instancePath + "/explorations/" + i0, schemaPath: "#/properties/explorations/items/required", keyword: "required", params: { missingProperty: "binding" }, message: "must have required property 'binding'" };
                  if (vErrors === null) {
                    vErrors = [err10];
                  } else {
                    vErrors.push(err10);
                  }
                  errors++;
                }
                if (data1.endpoint === void 0) {
                  const err11 = { instancePath: instancePath + "/explorations/" + i0, schemaPath: "#/properties/explorations/items/required", keyword: "required", params: { missingProperty: "endpoint" }, message: "must have required property 'endpoint'" };
                  if (vErrors === null) {
                    vErrors = [err11];
                  } else {
                    vErrors.push(err11);
                  }
                  errors++;
                }
                if (data1.reason === void 0) {
                  const err12 = { instancePath: instancePath + "/explorations/" + i0, schemaPath: "#/properties/explorations/items/required", keyword: "required", params: { missingProperty: "reason" }, message: "must have required property 'reason'" };
                  if (vErrors === null) {
                    vErrors = [err12];
                  } else {
                    vErrors.push(err12);
                  }
                  errors++;
                }
                for (const key1 in data1) {
                  if (!func2.call(schema19.properties.explorations.items.properties, key1)) {
                    const err13 = { instancePath: instancePath + "/explorations/" + i0, schemaPath: "#/properties/explorations/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err13];
                    } else {
                      vErrors.push(err13);
                    }
                    errors++;
                  }
                }
                if (data1.id !== void 0) {
                  if (typeof data1.id !== "string") {
                    const err14 = { instancePath: instancePath + "/explorations/" + i0 + "/id", schemaPath: "#/properties/explorations/items/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err14];
                    } else {
                      vErrors.push(err14);
                    }
                    errors++;
                  }
                }
                if (data1.topicId !== void 0) {
                  if (typeof data1.topicId !== "string") {
                    const err15 = { instancePath: instancePath + "/explorations/" + i0 + "/topicId", schemaPath: "#/properties/explorations/items/properties/topicId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err15];
                    } else {
                      vErrors.push(err15);
                    }
                    errors++;
                  }
                }
                if (data1.revision !== void 0) {
                  let data4 = data1.revision;
                  if (!(typeof data4 == "number" && isFinite(data4))) {
                    const err16 = { instancePath: instancePath + "/explorations/" + i0 + "/revision", schemaPath: "#/properties/explorations/items/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err16];
                    } else {
                      vErrors.push(err16);
                    }
                    errors++;
                  }
                }
                if (data1.state !== void 0) {
                  let data5 = data1.state;
                  if (typeof data5 !== "string") {
                    const err17 = { instancePath: instancePath + "/explorations/" + i0 + "/state", schemaPath: "#/properties/explorations/items/properties/state/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err17];
                    } else {
                      vErrors.push(err17);
                    }
                    errors++;
                  }
                  if (!(data5 === "pending" || data5 === "approved" || data5 === "declined" || data5 === "expired")) {
                    const err18 = { instancePath: instancePath + "/explorations/" + i0 + "/state", schemaPath: "#/properties/explorations/items/properties/state/enum", keyword: "enum", params: { allowedValues: schema19.properties.explorations.items.properties.state.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err18];
                    } else {
                      vErrors.push(err18);
                    }
                    errors++;
                  }
                }
                if (data1.paths !== void 0) {
                  let data6 = data1.paths;
                  if (Array.isArray(data6)) {
                    const len1 = data6.length;
                    for (let i1 = 0; i1 < len1; i1++) {
                      if (typeof data6[i1] !== "string") {
                        const err19 = { instancePath: instancePath + "/explorations/" + i0 + "/paths/" + i1, schemaPath: "#/properties/explorations/items/properties/paths/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err19];
                        } else {
                          vErrors.push(err19);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err20 = { instancePath: instancePath + "/explorations/" + i0 + "/paths", schemaPath: "#/properties/explorations/items/properties/paths/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err20];
                    } else {
                      vErrors.push(err20);
                    }
                    errors++;
                  }
                }
                if (data1.repository !== void 0) {
                  let data8 = data1.repository;
                  if (data8 && typeof data8 == "object" && !Array.isArray(data8)) {
                    if (data8.root === void 0) {
                      const err21 = { instancePath: instancePath + "/explorations/" + i0 + "/repository", schemaPath: "#/definitions/SupervisionRepository/required", keyword: "required", params: { missingProperty: "root" }, message: "must have required property 'root'" };
                      if (vErrors === null) {
                        vErrors = [err21];
                      } else {
                        vErrors.push(err21);
                      }
                      errors++;
                    }
                    if (data8.device === void 0) {
                      const err22 = { instancePath: instancePath + "/explorations/" + i0 + "/repository", schemaPath: "#/definitions/SupervisionRepository/required", keyword: "required", params: { missingProperty: "device" }, message: "must have required property 'device'" };
                      if (vErrors === null) {
                        vErrors = [err22];
                      } else {
                        vErrors.push(err22);
                      }
                      errors++;
                    }
                    if (data8.inode === void 0) {
                      const err23 = { instancePath: instancePath + "/explorations/" + i0 + "/repository", schemaPath: "#/definitions/SupervisionRepository/required", keyword: "required", params: { missingProperty: "inode" }, message: "must have required property 'inode'" };
                      if (vErrors === null) {
                        vErrors = [err23];
                      } else {
                        vErrors.push(err23);
                      }
                      errors++;
                    }
                    if (data8.gitDir === void 0) {
                      const err24 = { instancePath: instancePath + "/explorations/" + i0 + "/repository", schemaPath: "#/definitions/SupervisionRepository/required", keyword: "required", params: { missingProperty: "gitDir" }, message: "must have required property 'gitDir'" };
                      if (vErrors === null) {
                        vErrors = [err24];
                      } else {
                        vErrors.push(err24);
                      }
                      errors++;
                    }
                    if (data8.gitDevice === void 0) {
                      const err25 = { instancePath: instancePath + "/explorations/" + i0 + "/repository", schemaPath: "#/definitions/SupervisionRepository/required", keyword: "required", params: { missingProperty: "gitDevice" }, message: "must have required property 'gitDevice'" };
                      if (vErrors === null) {
                        vErrors = [err25];
                      } else {
                        vErrors.push(err25);
                      }
                      errors++;
                    }
                    if (data8.gitInode === void 0) {
                      const err26 = { instancePath: instancePath + "/explorations/" + i0 + "/repository", schemaPath: "#/definitions/SupervisionRepository/required", keyword: "required", params: { missingProperty: "gitInode" }, message: "must have required property 'gitInode'" };
                      if (vErrors === null) {
                        vErrors = [err26];
                      } else {
                        vErrors.push(err26);
                      }
                      errors++;
                    }
                    if (data8.baseline === void 0) {
                      const err27 = { instancePath: instancePath + "/explorations/" + i0 + "/repository", schemaPath: "#/definitions/SupervisionRepository/required", keyword: "required", params: { missingProperty: "baseline" }, message: "must have required property 'baseline'" };
                      if (vErrors === null) {
                        vErrors = [err27];
                      } else {
                        vErrors.push(err27);
                      }
                      errors++;
                    }
                    for (const key2 in data8) {
                      if (!(key2 === "root" || key2 === "device" || key2 === "inode" || key2 === "gitDir" || key2 === "gitDevice" || key2 === "gitInode" || key2 === "baseline")) {
                        const err28 = { instancePath: instancePath + "/explorations/" + i0 + "/repository", schemaPath: "#/definitions/SupervisionRepository/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err28];
                        } else {
                          vErrors.push(err28);
                        }
                        errors++;
                      }
                    }
                    if (data8.root !== void 0) {
                      if (typeof data8.root !== "string") {
                        const err29 = { instancePath: instancePath + "/explorations/" + i0 + "/repository/root", schemaPath: "#/definitions/SupervisionRepository/properties/root/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err29];
                        } else {
                          vErrors.push(err29);
                        }
                        errors++;
                      }
                    }
                    if (data8.device !== void 0) {
                      if (typeof data8.device !== "string") {
                        const err30 = { instancePath: instancePath + "/explorations/" + i0 + "/repository/device", schemaPath: "#/definitions/SupervisionRepository/properties/device/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err30];
                        } else {
                          vErrors.push(err30);
                        }
                        errors++;
                      }
                    }
                    if (data8.inode !== void 0) {
                      if (typeof data8.inode !== "string") {
                        const err31 = { instancePath: instancePath + "/explorations/" + i0 + "/repository/inode", schemaPath: "#/definitions/SupervisionRepository/properties/inode/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err31];
                        } else {
                          vErrors.push(err31);
                        }
                        errors++;
                      }
                    }
                    if (data8.gitDir !== void 0) {
                      if (typeof data8.gitDir !== "string") {
                        const err32 = { instancePath: instancePath + "/explorations/" + i0 + "/repository/gitDir", schemaPath: "#/definitions/SupervisionRepository/properties/gitDir/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err32];
                        } else {
                          vErrors.push(err32);
                        }
                        errors++;
                      }
                    }
                    if (data8.gitDevice !== void 0) {
                      if (typeof data8.gitDevice !== "string") {
                        const err33 = { instancePath: instancePath + "/explorations/" + i0 + "/repository/gitDevice", schemaPath: "#/definitions/SupervisionRepository/properties/gitDevice/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err33];
                        } else {
                          vErrors.push(err33);
                        }
                        errors++;
                      }
                    }
                    if (data8.gitInode !== void 0) {
                      if (typeof data8.gitInode !== "string") {
                        const err34 = { instancePath: instancePath + "/explorations/" + i0 + "/repository/gitInode", schemaPath: "#/definitions/SupervisionRepository/properties/gitInode/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err34];
                        } else {
                          vErrors.push(err34);
                        }
                        errors++;
                      }
                    }
                    if (data8.baseline !== void 0) {
                      if (typeof data8.baseline !== "string") {
                        const err35 = { instancePath: instancePath + "/explorations/" + i0 + "/repository/baseline", schemaPath: "#/definitions/SupervisionRepository/properties/baseline/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err35];
                        } else {
                          vErrors.push(err35);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err36 = { instancePath: instancePath + "/explorations/" + i0 + "/repository", schemaPath: "#/definitions/SupervisionRepository/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err36];
                    } else {
                      vErrors.push(err36);
                    }
                    errors++;
                  }
                }
                if (data1.binding !== void 0) {
                  let data16 = data1.binding;
                  if (data16 && typeof data16 == "object" && !Array.isArray(data16)) {
                    if (data16.connectionId === void 0) {
                      const err37 = { instancePath: instancePath + "/explorations/" + i0 + "/binding", schemaPath: "#/definitions/SupervisionBinding/required", keyword: "required", params: { missingProperty: "connectionId" }, message: "must have required property 'connectionId'" };
                      if (vErrors === null) {
                        vErrors = [err37];
                      } else {
                        vErrors.push(err37);
                      }
                      errors++;
                    }
                    if (data16.revision === void 0) {
                      const err38 = { instancePath: instancePath + "/explorations/" + i0 + "/binding", schemaPath: "#/definitions/SupervisionBinding/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
                      if (vErrors === null) {
                        vErrors = [err38];
                      } else {
                        vErrors.push(err38);
                      }
                      errors++;
                    }
                    if (data16.modelId === void 0) {
                      const err39 = { instancePath: instancePath + "/explorations/" + i0 + "/binding", schemaPath: "#/definitions/SupervisionBinding/required", keyword: "required", params: { missingProperty: "modelId" }, message: "must have required property 'modelId'" };
                      if (vErrors === null) {
                        vErrors = [err39];
                      } else {
                        vErrors.push(err39);
                      }
                      errors++;
                    }
                    if (data16.runtimeId === void 0) {
                      const err40 = { instancePath: instancePath + "/explorations/" + i0 + "/binding", schemaPath: "#/definitions/SupervisionBinding/required", keyword: "required", params: { missingProperty: "runtimeId" }, message: "must have required property 'runtimeId'" };
                      if (vErrors === null) {
                        vErrors = [err40];
                      } else {
                        vErrors.push(err40);
                      }
                      errors++;
                    }
                    if (data16.profileId === void 0) {
                      const err41 = { instancePath: instancePath + "/explorations/" + i0 + "/binding", schemaPath: "#/definitions/SupervisionBinding/required", keyword: "required", params: { missingProperty: "profileId" }, message: "must have required property 'profileId'" };
                      if (vErrors === null) {
                        vErrors = [err41];
                      } else {
                        vErrors.push(err41);
                      }
                      errors++;
                    }
                    for (const key3 in data16) {
                      if (!(key3 === "connectionId" || key3 === "revision" || key3 === "modelId" || key3 === "runtimeId" || key3 === "profileId")) {
                        const err42 = { instancePath: instancePath + "/explorations/" + i0 + "/binding", schemaPath: "#/definitions/SupervisionBinding/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err42];
                        } else {
                          vErrors.push(err42);
                        }
                        errors++;
                      }
                    }
                    if (data16.connectionId !== void 0) {
                      if (typeof data16.connectionId !== "string") {
                        const err43 = { instancePath: instancePath + "/explorations/" + i0 + "/binding/connectionId", schemaPath: "#/definitions/SupervisionBinding/properties/connectionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err43];
                        } else {
                          vErrors.push(err43);
                        }
                        errors++;
                      }
                    }
                    if (data16.revision !== void 0) {
                      let data18 = data16.revision;
                      if (!(typeof data18 == "number" && isFinite(data18))) {
                        const err44 = { instancePath: instancePath + "/explorations/" + i0 + "/binding/revision", schemaPath: "#/definitions/SupervisionBinding/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                        if (vErrors === null) {
                          vErrors = [err44];
                        } else {
                          vErrors.push(err44);
                        }
                        errors++;
                      }
                    }
                    if (data16.modelId !== void 0) {
                      if (typeof data16.modelId !== "string") {
                        const err45 = { instancePath: instancePath + "/explorations/" + i0 + "/binding/modelId", schemaPath: "#/definitions/SupervisionBinding/properties/modelId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err45];
                        } else {
                          vErrors.push(err45);
                        }
                        errors++;
                      }
                    }
                    if (data16.runtimeId !== void 0) {
                      let data20 = data16.runtimeId;
                      if (typeof data20 !== "string") {
                        const err46 = { instancePath: instancePath + "/explorations/" + i0 + "/binding/runtimeId", schemaPath: "#/definitions/SupervisionBinding/properties/runtimeId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err46];
                        } else {
                          vErrors.push(err46);
                        }
                        errors++;
                      }
                      if ("codex" !== data20) {
                        const err47 = { instancePath: instancePath + "/explorations/" + i0 + "/binding/runtimeId", schemaPath: "#/definitions/SupervisionBinding/properties/runtimeId/const", keyword: "const", params: { allowedValue: "codex" }, message: "must be equal to constant" };
                        if (vErrors === null) {
                          vErrors = [err47];
                        } else {
                          vErrors.push(err47);
                        }
                        errors++;
                      }
                    }
                    if (data16.profileId !== void 0) {
                      if (typeof data16.profileId !== "string") {
                        const err48 = { instancePath: instancePath + "/explorations/" + i0 + "/binding/profileId", schemaPath: "#/definitions/SupervisionBinding/properties/profileId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err48];
                        } else {
                          vErrors.push(err48);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err49 = { instancePath: instancePath + "/explorations/" + i0 + "/binding", schemaPath: "#/definitions/SupervisionBinding/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err49];
                    } else {
                      vErrors.push(err49);
                    }
                    errors++;
                  }
                }
                if (data1.endpoint !== void 0) {
                  if (typeof data1.endpoint !== "string") {
                    const err50 = { instancePath: instancePath + "/explorations/" + i0 + "/endpoint", schemaPath: "#/properties/explorations/items/properties/endpoint/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err50];
                    } else {
                      vErrors.push(err50);
                    }
                    errors++;
                  }
                }
                if (data1.reason !== void 0) {
                  if (typeof data1.reason !== "string") {
                    const err51 = { instancePath: instancePath + "/explorations/" + i0 + "/reason", schemaPath: "#/properties/explorations/items/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err51];
                    } else {
                      vErrors.push(err51);
                    }
                    errors++;
                  }
                }
              } else {
                const err52 = { instancePath: instancePath + "/explorations/" + i0, schemaPath: "#/properties/explorations/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err52];
                } else {
                  vErrors.push(err52);
                }
                errors++;
              }
            }
          } else {
            const err53 = { instancePath: instancePath + "/explorations", schemaPath: "#/properties/explorations/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err53];
            } else {
              vErrors.push(err53);
            }
            errors++;
          }
        }
        if (data.revision !== void 0) {
          let data24 = data.revision;
          if (!(typeof data24 == "number" && isFinite(data24))) {
            const err54 = { instancePath: instancePath + "/revision", schemaPath: "#/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
            if (vErrors === null) {
              vErrors = [err54];
            } else {
              vErrors.push(err54);
            }
            errors++;
          }
        }
        if (data.draft !== void 0) {
          let data25 = data.draft;
          if (data25 && typeof data25 == "object" && !Array.isArray(data25)) {
            if (data25.objective === void 0) {
              const err55 = { instancePath: instancePath + "/draft", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "objective" }, message: "must have required property 'objective'" };
              if (vErrors === null) {
                vErrors = [err55];
              } else {
                vErrors.push(err55);
              }
              errors++;
            }
            if (data25.files === void 0) {
              const err56 = { instancePath: instancePath + "/draft", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "files" }, message: "must have required property 'files'" };
              if (vErrors === null) {
                vErrors = [err56];
              } else {
                vErrors.push(err56);
              }
              errors++;
            }
            if (data25.maxTurns === void 0) {
              const err57 = { instancePath: instancePath + "/draft", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "maxTurns" }, message: "must have required property 'maxTurns'" };
              if (vErrors === null) {
                vErrors = [err57];
              } else {
                vErrors.push(err57);
              }
              errors++;
            }
            if (data25.checks === void 0) {
              const err58 = { instancePath: instancePath + "/draft", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "checks" }, message: "must have required property 'checks'" };
              if (vErrors === null) {
                vErrors = [err58];
              } else {
                vErrors.push(err58);
              }
              errors++;
            }
            for (const key4 in data25) {
              if (!(key4 === "objective" || key4 === "files" || key4 === "maxTurns" || key4 === "checks")) {
                const err59 = { instancePath: instancePath + "/draft", schemaPath: "#/definitions/SupervisionBrief/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key4 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err59];
                } else {
                  vErrors.push(err59);
                }
                errors++;
              }
            }
            if (data25.objective !== void 0) {
              if (typeof data25.objective !== "string") {
                const err60 = { instancePath: instancePath + "/draft/objective", schemaPath: "#/definitions/SupervisionBrief/properties/objective/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err60];
                } else {
                  vErrors.push(err60);
                }
                errors++;
              }
            }
            if (data25.files !== void 0) {
              let data27 = data25.files;
              if (Array.isArray(data27)) {
                const len2 = data27.length;
                for (let i2 = 0; i2 < len2; i2++) {
                  if (typeof data27[i2] !== "string") {
                    const err61 = { instancePath: instancePath + "/draft/files/" + i2, schemaPath: "#/definitions/SupervisionBrief/properties/files/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err61];
                    } else {
                      vErrors.push(err61);
                    }
                    errors++;
                  }
                }
              } else {
                const err62 = { instancePath: instancePath + "/draft/files", schemaPath: "#/definitions/SupervisionBrief/properties/files/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                if (vErrors === null) {
                  vErrors = [err62];
                } else {
                  vErrors.push(err62);
                }
                errors++;
              }
            }
            if (data25.maxTurns !== void 0) {
              let data29 = data25.maxTurns;
              if (!(typeof data29 == "number" && isFinite(data29))) {
                const err63 = { instancePath: instancePath + "/draft/maxTurns", schemaPath: "#/definitions/SupervisionBrief/properties/maxTurns/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err63];
                } else {
                  vErrors.push(err63);
                }
                errors++;
              }
            }
            if (data25.checks !== void 0) {
              let data30 = data25.checks;
              if (Array.isArray(data30)) {
                const len3 = data30.length;
                for (let i3 = 0; i3 < len3; i3++) {
                  let data31 = data30[i3];
                  if (data31 && typeof data31 == "object" && !Array.isArray(data31)) {
                    if (data31.criterion === void 0) {
                      const err64 = { instancePath: instancePath + "/draft/checks/" + i3, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "criterion" }, message: "must have required property 'criterion'" };
                      if (vErrors === null) {
                        vErrors = [err64];
                      } else {
                        vErrors.push(err64);
                      }
                      errors++;
                    }
                    if (data31.executable === void 0) {
                      const err65 = { instancePath: instancePath + "/draft/checks/" + i3, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "executable" }, message: "must have required property 'executable'" };
                      if (vErrors === null) {
                        vErrors = [err65];
                      } else {
                        vErrors.push(err65);
                      }
                      errors++;
                    }
                    if (data31.args === void 0) {
                      const err66 = { instancePath: instancePath + "/draft/checks/" + i3, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "args" }, message: "must have required property 'args'" };
                      if (vErrors === null) {
                        vErrors = [err66];
                      } else {
                        vErrors.push(err66);
                      }
                      errors++;
                    }
                    for (const key5 in data31) {
                      if (!(key5 === "criterion" || key5 === "executable" || key5 === "args")) {
                        const err67 = { instancePath: instancePath + "/draft/checks/" + i3, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key5 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err67];
                        } else {
                          vErrors.push(err67);
                        }
                        errors++;
                      }
                    }
                    if (data31.criterion !== void 0) {
                      if (typeof data31.criterion !== "string") {
                        const err68 = { instancePath: instancePath + "/draft/checks/" + i3 + "/criterion", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/criterion/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err68];
                        } else {
                          vErrors.push(err68);
                        }
                        errors++;
                      }
                    }
                    if (data31.executable !== void 0) {
                      if (typeof data31.executable !== "string") {
                        const err69 = { instancePath: instancePath + "/draft/checks/" + i3 + "/executable", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/executable/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err69];
                        } else {
                          vErrors.push(err69);
                        }
                        errors++;
                      }
                    }
                    if (data31.args !== void 0) {
                      let data34 = data31.args;
                      if (Array.isArray(data34)) {
                        const len4 = data34.length;
                        for (let i4 = 0; i4 < len4; i4++) {
                          if (typeof data34[i4] !== "string") {
                            const err70 = { instancePath: instancePath + "/draft/checks/" + i3 + "/args/" + i4, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/args/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err70];
                            } else {
                              vErrors.push(err70);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err71 = { instancePath: instancePath + "/draft/checks/" + i3 + "/args", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/args/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                        if (vErrors === null) {
                          vErrors = [err71];
                        } else {
                          vErrors.push(err71);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err72 = { instancePath: instancePath + "/draft/checks/" + i3, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err72];
                    } else {
                      vErrors.push(err72);
                    }
                    errors++;
                  }
                }
              } else {
                const err73 = { instancePath: instancePath + "/draft/checks", schemaPath: "#/definitions/SupervisionBrief/properties/checks/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                if (vErrors === null) {
                  vErrors = [err73];
                } else {
                  vErrors.push(err73);
                }
                errors++;
              }
            }
          } else {
            const err74 = { instancePath: instancePath + "/draft", schemaPath: "#/definitions/SupervisionBrief/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err74];
            } else {
              vErrors.push(err74);
            }
            errors++;
          }
        }
        if (data.messages !== void 0) {
          let data36 = data.messages;
          if (Array.isArray(data36)) {
            const len5 = data36.length;
            for (let i5 = 0; i5 < len5; i5++) {
              let data37 = data36[i5];
              if (data37 && typeof data37 == "object" && !Array.isArray(data37)) {
                if (data37.speaker === void 0) {
                  const err75 = { instancePath: instancePath + "/messages/" + i5, schemaPath: "#/properties/messages/items/required", keyword: "required", params: { missingProperty: "speaker" }, message: "must have required property 'speaker'" };
                  if (vErrors === null) {
                    vErrors = [err75];
                  } else {
                    vErrors.push(err75);
                  }
                  errors++;
                }
                if (data37.text === void 0) {
                  const err76 = { instancePath: instancePath + "/messages/" + i5, schemaPath: "#/properties/messages/items/required", keyword: "required", params: { missingProperty: "text" }, message: "must have required property 'text'" };
                  if (vErrors === null) {
                    vErrors = [err76];
                  } else {
                    vErrors.push(err76);
                  }
                  errors++;
                }
                for (const key6 in data37) {
                  if (!(key6 === "id" || key6 === "topicId" || key6 === "goalId" || key6 === "speaker" || key6 === "text")) {
                    const err77 = { instancePath: instancePath + "/messages/" + i5, schemaPath: "#/properties/messages/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key6 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err77];
                    } else {
                      vErrors.push(err77);
                    }
                    errors++;
                  }
                }
                if (data37.id !== void 0) {
                  if (typeof data37.id !== "string") {
                    const err78 = { instancePath: instancePath + "/messages/" + i5 + "/id", schemaPath: "#/properties/messages/items/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err78];
                    } else {
                      vErrors.push(err78);
                    }
                    errors++;
                  }
                }
                if (data37.topicId !== void 0) {
                  if (typeof data37.topicId !== "string") {
                    const err79 = { instancePath: instancePath + "/messages/" + i5 + "/topicId", schemaPath: "#/properties/messages/items/properties/topicId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err79];
                    } else {
                      vErrors.push(err79);
                    }
                    errors++;
                  }
                }
                if (data37.goalId !== void 0) {
                  if (typeof data37.goalId !== "string") {
                    const err80 = { instancePath: instancePath + "/messages/" + i5 + "/goalId", schemaPath: "#/properties/messages/items/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err80];
                    } else {
                      vErrors.push(err80);
                    }
                    errors++;
                  }
                }
                if (data37.speaker !== void 0) {
                  let data41 = data37.speaker;
                  if (typeof data41 !== "string") {
                    const err81 = { instancePath: instancePath + "/messages/" + i5 + "/speaker", schemaPath: "#/properties/messages/items/properties/speaker/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err81];
                    } else {
                      vErrors.push(err81);
                    }
                    errors++;
                  }
                  if (!(data41 === "user" || data41 === "assistant" || data41 === "host")) {
                    const err82 = { instancePath: instancePath + "/messages/" + i5 + "/speaker", schemaPath: "#/properties/messages/items/properties/speaker/enum", keyword: "enum", params: { allowedValues: schema19.properties.messages.items.properties.speaker.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err82];
                    } else {
                      vErrors.push(err82);
                    }
                    errors++;
                  }
                }
                if (data37.text !== void 0) {
                  if (typeof data37.text !== "string") {
                    const err83 = { instancePath: instancePath + "/messages/" + i5 + "/text", schemaPath: "#/properties/messages/items/properties/text/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err83];
                    } else {
                      vErrors.push(err83);
                    }
                    errors++;
                  }
                }
              } else {
                const err84 = { instancePath: instancePath + "/messages/" + i5, schemaPath: "#/properties/messages/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err84];
                } else {
                  vErrors.push(err84);
                }
                errors++;
              }
            }
          } else {
            const err85 = { instancePath: instancePath + "/messages", schemaPath: "#/properties/messages/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err85];
            } else {
              vErrors.push(err85);
            }
            errors++;
          }
        }
        if (data.goals !== void 0) {
          let data43 = data.goals;
          if (Array.isArray(data43)) {
            const len6 = data43.length;
            for (let i6 = 0; i6 < len6; i6++) {
              let data44 = data43[i6];
              if (data44 && typeof data44 == "object" && !Array.isArray(data44)) {
                if (data44.id === void 0) {
                  const err86 = { instancePath: instancePath + "/goals/" + i6, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                  if (vErrors === null) {
                    vErrors = [err86];
                  } else {
                    vErrors.push(err86);
                  }
                  errors++;
                }
                if (data44.brief === void 0) {
                  const err87 = { instancePath: instancePath + "/goals/" + i6, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "brief" }, message: "must have required property 'brief'" };
                  if (vErrors === null) {
                    vErrors = [err87];
                  } else {
                    vErrors.push(err87);
                  }
                  errors++;
                }
                if (data44.revision === void 0) {
                  const err88 = { instancePath: instancePath + "/goals/" + i6, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
                  if (vErrors === null) {
                    vErrors = [err88];
                  } else {
                    vErrors.push(err88);
                  }
                  errors++;
                }
                if (data44.state === void 0) {
                  const err89 = { instancePath: instancePath + "/goals/" + i6, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "state" }, message: "must have required property 'state'" };
                  if (vErrors === null) {
                    vErrors = [err89];
                  } else {
                    vErrors.push(err89);
                  }
                  errors++;
                }
                if (data44.used === void 0) {
                  const err90 = { instancePath: instancePath + "/goals/" + i6, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "used" }, message: "must have required property 'used'" };
                  if (vErrors === null) {
                    vErrors = [err90];
                  } else {
                    vErrors.push(err90);
                  }
                  errors++;
                }
                if (data44.reserved === void 0) {
                  const err91 = { instancePath: instancePath + "/goals/" + i6, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "reserved" }, message: "must have required property 'reserved'" };
                  if (vErrors === null) {
                    vErrors = [err91];
                  } else {
                    vErrors.push(err91);
                  }
                  errors++;
                }
                if (data44.remaining === void 0) {
                  const err92 = { instancePath: instancePath + "/goals/" + i6, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "remaining" }, message: "must have required property 'remaining'" };
                  if (vErrors === null) {
                    vErrors = [err92];
                  } else {
                    vErrors.push(err92);
                  }
                  errors++;
                }
                if (data44.reason === void 0) {
                  const err93 = { instancePath: instancePath + "/goals/" + i6, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "reason" }, message: "must have required property 'reason'" };
                  if (vErrors === null) {
                    vErrors = [err93];
                  } else {
                    vErrors.push(err93);
                  }
                  errors++;
                }
                if (data44.decisions === void 0) {
                  const err94 = { instancePath: instancePath + "/goals/" + i6, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "decisions" }, message: "must have required property 'decisions'" };
                  if (vErrors === null) {
                    vErrors = [err94];
                  } else {
                    vErrors.push(err94);
                  }
                  errors++;
                }
                if (data44.delegations === void 0) {
                  const err95 = { instancePath: instancePath + "/goals/" + i6, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "delegations" }, message: "must have required property 'delegations'" };
                  if (vErrors === null) {
                    vErrors = [err95];
                  } else {
                    vErrors.push(err95);
                  }
                  errors++;
                }
                if (data44.candidate === void 0) {
                  const err96 = { instancePath: instancePath + "/goals/" + i6, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "candidate" }, message: "must have required property 'candidate'" };
                  if (vErrors === null) {
                    vErrors = [err96];
                  } else {
                    vErrors.push(err96);
                  }
                  errors++;
                }
                if (data44.evidence === void 0) {
                  const err97 = { instancePath: instancePath + "/goals/" + i6, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "evidence" }, message: "must have required property 'evidence'" };
                  if (vErrors === null) {
                    vErrors = [err97];
                  } else {
                    vErrors.push(err97);
                  }
                  errors++;
                }
                for (const key7 in data44) {
                  if (!func2.call(schema19.properties.goals.items.properties, key7)) {
                    const err98 = { instancePath: instancePath + "/goals/" + i6, schemaPath: "#/properties/goals/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key7 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err98];
                    } else {
                      vErrors.push(err98);
                    }
                    errors++;
                  }
                }
                if (data44.id !== void 0) {
                  if (typeof data44.id !== "string") {
                    const err99 = { instancePath: instancePath + "/goals/" + i6 + "/id", schemaPath: "#/properties/goals/items/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err99];
                    } else {
                      vErrors.push(err99);
                    }
                    errors++;
                  }
                }
                if (data44.brief !== void 0) {
                  let data46 = data44.brief;
                  if (data46 && typeof data46 == "object" && !Array.isArray(data46)) {
                    if (data46.objective === void 0) {
                      const err100 = { instancePath: instancePath + "/goals/" + i6 + "/brief", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "objective" }, message: "must have required property 'objective'" };
                      if (vErrors === null) {
                        vErrors = [err100];
                      } else {
                        vErrors.push(err100);
                      }
                      errors++;
                    }
                    if (data46.files === void 0) {
                      const err101 = { instancePath: instancePath + "/goals/" + i6 + "/brief", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "files" }, message: "must have required property 'files'" };
                      if (vErrors === null) {
                        vErrors = [err101];
                      } else {
                        vErrors.push(err101);
                      }
                      errors++;
                    }
                    if (data46.maxTurns === void 0) {
                      const err102 = { instancePath: instancePath + "/goals/" + i6 + "/brief", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "maxTurns" }, message: "must have required property 'maxTurns'" };
                      if (vErrors === null) {
                        vErrors = [err102];
                      } else {
                        vErrors.push(err102);
                      }
                      errors++;
                    }
                    if (data46.checks === void 0) {
                      const err103 = { instancePath: instancePath + "/goals/" + i6 + "/brief", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "checks" }, message: "must have required property 'checks'" };
                      if (vErrors === null) {
                        vErrors = [err103];
                      } else {
                        vErrors.push(err103);
                      }
                      errors++;
                    }
                    for (const key8 in data46) {
                      if (!(key8 === "objective" || key8 === "files" || key8 === "maxTurns" || key8 === "checks")) {
                        const err104 = { instancePath: instancePath + "/goals/" + i6 + "/brief", schemaPath: "#/definitions/SupervisionBrief/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key8 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err104];
                        } else {
                          vErrors.push(err104);
                        }
                        errors++;
                      }
                    }
                    if (data46.objective !== void 0) {
                      if (typeof data46.objective !== "string") {
                        const err105 = { instancePath: instancePath + "/goals/" + i6 + "/brief/objective", schemaPath: "#/definitions/SupervisionBrief/properties/objective/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err105];
                        } else {
                          vErrors.push(err105);
                        }
                        errors++;
                      }
                    }
                    if (data46.files !== void 0) {
                      let data48 = data46.files;
                      if (Array.isArray(data48)) {
                        const len7 = data48.length;
                        for (let i7 = 0; i7 < len7; i7++) {
                          if (typeof data48[i7] !== "string") {
                            const err106 = { instancePath: instancePath + "/goals/" + i6 + "/brief/files/" + i7, schemaPath: "#/definitions/SupervisionBrief/properties/files/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err106];
                            } else {
                              vErrors.push(err106);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err107 = { instancePath: instancePath + "/goals/" + i6 + "/brief/files", schemaPath: "#/definitions/SupervisionBrief/properties/files/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                        if (vErrors === null) {
                          vErrors = [err107];
                        } else {
                          vErrors.push(err107);
                        }
                        errors++;
                      }
                    }
                    if (data46.maxTurns !== void 0) {
                      let data50 = data46.maxTurns;
                      if (!(typeof data50 == "number" && isFinite(data50))) {
                        const err108 = { instancePath: instancePath + "/goals/" + i6 + "/brief/maxTurns", schemaPath: "#/definitions/SupervisionBrief/properties/maxTurns/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                        if (vErrors === null) {
                          vErrors = [err108];
                        } else {
                          vErrors.push(err108);
                        }
                        errors++;
                      }
                    }
                    if (data46.checks !== void 0) {
                      let data51 = data46.checks;
                      if (Array.isArray(data51)) {
                        const len8 = data51.length;
                        for (let i8 = 0; i8 < len8; i8++) {
                          let data52 = data51[i8];
                          if (data52 && typeof data52 == "object" && !Array.isArray(data52)) {
                            if (data52.criterion === void 0) {
                              const err109 = { instancePath: instancePath + "/goals/" + i6 + "/brief/checks/" + i8, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "criterion" }, message: "must have required property 'criterion'" };
                              if (vErrors === null) {
                                vErrors = [err109];
                              } else {
                                vErrors.push(err109);
                              }
                              errors++;
                            }
                            if (data52.executable === void 0) {
                              const err110 = { instancePath: instancePath + "/goals/" + i6 + "/brief/checks/" + i8, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "executable" }, message: "must have required property 'executable'" };
                              if (vErrors === null) {
                                vErrors = [err110];
                              } else {
                                vErrors.push(err110);
                              }
                              errors++;
                            }
                            if (data52.args === void 0) {
                              const err111 = { instancePath: instancePath + "/goals/" + i6 + "/brief/checks/" + i8, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "args" }, message: "must have required property 'args'" };
                              if (vErrors === null) {
                                vErrors = [err111];
                              } else {
                                vErrors.push(err111);
                              }
                              errors++;
                            }
                            for (const key9 in data52) {
                              if (!(key9 === "criterion" || key9 === "executable" || key9 === "args")) {
                                const err112 = { instancePath: instancePath + "/goals/" + i6 + "/brief/checks/" + i8, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key9 }, message: "must NOT have additional properties" };
                                if (vErrors === null) {
                                  vErrors = [err112];
                                } else {
                                  vErrors.push(err112);
                                }
                                errors++;
                              }
                            }
                            if (data52.criterion !== void 0) {
                              if (typeof data52.criterion !== "string") {
                                const err113 = { instancePath: instancePath + "/goals/" + i6 + "/brief/checks/" + i8 + "/criterion", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/criterion/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err113];
                                } else {
                                  vErrors.push(err113);
                                }
                                errors++;
                              }
                            }
                            if (data52.executable !== void 0) {
                              if (typeof data52.executable !== "string") {
                                const err114 = { instancePath: instancePath + "/goals/" + i6 + "/brief/checks/" + i8 + "/executable", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/executable/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err114];
                                } else {
                                  vErrors.push(err114);
                                }
                                errors++;
                              }
                            }
                            if (data52.args !== void 0) {
                              let data55 = data52.args;
                              if (Array.isArray(data55)) {
                                const len9 = data55.length;
                                for (let i9 = 0; i9 < len9; i9++) {
                                  if (typeof data55[i9] !== "string") {
                                    const err115 = { instancePath: instancePath + "/goals/" + i6 + "/brief/checks/" + i8 + "/args/" + i9, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/args/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err115];
                                    } else {
                                      vErrors.push(err115);
                                    }
                                    errors++;
                                  }
                                }
                              } else {
                                const err116 = { instancePath: instancePath + "/goals/" + i6 + "/brief/checks/" + i8 + "/args", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/args/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                                if (vErrors === null) {
                                  vErrors = [err116];
                                } else {
                                  vErrors.push(err116);
                                }
                                errors++;
                              }
                            }
                          } else {
                            const err117 = { instancePath: instancePath + "/goals/" + i6 + "/brief/checks/" + i8, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                            if (vErrors === null) {
                              vErrors = [err117];
                            } else {
                              vErrors.push(err117);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err118 = { instancePath: instancePath + "/goals/" + i6 + "/brief/checks", schemaPath: "#/definitions/SupervisionBrief/properties/checks/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                        if (vErrors === null) {
                          vErrors = [err118];
                        } else {
                          vErrors.push(err118);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err119 = { instancePath: instancePath + "/goals/" + i6 + "/brief", schemaPath: "#/definitions/SupervisionBrief/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err119];
                    } else {
                      vErrors.push(err119);
                    }
                    errors++;
                  }
                }
                if (data44.revision !== void 0) {
                  let data57 = data44.revision;
                  if (!(typeof data57 == "number" && isFinite(data57))) {
                    const err120 = { instancePath: instancePath + "/goals/" + i6 + "/revision", schemaPath: "#/properties/goals/items/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err120];
                    } else {
                      vErrors.push(err120);
                    }
                    errors++;
                  }
                }
                if (data44.state !== void 0) {
                  if (typeof data44.state !== "string") {
                    const err121 = { instancePath: instancePath + "/goals/" + i6 + "/state", schemaPath: "#/properties/goals/items/properties/state/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err121];
                    } else {
                      vErrors.push(err121);
                    }
                    errors++;
                  }
                }
                if (data44.used !== void 0) {
                  let data59 = data44.used;
                  if (!(typeof data59 == "number" && isFinite(data59))) {
                    const err122 = { instancePath: instancePath + "/goals/" + i6 + "/used", schemaPath: "#/properties/goals/items/properties/used/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err122];
                    } else {
                      vErrors.push(err122);
                    }
                    errors++;
                  }
                }
                if (data44.reserved !== void 0) {
                  let data60 = data44.reserved;
                  if (!(typeof data60 == "number" && isFinite(data60))) {
                    const err123 = { instancePath: instancePath + "/goals/" + i6 + "/reserved", schemaPath: "#/properties/goals/items/properties/reserved/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err123];
                    } else {
                      vErrors.push(err123);
                    }
                    errors++;
                  }
                }
                if (data44.remaining !== void 0) {
                  let data61 = data44.remaining;
                  if (!(typeof data61 == "number" && isFinite(data61))) {
                    const err124 = { instancePath: instancePath + "/goals/" + i6 + "/remaining", schemaPath: "#/properties/goals/items/properties/remaining/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err124];
                    } else {
                      vErrors.push(err124);
                    }
                    errors++;
                  }
                }
                if (data44.reason !== void 0) {
                  if (typeof data44.reason !== "string") {
                    const err125 = { instancePath: instancePath + "/goals/" + i6 + "/reason", schemaPath: "#/properties/goals/items/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err125];
                    } else {
                      vErrors.push(err125);
                    }
                    errors++;
                  }
                }
                if (data44.decisions !== void 0) {
                  let data63 = data44.decisions;
                  if (Array.isArray(data63)) {
                    const len10 = data63.length;
                    for (let i10 = 0; i10 < len10; i10++) {
                      let data64 = data63[i10];
                      if (data64 && typeof data64 == "object" && !Array.isArray(data64)) {
                        if (data64.id === void 0) {
                          const err126 = { instancePath: instancePath + "/goals/" + i6 + "/decisions/" + i10, schemaPath: "#/properties/goals/items/properties/decisions/items/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                          if (vErrors === null) {
                            vErrors = [err126];
                          } else {
                            vErrors.push(err126);
                          }
                          errors++;
                        }
                        if (data64.revision === void 0) {
                          const err127 = { instancePath: instancePath + "/goals/" + i6 + "/decisions/" + i10, schemaPath: "#/properties/goals/items/properties/decisions/items/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
                          if (vErrors === null) {
                            vErrors = [err127];
                          } else {
                            vErrors.push(err127);
                          }
                          errors++;
                        }
                        if (data64.detail === void 0) {
                          const err128 = { instancePath: instancePath + "/goals/" + i6 + "/decisions/" + i10, schemaPath: "#/properties/goals/items/properties/decisions/items/required", keyword: "required", params: { missingProperty: "detail" }, message: "must have required property 'detail'" };
                          if (vErrors === null) {
                            vErrors = [err128];
                          } else {
                            vErrors.push(err128);
                          }
                          errors++;
                        }
                        if (data64.state === void 0) {
                          const err129 = { instancePath: instancePath + "/goals/" + i6 + "/decisions/" + i10, schemaPath: "#/properties/goals/items/properties/decisions/items/required", keyword: "required", params: { missingProperty: "state" }, message: "must have required property 'state'" };
                          if (vErrors === null) {
                            vErrors = [err129];
                          } else {
                            vErrors.push(err129);
                          }
                          errors++;
                        }
                        for (const key10 in data64) {
                          if (!(key10 === "id" || key10 === "revision" || key10 === "detail" || key10 === "state")) {
                            const err130 = { instancePath: instancePath + "/goals/" + i6 + "/decisions/" + i10, schemaPath: "#/properties/goals/items/properties/decisions/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key10 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err130];
                            } else {
                              vErrors.push(err130);
                            }
                            errors++;
                          }
                        }
                        if (data64.id !== void 0) {
                          if (typeof data64.id !== "string") {
                            const err131 = { instancePath: instancePath + "/goals/" + i6 + "/decisions/" + i10 + "/id", schemaPath: "#/properties/goals/items/properties/decisions/items/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err131];
                            } else {
                              vErrors.push(err131);
                            }
                            errors++;
                          }
                        }
                        if (data64.revision !== void 0) {
                          let data66 = data64.revision;
                          if (!(typeof data66 == "number" && isFinite(data66))) {
                            const err132 = { instancePath: instancePath + "/goals/" + i6 + "/decisions/" + i10 + "/revision", schemaPath: "#/properties/goals/items/properties/decisions/items/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                            if (vErrors === null) {
                              vErrors = [err132];
                            } else {
                              vErrors.push(err132);
                            }
                            errors++;
                          }
                        }
                        if (data64.detail !== void 0) {
                          if (typeof data64.detail !== "string") {
                            const err133 = { instancePath: instancePath + "/goals/" + i6 + "/decisions/" + i10 + "/detail", schemaPath: "#/properties/goals/items/properties/decisions/items/properties/detail/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err133];
                            } else {
                              vErrors.push(err133);
                            }
                            errors++;
                          }
                        }
                        if (data64.state !== void 0) {
                          if (typeof data64.state !== "string") {
                            const err134 = { instancePath: instancePath + "/goals/" + i6 + "/decisions/" + i10 + "/state", schemaPath: "#/properties/goals/items/properties/decisions/items/properties/state/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err134];
                            } else {
                              vErrors.push(err134);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err135 = { instancePath: instancePath + "/goals/" + i6 + "/decisions/" + i10, schemaPath: "#/properties/goals/items/properties/decisions/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err135];
                        } else {
                          vErrors.push(err135);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err136 = { instancePath: instancePath + "/goals/" + i6 + "/decisions", schemaPath: "#/properties/goals/items/properties/decisions/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err136];
                    } else {
                      vErrors.push(err136);
                    }
                    errors++;
                  }
                }
                if (data44.delegations !== void 0) {
                  let data69 = data44.delegations;
                  if (Array.isArray(data69)) {
                    const len11 = data69.length;
                    for (let i11 = 0; i11 < len11; i11++) {
                      let data70 = data69[i11];
                      if (data70 && typeof data70 == "object" && !Array.isArray(data70)) {
                        if (data70.id === void 0) {
                          const err137 = { instancePath: instancePath + "/goals/" + i6 + "/delegations/" + i11, schemaPath: "#/properties/goals/items/properties/delegations/items/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                          if (vErrors === null) {
                            vErrors = [err137];
                          } else {
                            vErrors.push(err137);
                          }
                          errors++;
                        }
                        if (data70.instruction === void 0) {
                          const err138 = { instancePath: instancePath + "/goals/" + i6 + "/delegations/" + i11, schemaPath: "#/properties/goals/items/properties/delegations/items/required", keyword: "required", params: { missingProperty: "instruction" }, message: "must have required property 'instruction'" };
                          if (vErrors === null) {
                            vErrors = [err138];
                          } else {
                            vErrors.push(err138);
                          }
                          errors++;
                        }
                        if (data70.state === void 0) {
                          const err139 = { instancePath: instancePath + "/goals/" + i6 + "/delegations/" + i11, schemaPath: "#/properties/goals/items/properties/delegations/items/required", keyword: "required", params: { missingProperty: "state" }, message: "must have required property 'state'" };
                          if (vErrors === null) {
                            vErrors = [err139];
                          } else {
                            vErrors.push(err139);
                          }
                          errors++;
                        }
                        if (data70.version === void 0) {
                          const err140 = { instancePath: instancePath + "/goals/" + i6 + "/delegations/" + i11, schemaPath: "#/properties/goals/items/properties/delegations/items/required", keyword: "required", params: { missingProperty: "version" }, message: "must have required property 'version'" };
                          if (vErrors === null) {
                            vErrors = [err140];
                          } else {
                            vErrors.push(err140);
                          }
                          errors++;
                        }
                        if (data70.revision === void 0) {
                          const err141 = { instancePath: instancePath + "/goals/" + i6 + "/delegations/" + i11, schemaPath: "#/properties/goals/items/properties/delegations/items/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
                          if (vErrors === null) {
                            vErrors = [err141];
                          } else {
                            vErrors.push(err141);
                          }
                          errors++;
                        }
                        for (const key11 in data70) {
                          if (!(key11 === "id" || key11 === "instruction" || key11 === "state" || key11 === "version" || key11 === "revision")) {
                            const err142 = { instancePath: instancePath + "/goals/" + i6 + "/delegations/" + i11, schemaPath: "#/properties/goals/items/properties/delegations/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key11 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err142];
                            } else {
                              vErrors.push(err142);
                            }
                            errors++;
                          }
                        }
                        if (data70.id !== void 0) {
                          if (typeof data70.id !== "string") {
                            const err143 = { instancePath: instancePath + "/goals/" + i6 + "/delegations/" + i11 + "/id", schemaPath: "#/properties/goals/items/properties/delegations/items/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err143];
                            } else {
                              vErrors.push(err143);
                            }
                            errors++;
                          }
                        }
                        if (data70.instruction !== void 0) {
                          if (typeof data70.instruction !== "string") {
                            const err144 = { instancePath: instancePath + "/goals/" + i6 + "/delegations/" + i11 + "/instruction", schemaPath: "#/properties/goals/items/properties/delegations/items/properties/instruction/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err144];
                            } else {
                              vErrors.push(err144);
                            }
                            errors++;
                          }
                        }
                        if (data70.state !== void 0) {
                          if (typeof data70.state !== "string") {
                            const err145 = { instancePath: instancePath + "/goals/" + i6 + "/delegations/" + i11 + "/state", schemaPath: "#/properties/goals/items/properties/delegations/items/properties/state/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err145];
                            } else {
                              vErrors.push(err145);
                            }
                            errors++;
                          }
                        }
                        if (data70.version !== void 0) {
                          if (typeof data70.version !== "string") {
                            const err146 = { instancePath: instancePath + "/goals/" + i6 + "/delegations/" + i11 + "/version", schemaPath: "#/properties/goals/items/properties/delegations/items/properties/version/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err146];
                            } else {
                              vErrors.push(err146);
                            }
                            errors++;
                          }
                        }
                        if (data70.revision !== void 0) {
                          let data75 = data70.revision;
                          if (!(typeof data75 == "number" && isFinite(data75))) {
                            const err147 = { instancePath: instancePath + "/goals/" + i6 + "/delegations/" + i11 + "/revision", schemaPath: "#/properties/goals/items/properties/delegations/items/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                            if (vErrors === null) {
                              vErrors = [err147];
                            } else {
                              vErrors.push(err147);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err148 = { instancePath: instancePath + "/goals/" + i6 + "/delegations/" + i11, schemaPath: "#/properties/goals/items/properties/delegations/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err148];
                        } else {
                          vErrors.push(err148);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err149 = { instancePath: instancePath + "/goals/" + i6 + "/delegations", schemaPath: "#/properties/goals/items/properties/delegations/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err149];
                    } else {
                      vErrors.push(err149);
                    }
                    errors++;
                  }
                }
                if (data44.candidate !== void 0) {
                  if (typeof data44.candidate !== "string") {
                    const err150 = { instancePath: instancePath + "/goals/" + i6 + "/candidate", schemaPath: "#/properties/goals/items/properties/candidate/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err150];
                    } else {
                      vErrors.push(err150);
                    }
                    errors++;
                  }
                }
                if (data44.evidence !== void 0) {
                  let data77 = data44.evidence;
                  if (Array.isArray(data77)) {
                    const len12 = data77.length;
                    for (let i12 = 0; i12 < len12; i12++) {
                      if (typeof data77[i12] !== "string") {
                        const err151 = { instancePath: instancePath + "/goals/" + i6 + "/evidence/" + i12, schemaPath: "#/properties/goals/items/properties/evidence/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err151];
                        } else {
                          vErrors.push(err151);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err152 = { instancePath: instancePath + "/goals/" + i6 + "/evidence", schemaPath: "#/properties/goals/items/properties/evidence/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err152];
                    } else {
                      vErrors.push(err152);
                    }
                    errors++;
                  }
                }
              } else {
                const err153 = { instancePath: instancePath + "/goals/" + i6, schemaPath: "#/properties/goals/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err153];
                } else {
                  vErrors.push(err153);
                }
                errors++;
              }
            }
          } else {
            const err154 = { instancePath: instancePath + "/goals", schemaPath: "#/properties/goals/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err154];
            } else {
              vErrors.push(err154);
            }
            errors++;
          }
        }
      } else {
        const err155 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err155];
        } else {
          vErrors.push(err155);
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
