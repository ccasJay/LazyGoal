var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// BrowserRunChangeFile-validator.cjs
var require_BrowserRunChangeFile_validator = __commonJS({
  "BrowserRunChangeFile-validator.cjs"(exports, module) {
    module.exports = validate10;
    module.exports.default = validate10;
    var schema12 = { "type": "object", "properties": { "goalId": { "type": "string" }, "runId": { "type": "string" }, "committedThroughSequence": { "type": "number", "minimum": 0 }, "path": { "type": "string" }, "before": { "type": ["string", "null"] }, "after": { "type": ["string", "null"] } }, "required": ["goalId", "runId", "committedThroughSequence", "path", "before", "after"], "additionalProperties": false, "description": "\u5728\u540C\u4E00 Run \u6C34\u4F4D\u6838\u9A8C\u8FC7\u7684\u5355\u6587\u4EF6\u5199\u5165\u524D\u540E\u6B63\u6587\u3002null \u8868\u793A\u8BE5\u4FA7\u4E0D\u5B58\u5728\uFF0C\u7A7A\u6587\u4EF6\u7528\u7A7A\u5B57\u7B26\u4E32\u3002" };
    function validate10(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      ;
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.goalId === void 0) {
          const err0 = { instancePath, schemaPath: "#/definitions/BrowserRunChangeFile/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.runId === void 0) {
          const err1 = { instancePath, schemaPath: "#/definitions/BrowserRunChangeFile/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.committedThroughSequence === void 0) {
          const err2 = { instancePath, schemaPath: "#/definitions/BrowserRunChangeFile/required", keyword: "required", params: { missingProperty: "committedThroughSequence" }, message: "must have required property 'committedThroughSequence'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.path === void 0) {
          const err3 = { instancePath, schemaPath: "#/definitions/BrowserRunChangeFile/required", keyword: "required", params: { missingProperty: "path" }, message: "must have required property 'path'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        if (data.before === void 0) {
          const err4 = { instancePath, schemaPath: "#/definitions/BrowserRunChangeFile/required", keyword: "required", params: { missingProperty: "before" }, message: "must have required property 'before'" };
          if (vErrors === null) {
            vErrors = [err4];
          } else {
            vErrors.push(err4);
          }
          errors++;
        }
        if (data.after === void 0) {
          const err5 = { instancePath, schemaPath: "#/definitions/BrowserRunChangeFile/required", keyword: "required", params: { missingProperty: "after" }, message: "must have required property 'after'" };
          if (vErrors === null) {
            vErrors = [err5];
          } else {
            vErrors.push(err5);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "goalId" || key0 === "runId" || key0 === "committedThroughSequence" || key0 === "path" || key0 === "before" || key0 === "after")) {
            const err6 = { instancePath, schemaPath: "#/definitions/BrowserRunChangeFile/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
        }
        if (data.goalId !== void 0) {
          if (typeof data.goalId !== "string") {
            const err7 = { instancePath: instancePath + "/goalId", schemaPath: "#/definitions/BrowserRunChangeFile/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
        }
        if (data.runId !== void 0) {
          if (typeof data.runId !== "string") {
            const err8 = { instancePath: instancePath + "/runId", schemaPath: "#/definitions/BrowserRunChangeFile/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
        }
        if (data.committedThroughSequence !== void 0) {
          let data2 = data.committedThroughSequence;
          if (typeof data2 == "number" && isFinite(data2)) {
            if (data2 < 0 || isNaN(data2)) {
              const err9 = { instancePath: instancePath + "/committedThroughSequence", schemaPath: "#/definitions/BrowserRunChangeFile/properties/committedThroughSequence/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err9];
              } else {
                vErrors.push(err9);
              }
              errors++;
            }
          } else {
            const err10 = { instancePath: instancePath + "/committedThroughSequence", schemaPath: "#/definitions/BrowserRunChangeFile/properties/committedThroughSequence/type", keyword: "type", params: { type: "number" }, message: "must be number" };
            if (vErrors === null) {
              vErrors = [err10];
            } else {
              vErrors.push(err10);
            }
            errors++;
          }
        }
        if (data.path !== void 0) {
          if (typeof data.path !== "string") {
            const err11 = { instancePath: instancePath + "/path", schemaPath: "#/definitions/BrowserRunChangeFile/properties/path/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err11];
            } else {
              vErrors.push(err11);
            }
            errors++;
          }
        }
        if (data.before !== void 0) {
          let data4 = data.before;
          if (typeof data4 !== "string" && data4 !== null) {
            const err12 = { instancePath: instancePath + "/before", schemaPath: "#/definitions/BrowserRunChangeFile/properties/before/type", keyword: "type", params: { type: schema12.properties.before.type }, message: "must be string,null" };
            if (vErrors === null) {
              vErrors = [err12];
            } else {
              vErrors.push(err12);
            }
            errors++;
          }
        }
        if (data.after !== void 0) {
          let data5 = data.after;
          if (typeof data5 !== "string" && data5 !== null) {
            const err13 = { instancePath: instancePath + "/after", schemaPath: "#/definitions/BrowserRunChangeFile/properties/after/type", keyword: "type", params: { type: schema12.properties.after.type }, message: "must be string,null" };
            if (vErrors === null) {
              vErrors = [err13];
            } else {
              vErrors.push(err13);
            }
            errors++;
          }
        }
      } else {
        const err14 = { instancePath, schemaPath: "#/definitions/BrowserRunChangeFile/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err14];
        } else {
          vErrors.push(err14);
        }
        errors++;
      }
      validate10.errors = vErrors;
      return errors === 0;
    }
  }
});
export default require_BrowserRunChangeFile_validator();
