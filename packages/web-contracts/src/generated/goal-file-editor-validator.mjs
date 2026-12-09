var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// BrowserGoalFileEditor-validator.cjs
var require_BrowserGoalFileEditor_validator = __commonJS({
  "BrowserGoalFileEditor-validator.cjs"(exports, module) {
    module.exports = validate10;
    module.exports.default = validate10;
    function validate10(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      ;
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.path === void 0) {
          const err0 = { instancePath, schemaPath: "#/definitions/BrowserGoalFileEditor/required", keyword: "required", params: { missingProperty: "path" }, message: "must have required property 'path'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.text === void 0) {
          const err1 = { instancePath, schemaPath: "#/definitions/BrowserGoalFileEditor/required", keyword: "required", params: { missingProperty: "text" }, message: "must have required property 'text'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.version === void 0) {
          const err2 = { instancePath, schemaPath: "#/definitions/BrowserGoalFileEditor/required", keyword: "required", params: { missingProperty: "version" }, message: "must have required property 'version'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.hasPrevious === void 0) {
          const err3 = { instancePath, schemaPath: "#/definitions/BrowserGoalFileEditor/required", keyword: "required", params: { missingProperty: "hasPrevious" }, message: "must have required property 'hasPrevious'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "path" || key0 === "text" || key0 === "version" || key0 === "hasPrevious")) {
            const err4 = { instancePath, schemaPath: "#/definitions/BrowserGoalFileEditor/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
        }
        if (data.path !== void 0) {
          if (typeof data.path !== "string") {
            const err5 = { instancePath: instancePath + "/path", schemaPath: "#/definitions/BrowserGoalFileEditor/properties/path/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
        if (data.text !== void 0) {
          if (typeof data.text !== "string") {
            const err6 = { instancePath: instancePath + "/text", schemaPath: "#/definitions/BrowserGoalFileEditor/properties/text/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
        }
        if (data.version !== void 0) {
          if (typeof data.version !== "string") {
            const err7 = { instancePath: instancePath + "/version", schemaPath: "#/definitions/BrowserGoalFileEditor/properties/version/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
        }
        if (data.hasPrevious !== void 0) {
          if (typeof data.hasPrevious !== "boolean") {
            const err8 = { instancePath: instancePath + "/hasPrevious", schemaPath: "#/definitions/BrowserGoalFileEditor/properties/hasPrevious/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
        }
      } else {
        const err9 = { instancePath, schemaPath: "#/definitions/BrowserGoalFileEditor/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err9];
        } else {
          vErrors.push(err9);
        }
        errors++;
      }
      validate10.errors = vErrors;
      return errors === 0;
    }
  }
});
export default require_BrowserGoalFileEditor_validator();
