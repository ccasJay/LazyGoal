var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// BrowserModelSources-validator.cjs
var require_BrowserModelSources_validator = __commonJS({
  "BrowserModelSources-validator.cjs"(exports, module) {
    module.exports = validate10;
    module.exports.default = validate10;
    var pattern0 = new RegExp("\\S", "u");
    function validate10(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      ;
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.current === void 0) {
          const err0 = { instancePath, schemaPath: "#/definitions/BrowserModelSources/required", keyword: "required", params: { missingProperty: "current" }, message: "must have required property 'current'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.sources === void 0) {
          const err1 = { instancePath, schemaPath: "#/definitions/BrowserModelSources/required", keyword: "required", params: { missingProperty: "sources" }, message: "must have required property 'sources'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "current" || key0 === "sources")) {
            const err2 = { instancePath, schemaPath: "#/definitions/BrowserModelSources/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
        }
        if (data.current !== void 0) {
          let data0 = data.current;
          if (data0 && typeof data0 == "object" && !Array.isArray(data0)) {
            if (data0.family === void 0) {
              const err3 = { instancePath: instancePath + "/current", schemaPath: "#/definitions/BrowserModelSources/properties/current/required", keyword: "required", params: { missingProperty: "family" }, message: "must have required property 'family'" };
              if (vErrors === null) {
                vErrors = [err3];
              } else {
                vErrors.push(err3);
              }
              errors++;
            }
            if (data0.modelId === void 0) {
              const err4 = { instancePath: instancePath + "/current", schemaPath: "#/definitions/BrowserModelSources/properties/current/required", keyword: "required", params: { missingProperty: "modelId" }, message: "must have required property 'modelId'" };
              if (vErrors === null) {
                vErrors = [err4];
              } else {
                vErrors.push(err4);
              }
              errors++;
            }
            for (const key1 in data0) {
              if (!(key1 === "family" || key1 === "name" || key1 === "modelId")) {
                const err5 = { instancePath: instancePath + "/current", schemaPath: "#/definitions/BrowserModelSources/properties/current/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err5];
                } else {
                  vErrors.push(err5);
                }
                errors++;
              }
            }
            if (data0.family !== void 0) {
              if (typeof data0.family !== "string") {
                const err6 = { instancePath: instancePath + "/current/family", schemaPath: "#/definitions/BrowserModelSources/properties/current/properties/family/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err6];
                } else {
                  vErrors.push(err6);
                }
                errors++;
              }
            }
            if (data0.name !== void 0) {
              if (typeof data0.name !== "string") {
                const err7 = { instancePath: instancePath + "/current/name", schemaPath: "#/definitions/BrowserModelSources/properties/current/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err7];
                } else {
                  vErrors.push(err7);
                }
                errors++;
              }
            }
            if (data0.modelId !== void 0) {
              if (typeof data0.modelId !== "string") {
                const err8 = { instancePath: instancePath + "/current/modelId", schemaPath: "#/definitions/BrowserModelSources/properties/current/properties/modelId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err8];
                } else {
                  vErrors.push(err8);
                }
                errors++;
              }
            }
          } else {
            const err9 = { instancePath: instancePath + "/current", schemaPath: "#/definitions/BrowserModelSources/properties/current/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err9];
            } else {
              vErrors.push(err9);
            }
            errors++;
          }
        }
        if (data.sources !== void 0) {
          let data4 = data.sources;
          if (Array.isArray(data4)) {
            const len0 = data4.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data5 = data4[i0];
              if (data5 && typeof data5 == "object" && !Array.isArray(data5)) {
                if (data5.active === void 0) {
                  const err10 = { instancePath: instancePath + "/sources/" + i0, schemaPath: "#/definitions/BrowserModelSources/properties/sources/items/required", keyword: "required", params: { missingProperty: "active" }, message: "must have required property 'active'" };
                  if (vErrors === null) {
                    vErrors = [err10];
                  } else {
                    vErrors.push(err10);
                  }
                  errors++;
                }
                if (data5.kind === void 0) {
                  const err11 = { instancePath: instancePath + "/sources/" + i0, schemaPath: "#/definitions/BrowserModelSources/properties/sources/items/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                  if (vErrors === null) {
                    vErrors = [err11];
                  } else {
                    vErrors.push(err11);
                  }
                  errors++;
                }
                if (data5.label === void 0) {
                  const err12 = { instancePath: instancePath + "/sources/" + i0, schemaPath: "#/definitions/BrowserModelSources/properties/sources/items/required", keyword: "required", params: { missingProperty: "label" }, message: "must have required property 'label'" };
                  if (vErrors === null) {
                    vErrors = [err12];
                  } else {
                    vErrors.push(err12);
                  }
                  errors++;
                }
                for (const key2 in data5) {
                  if (!(key2 === "endpointHost" || key2 === "name" || key2 === "kind" || key2 === "label" || key2 === "active")) {
                    const err13 = { instancePath: instancePath + "/sources/" + i0, schemaPath: "#/definitions/BrowserModelSources/properties/sources/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err13];
                    } else {
                      vErrors.push(err13);
                    }
                    errors++;
                  }
                }
                if (data5.endpointHost !== void 0) {
                  if (typeof data5.endpointHost !== "string") {
                    const err14 = { instancePath: instancePath + "/sources/" + i0 + "/endpointHost", schemaPath: "#/definitions/BrowserModelSources/properties/sources/items/properties/endpointHost/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err14];
                    } else {
                      vErrors.push(err14);
                    }
                    errors++;
                  }
                }
                if (data5.name !== void 0) {
                  let data7 = data5.name;
                  if (typeof data7 === "string") {
                    if (!pattern0.test(data7)) {
                      const err15 = { instancePath: instancePath + "/sources/" + i0 + "/name", schemaPath: "#/definitions/BrowserModelSources/properties/sources/items/properties/name/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err15];
                      } else {
                        vErrors.push(err15);
                      }
                      errors++;
                    }
                  } else {
                    const err16 = { instancePath: instancePath + "/sources/" + i0 + "/name", schemaPath: "#/definitions/BrowserModelSources/properties/sources/items/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err16];
                    } else {
                      vErrors.push(err16);
                    }
                    errors++;
                  }
                }
                if (data5.kind !== void 0) {
                  if (typeof data5.kind !== "string") {
                    const err17 = { instancePath: instancePath + "/sources/" + i0 + "/kind", schemaPath: "#/definitions/BrowserModelSources/properties/sources/items/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err17];
                    } else {
                      vErrors.push(err17);
                    }
                    errors++;
                  }
                }
                if (data5.label !== void 0) {
                  if (typeof data5.label !== "string") {
                    const err18 = { instancePath: instancePath + "/sources/" + i0 + "/label", schemaPath: "#/definitions/BrowserModelSources/properties/sources/items/properties/label/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err18];
                    } else {
                      vErrors.push(err18);
                    }
                    errors++;
                  }
                }
                if (data5.active !== void 0) {
                  if (typeof data5.active !== "boolean") {
                    const err19 = { instancePath: instancePath + "/sources/" + i0 + "/active", schemaPath: "#/definitions/BrowserModelSources/properties/sources/items/properties/active/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                    if (vErrors === null) {
                      vErrors = [err19];
                    } else {
                      vErrors.push(err19);
                    }
                    errors++;
                  }
                }
              } else {
                const err20 = { instancePath: instancePath + "/sources/" + i0, schemaPath: "#/definitions/BrowserModelSources/properties/sources/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err20];
                } else {
                  vErrors.push(err20);
                }
                errors++;
              }
            }
          } else {
            const err21 = { instancePath: instancePath + "/sources", schemaPath: "#/definitions/BrowserModelSources/properties/sources/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err21];
            } else {
              vErrors.push(err21);
            }
            errors++;
          }
        }
      } else {
        const err22 = { instancePath, schemaPath: "#/definitions/BrowserModelSources/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err22];
        } else {
          vErrors.push(err22);
        }
        errors++;
      }
      validate10.errors = vErrors;
      return errors === 0;
    }
  }
});
export default require_BrowserModelSources_validator();
