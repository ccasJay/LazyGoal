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
    var schema12 = { "type": "object", "properties": { "components": { "type": "array", "items": { "$ref": "#/definitions/BrowserArchitectureComponent" }, "description": "\u5DF2\u53D1\u73B0\u7684\u6E90\u7801\u7EC4\u4EF6\uFF1B\u9ED8\u8BA4\u5305\u542B\u6839 `src/`\u3001`apps/<name>/src` \u4E0E `packages/<name>/src`\uFF0C\u5B58\u5728 `archviewer.json` \u65F6\u6539\u7528\u5176 `sources` \u6E05\u5355\uFF0C\u4E0D\u542B\u6CA1\u6709\u6E90\u7801\u6839\u7684\u76EE\u5F55\u3002" }, "sourceRevision": { "type": "string", "description": "\u672C\u6B21\u626B\u63CF\u5F00\u59CB\u65F6\u6E90\u7801\u7D22\u5F15\u7684\u7248\u672C\uFF1B\u7528\u4E8E\u6BD4\u8F83\u663E\u793A\u671F\u95F4\u6E90\u7801\u662F\u5426\u53D1\u751F\u53D8\u5316\u3002" }, "contextRevision": { "type": "string", "description": "\u684C\u9762 Goal \u5E26\u6709\u4E0A\u4E0B\u6587\u6388\u6743\u65F6\u7684\u8BC1\u636E\u7248\u672C\uFF1B\u7ED1\u5B9A\u8303\u56F4\u3001\u5185\u5BB9\u3001\u62D3\u6251\u4E0E\u751F\u6548\u89C4\u5219\uFF0C\u4E0D\u662F\u6587\u4EF6\u8BBF\u95EE\u51ED\u636E\u3002", "pattern": "^[a-f0-9]{64}$" }, "files": { "type": "array", "items": { "$ref": "#/definitions/BrowserArchitectureFile" }, "description": "\u5DF2\u626B\u63CF\u7684 JavaScript / TypeScript \u6E90\u6587\u4EF6\uFF08\u4EE5\u53CA\u663E\u5F0F\u914D\u7F6E\u7684 Rust \u6E90\u6587\u4EF6\uFF09\u53CA\u5176\u7EC4\u4EF6\u5F52\u5C5E\uFF1B\u65E0\u914D\u7F6E\u65F6\u4EC5 `.ts` / `.tsx`\u3002TypeScript \u6587\u4EF6\u53EF\u5E26\u672C\u5730\u58F0\u660E\u4E0E\u8F6C\u5BFC\u51FA\u6458\u8981\u3002" }, "dependencies": { "type": "array", "items": { "$ref": "#/definitions/BrowserArchitectureDependency" }, "description": "\u5DF2\u89E3\u6790\u7684\u76F8\u5BF9\u5BFC\u5165\u3001Tauri \u8C03\u7528\u3001Rust \u6A21\u5757\u58F0\u660E\u3001`use` \u8DEF\u5F84\u4E0E trait \u5B9E\u73B0\uFF1B\u540C\u4E00\u6587\u4EF6\u5BF9\u540C\u4E00\u5173\u7CFB\u53EA\u51FA\u73B0\u4E00\u6B21\u3002" }, "externalCrates": { "type": "array", "items": { "$ref": "#/definitions/BrowserArchitectureExternalCrate" }, "description": "\u6E90\u7801\u5B9E\u9645\u5F15\u7528\u7684\u5916\u90E8 crate\uFF1B\u672A\u4F7F\u7528\u6216\u672A\u58F0\u660E\u7684\u4F9D\u8D56\u4E0D\u51FA\u73B0\u3002" }, "ruleStatus": { "type": "string", "enum": ["missing", "invalid"], "description": "\u5E94\u7528\u4F9D\u8D56\u89C4\u5219\u68C0\u67E5\u72B6\u6001\uFF1B\u89C4\u5219\u5DF2\u52A0\u8F7D\u65F6\u7701\u7565\u3002`missing` \u8868\u793A\u5DE5\u4F5C\u533A\u6CA1\u6709\u89C4\u5219\u6587\u4EF6\uFF0C`invalid` \u8868\u793A\u89C4\u5219\u6587\u4EF6\u65E0\u6CD5\u8BFB\u53D6\u6216\u683C\u5F0F\u65E0\u6548\u3002" }, "qualityIssues": { "$ref": "#/definitions/BrowserArchitectureQualityIssues", "description": "\u53EA\u8BFB\u5BFC\u5165\u7684\u7F3A\u53E3\uFF1B\u4E0D\u5F71\u54CD\u67B6\u6784\u62D3\u6251\u3002" } }, "required": ["components", "sourceRevision", "files", "dependencies"], "additionalProperties": false, "description": "\u5F53\u524D\u5DE5\u4F5C\u533A\u6E90\u7801\u7EC4\u4EF6\u3001\u6587\u4EF6\u5F52\u5C5E\u4E0E\u76F8\u5BF9\u5BFC\u5165\u4F9D\u8D56\u3002" };
    var schema13 = { "type": "object", "properties": { "id": { "type": "string", "description": "\u7EC4\u4EF6\u7A33\u5B9A\u8EAB\u4EFD\u3002\u5E94\u7528\u4E0E\u5305\u4F7F\u7528\u76EE\u5F55\u76F8\u5BF9\u8DEF\u5F84\uFF1B\u6839\u6E90\u7801\u7EC4\u4EF6\u4F7F\u7528\u6E90\u7801\u6839\u7684\u4ED3\u5E93\u76F8\u5BF9\u8DEF\u5F84\u3002", "pattern": "\\S" }, "name": { "type": "string", "description": "\u7EC4\u4EF6\u663E\u793A\u540D\uFF0C\u4F8B\u5982 `goal-board`\u3001`web-contracts` \u6216\u914D\u7F6E\u7684\u6E90\u7801\u6839\u8DEF\u5F84\u3002", "pattern": "\\S" }, "kind": { "type": "string", "enum": ["app", "package", "workspace"], "description": "\u7EC4\u4EF6\u6240\u5C5E\u7684\u6E90\u7801\u6839\u76EE\u5F55\u7C7B\u522B\uFF1B`workspace` \u8868\u793A\u5DE5\u4F5C\u533A\u6839 `src/` \u6216\u914D\u7F6E\u7684\u81EA\u5B9A\u4E49\u6E90\u7801\u6839\u3002" }, "sourceRoot": { "type": "string", "description": "\u7EC4\u4EF6\u6E90\u7801\u6839\u76EE\u5F55\u7684\u4ED3\u5E93\u76F8\u5BF9 POSIX \u8DEF\u5F84\uFF0C\u4F8B\u5982 `apps/goal-board/src`\u3001`packages/web-contracts/src`\u3001`src` \u6216\u914D\u7F6E\u7684\u81EA\u5B9A\u4E49\u6839\u3002", "pattern": "\\S" }, "collectable": { "type": "boolean", "description": "\u5F53\u524D\u8303\u56F4\u662F\u5426\u53EF\u7531\u7F51\u9875\u542F\u52A8\u6307\u6807\u91C7\u96C6\uFF1B\u53EA\u6709\u89C4\u5219\u652F\u6301\u7684\u5E94\u7528\u4E0E\u5305\u4E3A `true`\u3002" } }, "required": ["id", "name", "kind", "sourceRoot", "collectable"], "additionalProperties": false, "description": "\u5DE5\u4F5C\u533A\u67B6\u6784\u56FE\u4E2D\u7684\u6E90\u7801\u7EC4\u4EF6\u3002" };
    var pattern0 = new RegExp("\\S", "u");
    var pattern3 = new RegExp("^[a-f0-9]{64}$", "u");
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
    var schema17 = { "type": "object", "properties": { "name": { "type": "string", "description": "\u62A5\u544A\u4E2D\u7684\u64CD\u4F5C\u540D\u3002" }, "line": { "type": "number", "description": "\u62A5\u544A\u4E2D\u7684 1-based \u8D77\u59CB\u884C\uFF1B\u8FC7\u671F\u503C\u4E0D\u662F\u5F53\u524D\u6E90\u7801\u5B9A\u4F4D\u3002" }, "owner": { "type": "string", "description": "\u6240\u5C5E\u7C7B\u6216\u62A5\u544A\u547D\u540D\u7A7A\u95F4\uFF1B\u9876\u5C42\u672C\u5730\u51FD\u6570\u53EF\u4EE5\u7701\u7565\u3002" }, "coverage": { "type": "object", "properties": { "tool": { "type": "string", "enum": ["c8", "crapper"] }, "freshness": { "$ref": "#/definitions/BrowserArchitectureCrapFreshness" }, "complexity": { "type": "number" }, "ratio": { "type": "number", "minimum": 0, "maximum": 1 }, "kind": { "type": "string", "enum": ["branch", "line"] }, "crap": { "type": "number" } }, "required": ["tool", "freshness", "complexity"], "additionalProperties": false, "description": "\u590D\u6742\u5EA6\u548C\u8986\u76D6\u7387\u7684\u5B8C\u6574\u53E3\u5F84\uFF1B\u8986\u76D6\u672A\u77E5\u65F6\u4EC5\u4FDD\u7559\u590D\u6742\u5EA6\u3002" }, "mutation": { "type": "object", "properties": { "freshness": { "$ref": "#/definitions/BrowserArchitectureCrapFreshness" }, "killed": { "type": "number" }, "survived": { "type": "number" }, "uncovered": { "type": "number" }, "sites": { "type": "number" } }, "required": ["freshness", "killed", "survived", "uncovered", "sites"], "additionalProperties": false, "description": "Mutator \u539F\u59CB\u88AB\u6740\u3001\u5E78\u5B58\u548C\u672A\u8986\u76D6\u8BA1\u6570\uFF1B\u5F53\u524D\u4EC5\u8868\u793A\u51FD\u6570\u6E90\u7801\u5339\u914D\u3002" } }, "required": ["name", "line"], "additionalProperties": false, "description": "\u6E90\u6587\u4EF6\u4E2D\u4E00\u6761\u5DF2\u5339\u914D\u64CD\u4F5C\u7684\u67B6\u6784\u8D28\u91CF\u6570\u636E\u3002" };
    function validate15(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.name === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.line === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "line" }, message: "must have required property 'line'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "name" || key0 === "line" || key0 === "owner" || key0 === "coverage" || key0 === "mutation")) {
            const err2 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
        }
        if (data.name !== void 0) {
          if (typeof data.name !== "string") {
            const err3 = { instancePath: instancePath + "/name", schemaPath: "#/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
        }
        if (data.line !== void 0) {
          let data1 = data.line;
          if (!(typeof data1 == "number" && isFinite(data1))) {
            const err4 = { instancePath: instancePath + "/line", schemaPath: "#/properties/line/type", keyword: "type", params: { type: "number" }, message: "must be number" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
        }
        if (data.owner !== void 0) {
          if (typeof data.owner !== "string") {
            const err5 = { instancePath: instancePath + "/owner", schemaPath: "#/properties/owner/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
        if (data.coverage !== void 0) {
          let data3 = data.coverage;
          if (data3 && typeof data3 == "object" && !Array.isArray(data3)) {
            if (data3.tool === void 0) {
              const err6 = { instancePath: instancePath + "/coverage", schemaPath: "#/properties/coverage/required", keyword: "required", params: { missingProperty: "tool" }, message: "must have required property 'tool'" };
              if (vErrors === null) {
                vErrors = [err6];
              } else {
                vErrors.push(err6);
              }
              errors++;
            }
            if (data3.freshness === void 0) {
              const err7 = { instancePath: instancePath + "/coverage", schemaPath: "#/properties/coverage/required", keyword: "required", params: { missingProperty: "freshness" }, message: "must have required property 'freshness'" };
              if (vErrors === null) {
                vErrors = [err7];
              } else {
                vErrors.push(err7);
              }
              errors++;
            }
            if (data3.complexity === void 0) {
              const err8 = { instancePath: instancePath + "/coverage", schemaPath: "#/properties/coverage/required", keyword: "required", params: { missingProperty: "complexity" }, message: "must have required property 'complexity'" };
              if (vErrors === null) {
                vErrors = [err8];
              } else {
                vErrors.push(err8);
              }
              errors++;
            }
            for (const key1 in data3) {
              if (!(key1 === "tool" || key1 === "freshness" || key1 === "complexity" || key1 === "ratio" || key1 === "kind" || key1 === "crap")) {
                const err9 = { instancePath: instancePath + "/coverage", schemaPath: "#/properties/coverage/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err9];
                } else {
                  vErrors.push(err9);
                }
                errors++;
              }
            }
            if (data3.tool !== void 0) {
              let data4 = data3.tool;
              if (typeof data4 !== "string") {
                const err10 = { instancePath: instancePath + "/coverage/tool", schemaPath: "#/properties/coverage/properties/tool/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err10];
                } else {
                  vErrors.push(err10);
                }
                errors++;
              }
              if (!(data4 === "c8" || data4 === "crapper")) {
                const err11 = { instancePath: instancePath + "/coverage/tool", schemaPath: "#/properties/coverage/properties/tool/enum", keyword: "enum", params: { allowedValues: schema17.properties.coverage.properties.tool.enum }, message: "must be equal to one of the allowed values" };
                if (vErrors === null) {
                  vErrors = [err11];
                } else {
                  vErrors.push(err11);
                }
                errors++;
              }
            }
            if (data3.freshness !== void 0) {
              let data5 = data3.freshness;
              if (typeof data5 !== "string") {
                const err12 = { instancePath: instancePath + "/coverage/freshness", schemaPath: "#/definitions/BrowserArchitectureCrapFreshness/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err12];
                } else {
                  vErrors.push(err12);
                }
                errors++;
              }
              if (!(data5 === "current" || data5 === "stale" || data5 === "unknown")) {
                const err13 = { instancePath: instancePath + "/coverage/freshness", schemaPath: "#/definitions/BrowserArchitectureCrapFreshness/enum", keyword: "enum", params: { allowedValues: schema16.enum }, message: "must be equal to one of the allowed values" };
                if (vErrors === null) {
                  vErrors = [err13];
                } else {
                  vErrors.push(err13);
                }
                errors++;
              }
            }
            if (data3.complexity !== void 0) {
              let data6 = data3.complexity;
              if (!(typeof data6 == "number" && isFinite(data6))) {
                const err14 = { instancePath: instancePath + "/coverage/complexity", schemaPath: "#/properties/coverage/properties/complexity/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err14];
                } else {
                  vErrors.push(err14);
                }
                errors++;
              }
            }
            if (data3.ratio !== void 0) {
              let data7 = data3.ratio;
              if (typeof data7 == "number" && isFinite(data7)) {
                if (data7 > 1 || isNaN(data7)) {
                  const err15 = { instancePath: instancePath + "/coverage/ratio", schemaPath: "#/properties/coverage/properties/ratio/maximum", keyword: "maximum", params: { comparison: "<=", limit: 1 }, message: "must be <= 1" };
                  if (vErrors === null) {
                    vErrors = [err15];
                  } else {
                    vErrors.push(err15);
                  }
                  errors++;
                }
                if (data7 < 0 || isNaN(data7)) {
                  const err16 = { instancePath: instancePath + "/coverage/ratio", schemaPath: "#/properties/coverage/properties/ratio/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
                  if (vErrors === null) {
                    vErrors = [err16];
                  } else {
                    vErrors.push(err16);
                  }
                  errors++;
                }
              } else {
                const err17 = { instancePath: instancePath + "/coverage/ratio", schemaPath: "#/properties/coverage/properties/ratio/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err17];
                } else {
                  vErrors.push(err17);
                }
                errors++;
              }
            }
            if (data3.kind !== void 0) {
              let data8 = data3.kind;
              if (typeof data8 !== "string") {
                const err18 = { instancePath: instancePath + "/coverage/kind", schemaPath: "#/properties/coverage/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err18];
                } else {
                  vErrors.push(err18);
                }
                errors++;
              }
              if (!(data8 === "branch" || data8 === "line")) {
                const err19 = { instancePath: instancePath + "/coverage/kind", schemaPath: "#/properties/coverage/properties/kind/enum", keyword: "enum", params: { allowedValues: schema17.properties.coverage.properties.kind.enum }, message: "must be equal to one of the allowed values" };
                if (vErrors === null) {
                  vErrors = [err19];
                } else {
                  vErrors.push(err19);
                }
                errors++;
              }
            }
            if (data3.crap !== void 0) {
              let data9 = data3.crap;
              if (!(typeof data9 == "number" && isFinite(data9))) {
                const err20 = { instancePath: instancePath + "/coverage/crap", schemaPath: "#/properties/coverage/properties/crap/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err20];
                } else {
                  vErrors.push(err20);
                }
                errors++;
              }
            }
          } else {
            const err21 = { instancePath: instancePath + "/coverage", schemaPath: "#/properties/coverage/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err21];
            } else {
              vErrors.push(err21);
            }
            errors++;
          }
        }
        if (data.mutation !== void 0) {
          let data10 = data.mutation;
          if (data10 && typeof data10 == "object" && !Array.isArray(data10)) {
            if (data10.freshness === void 0) {
              const err22 = { instancePath: instancePath + "/mutation", schemaPath: "#/properties/mutation/required", keyword: "required", params: { missingProperty: "freshness" }, message: "must have required property 'freshness'" };
              if (vErrors === null) {
                vErrors = [err22];
              } else {
                vErrors.push(err22);
              }
              errors++;
            }
            if (data10.killed === void 0) {
              const err23 = { instancePath: instancePath + "/mutation", schemaPath: "#/properties/mutation/required", keyword: "required", params: { missingProperty: "killed" }, message: "must have required property 'killed'" };
              if (vErrors === null) {
                vErrors = [err23];
              } else {
                vErrors.push(err23);
              }
              errors++;
            }
            if (data10.survived === void 0) {
              const err24 = { instancePath: instancePath + "/mutation", schemaPath: "#/properties/mutation/required", keyword: "required", params: { missingProperty: "survived" }, message: "must have required property 'survived'" };
              if (vErrors === null) {
                vErrors = [err24];
              } else {
                vErrors.push(err24);
              }
              errors++;
            }
            if (data10.uncovered === void 0) {
              const err25 = { instancePath: instancePath + "/mutation", schemaPath: "#/properties/mutation/required", keyword: "required", params: { missingProperty: "uncovered" }, message: "must have required property 'uncovered'" };
              if (vErrors === null) {
                vErrors = [err25];
              } else {
                vErrors.push(err25);
              }
              errors++;
            }
            if (data10.sites === void 0) {
              const err26 = { instancePath: instancePath + "/mutation", schemaPath: "#/properties/mutation/required", keyword: "required", params: { missingProperty: "sites" }, message: "must have required property 'sites'" };
              if (vErrors === null) {
                vErrors = [err26];
              } else {
                vErrors.push(err26);
              }
              errors++;
            }
            for (const key2 in data10) {
              if (!(key2 === "freshness" || key2 === "killed" || key2 === "survived" || key2 === "uncovered" || key2 === "sites")) {
                const err27 = { instancePath: instancePath + "/mutation", schemaPath: "#/properties/mutation/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err27];
                } else {
                  vErrors.push(err27);
                }
                errors++;
              }
            }
            if (data10.freshness !== void 0) {
              let data11 = data10.freshness;
              if (typeof data11 !== "string") {
                const err28 = { instancePath: instancePath + "/mutation/freshness", schemaPath: "#/definitions/BrowserArchitectureCrapFreshness/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err28];
                } else {
                  vErrors.push(err28);
                }
                errors++;
              }
              if (!(data11 === "current" || data11 === "stale" || data11 === "unknown")) {
                const err29 = { instancePath: instancePath + "/mutation/freshness", schemaPath: "#/definitions/BrowserArchitectureCrapFreshness/enum", keyword: "enum", params: { allowedValues: schema16.enum }, message: "must be equal to one of the allowed values" };
                if (vErrors === null) {
                  vErrors = [err29];
                } else {
                  vErrors.push(err29);
                }
                errors++;
              }
            }
            if (data10.killed !== void 0) {
              let data12 = data10.killed;
              if (!(typeof data12 == "number" && isFinite(data12))) {
                const err30 = { instancePath: instancePath + "/mutation/killed", schemaPath: "#/properties/mutation/properties/killed/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err30];
                } else {
                  vErrors.push(err30);
                }
                errors++;
              }
            }
            if (data10.survived !== void 0) {
              let data13 = data10.survived;
              if (!(typeof data13 == "number" && isFinite(data13))) {
                const err31 = { instancePath: instancePath + "/mutation/survived", schemaPath: "#/properties/mutation/properties/survived/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err31];
                } else {
                  vErrors.push(err31);
                }
                errors++;
              }
            }
            if (data10.uncovered !== void 0) {
              let data14 = data10.uncovered;
              if (!(typeof data14 == "number" && isFinite(data14))) {
                const err32 = { instancePath: instancePath + "/mutation/uncovered", schemaPath: "#/properties/mutation/properties/uncovered/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err32];
                } else {
                  vErrors.push(err32);
                }
                errors++;
              }
            }
            if (data10.sites !== void 0) {
              let data15 = data10.sites;
              if (!(typeof data15 == "number" && isFinite(data15))) {
                const err33 = { instancePath: instancePath + "/mutation/sites", schemaPath: "#/properties/mutation/properties/sites/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err33];
                } else {
                  vErrors.push(err33);
                }
                errors++;
              }
            }
          } else {
            const err34 = { instancePath: instancePath + "/mutation", schemaPath: "#/properties/mutation/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err34];
            } else {
              vErrors.push(err34);
            }
            errors++;
          }
        }
      } else {
        const err35 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err35];
        } else {
          vErrors.push(err35);
        }
        errors++;
      }
      validate15.errors = vErrors;
      return errors === 0;
    }
    var schema23 = { "type": "string", "enum": ["function", "class", "interface", "type"], "description": "TypeScript \u672C\u5730\u58F0\u660E\u7684\u7C7B\u522B\u3002" };
    var schema25 = { "type": "string", "enum": ["constructor", "method"], "description": "\u7C7B\u6210\u5458\u7C7B\u522B\u3002" };
    function validate19(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.name === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.kind === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.line === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "line" }, message: "must have required property 'line'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "sourceAnchor" || key0 === "name" || key0 === "kind" || key0 === "line")) {
            const err3 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
        }
        if (data.sourceAnchor !== void 0) {
          if (typeof data.sourceAnchor !== "string") {
            const err4 = { instancePath: instancePath + "/sourceAnchor", schemaPath: "#/properties/sourceAnchor/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
        }
        if (data.name !== void 0) {
          let data1 = data.name;
          if (typeof data1 === "string") {
            if (!pattern0.test(data1)) {
              const err5 = { instancePath: instancePath + "/name", schemaPath: "#/properties/name/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err5];
              } else {
                vErrors.push(err5);
              }
              errors++;
            }
          } else {
            const err6 = { instancePath: instancePath + "/name", schemaPath: "#/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
        }
        if (data.kind !== void 0) {
          let data2 = data.kind;
          if (typeof data2 !== "string") {
            const err7 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/BrowserArchitectureClassMemberKind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
          if (!(data2 === "constructor" || data2 === "method")) {
            const err8 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/BrowserArchitectureClassMemberKind/enum", keyword: "enum", params: { allowedValues: schema25.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
        }
        if (data.line !== void 0) {
          let data3 = data.line;
          if (!(typeof data3 == "number" && isFinite(data3))) {
            const err9 = { instancePath: instancePath + "/line", schemaPath: "#/properties/line/type", keyword: "type", params: { type: "number" }, message: "must be number" };
            if (vErrors === null) {
              vErrors = [err9];
            } else {
              vErrors.push(err9);
            }
            errors++;
          }
        }
      } else {
        const err10 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err10];
        } else {
          vErrors.push(err10);
        }
        errors++;
      }
      validate19.errors = vErrors;
      return errors === 0;
    }
    function validate18(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.name === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.kind === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.line === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "line" }, message: "must have required property 'line'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "sourceAnchor" || key0 === "name" || key0 === "kind" || key0 === "line" || key0 === "exportName" || key0 === "members")) {
            const err3 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
        }
        if (data.sourceAnchor !== void 0) {
          if (typeof data.sourceAnchor !== "string") {
            const err4 = { instancePath: instancePath + "/sourceAnchor", schemaPath: "#/properties/sourceAnchor/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
        }
        if (data.name !== void 0) {
          let data1 = data.name;
          if (typeof data1 === "string") {
            if (!pattern0.test(data1)) {
              const err5 = { instancePath: instancePath + "/name", schemaPath: "#/properties/name/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err5];
              } else {
                vErrors.push(err5);
              }
              errors++;
            }
          } else {
            const err6 = { instancePath: instancePath + "/name", schemaPath: "#/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
        }
        if (data.kind !== void 0) {
          let data2 = data.kind;
          if (typeof data2 !== "string") {
            const err7 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/BrowserArchitectureDeclarationKind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
          if (!(data2 === "function" || data2 === "class" || data2 === "interface" || data2 === "type")) {
            const err8 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/BrowserArchitectureDeclarationKind/enum", keyword: "enum", params: { allowedValues: schema23.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
        }
        if (data.line !== void 0) {
          let data3 = data.line;
          if (!(typeof data3 == "number" && isFinite(data3))) {
            const err9 = { instancePath: instancePath + "/line", schemaPath: "#/properties/line/type", keyword: "type", params: { type: "number" }, message: "must be number" };
            if (vErrors === null) {
              vErrors = [err9];
            } else {
              vErrors.push(err9);
            }
            errors++;
          }
        }
        if (data.exportName !== void 0) {
          let data4 = data.exportName;
          if (typeof data4 === "string") {
            if (!pattern0.test(data4)) {
              const err10 = { instancePath: instancePath + "/exportName", schemaPath: "#/properties/exportName/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err10];
              } else {
                vErrors.push(err10);
              }
              errors++;
            }
          } else {
            const err11 = { instancePath: instancePath + "/exportName", schemaPath: "#/properties/exportName/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err11];
            } else {
              vErrors.push(err11);
            }
            errors++;
          }
        }
        if (data.members !== void 0) {
          let data5 = data.members;
          if (Array.isArray(data5)) {
            const len0 = data5.length;
            for (let i0 = 0; i0 < len0; i0++) {
              if (!validate19(data5[i0], { instancePath: instancePath + "/members/" + i0, parentData: data5, parentDataProperty: i0, rootData })) {
                vErrors = vErrors === null ? validate19.errors : vErrors.concat(validate19.errors);
                errors = vErrors.length;
              }
            }
          } else {
            const err12 = { instancePath: instancePath + "/members", schemaPath: "#/properties/members/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err12];
            } else {
              vErrors.push(err12);
            }
            errors++;
          }
        }
      } else {
        const err13 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err13];
        } else {
          vErrors.push(err13);
        }
        errors++;
      }
      validate18.errors = vErrors;
      return errors === 0;
    }
    function validate17(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.declarations === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "declarations" }, message: "must have required property 'declarations'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.reExports === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "reExports" }, message: "must have required property 'reExports'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "declarations" || key0 === "reExports")) {
            const err2 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
        }
        if (data.declarations !== void 0) {
          let data0 = data.declarations;
          if (Array.isArray(data0)) {
            const len0 = data0.length;
            for (let i0 = 0; i0 < len0; i0++) {
              if (!validate18(data0[i0], { instancePath: instancePath + "/declarations/" + i0, parentData: data0, parentDataProperty: i0, rootData })) {
                vErrors = vErrors === null ? validate18.errors : vErrors.concat(validate18.errors);
                errors = vErrors.length;
              }
            }
          } else {
            const err3 = { instancePath: instancePath + "/declarations", schemaPath: "#/properties/declarations/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
        }
        if (data.reExports !== void 0) {
          let data2 = data.reExports;
          if (Array.isArray(data2)) {
            const len1 = data2.length;
            for (let i1 = 0; i1 < len1; i1++) {
              let data3 = data2[i1];
              if (data3 && typeof data3 == "object" && !Array.isArray(data3)) {
                if (data3.name === void 0) {
                  const err4 = { instancePath: instancePath + "/reExports/" + i1, schemaPath: "#/definitions/BrowserArchitectureReExport/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                  if (vErrors === null) {
                    vErrors = [err4];
                  } else {
                    vErrors.push(err4);
                  }
                  errors++;
                }
                if (data3.from === void 0) {
                  const err5 = { instancePath: instancePath + "/reExports/" + i1, schemaPath: "#/definitions/BrowserArchitectureReExport/required", keyword: "required", params: { missingProperty: "from" }, message: "must have required property 'from'" };
                  if (vErrors === null) {
                    vErrors = [err5];
                  } else {
                    vErrors.push(err5);
                  }
                  errors++;
                }
                if (data3.line === void 0) {
                  const err6 = { instancePath: instancePath + "/reExports/" + i1, schemaPath: "#/definitions/BrowserArchitectureReExport/required", keyword: "required", params: { missingProperty: "line" }, message: "must have required property 'line'" };
                  if (vErrors === null) {
                    vErrors = [err6];
                  } else {
                    vErrors.push(err6);
                  }
                  errors++;
                }
                for (const key1 in data3) {
                  if (!(key1 === "name" || key1 === "from" || key1 === "line" || key1 === "typeOnly")) {
                    const err7 = { instancePath: instancePath + "/reExports/" + i1, schemaPath: "#/definitions/BrowserArchitectureReExport/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err7];
                    } else {
                      vErrors.push(err7);
                    }
                    errors++;
                  }
                }
                if (data3.name !== void 0) {
                  let data4 = data3.name;
                  if (typeof data4 === "string") {
                    if (!pattern0.test(data4)) {
                      const err8 = { instancePath: instancePath + "/reExports/" + i1 + "/name", schemaPath: "#/definitions/BrowserArchitectureReExport/properties/name/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err8];
                      } else {
                        vErrors.push(err8);
                      }
                      errors++;
                    }
                  } else {
                    const err9 = { instancePath: instancePath + "/reExports/" + i1 + "/name", schemaPath: "#/definitions/BrowserArchitectureReExport/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err9];
                    } else {
                      vErrors.push(err9);
                    }
                    errors++;
                  }
                }
                if (data3.from !== void 0) {
                  let data5 = data3.from;
                  if (typeof data5 === "string") {
                    if (!pattern0.test(data5)) {
                      const err10 = { instancePath: instancePath + "/reExports/" + i1 + "/from", schemaPath: "#/definitions/BrowserArchitectureReExport/properties/from/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err10];
                      } else {
                        vErrors.push(err10);
                      }
                      errors++;
                    }
                  } else {
                    const err11 = { instancePath: instancePath + "/reExports/" + i1 + "/from", schemaPath: "#/definitions/BrowserArchitectureReExport/properties/from/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err11];
                    } else {
                      vErrors.push(err11);
                    }
                    errors++;
                  }
                }
                if (data3.line !== void 0) {
                  let data6 = data3.line;
                  if (!(typeof data6 == "number" && isFinite(data6))) {
                    const err12 = { instancePath: instancePath + "/reExports/" + i1 + "/line", schemaPath: "#/definitions/BrowserArchitectureReExport/properties/line/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err12];
                    } else {
                      vErrors.push(err12);
                    }
                    errors++;
                  }
                }
                if (data3.typeOnly !== void 0) {
                  if (typeof data3.typeOnly !== "boolean") {
                    const err13 = { instancePath: instancePath + "/reExports/" + i1 + "/typeOnly", schemaPath: "#/definitions/BrowserArchitectureReExport/properties/typeOnly/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                    if (vErrors === null) {
                      vErrors = [err13];
                    } else {
                      vErrors.push(err13);
                    }
                    errors++;
                  }
                }
              } else {
                const err14 = { instancePath: instancePath + "/reExports/" + i1, schemaPath: "#/definitions/BrowserArchitectureReExport/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err14];
                } else {
                  vErrors.push(err14);
                }
                errors++;
              }
            }
          } else {
            const err15 = { instancePath: instancePath + "/reExports", schemaPath: "#/properties/reExports/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err15];
            } else {
              vErrors.push(err15);
            }
            errors++;
          }
        }
      } else {
        const err16 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err16];
        } else {
          vErrors.push(err16);
        }
        errors++;
      }
      validate17.errors = vErrors;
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
          if (!(key0 === "path" || key0 === "componentId" || key0 === "crap" || key0 === "quality" || key0 === "publicFunctions" || key0 === "members")) {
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
        if (data.quality !== void 0) {
          let data3 = data.quality;
          if (Array.isArray(data3)) {
            const len0 = data3.length;
            for (let i0 = 0; i0 < len0; i0++) {
              if (!validate15(data3[i0], { instancePath: instancePath + "/quality/" + i0, parentData: data3, parentDataProperty: i0, rootData })) {
                vErrors = vErrors === null ? validate15.errors : vErrors.concat(validate15.errors);
                errors = vErrors.length;
              }
            }
          } else {
            const err7 = { instancePath: instancePath + "/quality", schemaPath: "#/properties/quality/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
        }
        if (data.publicFunctions !== void 0) {
          let data5 = data.publicFunctions;
          if (Array.isArray(data5)) {
            const len1 = data5.length;
            for (let i1 = 0; i1 < len1; i1++) {
              let data6 = data5[i1];
              if (data6 && typeof data6 == "object" && !Array.isArray(data6)) {
                if (data6.name === void 0) {
                  const err8 = { instancePath: instancePath + "/publicFunctions/" + i1, schemaPath: "#/definitions/BrowserArchitecturePublicFunction/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                  if (vErrors === null) {
                    vErrors = [err8];
                  } else {
                    vErrors.push(err8);
                  }
                  errors++;
                }
                if (data6.line === void 0) {
                  const err9 = { instancePath: instancePath + "/publicFunctions/" + i1, schemaPath: "#/definitions/BrowserArchitecturePublicFunction/required", keyword: "required", params: { missingProperty: "line" }, message: "must have required property 'line'" };
                  if (vErrors === null) {
                    vErrors = [err9];
                  } else {
                    vErrors.push(err9);
                  }
                  errors++;
                }
                for (const key1 in data6) {
                  if (!(key1 === "sourceAnchor" || key1 === "name" || key1 === "line" || key1 === "tauriCommand")) {
                    const err10 = { instancePath: instancePath + "/publicFunctions/" + i1, schemaPath: "#/definitions/BrowserArchitecturePublicFunction/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err10];
                    } else {
                      vErrors.push(err10);
                    }
                    errors++;
                  }
                }
                if (data6.sourceAnchor !== void 0) {
                  if (typeof data6.sourceAnchor !== "string") {
                    const err11 = { instancePath: instancePath + "/publicFunctions/" + i1 + "/sourceAnchor", schemaPath: "#/definitions/BrowserArchitecturePublicFunction/properties/sourceAnchor/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err11];
                    } else {
                      vErrors.push(err11);
                    }
                    errors++;
                  }
                }
                if (data6.name !== void 0) {
                  let data8 = data6.name;
                  if (typeof data8 === "string") {
                    if (!pattern0.test(data8)) {
                      const err12 = { instancePath: instancePath + "/publicFunctions/" + i1 + "/name", schemaPath: "#/definitions/BrowserArchitecturePublicFunction/properties/name/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err12];
                      } else {
                        vErrors.push(err12);
                      }
                      errors++;
                    }
                  } else {
                    const err13 = { instancePath: instancePath + "/publicFunctions/" + i1 + "/name", schemaPath: "#/definitions/BrowserArchitecturePublicFunction/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err13];
                    } else {
                      vErrors.push(err13);
                    }
                    errors++;
                  }
                }
                if (data6.line !== void 0) {
                  let data9 = data6.line;
                  if (!(typeof data9 == "number" && isFinite(data9))) {
                    const err14 = { instancePath: instancePath + "/publicFunctions/" + i1 + "/line", schemaPath: "#/definitions/BrowserArchitecturePublicFunction/properties/line/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err14];
                    } else {
                      vErrors.push(err14);
                    }
                    errors++;
                  }
                }
                if (data6.tauriCommand !== void 0) {
                  if (typeof data6.tauriCommand !== "boolean") {
                    const err15 = { instancePath: instancePath + "/publicFunctions/" + i1 + "/tauriCommand", schemaPath: "#/definitions/BrowserArchitecturePublicFunction/properties/tauriCommand/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                    if (vErrors === null) {
                      vErrors = [err15];
                    } else {
                      vErrors.push(err15);
                    }
                    errors++;
                  }
                }
              } else {
                const err16 = { instancePath: instancePath + "/publicFunctions/" + i1, schemaPath: "#/definitions/BrowserArchitecturePublicFunction/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err16];
                } else {
                  vErrors.push(err16);
                }
                errors++;
              }
            }
          } else {
            const err17 = { instancePath: instancePath + "/publicFunctions", schemaPath: "#/properties/publicFunctions/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err17];
            } else {
              vErrors.push(err17);
            }
            errors++;
          }
        }
        if (data.members !== void 0) {
          if (!validate17(data.members, { instancePath: instancePath + "/members", parentData: data, parentDataProperty: "members", rootData })) {
            vErrors = vErrors === null ? validate17.errors : vErrors.concat(validate17.errors);
            errors = vErrors.length;
          }
        }
      } else {
        const err18 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err18];
        } else {
          vErrors.push(err18);
        }
        errors++;
      }
      validate12.errors = vErrors;
      return errors === 0;
    }
    var schema28 = { "type": "string", "enum": ["tauri-command", "rust-module", "rust-use", "rust-implements"], "description": "\u67B6\u6784\u6587\u4EF6\u8FB9\u7684\u8BED\u4E49\uFF1B\u7701\u7565\u65F6\u4E3A\u76F8\u5BF9\u5BFC\u5165\u3002" };
    var schema29 = { "type": "string", "enum": ["app_dependency_not_allowed", "package_dependency_not_allowed"], "description": "\u67B6\u6784\u6587\u4EF6\u8FB9\u8FDD\u53CD\u4F9D\u8D56\u89C4\u5219\u65F6\u7684\u7A33\u5B9A\u6807\u8BC6\u3002" };
    function validate24(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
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
          if (!(key0 === "from" || key0 === "to" || key0 === "kind" || key0 === "violation")) {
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
        if (data.kind !== void 0) {
          let data2 = data.kind;
          if (typeof data2 !== "string") {
            const err7 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/BrowserArchitectureDependencyKind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
          if (!(data2 === "tauri-command" || data2 === "rust-module" || data2 === "rust-use" || data2 === "rust-implements")) {
            const err8 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/BrowserArchitectureDependencyKind/enum", keyword: "enum", params: { allowedValues: schema28.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
        }
        if (data.violation !== void 0) {
          let data3 = data.violation;
          if (typeof data3 !== "string") {
            const err9 = { instancePath: instancePath + "/violation", schemaPath: "#/definitions/BrowserArchitectureDependencyViolation/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err9];
            } else {
              vErrors.push(err9);
            }
            errors++;
          }
          if (!(data3 === "app_dependency_not_allowed" || data3 === "package_dependency_not_allowed")) {
            const err10 = { instancePath: instancePath + "/violation", schemaPath: "#/definitions/BrowserArchitectureDependencyViolation/enum", keyword: "enum", params: { allowedValues: schema29.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err10];
            } else {
              vErrors.push(err10);
            }
            errors++;
          }
        }
      } else {
        const err11 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err11];
        } else {
          vErrors.push(err11);
        }
        errors++;
      }
      validate24.errors = vErrors;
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
        if (data.sourceRevision === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "sourceRevision" }, message: "must have required property 'sourceRevision'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.files === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "files" }, message: "must have required property 'files'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.dependencies === void 0) {
          const err3 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "dependencies" }, message: "must have required property 'dependencies'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "components" || key0 === "sourceRevision" || key0 === "contextRevision" || key0 === "files" || key0 === "dependencies" || key0 === "externalCrates" || key0 === "ruleStatus" || key0 === "qualityIssues")) {
            const err4 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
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
                  const err5 = { instancePath: instancePath + "/components/" + i0, schemaPath: "#/definitions/BrowserArchitectureComponent/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                  if (vErrors === null) {
                    vErrors = [err5];
                  } else {
                    vErrors.push(err5);
                  }
                  errors++;
                }
                if (data1.name === void 0) {
                  const err6 = { instancePath: instancePath + "/components/" + i0, schemaPath: "#/definitions/BrowserArchitectureComponent/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                  if (vErrors === null) {
                    vErrors = [err6];
                  } else {
                    vErrors.push(err6);
                  }
                  errors++;
                }
                if (data1.kind === void 0) {
                  const err7 = { instancePath: instancePath + "/components/" + i0, schemaPath: "#/definitions/BrowserArchitectureComponent/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                  if (vErrors === null) {
                    vErrors = [err7];
                  } else {
                    vErrors.push(err7);
                  }
                  errors++;
                }
                if (data1.sourceRoot === void 0) {
                  const err8 = { instancePath: instancePath + "/components/" + i0, schemaPath: "#/definitions/BrowserArchitectureComponent/required", keyword: "required", params: { missingProperty: "sourceRoot" }, message: "must have required property 'sourceRoot'" };
                  if (vErrors === null) {
                    vErrors = [err8];
                  } else {
                    vErrors.push(err8);
                  }
                  errors++;
                }
                if (data1.collectable === void 0) {
                  const err9 = { instancePath: instancePath + "/components/" + i0, schemaPath: "#/definitions/BrowserArchitectureComponent/required", keyword: "required", params: { missingProperty: "collectable" }, message: "must have required property 'collectable'" };
                  if (vErrors === null) {
                    vErrors = [err9];
                  } else {
                    vErrors.push(err9);
                  }
                  errors++;
                }
                for (const key1 in data1) {
                  if (!(key1 === "id" || key1 === "name" || key1 === "kind" || key1 === "sourceRoot" || key1 === "collectable")) {
                    const err10 = { instancePath: instancePath + "/components/" + i0, schemaPath: "#/definitions/BrowserArchitectureComponent/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err10];
                    } else {
                      vErrors.push(err10);
                    }
                    errors++;
                  }
                }
                if (data1.id !== void 0) {
                  let data2 = data1.id;
                  if (typeof data2 === "string") {
                    if (!pattern0.test(data2)) {
                      const err11 = { instancePath: instancePath + "/components/" + i0 + "/id", schemaPath: "#/definitions/BrowserArchitectureComponent/properties/id/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err11];
                      } else {
                        vErrors.push(err11);
                      }
                      errors++;
                    }
                  } else {
                    const err12 = { instancePath: instancePath + "/components/" + i0 + "/id", schemaPath: "#/definitions/BrowserArchitectureComponent/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err12];
                    } else {
                      vErrors.push(err12);
                    }
                    errors++;
                  }
                }
                if (data1.name !== void 0) {
                  let data3 = data1.name;
                  if (typeof data3 === "string") {
                    if (!pattern0.test(data3)) {
                      const err13 = { instancePath: instancePath + "/components/" + i0 + "/name", schemaPath: "#/definitions/BrowserArchitectureComponent/properties/name/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err13];
                      } else {
                        vErrors.push(err13);
                      }
                      errors++;
                    }
                  } else {
                    const err14 = { instancePath: instancePath + "/components/" + i0 + "/name", schemaPath: "#/definitions/BrowserArchitectureComponent/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err14];
                    } else {
                      vErrors.push(err14);
                    }
                    errors++;
                  }
                }
                if (data1.kind !== void 0) {
                  let data4 = data1.kind;
                  if (typeof data4 !== "string") {
                    const err15 = { instancePath: instancePath + "/components/" + i0 + "/kind", schemaPath: "#/definitions/BrowserArchitectureComponent/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err15];
                    } else {
                      vErrors.push(err15);
                    }
                    errors++;
                  }
                  if (!(data4 === "app" || data4 === "package" || data4 === "workspace")) {
                    const err16 = { instancePath: instancePath + "/components/" + i0 + "/kind", schemaPath: "#/definitions/BrowserArchitectureComponent/properties/kind/enum", keyword: "enum", params: { allowedValues: schema13.properties.kind.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err16];
                    } else {
                      vErrors.push(err16);
                    }
                    errors++;
                  }
                }
                if (data1.sourceRoot !== void 0) {
                  let data5 = data1.sourceRoot;
                  if (typeof data5 === "string") {
                    if (!pattern0.test(data5)) {
                      const err17 = { instancePath: instancePath + "/components/" + i0 + "/sourceRoot", schemaPath: "#/definitions/BrowserArchitectureComponent/properties/sourceRoot/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err17];
                      } else {
                        vErrors.push(err17);
                      }
                      errors++;
                    }
                  } else {
                    const err18 = { instancePath: instancePath + "/components/" + i0 + "/sourceRoot", schemaPath: "#/definitions/BrowserArchitectureComponent/properties/sourceRoot/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err18];
                    } else {
                      vErrors.push(err18);
                    }
                    errors++;
                  }
                }
                if (data1.collectable !== void 0) {
                  if (typeof data1.collectable !== "boolean") {
                    const err19 = { instancePath: instancePath + "/components/" + i0 + "/collectable", schemaPath: "#/definitions/BrowserArchitectureComponent/properties/collectable/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                    if (vErrors === null) {
                      vErrors = [err19];
                    } else {
                      vErrors.push(err19);
                    }
                    errors++;
                  }
                }
              } else {
                const err20 = { instancePath: instancePath + "/components/" + i0, schemaPath: "#/definitions/BrowserArchitectureComponent/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err20];
                } else {
                  vErrors.push(err20);
                }
                errors++;
              }
            }
          } else {
            const err21 = { instancePath: instancePath + "/components", schemaPath: "#/properties/components/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err21];
            } else {
              vErrors.push(err21);
            }
            errors++;
          }
        }
        if (data.sourceRevision !== void 0) {
          if (typeof data.sourceRevision !== "string") {
            const err22 = { instancePath: instancePath + "/sourceRevision", schemaPath: "#/properties/sourceRevision/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err22];
            } else {
              vErrors.push(err22);
            }
            errors++;
          }
        }
        if (data.contextRevision !== void 0) {
          let data8 = data.contextRevision;
          if (typeof data8 === "string") {
            if (!pattern3.test(data8)) {
              const err23 = { instancePath: instancePath + "/contextRevision", schemaPath: "#/properties/contextRevision/pattern", keyword: "pattern", params: { pattern: "^[a-f0-9]{64}$" }, message: 'must match pattern "^[a-f0-9]{64}$"' };
              if (vErrors === null) {
                vErrors = [err23];
              } else {
                vErrors.push(err23);
              }
              errors++;
            }
          } else {
            const err24 = { instancePath: instancePath + "/contextRevision", schemaPath: "#/properties/contextRevision/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err24];
            } else {
              vErrors.push(err24);
            }
            errors++;
          }
        }
        if (data.files !== void 0) {
          let data9 = data.files;
          if (Array.isArray(data9)) {
            const len1 = data9.length;
            for (let i1 = 0; i1 < len1; i1++) {
              if (!validate12(data9[i1], { instancePath: instancePath + "/files/" + i1, parentData: data9, parentDataProperty: i1, rootData })) {
                vErrors = vErrors === null ? validate12.errors : vErrors.concat(validate12.errors);
                errors = vErrors.length;
              }
            }
          } else {
            const err25 = { instancePath: instancePath + "/files", schemaPath: "#/properties/files/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err25];
            } else {
              vErrors.push(err25);
            }
            errors++;
          }
        }
        if (data.dependencies !== void 0) {
          let data11 = data.dependencies;
          if (Array.isArray(data11)) {
            const len2 = data11.length;
            for (let i2 = 0; i2 < len2; i2++) {
              if (!validate24(data11[i2], { instancePath: instancePath + "/dependencies/" + i2, parentData: data11, parentDataProperty: i2, rootData })) {
                vErrors = vErrors === null ? validate24.errors : vErrors.concat(validate24.errors);
                errors = vErrors.length;
              }
            }
          } else {
            const err26 = { instancePath: instancePath + "/dependencies", schemaPath: "#/properties/dependencies/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err26];
            } else {
              vErrors.push(err26);
            }
            errors++;
          }
        }
        if (data.externalCrates !== void 0) {
          let data13 = data.externalCrates;
          if (Array.isArray(data13)) {
            const len3 = data13.length;
            for (let i3 = 0; i3 < len3; i3++) {
              let data14 = data13[i3];
              if (data14 && typeof data14 == "object" && !Array.isArray(data14)) {
                if (data14.id === void 0) {
                  const err27 = { instancePath: instancePath + "/externalCrates/" + i3, schemaPath: "#/definitions/BrowserArchitectureExternalCrate/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                  if (vErrors === null) {
                    vErrors = [err27];
                  } else {
                    vErrors.push(err27);
                  }
                  errors++;
                }
                if (data14.componentId === void 0) {
                  const err28 = { instancePath: instancePath + "/externalCrates/" + i3, schemaPath: "#/definitions/BrowserArchitectureExternalCrate/required", keyword: "required", params: { missingProperty: "componentId" }, message: "must have required property 'componentId'" };
                  if (vErrors === null) {
                    vErrors = [err28];
                  } else {
                    vErrors.push(err28);
                  }
                  errors++;
                }
                if (data14.alias === void 0) {
                  const err29 = { instancePath: instancePath + "/externalCrates/" + i3, schemaPath: "#/definitions/BrowserArchitectureExternalCrate/required", keyword: "required", params: { missingProperty: "alias" }, message: "must have required property 'alias'" };
                  if (vErrors === null) {
                    vErrors = [err29];
                  } else {
                    vErrors.push(err29);
                  }
                  errors++;
                }
                if (data14.package === void 0) {
                  const err30 = { instancePath: instancePath + "/externalCrates/" + i3, schemaPath: "#/definitions/BrowserArchitectureExternalCrate/required", keyword: "required", params: { missingProperty: "package" }, message: "must have required property 'package'" };
                  if (vErrors === null) {
                    vErrors = [err30];
                  } else {
                    vErrors.push(err30);
                  }
                  errors++;
                }
                if (data14.referencedBy === void 0) {
                  const err31 = { instancePath: instancePath + "/externalCrates/" + i3, schemaPath: "#/definitions/BrowserArchitectureExternalCrate/required", keyword: "required", params: { missingProperty: "referencedBy" }, message: "must have required property 'referencedBy'" };
                  if (vErrors === null) {
                    vErrors = [err31];
                  } else {
                    vErrors.push(err31);
                  }
                  errors++;
                }
                for (const key2 in data14) {
                  if (!(key2 === "id" || key2 === "componentId" || key2 === "alias" || key2 === "package" || key2 === "referencedBy")) {
                    const err32 = { instancePath: instancePath + "/externalCrates/" + i3, schemaPath: "#/definitions/BrowserArchitectureExternalCrate/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err32];
                    } else {
                      vErrors.push(err32);
                    }
                    errors++;
                  }
                }
                if (data14.id !== void 0) {
                  let data15 = data14.id;
                  if (typeof data15 === "string") {
                    if (!pattern0.test(data15)) {
                      const err33 = { instancePath: instancePath + "/externalCrates/" + i3 + "/id", schemaPath: "#/definitions/BrowserArchitectureExternalCrate/properties/id/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err33];
                      } else {
                        vErrors.push(err33);
                      }
                      errors++;
                    }
                  } else {
                    const err34 = { instancePath: instancePath + "/externalCrates/" + i3 + "/id", schemaPath: "#/definitions/BrowserArchitectureExternalCrate/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err34];
                    } else {
                      vErrors.push(err34);
                    }
                    errors++;
                  }
                }
                if (data14.componentId !== void 0) {
                  let data16 = data14.componentId;
                  if (typeof data16 === "string") {
                    if (!pattern0.test(data16)) {
                      const err35 = { instancePath: instancePath + "/externalCrates/" + i3 + "/componentId", schemaPath: "#/definitions/BrowserArchitectureExternalCrate/properties/componentId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err35];
                      } else {
                        vErrors.push(err35);
                      }
                      errors++;
                    }
                  } else {
                    const err36 = { instancePath: instancePath + "/externalCrates/" + i3 + "/componentId", schemaPath: "#/definitions/BrowserArchitectureExternalCrate/properties/componentId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err36];
                    } else {
                      vErrors.push(err36);
                    }
                    errors++;
                  }
                }
                if (data14.alias !== void 0) {
                  let data17 = data14.alias;
                  if (typeof data17 === "string") {
                    if (!pattern0.test(data17)) {
                      const err37 = { instancePath: instancePath + "/externalCrates/" + i3 + "/alias", schemaPath: "#/definitions/BrowserArchitectureExternalCrate/properties/alias/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err37];
                      } else {
                        vErrors.push(err37);
                      }
                      errors++;
                    }
                  } else {
                    const err38 = { instancePath: instancePath + "/externalCrates/" + i3 + "/alias", schemaPath: "#/definitions/BrowserArchitectureExternalCrate/properties/alias/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err38];
                    } else {
                      vErrors.push(err38);
                    }
                    errors++;
                  }
                }
                if (data14.package !== void 0) {
                  let data18 = data14.package;
                  if (typeof data18 === "string") {
                    if (!pattern0.test(data18)) {
                      const err39 = { instancePath: instancePath + "/externalCrates/" + i3 + "/package", schemaPath: "#/definitions/BrowserArchitectureExternalCrate/properties/package/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err39];
                      } else {
                        vErrors.push(err39);
                      }
                      errors++;
                    }
                  } else {
                    const err40 = { instancePath: instancePath + "/externalCrates/" + i3 + "/package", schemaPath: "#/definitions/BrowserArchitectureExternalCrate/properties/package/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err40];
                    } else {
                      vErrors.push(err40);
                    }
                    errors++;
                  }
                }
                if (data14.referencedBy !== void 0) {
                  let data19 = data14.referencedBy;
                  if (Array.isArray(data19)) {
                    const len4 = data19.length;
                    for (let i4 = 0; i4 < len4; i4++) {
                      if (typeof data19[i4] !== "string") {
                        const err41 = { instancePath: instancePath + "/externalCrates/" + i3 + "/referencedBy/" + i4, schemaPath: "#/definitions/BrowserArchitectureExternalCrate/properties/referencedBy/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err41];
                        } else {
                          vErrors.push(err41);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err42 = { instancePath: instancePath + "/externalCrates/" + i3 + "/referencedBy", schemaPath: "#/definitions/BrowserArchitectureExternalCrate/properties/referencedBy/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err42];
                    } else {
                      vErrors.push(err42);
                    }
                    errors++;
                  }
                }
              } else {
                const err43 = { instancePath: instancePath + "/externalCrates/" + i3, schemaPath: "#/definitions/BrowserArchitectureExternalCrate/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err43];
                } else {
                  vErrors.push(err43);
                }
                errors++;
              }
            }
          } else {
            const err44 = { instancePath: instancePath + "/externalCrates", schemaPath: "#/properties/externalCrates/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err44];
            } else {
              vErrors.push(err44);
            }
            errors++;
          }
        }
        if (data.ruleStatus !== void 0) {
          let data21 = data.ruleStatus;
          if (typeof data21 !== "string") {
            const err45 = { instancePath: instancePath + "/ruleStatus", schemaPath: "#/properties/ruleStatus/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err45];
            } else {
              vErrors.push(err45);
            }
            errors++;
          }
          if (!(data21 === "missing" || data21 === "invalid")) {
            const err46 = { instancePath: instancePath + "/ruleStatus", schemaPath: "#/properties/ruleStatus/enum", keyword: "enum", params: { allowedValues: schema12.properties.ruleStatus.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err46];
            } else {
              vErrors.push(err46);
            }
            errors++;
          }
        }
        if (data.qualityIssues !== void 0) {
          let data22 = data.qualityIssues;
          if (data22 && typeof data22 == "object" && !Array.isArray(data22)) {
            if (data22.invalidReports === void 0) {
              const err47 = { instancePath: instancePath + "/qualityIssues", schemaPath: "#/definitions/BrowserArchitectureQualityIssues/required", keyword: "required", params: { missingProperty: "invalidReports" }, message: "must have required property 'invalidReports'" };
              if (vErrors === null) {
                vErrors = [err47];
              } else {
                vErrors.push(err47);
              }
              errors++;
            }
            if (data22.unmatchedEntries === void 0) {
              const err48 = { instancePath: instancePath + "/qualityIssues", schemaPath: "#/definitions/BrowserArchitectureQualityIssues/required", keyword: "required", params: { missingProperty: "unmatchedEntries" }, message: "must have required property 'unmatchedEntries'" };
              if (vErrors === null) {
                vErrors = [err48];
              } else {
                vErrors.push(err48);
              }
              errors++;
            }
            if (data22.limited === void 0) {
              const err49 = { instancePath: instancePath + "/qualityIssues", schemaPath: "#/definitions/BrowserArchitectureQualityIssues/required", keyword: "required", params: { missingProperty: "limited" }, message: "must have required property 'limited'" };
              if (vErrors === null) {
                vErrors = [err49];
              } else {
                vErrors.push(err49);
              }
              errors++;
            }
            for (const key3 in data22) {
              if (!(key3 === "invalidReports" || key3 === "unmatchedEntries" || key3 === "limited")) {
                const err50 = { instancePath: instancePath + "/qualityIssues", schemaPath: "#/definitions/BrowserArchitectureQualityIssues/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err50];
                } else {
                  vErrors.push(err50);
                }
                errors++;
              }
            }
            if (data22.invalidReports !== void 0) {
              let data23 = data22.invalidReports;
              if (!(typeof data23 == "number" && isFinite(data23))) {
                const err51 = { instancePath: instancePath + "/qualityIssues/invalidReports", schemaPath: "#/definitions/BrowserArchitectureQualityIssues/properties/invalidReports/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err51];
                } else {
                  vErrors.push(err51);
                }
                errors++;
              }
            }
            if (data22.unmatchedEntries !== void 0) {
              let data24 = data22.unmatchedEntries;
              if (!(typeof data24 == "number" && isFinite(data24))) {
                const err52 = { instancePath: instancePath + "/qualityIssues/unmatchedEntries", schemaPath: "#/definitions/BrowserArchitectureQualityIssues/properties/unmatchedEntries/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err52];
                } else {
                  vErrors.push(err52);
                }
                errors++;
              }
            }
            if (data22.limited !== void 0) {
              if (typeof data22.limited !== "boolean") {
                const err53 = { instancePath: instancePath + "/qualityIssues/limited", schemaPath: "#/definitions/BrowserArchitectureQualityIssues/properties/limited/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                if (vErrors === null) {
                  vErrors = [err53];
                } else {
                  vErrors.push(err53);
                }
                errors++;
              }
            }
          } else {
            const err54 = { instancePath: instancePath + "/qualityIssues", schemaPath: "#/definitions/BrowserArchitectureQualityIssues/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err54];
            } else {
              vErrors.push(err54);
            }
            errors++;
          }
        }
      } else {
        const err55 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err55];
        } else {
          vErrors.push(err55);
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
