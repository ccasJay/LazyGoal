var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// BrowserArchitectureGraph-validator.cjs
var require_BrowserArchitectureGraph_validator = __commonJS({
  "BrowserArchitectureGraph-validator.cjs"(exports, module) {
    module.exports = validate10;
    module.exports.default = validate10;
    var schema12 = { "type": "object", "properties": { "components": { "type": "array", "items": { "$ref": "#/definitions/BrowserArchitectureComponent" }, "description": "\u5DF2\u53D1\u73B0\u7684\u6E90\u7801\u7EC4\u4EF6\uFF1B\u5305\u542B\u6839 `src/`\u3001`apps/<name>/src` \u4E0E `packages/<name>/src`\uFF0C\u4E0D\u542B\u6CA1\u6709\u6E90\u7801\u6839\u7684\u76EE\u5F55\u3002" }, "files": { "type": "array", "items": { "$ref": "#/definitions/BrowserArchitectureFile" }, "description": "\u5DF2\u626B\u63CF\u7684 TypeScript / TSX \u6E90\u6587\u4EF6\u53CA\u5176\u7EC4\u4EF6\u5F52\u5C5E\u3002" }, "dependencies": { "type": "array", "items": { "$ref": "#/definitions/BrowserArchitectureDependency" }, "description": "\u5DF2\u89E3\u6790\u5230\u5DE5\u4F5C\u533A\u6E90\u6587\u4EF6\u7684\u76F8\u5BF9\u5BFC\u5165\uFF1B\u540C\u4E00\u6587\u4EF6\u5BF9\u53EA\u51FA\u73B0\u4E00\u6B21\u3002" }, "ruleStatus": { "type": "string", "enum": ["missing", "invalid"], "description": "\u5E94\u7528\u4F9D\u8D56\u89C4\u5219\u68C0\u67E5\u72B6\u6001\uFF1B\u89C4\u5219\u5DF2\u52A0\u8F7D\u65F6\u7701\u7565\u3002`missing` \u8868\u793A\u5DE5\u4F5C\u533A\u6CA1\u6709\u89C4\u5219\u6587\u4EF6\uFF0C`invalid` \u8868\u793A\u89C4\u5219\u6587\u4EF6\u65E0\u6CD5\u8BFB\u53D6\u6216\u683C\u5F0F\u65E0\u6548\u3002" } }, "required": ["components", "files", "dependencies"], "additionalProperties": false, "description": "\u5F53\u524D\u5DE5\u4F5C\u533A\u6E90\u7801\u7EC4\u4EF6\u3001\u6587\u4EF6\u5F52\u5C5E\u4E0E\u76F8\u5BF9\u5BFC\u5165\u4F9D\u8D56\u3002" };
    var schema13 = { "type": "object", "properties": { "id": { "type": "string", "description": "\u7EC4\u4EF6\u7A33\u5B9A\u8EAB\u4EFD\u3002\u5E94\u7528\u4E0E\u5305\u4F7F\u7528\u76EE\u5F55\u76F8\u5BF9\u8DEF\u5F84\uFF1B\u6839\u6E90\u7801\u7EC4\u4EF6\u4F7F\u7528 `src`\u3002", "pattern": "\\S" }, "name": { "type": "string", "description": "\u7EC4\u4EF6\u76EE\u5F55\u540D\uFF0C\u4F8B\u5982 `goal-board`\u3001`web-contracts` \u6216 `src`\u3002", "pattern": "\\S" }, "kind": { "type": "string", "enum": ["app", "package", "workspace"], "description": "\u7EC4\u4EF6\u6240\u5C5E\u7684\u6E90\u7801\u6839\u76EE\u5F55\u7C7B\u522B\uFF1B`workspace` \u8868\u793A\u5DE5\u4F5C\u533A\u6839 `src/`\u3002" }, "sourceRoot": { "type": "string", "description": "\u7EC4\u4EF6\u6E90\u7801\u6839\u76EE\u5F55\u7684\u4ED3\u5E93\u76F8\u5BF9 POSIX \u8DEF\u5F84\uFF0C\u4F8B\u5982 `apps/goal-board/src`\u3001`packages/web-contracts/src` \u6216 `src`\u3002", "pattern": "\\S" }, "collectable": { "type": "boolean", "description": "\u5F53\u524D\u8303\u56F4\u662F\u5426\u53EF\u7531\u7F51\u9875\u542F\u52A8\u6307\u6807\u91C7\u96C6\uFF1B\u53EA\u6709\u89C4\u5219\u652F\u6301\u7684\u5E94\u7528\u4E0E\u5305\u4E3A `true`\u3002" } }, "required": ["id", "name", "kind", "sourceRoot", "collectable"], "additionalProperties": false, "description": "\u5DE5\u4F5C\u533A\u67B6\u6784\u56FE\u4E2D\u7684\u6E90\u7801\u7EC4\u4EF6\u3002" };
    var pattern0 = new RegExp("\\S", "u");
    var schema15 = { "type": "object", "properties": { "functionName": { "type": "string", "description": "\u8BE5\u6587\u4EF6 CRAP \u6700\u9AD8\u7684\u51FD\u6570\u540D\u3002", "pattern": "\\S" }, "crap": { "type": "number", "description": "CRAP \u5206\u6570\u3002" }, "cyclomaticComplexity": { "type": "number", "description": "\u51FD\u6570\u5708\u590D\u6742\u5EA6\u3002" }, "coverage": { "type": "number", "description": "\u51FD\u6570\u8986\u76D6\u7387\u6BD4\u4F8B\uFF080\u20131\uFF09\u3002", "minimum": 0, "maximum": 1 }, "coverageKind": { "type": "string", "enum": ["branch", "line"], "description": "\u8986\u76D6\u7387\u91C7\u7528\u7684\u89C2\u6D4B\u7C7B\u578B\u3002" }, "collectedAt": { "type": "string", "description": "\u672C\u6B21\u91C7\u96C6\u5B8C\u6210\u65F6\u95F4\uFF0CISO 8601 \u5B57\u7B26\u4E32\u3002", "pattern": "\\S" }, "scope": { "type": "string", "description": "\u91C7\u96C6\u8303\u56F4\uFF0C\u4F8B\u5982 `packages/runtime`\u3002", "pattern": "\\S" }, "freshness": { "$ref": "#/definitions/BrowserArchitectureCrapFreshness", "description": "\u6307\u6807\u76F8\u5BF9\u5F53\u524D\u6E90\u7801\u7684\u65B0\u9C9C\u5EA6\uFF1B\u65E7\u5FEB\u7167\u6CA1\u6709\u6307\u7EB9\u65F6\u4E3A `unknown`\u3002" } }, "required": ["functionName", "crap", "cyclomaticComplexity", "coverage", "coverageKind", "collectedAt", "scope", "freshness"], "additionalProperties": false, "description": "\u5355\u4E2A\u6E90\u6587\u4EF6\u7684\u6700\u9AD8 CRAP \u51FD\u6570\u6458\u8981\u3002" };
    var schema16 = { "type": "string", "enum": ["current", "stale", "unknown"], "description": "CRAP \u6307\u6807\u76F8\u5BF9\u5F53\u524D\u6E90\u7801\u7684\u65B0\u9C9C\u5EA6\u3002" };
    function validate13(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.functionName === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "functionName" }, message: "must have required property 'functionName'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.crap === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "crap" }, message: "must have required property 'crap'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.cyclomaticComplexity === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "cyclomaticComplexity" }, message: "must have required property 'cyclomaticComplexity'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.coverage === void 0) {
          const err3 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "coverage" }, message: "must have required property 'coverage'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        if (data.coverageKind === void 0) {
          const err4 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "coverageKind" }, message: "must have required property 'coverageKind'" };
          if (vErrors === null) {
            vErrors = [err4];
          } else {
            vErrors.push(err4);
          }
          errors++;
        }
        if (data.collectedAt === void 0) {
          const err5 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "collectedAt" }, message: "must have required property 'collectedAt'" };
          if (vErrors === null) {
            vErrors = [err5];
          } else {
            vErrors.push(err5);
          }
          errors++;
        }
        if (data.scope === void 0) {
          const err6 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "scope" }, message: "must have required property 'scope'" };
          if (vErrors === null) {
            vErrors = [err6];
          } else {
            vErrors.push(err6);
          }
          errors++;
        }
        if (data.freshness === void 0) {
          const err7 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "freshness" }, message: "must have required property 'freshness'" };
          if (vErrors === null) {
            vErrors = [err7];
          } else {
            vErrors.push(err7);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "functionName" || key0 === "crap" || key0 === "cyclomaticComplexity" || key0 === "coverage" || key0 === "coverageKind" || key0 === "collectedAt" || key0 === "scope" || key0 === "freshness")) {
            const err8 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
        }
        if (data.functionName !== void 0) {
          let data0 = data.functionName;
          if (typeof data0 === "string") {
            if (!pattern0.test(data0)) {
              const err9 = { instancePath: instancePath + "/functionName", schemaPath: "#/properties/functionName/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err9];
              } else {
                vErrors.push(err9);
              }
              errors++;
            }
          } else {
            const err10 = { instancePath: instancePath + "/functionName", schemaPath: "#/properties/functionName/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err10];
            } else {
              vErrors.push(err10);
            }
            errors++;
          }
        }
        if (data.crap !== void 0) {
          let data1 = data.crap;
          if (!(typeof data1 == "number" && isFinite(data1))) {
            const err11 = { instancePath: instancePath + "/crap", schemaPath: "#/properties/crap/type", keyword: "type", params: { type: "number" }, message: "must be number" };
            if (vErrors === null) {
              vErrors = [err11];
            } else {
              vErrors.push(err11);
            }
            errors++;
          }
        }
        if (data.cyclomaticComplexity !== void 0) {
          let data2 = data.cyclomaticComplexity;
          if (!(typeof data2 == "number" && isFinite(data2))) {
            const err12 = { instancePath: instancePath + "/cyclomaticComplexity", schemaPath: "#/properties/cyclomaticComplexity/type", keyword: "type", params: { type: "number" }, message: "must be number" };
            if (vErrors === null) {
              vErrors = [err12];
            } else {
              vErrors.push(err12);
            }
            errors++;
          }
        }
        if (data.coverage !== void 0) {
          let data3 = data.coverage;
          if (typeof data3 == "number" && isFinite(data3)) {
            if (data3 > 1 || isNaN(data3)) {
              const err13 = { instancePath: instancePath + "/coverage", schemaPath: "#/properties/coverage/maximum", keyword: "maximum", params: { comparison: "<=", limit: 1 }, message: "must be <= 1" };
              if (vErrors === null) {
                vErrors = [err13];
              } else {
                vErrors.push(err13);
              }
              errors++;
            }
            if (data3 < 0 || isNaN(data3)) {
              const err14 = { instancePath: instancePath + "/coverage", schemaPath: "#/properties/coverage/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err14];
              } else {
                vErrors.push(err14);
              }
              errors++;
            }
          } else {
            const err15 = { instancePath: instancePath + "/coverage", schemaPath: "#/properties/coverage/type", keyword: "type", params: { type: "number" }, message: "must be number" };
            if (vErrors === null) {
              vErrors = [err15];
            } else {
              vErrors.push(err15);
            }
            errors++;
          }
        }
        if (data.coverageKind !== void 0) {
          let data4 = data.coverageKind;
          if (typeof data4 !== "string") {
            const err16 = { instancePath: instancePath + "/coverageKind", schemaPath: "#/properties/coverageKind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err16];
            } else {
              vErrors.push(err16);
            }
            errors++;
          }
          if (!(data4 === "branch" || data4 === "line")) {
            const err17 = { instancePath: instancePath + "/coverageKind", schemaPath: "#/properties/coverageKind/enum", keyword: "enum", params: { allowedValues: schema15.properties.coverageKind.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err17];
            } else {
              vErrors.push(err17);
            }
            errors++;
          }
        }
        if (data.collectedAt !== void 0) {
          let data5 = data.collectedAt;
          if (typeof data5 === "string") {
            if (!pattern0.test(data5)) {
              const err18 = { instancePath: instancePath + "/collectedAt", schemaPath: "#/properties/collectedAt/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err18];
              } else {
                vErrors.push(err18);
              }
              errors++;
            }
          } else {
            const err19 = { instancePath: instancePath + "/collectedAt", schemaPath: "#/properties/collectedAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err19];
            } else {
              vErrors.push(err19);
            }
            errors++;
          }
        }
        if (data.scope !== void 0) {
          let data6 = data.scope;
          if (typeof data6 === "string") {
            if (!pattern0.test(data6)) {
              const err20 = { instancePath: instancePath + "/scope", schemaPath: "#/properties/scope/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err20];
              } else {
                vErrors.push(err20);
              }
              errors++;
            }
          } else {
            const err21 = { instancePath: instancePath + "/scope", schemaPath: "#/properties/scope/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err21];
            } else {
              vErrors.push(err21);
            }
            errors++;
          }
        }
        if (data.freshness !== void 0) {
          let data7 = data.freshness;
          if (typeof data7 !== "string") {
            const err22 = { instancePath: instancePath + "/freshness", schemaPath: "#/definitions/BrowserArchitectureCrapFreshness/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err22];
            } else {
              vErrors.push(err22);
            }
            errors++;
          }
          if (!(data7 === "current" || data7 === "stale" || data7 === "unknown")) {
            const err23 = { instancePath: instancePath + "/freshness", schemaPath: "#/definitions/BrowserArchitectureCrapFreshness/enum", keyword: "enum", params: { allowedValues: schema16.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err23];
            } else {
              vErrors.push(err23);
            }
            errors++;
          }
        }
      } else {
        const err24 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err24];
        } else {
          vErrors.push(err24);
        }
        errors++;
      }
      validate13.errors = vErrors;
      return errors === 0;
    }
    function validate12(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.path === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "path" }, message: "must have required property 'path'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.componentId === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "componentId" }, message: "must have required property 'componentId'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "path" || key0 === "componentId" || key0 === "crap")) {
            const err2 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
        }
        if (data.path !== void 0) {
          let data0 = data.path;
          if (typeof data0 === "string") {
            if (!pattern0.test(data0)) {
              const err3 = { instancePath: instancePath + "/path", schemaPath: "#/properties/path/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err3];
              } else {
                vErrors.push(err3);
              }
              errors++;
            }
          } else {
            const err4 = { instancePath: instancePath + "/path", schemaPath: "#/properties/path/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
        }
        if (data.componentId !== void 0) {
          let data1 = data.componentId;
          if (typeof data1 === "string") {
            if (!pattern0.test(data1)) {
              const err5 = { instancePath: instancePath + "/componentId", schemaPath: "#/properties/componentId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err5];
              } else {
                vErrors.push(err5);
              }
              errors++;
            }
          } else {
            const err6 = { instancePath: instancePath + "/componentId", schemaPath: "#/properties/componentId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
        }
        if (data.crap !== void 0) {
          if (!validate13(data.crap, { instancePath: instancePath + "/crap", parentData: data, parentDataProperty: "crap", rootData })) {
            vErrors = vErrors === null ? validate13.errors : vErrors.concat(validate13.errors);
            errors = vErrors.length;
          }
        }
      } else {
        const err7 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err7];
        } else {
          vErrors.push(err7);
        }
        errors++;
      }
      validate12.errors = vErrors;
      return errors === 0;
    }
    var schema18 = { "type": "string", "enum": ["app_dependency_not_allowed", "package_dependency_not_allowed"], "description": "\u67B6\u6784\u6587\u4EF6\u8FB9\u8FDD\u53CD\u4F9D\u8D56\u89C4\u5219\u65F6\u7684\u7A33\u5B9A\u6807\u8BC6\u3002" };
    function validate16(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.from === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "from" }, message: "must have required property 'from'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.to === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "to" }, message: "must have required property 'to'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "from" || key0 === "to" || key0 === "violation")) {
            const err2 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
        }
        if (data.from !== void 0) {
          let data0 = data.from;
          if (typeof data0 === "string") {
            if (!pattern0.test(data0)) {
              const err3 = { instancePath: instancePath + "/from", schemaPath: "#/properties/from/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err3];
              } else {
                vErrors.push(err3);
              }
              errors++;
            }
          } else {
            const err4 = { instancePath: instancePath + "/from", schemaPath: "#/properties/from/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
        }
        if (data.to !== void 0) {
          let data1 = data.to;
          if (typeof data1 === "string") {
            if (!pattern0.test(data1)) {
              const err5 = { instancePath: instancePath + "/to", schemaPath: "#/properties/to/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err5];
              } else {
                vErrors.push(err5);
              }
              errors++;
            }
          } else {
            const err6 = { instancePath: instancePath + "/to", schemaPath: "#/properties/to/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
        }
        if (data.violation !== void 0) {
          let data2 = data.violation;
          if (typeof data2 !== "string") {
            const err7 = { instancePath: instancePath + "/violation", schemaPath: "#/definitions/BrowserArchitectureDependencyViolation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
          if (!(data2 === "app_dependency_not_allowed" || data2 === "package_dependency_not_allowed")) {
            const err8 = { instancePath: instancePath + "/violation", schemaPath: "#/definitions/BrowserArchitectureDependencyViolation/enum", keyword: "enum", params: { allowedValues: schema18.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
        }
      } else {
        const err9 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err9];
        } else {
          vErrors.push(err9);
        }
        errors++;
      }
      validate16.errors = vErrors;
      return errors === 0;
    }
    function validate11(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.components === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "components" }, message: "must have required property 'components'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.files === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "files" }, message: "must have required property 'files'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.dependencies === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "dependencies" }, message: "must have required property 'dependencies'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "components" || key0 === "files" || key0 === "dependencies" || key0 === "ruleStatus")) {
            const err3 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
        }
        if (data.components !== void 0) {
          let data0 = data.components;
          if (Array.isArray(data0)) {
            const len0 = data0.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data1 = data0[i0];
              if (data1 && typeof data1 == "object" && !Array.isArray(data1)) {
                if (data1.id === void 0) {
                  const err4 = { instancePath: instancePath + "/components/" + i0, schemaPath: "#/definitions/BrowserArchitectureComponent/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                  if (vErrors === null) {
                    vErrors = [err4];
                  } else {
                    vErrors.push(err4);
                  }
                  errors++;
                }
                if (data1.name === void 0) {
                  const err5 = { instancePath: instancePath + "/components/" + i0, schemaPath: "#/definitions/BrowserArchitectureComponent/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                  if (vErrors === null) {
                    vErrors = [err5];
                  } else {
                    vErrors.push(err5);
                  }
                  errors++;
                }
                if (data1.kind === void 0) {
                  const err6 = { instancePath: instancePath + "/components/" + i0, schemaPath: "#/definitions/BrowserArchitectureComponent/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                  if (vErrors === null) {
                    vErrors = [err6];
                  } else {
                    vErrors.push(err6);
                  }
                  errors++;
                }
                if (data1.sourceRoot === void 0) {
                  const err7 = { instancePath: instancePath + "/components/" + i0, schemaPath: "#/definitions/BrowserArchitectureComponent/required", keyword: "required", params: { missingProperty: "sourceRoot" }, message: "must have required property 'sourceRoot'" };
                  if (vErrors === null) {
                    vErrors = [err7];
                  } else {
                    vErrors.push(err7);
                  }
                  errors++;
                }
                if (data1.collectable === void 0) {
                  const err8 = { instancePath: instancePath + "/components/" + i0, schemaPath: "#/definitions/BrowserArchitectureComponent/required", keyword: "required", params: { missingProperty: "collectable" }, message: "must have required property 'collectable'" };
                  if (vErrors === null) {
                    vErrors = [err8];
                  } else {
                    vErrors.push(err8);
                  }
                  errors++;
                }
                for (const key1 in data1) {
                  if (!(key1 === "id" || key1 === "name" || key1 === "kind" || key1 === "sourceRoot" || key1 === "collectable")) {
                    const err9 = { instancePath: instancePath + "/components/" + i0, schemaPath: "#/definitions/BrowserArchitectureComponent/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err9];
                    } else {
                      vErrors.push(err9);
                    }
                    errors++;
                  }
                }
                if (data1.id !== void 0) {
                  let data2 = data1.id;
                  if (typeof data2 === "string") {
                    if (!pattern0.test(data2)) {
                      const err10 = { instancePath: instancePath + "/components/" + i0 + "/id", schemaPath: "#/definitions/BrowserArchitectureComponent/properties/id/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err10];
                      } else {
                        vErrors.push(err10);
                      }
                      errors++;
                    }
                  } else {
                    const err11 = { instancePath: instancePath + "/components/" + i0 + "/id", schemaPath: "#/definitions/BrowserArchitectureComponent/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err11];
                    } else {
                      vErrors.push(err11);
                    }
                    errors++;
                  }
                }
                if (data1.name !== void 0) {
                  let data3 = data1.name;
                  if (typeof data3 === "string") {
                    if (!pattern0.test(data3)) {
                      const err12 = { instancePath: instancePath + "/components/" + i0 + "/name", schemaPath: "#/definitions/BrowserArchitectureComponent/properties/name/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err12];
                      } else {
                        vErrors.push(err12);
                      }
                      errors++;
                    }
                  } else {
                    const err13 = { instancePath: instancePath + "/components/" + i0 + "/name", schemaPath: "#/definitions/BrowserArchitectureComponent/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err13];
                    } else {
                      vErrors.push(err13);
                    }
                    errors++;
                  }
                }
                if (data1.kind !== void 0) {
                  let data4 = data1.kind;
                  if (typeof data4 !== "string") {
                    const err14 = { instancePath: instancePath + "/components/" + i0 + "/kind", schemaPath: "#/definitions/BrowserArchitectureComponent/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err14];
                    } else {
                      vErrors.push(err14);
                    }
                    errors++;
                  }
                  if (!(data4 === "app" || data4 === "package" || data4 === "workspace")) {
                    const err15 = { instancePath: instancePath + "/components/" + i0 + "/kind", schemaPath: "#/definitions/BrowserArchitectureComponent/properties/kind/enum", keyword: "enum", params: { allowedValues: schema13.properties.kind.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err15];
                    } else {
                      vErrors.push(err15);
                    }
                    errors++;
                  }
                }
                if (data1.sourceRoot !== void 0) {
                  let data5 = data1.sourceRoot;
                  if (typeof data5 === "string") {
                    if (!pattern0.test(data5)) {
                      const err16 = { instancePath: instancePath + "/components/" + i0 + "/sourceRoot", schemaPath: "#/definitions/BrowserArchitectureComponent/properties/sourceRoot/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err16];
                      } else {
                        vErrors.push(err16);
                      }
                      errors++;
                    }
                  } else {
                    const err17 = { instancePath: instancePath + "/components/" + i0 + "/sourceRoot", schemaPath: "#/definitions/BrowserArchitectureComponent/properties/sourceRoot/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err17];
                    } else {
                      vErrors.push(err17);
                    }
                    errors++;
                  }
                }
                if (data1.collectable !== void 0) {
                  if (typeof data1.collectable !== "boolean") {
                    const err18 = { instancePath: instancePath + "/components/" + i0 + "/collectable", schemaPath: "#/definitions/BrowserArchitectureComponent/properties/collectable/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                    if (vErrors === null) {
                      vErrors = [err18];
                    } else {
                      vErrors.push(err18);
                    }
                    errors++;
                  }
                }
              } else {
                const err19 = { instancePath: instancePath + "/components/" + i0, schemaPath: "#/definitions/BrowserArchitectureComponent/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err19];
                } else {
                  vErrors.push(err19);
                }
                errors++;
              }
            }
          } else {
            const err20 = { instancePath: instancePath + "/components", schemaPath: "#/properties/components/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err20];
            } else {
              vErrors.push(err20);
            }
            errors++;
          }
        }
        if (data.files !== void 0) {
          let data7 = data.files;
          if (Array.isArray(data7)) {
            const len1 = data7.length;
            for (let i1 = 0; i1 < len1; i1++) {
              if (!validate12(data7[i1], { instancePath: instancePath + "/files/" + i1, parentData: data7, parentDataProperty: i1, rootData })) {
                vErrors = vErrors === null ? validate12.errors : vErrors.concat(validate12.errors);
                errors = vErrors.length;
              }
            }
          } else {
            const err21 = { instancePath: instancePath + "/files", schemaPath: "#/properties/files/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err21];
            } else {
              vErrors.push(err21);
            }
            errors++;
          }
        }
        if (data.dependencies !== void 0) {
          let data9 = data.dependencies;
          if (Array.isArray(data9)) {
            const len2 = data9.length;
            for (let i2 = 0; i2 < len2; i2++) {
              if (!validate16(data9[i2], { instancePath: instancePath + "/dependencies/" + i2, parentData: data9, parentDataProperty: i2, rootData })) {
                vErrors = vErrors === null ? validate16.errors : vErrors.concat(validate16.errors);
                errors = vErrors.length;
              }
            }
          } else {
            const err22 = { instancePath: instancePath + "/dependencies", schemaPath: "#/properties/dependencies/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err22];
            } else {
              vErrors.push(err22);
            }
            errors++;
          }
        }
        if (data.ruleStatus !== void 0) {
          let data11 = data.ruleStatus;
          if (typeof data11 !== "string") {
            const err23 = { instancePath: instancePath + "/ruleStatus", schemaPath: "#/properties/ruleStatus/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err23];
            } else {
              vErrors.push(err23);
            }
            errors++;
          }
          if (!(data11 === "missing" || data11 === "invalid")) {
            const err24 = { instancePath: instancePath + "/ruleStatus", schemaPath: "#/properties/ruleStatus/enum", keyword: "enum", params: { allowedValues: schema12.properties.ruleStatus.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err24];
            } else {
              vErrors.push(err24);
            }
            errors++;
          }
        }
      } else {
        const err25 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err25];
        } else {
          vErrors.push(err25);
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
export default require_BrowserArchitectureGraph_validator();
