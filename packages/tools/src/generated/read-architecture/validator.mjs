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

// ReadArchitectureInput-validator.cjs
var require_ReadArchitectureInput_validator = __commonJS({
  "ReadArchitectureInput-validator.cjs"(exports, module) {
    module.exports = validate10;
    module.exports.default = validate10;
    var schema12 = { "type": "object", "properties": { "view": { "type": "string", "enum": ["overview", "node", "edge"], "description": "\u7B80\u89C8\u3001\u5355\u8282\u70B9\u6216\u4E00\u6761\u5B9A\u5411\u8FDE\u63A5\u3002" }, "target": { "type": "string", "description": "\u8282\u70B9\u8EAB\u4EFD\uFF0C\u6216\u8FDE\u63A5\u7684\u6765\u6E90\u8EAB\u4EFD\uFF1Boverview \u4E0D\u63D0\u4F9B\u3002", "minLength": 1, "maxLength": 512 }, "destination": { "type": "string", "description": "\u8FDE\u63A5\u7684\u76EE\u6807\u8EAB\u4EFD\uFF1B\u4EC5 edge \u9700\u8981\u3002", "minLength": 1, "maxLength": 512 } }, "required": ["view"], "additionalProperties": false, "description": "\u67E5\u8BE2\u5F53\u524D Goal \u5DF2\u6388\u6743\u6267\u884C\u6839\u7684\u67B6\u6784\u3002\u53EA\u63A5\u53D7\u56FE\u5185\u76EE\u6807\uFF1B\u7531\u5BBF\u4E3B\u7ED1\u5B9A\u9879\u76EE\u3001Goal\u3001Run\uFF0C \u4E0D\u63A5\u53D7\u7EDD\u5BF9\u8DEF\u5F84\u3001\u76EE\u5F55\u6388\u6743\u3001\u5916\u90E8\u670D\u52A1\u6216\u8DE8 Goal \u53C2\u6570\u3002" };
    var func2 = require_ucs2length().default;
    function validate10(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      ;
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.view === void 0) {
          const err0 = { instancePath, schemaPath: "#/definitions/ReadArchitectureInput/required", keyword: "required", params: { missingProperty: "view" }, message: "must have required property 'view'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "view" || key0 === "target" || key0 === "destination")) {
            const err1 = { instancePath, schemaPath: "#/definitions/ReadArchitectureInput/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err1];
            } else {
              vErrors.push(err1);
            }
            errors++;
          }
        }
        if (data.view !== void 0) {
          let data0 = data.view;
          if (typeof data0 !== "string") {
            const err2 = { instancePath: instancePath + "/view", schemaPath: "#/definitions/ReadArchitectureInput/properties/view/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
          if (!(data0 === "overview" || data0 === "node" || data0 === "edge")) {
            const err3 = { instancePath: instancePath + "/view", schemaPath: "#/definitions/ReadArchitectureInput/properties/view/enum", keyword: "enum", params: { allowedValues: schema12.properties.view.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
        }
        if (data.target !== void 0) {
          let data1 = data.target;
          if (typeof data1 === "string") {
            if (func2(data1) > 512) {
              const err4 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/ReadArchitectureInput/properties/target/maxLength", keyword: "maxLength", params: { limit: 512 }, message: "must NOT have more than 512 characters" };
              if (vErrors === null) {
                vErrors = [err4];
              } else {
                vErrors.push(err4);
              }
              errors++;
            }
            if (func2(data1) < 1) {
              const err5 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/ReadArchitectureInput/properties/target/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
              if (vErrors === null) {
                vErrors = [err5];
              } else {
                vErrors.push(err5);
              }
              errors++;
            }
          } else {
            const err6 = { instancePath: instancePath + "/target", schemaPath: "#/definitions/ReadArchitectureInput/properties/target/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
        }
        if (data.destination !== void 0) {
          let data2 = data.destination;
          if (typeof data2 === "string") {
            if (func2(data2) > 512) {
              const err7 = { instancePath: instancePath + "/destination", schemaPath: "#/definitions/ReadArchitectureInput/properties/destination/maxLength", keyword: "maxLength", params: { limit: 512 }, message: "must NOT have more than 512 characters" };
              if (vErrors === null) {
                vErrors = [err7];
              } else {
                vErrors.push(err7);
              }
              errors++;
            }
            if (func2(data2) < 1) {
              const err8 = { instancePath: instancePath + "/destination", schemaPath: "#/definitions/ReadArchitectureInput/properties/destination/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
              if (vErrors === null) {
                vErrors = [err8];
              } else {
                vErrors.push(err8);
              }
              errors++;
            }
          } else {
            const err9 = { instancePath: instancePath + "/destination", schemaPath: "#/definitions/ReadArchitectureInput/properties/destination/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err9];
            } else {
              vErrors.push(err9);
            }
            errors++;
          }
        }
      } else {
        const err10 = { instancePath, schemaPath: "#/definitions/ReadArchitectureInput/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err10];
        } else {
          vErrors.push(err10);
        }
        errors++;
      }
      validate10.errors = vErrors;
      return errors === 0;
    }
  }
});
export default require_ReadArchitectureInput_validator();
