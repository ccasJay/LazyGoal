var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// node_modules/ajv/dist/runtime/ucs2length.js
var require_ucs2length = __commonJS({
  "node_modules/ajv/dist/runtime/ucs2length.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    function ucs2length(str) {
      const len = str.length;
      let length = 0;
      let pos = 0;
      let value;
      while (pos < len) {
        length++;
        value = str.charCodeAt(pos++);
        if (value >= 55296 && value <= 56319 && pos < len) {
          value = str.charCodeAt(pos);
          if ((value & 64512) === 56320)
            pos++;
        }
      }
      return length;
    }
    exports.default = ucs2length;
    ucs2length.code = 'require("ajv/dist/runtime/ucs2length").default';
  }
});

// ProposeArchitectureInput-validator.cjs
var require_ProposeArchitectureInput_validator = __commonJS({
  "ProposeArchitectureInput-validator.cjs"(exports, module) {
    module.exports = validate10;
    module.exports.default = validate10;
    var func2 = require_ucs2length().default;
    var pattern0 = new RegExp("^[0-9a-f]{64}$", "u");
    function validate10(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      ;
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.title === void 0) {
          const err0 = { instancePath, schemaPath: "#/definitions/ProposeArchitectureInput/required", keyword: "required", params: { missingProperty: "title" }, message: "must have required property 'title'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.revision === void 0) {
          const err1 = { instancePath, schemaPath: "#/definitions/ProposeArchitectureInput/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.layers === void 0) {
          const err2 = { instancePath, schemaPath: "#/definitions/ProposeArchitectureInput/required", keyword: "required", params: { missingProperty: "layers" }, message: "must have required property 'layers'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "title" || key0 === "revision" || key0 === "layers")) {
            const err3 = { instancePath, schemaPath: "#/definitions/ProposeArchitectureInput/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
        }
        if (data.title !== void 0) {
          let data0 = data.title;
          if (typeof data0 === "string") {
            if (func2(data0) > 80) {
              const err4 = { instancePath: instancePath + "/title", schemaPath: "#/definitions/ProposeArchitectureInput/properties/title/maxLength", keyword: "maxLength", params: { limit: 80 }, message: "must NOT have more than 80 characters" };
              if (vErrors === null) {
                vErrors = [err4];
              } else {
                vErrors.push(err4);
              }
              errors++;
            }
            if (func2(data0) < 1) {
              const err5 = { instancePath: instancePath + "/title", schemaPath: "#/definitions/ProposeArchitectureInput/properties/title/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
              if (vErrors === null) {
                vErrors = [err5];
              } else {
                vErrors.push(err5);
              }
              errors++;
            }
          } else {
            const err6 = { instancePath: instancePath + "/title", schemaPath: "#/definitions/ProposeArchitectureInput/properties/title/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
        }
        if (data.revision !== void 0) {
          let data1 = data.revision;
          if (typeof data1 === "string") {
            if (!pattern0.test(data1)) {
              const err7 = { instancePath: instancePath + "/revision", schemaPath: "#/definitions/ProposeArchitectureInput/properties/revision/pattern", keyword: "pattern", params: { pattern: "^[0-9a-f]{64}$" }, message: 'must match pattern "^[0-9a-f]{64}$"' };
              if (vErrors === null) {
                vErrors = [err7];
              } else {
                vErrors.push(err7);
              }
              errors++;
            }
          } else {
            const err8 = { instancePath: instancePath + "/revision", schemaPath: "#/definitions/ProposeArchitectureInput/properties/revision/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
        }
        if (data.layers !== void 0) {
          let data2 = data.layers;
          if (Array.isArray(data2)) {
            if (data2.length > 10) {
              const err9 = { instancePath: instancePath + "/layers", schemaPath: "#/definitions/ProposeArchitectureInput/properties/layers/maxItems", keyword: "maxItems", params: { limit: 10 }, message: "must NOT have more than 10 items" };
              if (vErrors === null) {
                vErrors = [err9];
              } else {
                vErrors.push(err9);
              }
              errors++;
            }
            if (data2.length < 1) {
              const err10 = { instancePath: instancePath + "/layers", schemaPath: "#/definitions/ProposeArchitectureInput/properties/layers/minItems", keyword: "minItems", params: { limit: 1 }, message: "must NOT have fewer than 1 items" };
              if (vErrors === null) {
                vErrors = [err10];
              } else {
                vErrors.push(err10);
              }
              errors++;
            }
            const len0 = data2.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data3 = data2[i0];
              if (data3 && typeof data3 == "object" && !Array.isArray(data3)) {
                if (data3.name === void 0) {
                  const err11 = { instancePath: instancePath + "/layers/" + i0, schemaPath: "#/definitions/ProposeArchitectureInput/properties/layers/items/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                  if (vErrors === null) {
                    vErrors = [err11];
                  } else {
                    vErrors.push(err11);
                  }
                  errors++;
                }
                if (data3.components === void 0) {
                  const err12 = { instancePath: instancePath + "/layers/" + i0, schemaPath: "#/definitions/ProposeArchitectureInput/properties/layers/items/required", keyword: "required", params: { missingProperty: "components" }, message: "must have required property 'components'" };
                  if (vErrors === null) {
                    vErrors = [err12];
                  } else {
                    vErrors.push(err12);
                  }
                  errors++;
                }
                for (const key1 in data3) {
                  if (!(key1 === "name" || key1 === "components")) {
                    const err13 = { instancePath: instancePath + "/layers/" + i0, schemaPath: "#/definitions/ProposeArchitectureInput/properties/layers/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err13];
                    } else {
                      vErrors.push(err13);
                    }
                    errors++;
                  }
                }
                if (data3.name !== void 0) {
                  let data4 = data3.name;
                  if (typeof data4 === "string") {
                    if (func2(data4) > 50) {
                      const err14 = { instancePath: instancePath + "/layers/" + i0 + "/name", schemaPath: "#/definitions/ProposeArchitectureInput/properties/layers/items/properties/name/maxLength", keyword: "maxLength", params: { limit: 50 }, message: "must NOT have more than 50 characters" };
                      if (vErrors === null) {
                        vErrors = [err14];
                      } else {
                        vErrors.push(err14);
                      }
                      errors++;
                    }
                    if (func2(data4) < 1) {
                      const err15 = { instancePath: instancePath + "/layers/" + i0 + "/name", schemaPath: "#/definitions/ProposeArchitectureInput/properties/layers/items/properties/name/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                      if (vErrors === null) {
                        vErrors = [err15];
                      } else {
                        vErrors.push(err15);
                      }
                      errors++;
                    }
                  } else {
                    const err16 = { instancePath: instancePath + "/layers/" + i0 + "/name", schemaPath: "#/definitions/ProposeArchitectureInput/properties/layers/items/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err16];
                    } else {
                      vErrors.push(err16);
                    }
                    errors++;
                  }
                }
                if (data3.components !== void 0) {
                  let data5 = data3.components;
                  if (Array.isArray(data5)) {
                    if (data5.length > 24) {
                      const err17 = { instancePath: instancePath + "/layers/" + i0 + "/components", schemaPath: "#/definitions/ProposeArchitectureInput/properties/layers/items/properties/components/maxItems", keyword: "maxItems", params: { limit: 24 }, message: "must NOT have more than 24 items" };
                      if (vErrors === null) {
                        vErrors = [err17];
                      } else {
                        vErrors.push(err17);
                      }
                      errors++;
                    }
                    if (data5.length < 1) {
                      const err18 = { instancePath: instancePath + "/layers/" + i0 + "/components", schemaPath: "#/definitions/ProposeArchitectureInput/properties/layers/items/properties/components/minItems", keyword: "minItems", params: { limit: 1 }, message: "must NOT have fewer than 1 items" };
                      if (vErrors === null) {
                        vErrors = [err18];
                      } else {
                        vErrors.push(err18);
                      }
                      errors++;
                    }
                    const len1 = data5.length;
                    for (let i1 = 0; i1 < len1; i1++) {
                      if (typeof data5[i1] !== "string") {
                        const err19 = { instancePath: instancePath + "/layers/" + i0 + "/components/" + i1, schemaPath: "#/definitions/ProposeArchitectureInput/properties/layers/items/properties/components/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err19];
                        } else {
                          vErrors.push(err19);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err20 = { instancePath: instancePath + "/layers/" + i0 + "/components", schemaPath: "#/definitions/ProposeArchitectureInput/properties/layers/items/properties/components/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err20];
                    } else {
                      vErrors.push(err20);
                    }
                    errors++;
                  }
                }
              } else {
                const err21 = { instancePath: instancePath + "/layers/" + i0, schemaPath: "#/definitions/ProposeArchitectureInput/properties/layers/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err21];
                } else {
                  vErrors.push(err21);
                }
                errors++;
              }
            }
          } else {
            const err22 = { instancePath: instancePath + "/layers", schemaPath: "#/definitions/ProposeArchitectureInput/properties/layers/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err22];
            } else {
              vErrors.push(err22);
            }
            errors++;
          }
        }
      } else {
        const err23 = { instancePath, schemaPath: "#/definitions/ProposeArchitectureInput/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err23];
        } else {
          vErrors.push(err23);
        }
        errors++;
      }
      validate10.errors = vErrors;
      return errors === 0;
    }
  }
});
export default require_ProposeArchitectureInput_validator();
