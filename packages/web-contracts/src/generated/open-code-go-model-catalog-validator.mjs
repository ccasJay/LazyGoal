var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// OpenCodeGoModelCatalog-validator.cjs
var require_OpenCodeGoModelCatalog_validator = __commonJS({
  "OpenCodeGoModelCatalog-validator.cjs"(exports, module) {
    module.exports = validate10;
    module.exports.default = validate10;
    function validate10(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      ;
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.connectionId === void 0) {
          const err0 = { instancePath, schemaPath: "#/definitions/OpenCodeGoModelCatalog/required", keyword: "required", params: { missingProperty: "connectionId" }, message: "must have required property 'connectionId'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.revision === void 0) {
          const err1 = { instancePath, schemaPath: "#/definitions/OpenCodeGoModelCatalog/required", keyword: "required", params: { missingProperty: "revision" }, message: "must have required property 'revision'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.models === void 0) {
          const err2 = { instancePath, schemaPath: "#/definitions/OpenCodeGoModelCatalog/required", keyword: "required", params: { missingProperty: "models" }, message: "must have required property 'models'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "connectionId" || key0 === "revision" || key0 === "models")) {
            const err3 = { instancePath, schemaPath: "#/definitions/OpenCodeGoModelCatalog/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
        }
        if (data.connectionId !== void 0) {
          if (typeof data.connectionId !== "string") {
            const err4 = { instancePath: instancePath + "/connectionId", schemaPath: "#/definitions/OpenCodeGoModelCatalog/properties/connectionId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
        }
        if (data.revision !== void 0) {
          let data1 = data.revision;
          if (!(typeof data1 == "number" && isFinite(data1))) {
            const err5 = { instancePath: instancePath + "/revision", schemaPath: "#/definitions/OpenCodeGoModelCatalog/properties/revision/type", keyword: "type", params: { type: "number" }, message: "must be number" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
        if (data.models !== void 0) {
          let data2 = data.models;
          if (Array.isArray(data2)) {
            const len0 = data2.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data3 = data2[i0];
              if (data3 && typeof data3 == "object" && !Array.isArray(data3)) {
                if (data3.id === void 0) {
                  const err6 = { instancePath: instancePath + "/models/" + i0, schemaPath: "#/definitions/OpenCodeGoModelCatalog/properties/models/items/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                  if (vErrors === null) {
                    vErrors = [err6];
                  } else {
                    vErrors.push(err6);
                  }
                  errors++;
                }
                if (data3.name === void 0) {
                  const err7 = { instancePath: instancePath + "/models/" + i0, schemaPath: "#/definitions/OpenCodeGoModelCatalog/properties/models/items/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                  if (vErrors === null) {
                    vErrors = [err7];
                  } else {
                    vErrors.push(err7);
                  }
                  errors++;
                }
                for (const key1 in data3) {
                  if (!(key1 === "id" || key1 === "name")) {
                    const err8 = { instancePath: instancePath + "/models/" + i0, schemaPath: "#/definitions/OpenCodeGoModelCatalog/properties/models/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err8];
                    } else {
                      vErrors.push(err8);
                    }
                    errors++;
                  }
                }
                if (data3.id !== void 0) {
                  if (typeof data3.id !== "string") {
                    const err9 = { instancePath: instancePath + "/models/" + i0 + "/id", schemaPath: "#/definitions/OpenCodeGoModelCatalog/properties/models/items/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err9];
                    } else {
                      vErrors.push(err9);
                    }
                    errors++;
                  }
                }
                if (data3.name !== void 0) {
                  if (typeof data3.name !== "string") {
                    const err10 = { instancePath: instancePath + "/models/" + i0 + "/name", schemaPath: "#/definitions/OpenCodeGoModelCatalog/properties/models/items/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err10];
                    } else {
                      vErrors.push(err10);
                    }
                    errors++;
                  }
                }
              } else {
                const err11 = { instancePath: instancePath + "/models/" + i0, schemaPath: "#/definitions/OpenCodeGoModelCatalog/properties/models/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err11];
                } else {
                  vErrors.push(err11);
                }
                errors++;
              }
            }
          } else {
            const err12 = { instancePath: instancePath + "/models", schemaPath: "#/definitions/OpenCodeGoModelCatalog/properties/models/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err12];
            } else {
              vErrors.push(err12);
            }
            errors++;
          }
        }
      } else {
        const err13 = { instancePath, schemaPath: "#/definitions/OpenCodeGoModelCatalog/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err13];
        } else {
          vErrors.push(err13);
        }
        errors++;
      }
      validate10.errors = vErrors;
      return errors === 0;
    }
  }
});
export default require_OpenCodeGoModelCatalog_validator();
