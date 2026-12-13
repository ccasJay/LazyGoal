var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// BrowserGoalFileInvalidation-validator.cjs
var require_BrowserGoalFileInvalidation_validator = __commonJS({
  "BrowserGoalFileInvalidation-validator.cjs"(exports, module) {
    module.exports = validate10;
    module.exports.default = validate10;
    function validate10(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      ;
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.directories === void 0) {
          const err0 = { instancePath, schemaPath: "#/definitions/BrowserGoalFileInvalidation/required", keyword: "required", params: { missingProperty: "directories" }, message: "must have required property 'directories'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.file === void 0) {
          const err1 = { instancePath, schemaPath: "#/definitions/BrowserGoalFileInvalidation/required", keyword: "required", params: { missingProperty: "file" }, message: "must have required property 'file'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "directories" || key0 === "file")) {
            const err2 = { instancePath, schemaPath: "#/definitions/BrowserGoalFileInvalidation/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
        }
        if (data.directories !== void 0) {
          let data0 = data.directories;
          if (Array.isArray(data0)) {
            if (data0.length > 32) {
              const err3 = { instancePath: instancePath + "/directories", schemaPath: "#/definitions/BrowserGoalFileInvalidation/properties/directories/maxItems", keyword: "maxItems", params: { limit: 32 }, message: "must NOT have more than 32 items" };
              if (vErrors === null) {
                vErrors = [err3];
              } else {
                vErrors.push(err3);
              }
              errors++;
            }
            const len0 = data0.length;
            for (let i0 = 0; i0 < len0; i0++) {
              if (typeof data0[i0] !== "string") {
                const err4 = { instancePath: instancePath + "/directories/" + i0, schemaPath: "#/definitions/BrowserGoalFileInvalidation/properties/directories/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err4];
                } else {
                  vErrors.push(err4);
                }
                errors++;
              }
            }
          } else {
            const err5 = { instancePath: instancePath + "/directories", schemaPath: "#/definitions/BrowserGoalFileInvalidation/properties/directories/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
        if (data.file !== void 0) {
          if (typeof data.file !== "boolean") {
            const err6 = { instancePath: instancePath + "/file", schemaPath: "#/definitions/BrowserGoalFileInvalidation/properties/file/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
        }
      } else {
        const err7 = { instancePath, schemaPath: "#/definitions/BrowserGoalFileInvalidation/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err7];
        } else {
          vErrors.push(err7);
        }
        errors++;
      }
      validate10.errors = vErrors;
      return errors === 0;
    }
  }
});
export default require_BrowserGoalFileInvalidation_validator();
