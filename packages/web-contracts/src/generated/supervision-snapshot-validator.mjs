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
    var schema19 = { "type": "object", "properties": { "revision": { "type": "number" }, "draft": { "$ref": "#/definitions/SupervisionBrief" }, "messages": { "type": "array", "items": { "type": "object", "properties": { "id": { "type": "string" }, "topicId": { "type": "string" }, "goalId": { "type": "string" }, "speaker": { "type": "string", "enum": ["user", "assistant", "host"] }, "text": { "type": "string" } }, "required": ["speaker", "text"], "additionalProperties": false } }, "goals": { "type": "array", "items": { "type": "object", "properties": { "id": { "type": "string" }, "brief": { "$ref": "#/definitions/SupervisionBrief" }, "revision": { "type": "number" }, "state": { "type": "string" }, "used": { "type": "number" }, "reserved": { "type": "number" }, "remaining": { "type": "number" }, "reason": { "type": "string" }, "decisions": { "type": "array", "items": { "type": "object", "properties": { "id": { "type": "string" }, "revision": { "type": "number" }, "detail": { "type": "string" }, "state": { "type": "string" } }, "required": ["id", "revision", "detail", "state"], "additionalProperties": false } }, "delegations": { "type": "array", "items": { "type": "object", "properties": { "id": { "type": "string" }, "instruction": { "type": "string" }, "state": { "type": "string" }, "version": { "type": "string" }, "revision": { "type": "number" } }, "required": ["id", "instruction", "state", "version", "revision"], "additionalProperties": false } }, "candidate": { "type": "string" }, "evidence": { "type": "array", "items": { "type": "string" } } }, "required": ["id", "brief", "revision", "state", "used", "reserved", "remaining", "reason", "decisions", "delegations", "candidate", "evidence"], "additionalProperties": false } } }, "required": ["revision", "messages", "goals"], "additionalProperties": false, "description": "\u8349\u7A3F\u4FEE\u8BA2\u53EA\u5728\u6240\u5C5E\u73AF\u5883\u5185\u9012\u589E\u3002\u63D0\u4EA4\u540E\u4FDD\u7559\u4FEE\u8BA2\uFF0C\u65E7\u786E\u8BA4\u4E0D\u80FD\u6D88\u8D39\u53E6\u4E00\u4EFD\u8349\u7A3F\u3002" };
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
          if (!(key0 === "revision" || key0 === "draft" || key0 === "messages" || key0 === "goals")) {
            const err3 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
        }
        if (data.revision !== void 0) {
          let data0 = data.revision;
          if (!(typeof data0 == "number" && isFinite(data0))) {
            const err4 = { instancePath: instancePath + "/revision", schemaPath: "#/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
        }
        if (data.draft !== void 0) {
          let data1 = data.draft;
          if (data1 && typeof data1 == "object" && !Array.isArray(data1)) {
            if (data1.objective === void 0) {
              const err5 = { instancePath: instancePath + "/draft", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "objective" }, message: "must have required property 'objective'" };
              if (vErrors === null) {
                vErrors = [err5];
              } else {
                vErrors.push(err5);
              }
              errors++;
            }
            if (data1.files === void 0) {
              const err6 = { instancePath: instancePath + "/draft", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "files" }, message: "must have required property 'files'" };
              if (vErrors === null) {
                vErrors = [err6];
              } else {
                vErrors.push(err6);
              }
              errors++;
            }
            if (data1.maxTurns === void 0) {
              const err7 = { instancePath: instancePath + "/draft", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "maxTurns" }, message: "must have required property 'maxTurns'" };
              if (vErrors === null) {
                vErrors = [err7];
              } else {
                vErrors.push(err7);
              }
              errors++;
            }
            if (data1.checks === void 0) {
              const err8 = { instancePath: instancePath + "/draft", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "checks" }, message: "must have required property 'checks'" };
              if (vErrors === null) {
                vErrors = [err8];
              } else {
                vErrors.push(err8);
              }
              errors++;
            }
            for (const key1 in data1) {
              if (!(key1 === "objective" || key1 === "files" || key1 === "maxTurns" || key1 === "checks")) {
                const err9 = { instancePath: instancePath + "/draft", schemaPath: "#/definitions/SupervisionBrief/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err9];
                } else {
                  vErrors.push(err9);
                }
                errors++;
              }
            }
            if (data1.objective !== void 0) {
              if (typeof data1.objective !== "string") {
                const err10 = { instancePath: instancePath + "/draft/objective", schemaPath: "#/definitions/SupervisionBrief/properties/objective/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err10];
                } else {
                  vErrors.push(err10);
                }
                errors++;
              }
            }
            if (data1.files !== void 0) {
              let data3 = data1.files;
              if (Array.isArray(data3)) {
                const len0 = data3.length;
                for (let i0 = 0; i0 < len0; i0++) {
                  if (typeof data3[i0] !== "string") {
                    const err11 = { instancePath: instancePath + "/draft/files/" + i0, schemaPath: "#/definitions/SupervisionBrief/properties/files/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err11];
                    } else {
                      vErrors.push(err11);
                    }
                    errors++;
                  }
                }
              } else {
                const err12 = { instancePath: instancePath + "/draft/files", schemaPath: "#/definitions/SupervisionBrief/properties/files/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                if (vErrors === null) {
                  vErrors = [err12];
                } else {
                  vErrors.push(err12);
                }
                errors++;
              }
            }
            if (data1.maxTurns !== void 0) {
              let data5 = data1.maxTurns;
              if (!(typeof data5 == "number" && isFinite(data5))) {
                const err13 = { instancePath: instancePath + "/draft/maxTurns", schemaPath: "#/definitions/SupervisionBrief/properties/maxTurns/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err13];
                } else {
                  vErrors.push(err13);
                }
                errors++;
              }
            }
            if (data1.checks !== void 0) {
              let data6 = data1.checks;
              if (Array.isArray(data6)) {
                const len1 = data6.length;
                for (let i1 = 0; i1 < len1; i1++) {
                  let data7 = data6[i1];
                  if (data7 && typeof data7 == "object" && !Array.isArray(data7)) {
                    if (data7.criterion === void 0) {
                      const err14 = { instancePath: instancePath + "/draft/checks/" + i1, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "criterion" }, message: "must have required property 'criterion'" };
                      if (vErrors === null) {
                        vErrors = [err14];
                      } else {
                        vErrors.push(err14);
                      }
                      errors++;
                    }
                    if (data7.executable === void 0) {
                      const err15 = { instancePath: instancePath + "/draft/checks/" + i1, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "executable" }, message: "must have required property 'executable'" };
                      if (vErrors === null) {
                        vErrors = [err15];
                      } else {
                        vErrors.push(err15);
                      }
                      errors++;
                    }
                    if (data7.args === void 0) {
                      const err16 = { instancePath: instancePath + "/draft/checks/" + i1, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "args" }, message: "must have required property 'args'" };
                      if (vErrors === null) {
                        vErrors = [err16];
                      } else {
                        vErrors.push(err16);
                      }
                      errors++;
                    }
                    for (const key2 in data7) {
                      if (!(key2 === "criterion" || key2 === "executable" || key2 === "args")) {
                        const err17 = { instancePath: instancePath + "/draft/checks/" + i1, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err17];
                        } else {
                          vErrors.push(err17);
                        }
                        errors++;
                      }
                    }
                    if (data7.criterion !== void 0) {
                      if (typeof data7.criterion !== "string") {
                        const err18 = { instancePath: instancePath + "/draft/checks/" + i1 + "/criterion", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/criterion/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err18];
                        } else {
                          vErrors.push(err18);
                        }
                        errors++;
                      }
                    }
                    if (data7.executable !== void 0) {
                      if (typeof data7.executable !== "string") {
                        const err19 = { instancePath: instancePath + "/draft/checks/" + i1 + "/executable", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/executable/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err19];
                        } else {
                          vErrors.push(err19);
                        }
                        errors++;
                      }
                    }
                    if (data7.args !== void 0) {
                      let data10 = data7.args;
                      if (Array.isArray(data10)) {
                        const len2 = data10.length;
                        for (let i2 = 0; i2 < len2; i2++) {
                          if (typeof data10[i2] !== "string") {
                            const err20 = { instancePath: instancePath + "/draft/checks/" + i1 + "/args/" + i2, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/args/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err20];
                            } else {
                              vErrors.push(err20);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err21 = { instancePath: instancePath + "/draft/checks/" + i1 + "/args", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/args/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                        if (vErrors === null) {
                          vErrors = [err21];
                        } else {
                          vErrors.push(err21);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err22 = { instancePath: instancePath + "/draft/checks/" + i1, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err22];
                    } else {
                      vErrors.push(err22);
                    }
                    errors++;
                  }
                }
              } else {
                const err23 = { instancePath: instancePath + "/draft/checks", schemaPath: "#/definitions/SupervisionBrief/properties/checks/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                if (vErrors === null) {
                  vErrors = [err23];
                } else {
                  vErrors.push(err23);
                }
                errors++;
              }
            }
          } else {
            const err24 = { instancePath: instancePath + "/draft", schemaPath: "#/definitions/SupervisionBrief/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err24];
            } else {
              vErrors.push(err24);
            }
            errors++;
          }
        }
        if (data.messages !== void 0) {
          let data12 = data.messages;
          if (Array.isArray(data12)) {
            const len3 = data12.length;
            for (let i3 = 0; i3 < len3; i3++) {
              let data13 = data12[i3];
              if (data13 && typeof data13 == "object" && !Array.isArray(data13)) {
                if (data13.speaker === void 0) {
                  const err25 = { instancePath: instancePath + "/messages/" + i3, schemaPath: "#/properties/messages/items/required", keyword: "required", params: { missingProperty: "speaker" }, message: "must have required property 'speaker'" };
                  if (vErrors === null) {
                    vErrors = [err25];
                  } else {
                    vErrors.push(err25);
                  }
                  errors++;
                }
                if (data13.text === void 0) {
                  const err26 = { instancePath: instancePath + "/messages/" + i3, schemaPath: "#/properties/messages/items/required", keyword: "required", params: { missingProperty: "text" }, message: "must have required property 'text'" };
                  if (vErrors === null) {
                    vErrors = [err26];
                  } else {
                    vErrors.push(err26);
                  }
                  errors++;
                }
                for (const key3 in data13) {
                  if (!(key3 === "id" || key3 === "topicId" || key3 === "goalId" || key3 === "speaker" || key3 === "text")) {
                    const err27 = { instancePath: instancePath + "/messages/" + i3, schemaPath: "#/properties/messages/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err27];
                    } else {
                      vErrors.push(err27);
                    }
                    errors++;
                  }
                }
                if (data13.id !== void 0) {
                  if (typeof data13.id !== "string") {
                    const err28 = { instancePath: instancePath + "/messages/" + i3 + "/id", schemaPath: "#/properties/messages/items/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err28];
                    } else {
                      vErrors.push(err28);
                    }
                    errors++;
                  }
                }
                if (data13.topicId !== void 0) {
                  if (typeof data13.topicId !== "string") {
                    const err29 = { instancePath: instancePath + "/messages/" + i3 + "/topicId", schemaPath: "#/properties/messages/items/properties/topicId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err29];
                    } else {
                      vErrors.push(err29);
                    }
                    errors++;
                  }
                }
                if (data13.goalId !== void 0) {
                  if (typeof data13.goalId !== "string") {
                    const err30 = { instancePath: instancePath + "/messages/" + i3 + "/goalId", schemaPath: "#/properties/messages/items/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err30];
                    } else {
                      vErrors.push(err30);
                    }
                    errors++;
                  }
                }
                if (data13.speaker !== void 0) {
                  let data17 = data13.speaker;
                  if (typeof data17 !== "string") {
                    const err31 = { instancePath: instancePath + "/messages/" + i3 + "/speaker", schemaPath: "#/properties/messages/items/properties/speaker/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err31];
                    } else {
                      vErrors.push(err31);
                    }
                    errors++;
                  }
                  if (!(data17 === "user" || data17 === "assistant" || data17 === "host")) {
                    const err32 = { instancePath: instancePath + "/messages/" + i3 + "/speaker", schemaPath: "#/properties/messages/items/properties/speaker/enum", keyword: "enum", params: { allowedValues: schema19.properties.messages.items.properties.speaker.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err32];
                    } else {
                      vErrors.push(err32);
                    }
                    errors++;
                  }
                }
                if (data13.text !== void 0) {
                  if (typeof data13.text !== "string") {
                    const err33 = { instancePath: instancePath + "/messages/" + i3 + "/text", schemaPath: "#/properties/messages/items/properties/text/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err33];
                    } else {
                      vErrors.push(err33);
                    }
                    errors++;
                  }
                }
              } else {
                const err34 = { instancePath: instancePath + "/messages/" + i3, schemaPath: "#/properties/messages/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err34];
                } else {
                  vErrors.push(err34);
                }
                errors++;
              }
            }
          } else {
            const err35 = { instancePath: instancePath + "/messages", schemaPath: "#/properties/messages/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err35];
            } else {
              vErrors.push(err35);
            }
            errors++;
          }
        }
        if (data.goals !== void 0) {
          let data19 = data.goals;
          if (Array.isArray(data19)) {
            const len4 = data19.length;
            for (let i4 = 0; i4 < len4; i4++) {
              let data20 = data19[i4];
              if (data20 && typeof data20 == "object" && !Array.isArray(data20)) {
                if (data20.id === void 0) {
                  const err36 = { instancePath: instancePath + "/goals/" + i4, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                  if (vErrors === null) {
                    vErrors = [err36];
                  } else {
                    vErrors.push(err36);
                  }
                  errors++;
                }
                if (data20.brief === void 0) {
                  const err37 = { instancePath: instancePath + "/goals/" + i4, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "brief" }, message: "must have required property 'brief'" };
                  if (vErrors === null) {
                    vErrors = [err37];
                  } else {
                    vErrors.push(err37);
                  }
                  errors++;
                }
                if (data20.revision === void 0) {
                  const err38 = { instancePath: instancePath + "/goals/" + i4, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
                  if (vErrors === null) {
                    vErrors = [err38];
                  } else {
                    vErrors.push(err38);
                  }
                  errors++;
                }
                if (data20.state === void 0) {
                  const err39 = { instancePath: instancePath + "/goals/" + i4, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "state" }, message: "must have required property 'state'" };
                  if (vErrors === null) {
                    vErrors = [err39];
                  } else {
                    vErrors.push(err39);
                  }
                  errors++;
                }
                if (data20.used === void 0) {
                  const err40 = { instancePath: instancePath + "/goals/" + i4, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "used" }, message: "must have required property 'used'" };
                  if (vErrors === null) {
                    vErrors = [err40];
                  } else {
                    vErrors.push(err40);
                  }
                  errors++;
                }
                if (data20.reserved === void 0) {
                  const err41 = { instancePath: instancePath + "/goals/" + i4, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "reserved" }, message: "must have required property 'reserved'" };
                  if (vErrors === null) {
                    vErrors = [err41];
                  } else {
                    vErrors.push(err41);
                  }
                  errors++;
                }
                if (data20.remaining === void 0) {
                  const err42 = { instancePath: instancePath + "/goals/" + i4, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "remaining" }, message: "must have required property 'remaining'" };
                  if (vErrors === null) {
                    vErrors = [err42];
                  } else {
                    vErrors.push(err42);
                  }
                  errors++;
                }
                if (data20.reason === void 0) {
                  const err43 = { instancePath: instancePath + "/goals/" + i4, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "reason" }, message: "must have required property 'reason'" };
                  if (vErrors === null) {
                    vErrors = [err43];
                  } else {
                    vErrors.push(err43);
                  }
                  errors++;
                }
                if (data20.decisions === void 0) {
                  const err44 = { instancePath: instancePath + "/goals/" + i4, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "decisions" }, message: "must have required property 'decisions'" };
                  if (vErrors === null) {
                    vErrors = [err44];
                  } else {
                    vErrors.push(err44);
                  }
                  errors++;
                }
                if (data20.delegations === void 0) {
                  const err45 = { instancePath: instancePath + "/goals/" + i4, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "delegations" }, message: "must have required property 'delegations'" };
                  if (vErrors === null) {
                    vErrors = [err45];
                  } else {
                    vErrors.push(err45);
                  }
                  errors++;
                }
                if (data20.candidate === void 0) {
                  const err46 = { instancePath: instancePath + "/goals/" + i4, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "candidate" }, message: "must have required property 'candidate'" };
                  if (vErrors === null) {
                    vErrors = [err46];
                  } else {
                    vErrors.push(err46);
                  }
                  errors++;
                }
                if (data20.evidence === void 0) {
                  const err47 = { instancePath: instancePath + "/goals/" + i4, schemaPath: "#/properties/goals/items/required", keyword: "required", params: { missingProperty: "evidence" }, message: "must have required property 'evidence'" };
                  if (vErrors === null) {
                    vErrors = [err47];
                  } else {
                    vErrors.push(err47);
                  }
                  errors++;
                }
                for (const key4 in data20) {
                  if (!func2.call(schema19.properties.goals.items.properties, key4)) {
                    const err48 = { instancePath: instancePath + "/goals/" + i4, schemaPath: "#/properties/goals/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key4 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err48];
                    } else {
                      vErrors.push(err48);
                    }
                    errors++;
                  }
                }
                if (data20.id !== void 0) {
                  if (typeof data20.id !== "string") {
                    const err49 = { instancePath: instancePath + "/goals/" + i4 + "/id", schemaPath: "#/properties/goals/items/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err49];
                    } else {
                      vErrors.push(err49);
                    }
                    errors++;
                  }
                }
                if (data20.brief !== void 0) {
                  let data22 = data20.brief;
                  if (data22 && typeof data22 == "object" && !Array.isArray(data22)) {
                    if (data22.objective === void 0) {
                      const err50 = { instancePath: instancePath + "/goals/" + i4 + "/brief", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "objective" }, message: "must have required property 'objective'" };
                      if (vErrors === null) {
                        vErrors = [err50];
                      } else {
                        vErrors.push(err50);
                      }
                      errors++;
                    }
                    if (data22.files === void 0) {
                      const err51 = { instancePath: instancePath + "/goals/" + i4 + "/brief", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "files" }, message: "must have required property 'files'" };
                      if (vErrors === null) {
                        vErrors = [err51];
                      } else {
                        vErrors.push(err51);
                      }
                      errors++;
                    }
                    if (data22.maxTurns === void 0) {
                      const err52 = { instancePath: instancePath + "/goals/" + i4 + "/brief", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "maxTurns" }, message: "must have required property 'maxTurns'" };
                      if (vErrors === null) {
                        vErrors = [err52];
                      } else {
                        vErrors.push(err52);
                      }
                      errors++;
                    }
                    if (data22.checks === void 0) {
                      const err53 = { instancePath: instancePath + "/goals/" + i4 + "/brief", schemaPath: "#/definitions/SupervisionBrief/required", keyword: "required", params: { missingProperty: "checks" }, message: "must have required property 'checks'" };
                      if (vErrors === null) {
                        vErrors = [err53];
                      } else {
                        vErrors.push(err53);
                      }
                      errors++;
                    }
                    for (const key5 in data22) {
                      if (!(key5 === "objective" || key5 === "files" || key5 === "maxTurns" || key5 === "checks")) {
                        const err54 = { instancePath: instancePath + "/goals/" + i4 + "/brief", schemaPath: "#/definitions/SupervisionBrief/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key5 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err54];
                        } else {
                          vErrors.push(err54);
                        }
                        errors++;
                      }
                    }
                    if (data22.objective !== void 0) {
                      if (typeof data22.objective !== "string") {
                        const err55 = { instancePath: instancePath + "/goals/" + i4 + "/brief/objective", schemaPath: "#/definitions/SupervisionBrief/properties/objective/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err55];
                        } else {
                          vErrors.push(err55);
                        }
                        errors++;
                      }
                    }
                    if (data22.files !== void 0) {
                      let data24 = data22.files;
                      if (Array.isArray(data24)) {
                        const len5 = data24.length;
                        for (let i5 = 0; i5 < len5; i5++) {
                          if (typeof data24[i5] !== "string") {
                            const err56 = { instancePath: instancePath + "/goals/" + i4 + "/brief/files/" + i5, schemaPath: "#/definitions/SupervisionBrief/properties/files/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err56];
                            } else {
                              vErrors.push(err56);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err57 = { instancePath: instancePath + "/goals/" + i4 + "/brief/files", schemaPath: "#/definitions/SupervisionBrief/properties/files/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                        if (vErrors === null) {
                          vErrors = [err57];
                        } else {
                          vErrors.push(err57);
                        }
                        errors++;
                      }
                    }
                    if (data22.maxTurns !== void 0) {
                      let data26 = data22.maxTurns;
                      if (!(typeof data26 == "number" && isFinite(data26))) {
                        const err58 = { instancePath: instancePath + "/goals/" + i4 + "/brief/maxTurns", schemaPath: "#/definitions/SupervisionBrief/properties/maxTurns/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                        if (vErrors === null) {
                          vErrors = [err58];
                        } else {
                          vErrors.push(err58);
                        }
                        errors++;
                      }
                    }
                    if (data22.checks !== void 0) {
                      let data27 = data22.checks;
                      if (Array.isArray(data27)) {
                        const len6 = data27.length;
                        for (let i6 = 0; i6 < len6; i6++) {
                          let data28 = data27[i6];
                          if (data28 && typeof data28 == "object" && !Array.isArray(data28)) {
                            if (data28.criterion === void 0) {
                              const err59 = { instancePath: instancePath + "/goals/" + i4 + "/brief/checks/" + i6, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "criterion" }, message: "must have required property 'criterion'" };
                              if (vErrors === null) {
                                vErrors = [err59];
                              } else {
                                vErrors.push(err59);
                              }
                              errors++;
                            }
                            if (data28.executable === void 0) {
                              const err60 = { instancePath: instancePath + "/goals/" + i4 + "/brief/checks/" + i6, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "executable" }, message: "must have required property 'executable'" };
                              if (vErrors === null) {
                                vErrors = [err60];
                              } else {
                                vErrors.push(err60);
                              }
                              errors++;
                            }
                            if (data28.args === void 0) {
                              const err61 = { instancePath: instancePath + "/goals/" + i4 + "/brief/checks/" + i6, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/required", keyword: "required", params: { missingProperty: "args" }, message: "must have required property 'args'" };
                              if (vErrors === null) {
                                vErrors = [err61];
                              } else {
                                vErrors.push(err61);
                              }
                              errors++;
                            }
                            for (const key6 in data28) {
                              if (!(key6 === "criterion" || key6 === "executable" || key6 === "args")) {
                                const err62 = { instancePath: instancePath + "/goals/" + i4 + "/brief/checks/" + i6, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key6 }, message: "must NOT have additional properties" };
                                if (vErrors === null) {
                                  vErrors = [err62];
                                } else {
                                  vErrors.push(err62);
                                }
                                errors++;
                              }
                            }
                            if (data28.criterion !== void 0) {
                              if (typeof data28.criterion !== "string") {
                                const err63 = { instancePath: instancePath + "/goals/" + i4 + "/brief/checks/" + i6 + "/criterion", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/criterion/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err63];
                                } else {
                                  vErrors.push(err63);
                                }
                                errors++;
                              }
                            }
                            if (data28.executable !== void 0) {
                              if (typeof data28.executable !== "string") {
                                const err64 = { instancePath: instancePath + "/goals/" + i4 + "/brief/checks/" + i6 + "/executable", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/executable/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err64];
                                } else {
                                  vErrors.push(err64);
                                }
                                errors++;
                              }
                            }
                            if (data28.args !== void 0) {
                              let data31 = data28.args;
                              if (Array.isArray(data31)) {
                                const len7 = data31.length;
                                for (let i7 = 0; i7 < len7; i7++) {
                                  if (typeof data31[i7] !== "string") {
                                    const err65 = { instancePath: instancePath + "/goals/" + i4 + "/brief/checks/" + i6 + "/args/" + i7, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/args/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                    if (vErrors === null) {
                                      vErrors = [err65];
                                    } else {
                                      vErrors.push(err65);
                                    }
                                    errors++;
                                  }
                                }
                              } else {
                                const err66 = { instancePath: instancePath + "/goals/" + i4 + "/brief/checks/" + i6 + "/args", schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/properties/args/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                                if (vErrors === null) {
                                  vErrors = [err66];
                                } else {
                                  vErrors.push(err66);
                                }
                                errors++;
                              }
                            }
                          } else {
                            const err67 = { instancePath: instancePath + "/goals/" + i4 + "/brief/checks/" + i6, schemaPath: "#/definitions/SupervisionBrief/properties/checks/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                            if (vErrors === null) {
                              vErrors = [err67];
                            } else {
                              vErrors.push(err67);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err68 = { instancePath: instancePath + "/goals/" + i4 + "/brief/checks", schemaPath: "#/definitions/SupervisionBrief/properties/checks/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                        if (vErrors === null) {
                          vErrors = [err68];
                        } else {
                          vErrors.push(err68);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err69 = { instancePath: instancePath + "/goals/" + i4 + "/brief", schemaPath: "#/definitions/SupervisionBrief/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err69];
                    } else {
                      vErrors.push(err69);
                    }
                    errors++;
                  }
                }
                if (data20.revision !== void 0) {
                  let data33 = data20.revision;
                  if (!(typeof data33 == "number" && isFinite(data33))) {
                    const err70 = { instancePath: instancePath + "/goals/" + i4 + "/revision", schemaPath: "#/properties/goals/items/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err70];
                    } else {
                      vErrors.push(err70);
                    }
                    errors++;
                  }
                }
                if (data20.state !== void 0) {
                  if (typeof data20.state !== "string") {
                    const err71 = { instancePath: instancePath + "/goals/" + i4 + "/state", schemaPath: "#/properties/goals/items/properties/state/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err71];
                    } else {
                      vErrors.push(err71);
                    }
                    errors++;
                  }
                }
                if (data20.used !== void 0) {
                  let data35 = data20.used;
                  if (!(typeof data35 == "number" && isFinite(data35))) {
                    const err72 = { instancePath: instancePath + "/goals/" + i4 + "/used", schemaPath: "#/properties/goals/items/properties/used/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err72];
                    } else {
                      vErrors.push(err72);
                    }
                    errors++;
                  }
                }
                if (data20.reserved !== void 0) {
                  let data36 = data20.reserved;
                  if (!(typeof data36 == "number" && isFinite(data36))) {
                    const err73 = { instancePath: instancePath + "/goals/" + i4 + "/reserved", schemaPath: "#/properties/goals/items/properties/reserved/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err73];
                    } else {
                      vErrors.push(err73);
                    }
                    errors++;
                  }
                }
                if (data20.remaining !== void 0) {
                  let data37 = data20.remaining;
                  if (!(typeof data37 == "number" && isFinite(data37))) {
                    const err74 = { instancePath: instancePath + "/goals/" + i4 + "/remaining", schemaPath: "#/properties/goals/items/properties/remaining/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err74];
                    } else {
                      vErrors.push(err74);
                    }
                    errors++;
                  }
                }
                if (data20.reason !== void 0) {
                  if (typeof data20.reason !== "string") {
                    const err75 = { instancePath: instancePath + "/goals/" + i4 + "/reason", schemaPath: "#/properties/goals/items/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err75];
                    } else {
                      vErrors.push(err75);
                    }
                    errors++;
                  }
                }
                if (data20.decisions !== void 0) {
                  let data39 = data20.decisions;
                  if (Array.isArray(data39)) {
                    const len8 = data39.length;
                    for (let i8 = 0; i8 < len8; i8++) {
                      let data40 = data39[i8];
                      if (data40 && typeof data40 == "object" && !Array.isArray(data40)) {
                        if (data40.id === void 0) {
                          const err76 = { instancePath: instancePath + "/goals/" + i4 + "/decisions/" + i8, schemaPath: "#/properties/goals/items/properties/decisions/items/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                          if (vErrors === null) {
                            vErrors = [err76];
                          } else {
                            vErrors.push(err76);
                          }
                          errors++;
                        }
                        if (data40.revision === void 0) {
                          const err77 = { instancePath: instancePath + "/goals/" + i4 + "/decisions/" + i8, schemaPath: "#/properties/goals/items/properties/decisions/items/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
                          if (vErrors === null) {
                            vErrors = [err77];
                          } else {
                            vErrors.push(err77);
                          }
                          errors++;
                        }
                        if (data40.detail === void 0) {
                          const err78 = { instancePath: instancePath + "/goals/" + i4 + "/decisions/" + i8, schemaPath: "#/properties/goals/items/properties/decisions/items/required", keyword: "required", params: { missingProperty: "detail" }, message: "must have required property 'detail'" };
                          if (vErrors === null) {
                            vErrors = [err78];
                          } else {
                            vErrors.push(err78);
                          }
                          errors++;
                        }
                        if (data40.state === void 0) {
                          const err79 = { instancePath: instancePath + "/goals/" + i4 + "/decisions/" + i8, schemaPath: "#/properties/goals/items/properties/decisions/items/required", keyword: "required", params: { missingProperty: "state" }, message: "must have required property 'state'" };
                          if (vErrors === null) {
                            vErrors = [err79];
                          } else {
                            vErrors.push(err79);
                          }
                          errors++;
                        }
                        for (const key7 in data40) {
                          if (!(key7 === "id" || key7 === "revision" || key7 === "detail" || key7 === "state")) {
                            const err80 = { instancePath: instancePath + "/goals/" + i4 + "/decisions/" + i8, schemaPath: "#/properties/goals/items/properties/decisions/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key7 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err80];
                            } else {
                              vErrors.push(err80);
                            }
                            errors++;
                          }
                        }
                        if (data40.id !== void 0) {
                          if (typeof data40.id !== "string") {
                            const err81 = { instancePath: instancePath + "/goals/" + i4 + "/decisions/" + i8 + "/id", schemaPath: "#/properties/goals/items/properties/decisions/items/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err81];
                            } else {
                              vErrors.push(err81);
                            }
                            errors++;
                          }
                        }
                        if (data40.revision !== void 0) {
                          let data42 = data40.revision;
                          if (!(typeof data42 == "number" && isFinite(data42))) {
                            const err82 = { instancePath: instancePath + "/goals/" + i4 + "/decisions/" + i8 + "/revision", schemaPath: "#/properties/goals/items/properties/decisions/items/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                            if (vErrors === null) {
                              vErrors = [err82];
                            } else {
                              vErrors.push(err82);
                            }
                            errors++;
                          }
                        }
                        if (data40.detail !== void 0) {
                          if (typeof data40.detail !== "string") {
                            const err83 = { instancePath: instancePath + "/goals/" + i4 + "/decisions/" + i8 + "/detail", schemaPath: "#/properties/goals/items/properties/decisions/items/properties/detail/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err83];
                            } else {
                              vErrors.push(err83);
                            }
                            errors++;
                          }
                        }
                        if (data40.state !== void 0) {
                          if (typeof data40.state !== "string") {
                            const err84 = { instancePath: instancePath + "/goals/" + i4 + "/decisions/" + i8 + "/state", schemaPath: "#/properties/goals/items/properties/decisions/items/properties/state/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err84];
                            } else {
                              vErrors.push(err84);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err85 = { instancePath: instancePath + "/goals/" + i4 + "/decisions/" + i8, schemaPath: "#/properties/goals/items/properties/decisions/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err85];
                        } else {
                          vErrors.push(err85);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err86 = { instancePath: instancePath + "/goals/" + i4 + "/decisions", schemaPath: "#/properties/goals/items/properties/decisions/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err86];
                    } else {
                      vErrors.push(err86);
                    }
                    errors++;
                  }
                }
                if (data20.delegations !== void 0) {
                  let data45 = data20.delegations;
                  if (Array.isArray(data45)) {
                    const len9 = data45.length;
                    for (let i9 = 0; i9 < len9; i9++) {
                      let data46 = data45[i9];
                      if (data46 && typeof data46 == "object" && !Array.isArray(data46)) {
                        if (data46.id === void 0) {
                          const err87 = { instancePath: instancePath + "/goals/" + i4 + "/delegations/" + i9, schemaPath: "#/properties/goals/items/properties/delegations/items/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                          if (vErrors === null) {
                            vErrors = [err87];
                          } else {
                            vErrors.push(err87);
                          }
                          errors++;
                        }
                        if (data46.instruction === void 0) {
                          const err88 = { instancePath: instancePath + "/goals/" + i4 + "/delegations/" + i9, schemaPath: "#/properties/goals/items/properties/delegations/items/required", keyword: "required", params: { missingProperty: "instruction" }, message: "must have required property 'instruction'" };
                          if (vErrors === null) {
                            vErrors = [err88];
                          } else {
                            vErrors.push(err88);
                          }
                          errors++;
                        }
                        if (data46.state === void 0) {
                          const err89 = { instancePath: instancePath + "/goals/" + i4 + "/delegations/" + i9, schemaPath: "#/properties/goals/items/properties/delegations/items/required", keyword: "required", params: { missingProperty: "state" }, message: "must have required property 'state'" };
                          if (vErrors === null) {
                            vErrors = [err89];
                          } else {
                            vErrors.push(err89);
                          }
                          errors++;
                        }
                        if (data46.version === void 0) {
                          const err90 = { instancePath: instancePath + "/goals/" + i4 + "/delegations/" + i9, schemaPath: "#/properties/goals/items/properties/delegations/items/required", keyword: "required", params: { missingProperty: "version" }, message: "must have required property 'version'" };
                          if (vErrors === null) {
                            vErrors = [err90];
                          } else {
                            vErrors.push(err90);
                          }
                          errors++;
                        }
                        if (data46.revision === void 0) {
                          const err91 = { instancePath: instancePath + "/goals/" + i4 + "/delegations/" + i9, schemaPath: "#/properties/goals/items/properties/delegations/items/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
                          if (vErrors === null) {
                            vErrors = [err91];
                          } else {
                            vErrors.push(err91);
                          }
                          errors++;
                        }
                        for (const key8 in data46) {
                          if (!(key8 === "id" || key8 === "instruction" || key8 === "state" || key8 === "version" || key8 === "revision")) {
                            const err92 = { instancePath: instancePath + "/goals/" + i4 + "/delegations/" + i9, schemaPath: "#/properties/goals/items/properties/delegations/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key8 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err92];
                            } else {
                              vErrors.push(err92);
                            }
                            errors++;
                          }
                        }
                        if (data46.id !== void 0) {
                          if (typeof data46.id !== "string") {
                            const err93 = { instancePath: instancePath + "/goals/" + i4 + "/delegations/" + i9 + "/id", schemaPath: "#/properties/goals/items/properties/delegations/items/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err93];
                            } else {
                              vErrors.push(err93);
                            }
                            errors++;
                          }
                        }
                        if (data46.instruction !== void 0) {
                          if (typeof data46.instruction !== "string") {
                            const err94 = { instancePath: instancePath + "/goals/" + i4 + "/delegations/" + i9 + "/instruction", schemaPath: "#/properties/goals/items/properties/delegations/items/properties/instruction/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err94];
                            } else {
                              vErrors.push(err94);
                            }
                            errors++;
                          }
                        }
                        if (data46.state !== void 0) {
                          if (typeof data46.state !== "string") {
                            const err95 = { instancePath: instancePath + "/goals/" + i4 + "/delegations/" + i9 + "/state", schemaPath: "#/properties/goals/items/properties/delegations/items/properties/state/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err95];
                            } else {
                              vErrors.push(err95);
                            }
                            errors++;
                          }
                        }
                        if (data46.version !== void 0) {
                          if (typeof data46.version !== "string") {
                            const err96 = { instancePath: instancePath + "/goals/" + i4 + "/delegations/" + i9 + "/version", schemaPath: "#/properties/goals/items/properties/delegations/items/properties/version/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err96];
                            } else {
                              vErrors.push(err96);
                            }
                            errors++;
                          }
                        }
                        if (data46.revision !== void 0) {
                          let data51 = data46.revision;
                          if (!(typeof data51 == "number" && isFinite(data51))) {
                            const err97 = { instancePath: instancePath + "/goals/" + i4 + "/delegations/" + i9 + "/revision", schemaPath: "#/properties/goals/items/properties/delegations/items/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                            if (vErrors === null) {
                              vErrors = [err97];
                            } else {
                              vErrors.push(err97);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err98 = { instancePath: instancePath + "/goals/" + i4 + "/delegations/" + i9, schemaPath: "#/properties/goals/items/properties/delegations/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err98];
                        } else {
                          vErrors.push(err98);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err99 = { instancePath: instancePath + "/goals/" + i4 + "/delegations", schemaPath: "#/properties/goals/items/properties/delegations/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err99];
                    } else {
                      vErrors.push(err99);
                    }
                    errors++;
                  }
                }
                if (data20.candidate !== void 0) {
                  if (typeof data20.candidate !== "string") {
                    const err100 = { instancePath: instancePath + "/goals/" + i4 + "/candidate", schemaPath: "#/properties/goals/items/properties/candidate/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err100];
                    } else {
                      vErrors.push(err100);
                    }
                    errors++;
                  }
                }
                if (data20.evidence !== void 0) {
                  let data53 = data20.evidence;
                  if (Array.isArray(data53)) {
                    const len10 = data53.length;
                    for (let i10 = 0; i10 < len10; i10++) {
                      if (typeof data53[i10] !== "string") {
                        const err101 = { instancePath: instancePath + "/goals/" + i4 + "/evidence/" + i10, schemaPath: "#/properties/goals/items/properties/evidence/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err101];
                        } else {
                          vErrors.push(err101);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err102 = { instancePath: instancePath + "/goals/" + i4 + "/evidence", schemaPath: "#/properties/goals/items/properties/evidence/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err102];
                    } else {
                      vErrors.push(err102);
                    }
                    errors++;
                  }
                }
              } else {
                const err103 = { instancePath: instancePath + "/goals/" + i4, schemaPath: "#/properties/goals/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err103];
                } else {
                  vErrors.push(err103);
                }
                errors++;
              }
            }
          } else {
            const err104 = { instancePath: instancePath + "/goals", schemaPath: "#/properties/goals/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err104];
            } else {
              vErrors.push(err104);
            }
            errors++;
          }
        }
      } else {
        const err105 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err105];
        } else {
          vErrors.push(err105);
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
