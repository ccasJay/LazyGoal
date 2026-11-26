var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// BrowserArchitectureReferencePreview-validator.cjs
var require_BrowserArchitectureReferencePreview_validator = __commonJS({
  "BrowserArchitectureReferencePreview-validator.cjs"(exports, module) {
    module.exports = validate10;
    module.exports.default = validate10;
    function validate10(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      ;
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.startLine === void 0) {
          const err0 = { instancePath, schemaPath: "#/definitions/BrowserArchitectureReferencePreview/required", keyword: "required", params: { missingProperty: "startLine" }, message: "must have required property 'startLine'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.referenceLine === void 0) {
          const err1 = { instancePath, schemaPath: "#/definitions/BrowserArchitectureReferencePreview/required", keyword: "required", params: { missingProperty: "referenceLine" }, message: "must have required property 'referenceLine'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.lines === void 0) {
          const err2 = { instancePath, schemaPath: "#/definitions/BrowserArchitectureReferencePreview/required", keyword: "required", params: { missingProperty: "lines" }, message: "must have required property 'lines'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "startLine" || key0 === "referenceLine" || key0 === "lines")) {
            const err3 = { instancePath, schemaPath: "#/definitions/BrowserArchitectureReferencePreview/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
        }
        if (data.startLine !== void 0) {
          let data0 = data.startLine;
          if (!(typeof data0 == "number" && (!(data0 % 1) && !isNaN(data0)) && isFinite(data0))) {
            const err4 = { instancePath: instancePath + "/startLine", schemaPath: "#/definitions/BrowserArchitectureReferencePreview/properties/startLine/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
          if (typeof data0 == "number" && isFinite(data0)) {
            if (data0 > 9007199254740991 || isNaN(data0)) {
              const err5 = { instancePath: instancePath + "/startLine", schemaPath: "#/definitions/BrowserArchitectureReferencePreview/properties/startLine/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err5];
              } else {
                vErrors.push(err5);
              }
              errors++;
            }
            if (data0 < 1 || isNaN(data0)) {
              const err6 = { instancePath: instancePath + "/startLine", schemaPath: "#/definitions/BrowserArchitectureReferencePreview/properties/startLine/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
              if (vErrors === null) {
                vErrors = [err6];
              } else {
                vErrors.push(err6);
              }
              errors++;
            }
          }
        }
        if (data.referenceLine !== void 0) {
          let data1 = data.referenceLine;
          if (!(typeof data1 == "number" && (!(data1 % 1) && !isNaN(data1)) && isFinite(data1))) {
            const err7 = { instancePath: instancePath + "/referenceLine", schemaPath: "#/definitions/BrowserArchitectureReferencePreview/properties/referenceLine/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
          if (typeof data1 == "number" && isFinite(data1)) {
            if (data1 > 9007199254740991 || isNaN(data1)) {
              const err8 = { instancePath: instancePath + "/referenceLine", schemaPath: "#/definitions/BrowserArchitectureReferencePreview/properties/referenceLine/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err8];
              } else {
                vErrors.push(err8);
              }
              errors++;
            }
            if (data1 < 1 || isNaN(data1)) {
              const err9 = { instancePath: instancePath + "/referenceLine", schemaPath: "#/definitions/BrowserArchitectureReferencePreview/properties/referenceLine/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
              if (vErrors === null) {
                vErrors = [err9];
              } else {
                vErrors.push(err9);
              }
              errors++;
            }
          }
        }
        if (data.lines !== void 0) {
          let data2 = data.lines;
          if (Array.isArray(data2)) {
            if (data2.length > 7) {
              const err10 = { instancePath: instancePath + "/lines", schemaPath: "#/definitions/BrowserArchitectureReferencePreview/properties/lines/maxItems", keyword: "maxItems", params: { limit: 7 }, message: "must NOT have more than 7 items" };
              if (vErrors === null) {
                vErrors = [err10];
              } else {
                vErrors.push(err10);
              }
              errors++;
            }
            if (data2.length < 1) {
              const err11 = { instancePath: instancePath + "/lines", schemaPath: "#/definitions/BrowserArchitectureReferencePreview/properties/lines/minItems", keyword: "minItems", params: { limit: 1 }, message: "must NOT have fewer than 1 items" };
              if (vErrors === null) {
                vErrors = [err11];
              } else {
                vErrors.push(err11);
              }
              errors++;
            }
            const len0 = data2.length;
            for (let i0 = 0; i0 < len0; i0++) {
              if (typeof data2[i0] !== "string") {
                const err12 = { instancePath: instancePath + "/lines/" + i0, schemaPath: "#/definitions/BrowserArchitectureReferencePreview/properties/lines/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err12];
                } else {
                  vErrors.push(err12);
                }
                errors++;
              }
            }
          } else {
            const err13 = { instancePath: instancePath + "/lines", schemaPath: "#/definitions/BrowserArchitectureReferencePreview/properties/lines/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err13];
            } else {
              vErrors.push(err13);
            }
            errors++;
          }
        }
      } else {
        const err14 = { instancePath, schemaPath: "#/definitions/BrowserArchitectureReferencePreview/type", keyword: "type", params: { type: "object" }, message: "must be object" };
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
export default require_BrowserArchitectureReferencePreview_validator();
