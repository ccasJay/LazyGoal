var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// SessionMetricsSnapshot-validator.cjs
var require_SessionMetricsSnapshot_validator = __commonJS({
  "SessionMetricsSnapshot-validator.cjs"(exports, module) {
    module.exports = validate10;
    module.exports.default = validate10;
    var schema12 = { "type": "object", "properties": { "stepCount": { "type": "integer", "maximum": 9007199254740991, "minimum": 0 }, "reportedCalls": { "type": "integer", "maximum": 9007199254740991, "minimum": 0 }, "missingCalls": { "type": "integer", "description": "\u5DF2\u77E5\u4F46\u672A\u8BA1\u5165\u7D2F\u8BA1\u7684\u8C03\u7528\u6570\uFF0C\u5305\u62EC\u5931\u8D25\u3001\u53D6\u6D88\u3001\u7528\u91CF\u4E0D\u53EF\u7528\u53CA\u91C7\u96C6\u7F3A\u53E3\u3002", "maximum": 9007199254740991, "minimum": 0 }, "inputTokens": { "type": ["number", "null"], "description": "\u5DF2\u8BA1\u5165\u8C03\u7528\u7684\u7D2F\u8BA1\u8F93\u5165\uFF1B\u6CA1\u6709\u4E0A\u62A5\u6837\u672C\u65F6\u4E3A null\u3002" }, "outputTokens": { "type": ["number", "null"], "description": "\u5DF2\u8BA1\u5165\u8C03\u7528\u7684\u7D2F\u8BA1\u8F93\u51FA\uFF1B\u6CA1\u6709\u4E0A\u62A5\u6837\u672C\u65F6\u4E3A null\u3002" }, "totalGenerationTokens": { "anyOf": [{ "$ref": "#/definitions/CacheTokenCount" }, { "type": "null" }], "description": "\u4E0E outputTokens \u540C\u53E3\u5F84\u7684\u603B\u751F\u6210\u91CF\uFF0C\u542B\u63A8\u7406\u3002" }, "reasoningTokens": { "anyOf": [{ "$ref": "#/definitions/CacheTokenCount" }, { "type": "null" }], "description": "\u6240\u6709\u5DF2\u8BA1\u5165\u6837\u672C\u5747\u6709\u63A8\u7406\u660E\u7EC6\u65F6\u7684\u5408\u8BA1\u3002" }, "nonReasoningOutputTokens": { "anyOf": [{ "$ref": "#/definitions/CacheTokenCount" }, { "type": "null" }], "description": "\u603B\u751F\u6210\u91CF\u6263\u9664\u63A8\u7406\uFF0C\u660E\u7EC6\u4E0D\u5168\u65F6\u4E3A null\u3002" }, "totalTokens": { "anyOf": [{ "$ref": "#/definitions/CacheTokenCount" }, { "type": "null" }], "description": "\u8F93\u5165\u4E0E\u603B\u751F\u6210\u91CF\u4E4B\u548C\uFF0C\u4E0D\u91CD\u590D\u7D2F\u8BA1\u7F13\u5B58\u6216\u63A8\u7406\u3002" }, "coverage": { "$ref": "#/definitions/MetricsCoverage" }, "cacheMeasuredCalls": { "type": "integer", "maximum": 9007199254740991, "minimum": 0 }, "cacheExcludedCalls": { "type": "integer", "maximum": 9007199254740991, "minimum": 0 }, "cachedInputTokens": { "anyOf": [{ "$ref": "#/definitions/CacheTokenCount" }, { "type": "null" }], "description": "\u53EF\u6D4B\u8C03\u7528\u4E2D\u547D\u4E2D\u7F13\u5B58\u7684\u8F93\u5165 Token \u603B\u6570\u3002\u4E0A\u62A5\u4E3A\u96F6\u65F6\u4FDD\u7559 0\uFF1B \u65E0\u53EF\u6D4B\u6837\u672C\u65F6\u4E3A null\uFF0C\u672A\u4F20\u8F93\u7CBE\u786E\u7F13\u5B58\u8BA1\u6570\u7684\u5FEB\u7167\u7701\u7565\u3002" }, "cacheMeasuredInputTokens": { "anyOf": [{ "$ref": "#/definitions/CacheTokenCount" }, { "type": "null" }], "description": "\u540C\u4E00\u6279\u53EF\u6D4B\u8C03\u7528\u7684\u603B\u8F93\u5165 Token\uFF0C\u4F5C\u4E3A\u547D\u4E2D\u7387\u5206\u6BCD\uFF0C\u4E0D\u542B\u7F13\u5B58\u72B6\u51B5\u672A\u77E5\u7684\u8F93\u5165\u3002 \u4E0E cachedInputTokens \u540C\u65F6\u8FD4\u56DE\uFF1B\u6CA1\u6709\u53EF\u6D4B\u6837\u672C\u65F6\u4E3A null\u3002" }, "cacheHitRate": { "type": ["number", "null"], "description": "\u547D\u4E2D Token \u603B\u6570\u9664\u4EE5\u53EF\u6D4B\u8F93\u5165 Token \u603B\u6570\uFF1B\u4E0D\u662F\u8BA1\u8D39\u6298\u6263\u3002" }, "throughputMeasuredCalls": { "type": "integer", "maximum": 9007199254740991, "minimum": 0 }, "throughputExcludedCalls": { "type": "integer", "maximum": 9007199254740991, "minimum": 0 }, "tokensPerSecond": { "type": ["number", "null"] }, "goalId": { "type": "string", "pattern": "\\S" }, "roundCount": { "type": "integer", "maximum": 9007199254740991 }, "contextCapacity": { "anyOf": [{ "$ref": "#/definitions/SessionMetricsContextCapacity" }, { "type": "null" }], "description": "\u5F53\u524D\u5DE5\u4F5C\u7A97\u53E3\u5BB9\u91CF\uFF1B\u6A21\u578B\u914D\u7F6E\u6216\u7528\u6237\u8BBE\u7F6E\u65E0\u6CD5\u89E3\u6790\u65F6\u4E3A `null`\u3002" }, "contextUsage": { "anyOf": [{ "$ref": "#/definitions/SessionMetricsContextUsage" }, { "type": "null" }], "description": "\u4F9B\u754C\u9762\u5C55\u793A\u7684\u540C\u6A21\u578B\u6700\u8FD1\u5DE5\u4F5C\u7A97\u53E3\u5360\u7528\uFF1B\u5207\u6A21\u578B\u3001\u6700\u65B0\u6210\u529F\u8C03\u7528\u65E0\u7528\u91CF\u6216\u8DE8\u8FC7\u538B\u7F29\u8FB9\u754C\u65F6\u4E3A `null`\u3002" }, "runs": { "type": "array", "items": { "$ref": "#/definitions/RunSessionMetrics" } } }, "required": ["cacheExcludedCalls", "cacheHitRate", "cacheMeasuredCalls", "contextCapacity", "coverage", "goalId", "inputTokens", "missingCalls", "outputTokens", "reportedCalls", "roundCount", "runs", "stepCount", "throughputExcludedCalls", "throughputMeasuredCalls", "tokensPerSecond"], "additionalProperties": false, "description": "\u6574\u4E2A Goal \u4F1A\u8BDD\u7684\u6A21\u578B\u6307\u6807\u805A\u5408\u5FEB\u7167\u3002" };
    var schema17 = { "type": "string", "enum": ["complete", "partial", "unavailable"], "description": "\u6307\u6807\u8986\u76D6\u5EA6\u5206\u7C7B\u3002" };
    var schema20 = { "type": "object", "properties": { "capacityTokens": { "type": "integer", "description": "\u5BB9\u91CF\u57FA\u6570\uFF08Token\uFF09\uFF1B\u5FC5\u987B\u4E3A\u6B63\u7684\u5B89\u5168\u6574\u6570\u3002", "maximum": 9007199254740991, "minimum": 1 }, "source": { "type": "string", "enum": ["model", "configured"], "description": "\u5BB9\u91CF\u57FA\u6570\u6765\u6E90\uFF1A\u6A21\u578B\u6807\u79F0\u7A97\u53E3\u6216\u7528\u6237\u914D\u7F6E\u3002" } }, "required": ["capacityTokens", "source"], "additionalProperties": false, "description": "\u5F53\u524D\u5DE5\u4F5C\u7A97\u53E3\u7684\u5BB9\u91CF\u3002" };
    var schema21 = { "type": "object", "properties": { "usedPercent": { "type": "number", "description": "\u5DF2\u7528\u6BD4\u4F8B\uFF080\u20131\uFF09\uFF1B\u8D85\u8FC7\u5BB9\u91CF\u65F6\u622A\u65AD\u4E3A 1\u3002" }, "capacityTokens": { "type": "number", "description": "\u5BB9\u91CF\u57FA\u6570\uFF08Token\uFF09\uFF1B\u5FC5\u987B\u4E3A\u6B63\u7684\u5B89\u5168\u6574\u6570\u3002" }, "source": { "type": "string", "enum": ["model", "configured"], "description": "\u5BB9\u91CF\u57FA\u6570\u6765\u6E90\uFF1A\u6A21\u578B\u6807\u79F0\u7A97\u53E3\u6216\u7528\u6237\u914D\u7F6E\u3002" }, "estimated": { "type": "boolean", "description": "\u5360\u7528\u662F\u5426\u6765\u81EA\u672C\u5730\u4F30\u7B97\u800C\u4E0D\u662F\u4F9B\u5E94\u5546\u4E0A\u62A5\u3002" } }, "required": ["usedPercent", "capacityTokens", "source", "estimated"], "additionalProperties": false, "description": "\u5F53\u524D\u5DE5\u4F5C\u7A97\u53E3\u7684\u5360\u7528\u7ED3\u7B97\u3002" };
    var func2 = Object.prototype.hasOwnProperty;
    var pattern0 = new RegExp("\\S", "u");
    var schema22 = { "type": "object", "properties": { "stepCount": { "type": "integer", "maximum": 9007199254740991, "minimum": 0 }, "reportedCalls": { "type": "integer", "maximum": 9007199254740991, "minimum": 0 }, "missingCalls": { "type": "integer", "description": "\u5DF2\u77E5\u4F46\u672A\u8BA1\u5165\u7D2F\u8BA1\u7684\u8C03\u7528\u6570\uFF0C\u5305\u62EC\u5931\u8D25\u3001\u53D6\u6D88\u3001\u7528\u91CF\u4E0D\u53EF\u7528\u53CA\u91C7\u96C6\u7F3A\u53E3\u3002", "maximum": 9007199254740991, "minimum": 0 }, "inputTokens": { "type": ["number", "null"], "description": "\u5DF2\u8BA1\u5165\u8C03\u7528\u7684\u7D2F\u8BA1\u8F93\u5165\uFF1B\u6CA1\u6709\u4E0A\u62A5\u6837\u672C\u65F6\u4E3A null\u3002" }, "outputTokens": { "type": ["number", "null"], "description": "\u5DF2\u8BA1\u5165\u8C03\u7528\u7684\u7D2F\u8BA1\u8F93\u51FA\uFF1B\u6CA1\u6709\u4E0A\u62A5\u6837\u672C\u65F6\u4E3A null\u3002" }, "totalGenerationTokens": { "anyOf": [{ "$ref": "#/definitions/CacheTokenCount" }, { "type": "null" }], "description": "\u4E0E outputTokens \u540C\u53E3\u5F84\u7684\u603B\u751F\u6210\u91CF\uFF0C\u542B\u63A8\u7406\u3002" }, "reasoningTokens": { "anyOf": [{ "$ref": "#/definitions/CacheTokenCount" }, { "type": "null" }], "description": "\u6240\u6709\u5DF2\u8BA1\u5165\u6837\u672C\u5747\u6709\u63A8\u7406\u660E\u7EC6\u65F6\u7684\u5408\u8BA1\u3002" }, "nonReasoningOutputTokens": { "anyOf": [{ "$ref": "#/definitions/CacheTokenCount" }, { "type": "null" }], "description": "\u603B\u751F\u6210\u91CF\u6263\u9664\u63A8\u7406\uFF0C\u660E\u7EC6\u4E0D\u5168\u65F6\u4E3A null\u3002" }, "totalTokens": { "anyOf": [{ "$ref": "#/definitions/CacheTokenCount" }, { "type": "null" }], "description": "\u8F93\u5165\u4E0E\u603B\u751F\u6210\u91CF\u4E4B\u548C\uFF0C\u4E0D\u91CD\u590D\u7D2F\u8BA1\u7F13\u5B58\u6216\u63A8\u7406\u3002" }, "coverage": { "$ref": "#/definitions/MetricsCoverage" }, "cacheMeasuredCalls": { "type": "integer", "maximum": 9007199254740991, "minimum": 0 }, "cacheExcludedCalls": { "type": "integer", "maximum": 9007199254740991, "minimum": 0 }, "cachedInputTokens": { "anyOf": [{ "$ref": "#/definitions/CacheTokenCount" }, { "type": "null" }], "description": "\u53EF\u6D4B\u8C03\u7528\u4E2D\u547D\u4E2D\u7F13\u5B58\u7684\u8F93\u5165 Token \u603B\u6570\u3002\u4E0A\u62A5\u4E3A\u96F6\u65F6\u4FDD\u7559 0\uFF1B \u65E0\u53EF\u6D4B\u6837\u672C\u65F6\u4E3A null\uFF0C\u672A\u4F20\u8F93\u7CBE\u786E\u7F13\u5B58\u8BA1\u6570\u7684\u5FEB\u7167\u7701\u7565\u3002" }, "cacheMeasuredInputTokens": { "anyOf": [{ "$ref": "#/definitions/CacheTokenCount" }, { "type": "null" }], "description": "\u540C\u4E00\u6279\u53EF\u6D4B\u8C03\u7528\u7684\u603B\u8F93\u5165 Token\uFF0C\u4F5C\u4E3A\u547D\u4E2D\u7387\u5206\u6BCD\uFF0C\u4E0D\u542B\u7F13\u5B58\u72B6\u51B5\u672A\u77E5\u7684\u8F93\u5165\u3002 \u4E0E cachedInputTokens \u540C\u65F6\u8FD4\u56DE\uFF1B\u6CA1\u6709\u53EF\u6D4B\u6837\u672C\u65F6\u4E3A null\u3002" }, "cacheHitRate": { "type": ["number", "null"], "description": "\u547D\u4E2D Token \u603B\u6570\u9664\u4EE5\u53EF\u6D4B\u8F93\u5165 Token \u603B\u6570\uFF1B\u4E0D\u662F\u8BA1\u8D39\u6298\u6263\u3002" }, "throughputMeasuredCalls": { "type": "integer", "maximum": 9007199254740991, "minimum": 0 }, "throughputExcludedCalls": { "type": "integer", "maximum": 9007199254740991, "minimum": 0 }, "tokensPerSecond": { "type": ["number", "null"] }, "runId": { "type": "string", "pattern": "\\S" } }, "required": ["cacheExcludedCalls", "cacheHitRate", "cacheMeasuredCalls", "coverage", "inputTokens", "missingCalls", "outputTokens", "reportedCalls", "runId", "stepCount", "throughputExcludedCalls", "throughputMeasuredCalls", "tokensPerSecond"], "additionalProperties": false, "description": "\u5355\u4E2A Run \u7684\u6A21\u578B\u7528\u91CF\u4E0E\u6B65\u6570\u7EDF\u8BA1\u3002" };
    function validate12(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.cacheExcludedCalls === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "cacheExcludedCalls" }, message: "must have required property 'cacheExcludedCalls'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.cacheHitRate === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "cacheHitRate" }, message: "must have required property 'cacheHitRate'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.cacheMeasuredCalls === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "cacheMeasuredCalls" }, message: "must have required property 'cacheMeasuredCalls'" };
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
        if (data.inputTokens === void 0) {
          const err4 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "inputTokens" }, message: "must have required property 'inputTokens'" };
          if (vErrors === null) {
            vErrors = [err4];
          } else {
            vErrors.push(err4);
          }
          errors++;
        }
        if (data.missingCalls === void 0) {
          const err5 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "missingCalls" }, message: "must have required property 'missingCalls'" };
          if (vErrors === null) {
            vErrors = [err5];
          } else {
            vErrors.push(err5);
          }
          errors++;
        }
        if (data.outputTokens === void 0) {
          const err6 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "outputTokens" }, message: "must have required property 'outputTokens'" };
          if (vErrors === null) {
            vErrors = [err6];
          } else {
            vErrors.push(err6);
          }
          errors++;
        }
        if (data.reportedCalls === void 0) {
          const err7 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "reportedCalls" }, message: "must have required property 'reportedCalls'" };
          if (vErrors === null) {
            vErrors = [err7];
          } else {
            vErrors.push(err7);
          }
          errors++;
        }
        if (data.runId === void 0) {
          const err8 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
          if (vErrors === null) {
            vErrors = [err8];
          } else {
            vErrors.push(err8);
          }
          errors++;
        }
        if (data.stepCount === void 0) {
          const err9 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "stepCount" }, message: "must have required property 'stepCount'" };
          if (vErrors === null) {
            vErrors = [err9];
          } else {
            vErrors.push(err9);
          }
          errors++;
        }
        if (data.throughputExcludedCalls === void 0) {
          const err10 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "throughputExcludedCalls" }, message: "must have required property 'throughputExcludedCalls'" };
          if (vErrors === null) {
            vErrors = [err10];
          } else {
            vErrors.push(err10);
          }
          errors++;
        }
        if (data.throughputMeasuredCalls === void 0) {
          const err11 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "throughputMeasuredCalls" }, message: "must have required property 'throughputMeasuredCalls'" };
          if (vErrors === null) {
            vErrors = [err11];
          } else {
            vErrors.push(err11);
          }
          errors++;
        }
        if (data.tokensPerSecond === void 0) {
          const err12 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "tokensPerSecond" }, message: "must have required property 'tokensPerSecond'" };
          if (vErrors === null) {
            vErrors = [err12];
          } else {
            vErrors.push(err12);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!func2.call(schema22.properties, key0)) {
            const err13 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err13];
            } else {
              vErrors.push(err13);
            }
            errors++;
          }
        }
        if (data.stepCount !== void 0) {
          let data0 = data.stepCount;
          if (!(typeof data0 == "number" && (!(data0 % 1) && !isNaN(data0)) && isFinite(data0))) {
            const err14 = { instancePath: instancePath + "/stepCount", schemaPath: "#/properties/stepCount/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err14];
            } else {
              vErrors.push(err14);
            }
            errors++;
          }
          if (typeof data0 == "number" && isFinite(data0)) {
            if (data0 > 9007199254740991 || isNaN(data0)) {
              const err15 = { instancePath: instancePath + "/stepCount", schemaPath: "#/properties/stepCount/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err15];
              } else {
                vErrors.push(err15);
              }
              errors++;
            }
            if (data0 < 0 || isNaN(data0)) {
              const err16 = { instancePath: instancePath + "/stepCount", schemaPath: "#/properties/stepCount/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err16];
              } else {
                vErrors.push(err16);
              }
              errors++;
            }
          }
        }
        if (data.reportedCalls !== void 0) {
          let data1 = data.reportedCalls;
          if (!(typeof data1 == "number" && (!(data1 % 1) && !isNaN(data1)) && isFinite(data1))) {
            const err17 = { instancePath: instancePath + "/reportedCalls", schemaPath: "#/properties/reportedCalls/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err17];
            } else {
              vErrors.push(err17);
            }
            errors++;
          }
          if (typeof data1 == "number" && isFinite(data1)) {
            if (data1 > 9007199254740991 || isNaN(data1)) {
              const err18 = { instancePath: instancePath + "/reportedCalls", schemaPath: "#/properties/reportedCalls/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err18];
              } else {
                vErrors.push(err18);
              }
              errors++;
            }
            if (data1 < 0 || isNaN(data1)) {
              const err19 = { instancePath: instancePath + "/reportedCalls", schemaPath: "#/properties/reportedCalls/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err19];
              } else {
                vErrors.push(err19);
              }
              errors++;
            }
          }
        }
        if (data.missingCalls !== void 0) {
          let data2 = data.missingCalls;
          if (!(typeof data2 == "number" && (!(data2 % 1) && !isNaN(data2)) && isFinite(data2))) {
            const err20 = { instancePath: instancePath + "/missingCalls", schemaPath: "#/properties/missingCalls/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err20];
            } else {
              vErrors.push(err20);
            }
            errors++;
          }
          if (typeof data2 == "number" && isFinite(data2)) {
            if (data2 > 9007199254740991 || isNaN(data2)) {
              const err21 = { instancePath: instancePath + "/missingCalls", schemaPath: "#/properties/missingCalls/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err21];
              } else {
                vErrors.push(err21);
              }
              errors++;
            }
            if (data2 < 0 || isNaN(data2)) {
              const err22 = { instancePath: instancePath + "/missingCalls", schemaPath: "#/properties/missingCalls/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err22];
              } else {
                vErrors.push(err22);
              }
              errors++;
            }
          }
        }
        if (data.inputTokens !== void 0) {
          let data3 = data.inputTokens;
          if (!(typeof data3 == "number" && isFinite(data3)) && data3 !== null) {
            const err23 = { instancePath: instancePath + "/inputTokens", schemaPath: "#/properties/inputTokens/type", keyword: "type", params: { type: schema22.properties.inputTokens.type }, message: "must be number,null" };
            if (vErrors === null) {
              vErrors = [err23];
            } else {
              vErrors.push(err23);
            }
            errors++;
          }
        }
        if (data.outputTokens !== void 0) {
          let data4 = data.outputTokens;
          if (!(typeof data4 == "number" && isFinite(data4)) && data4 !== null) {
            const err24 = { instancePath: instancePath + "/outputTokens", schemaPath: "#/properties/outputTokens/type", keyword: "type", params: { type: schema22.properties.outputTokens.type }, message: "must be number,null" };
            if (vErrors === null) {
              vErrors = [err24];
            } else {
              vErrors.push(err24);
            }
            errors++;
          }
        }
        if (data.totalGenerationTokens !== void 0) {
          let data5 = data.totalGenerationTokens;
          const _errs13 = errors;
          let valid1 = false;
          const _errs14 = errors;
          if (!(typeof data5 == "number" && (!(data5 % 1) && !isNaN(data5)) && isFinite(data5))) {
            const err25 = { instancePath: instancePath + "/totalGenerationTokens", schemaPath: "#/definitions/CacheTokenCount/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err25];
            } else {
              vErrors.push(err25);
            }
            errors++;
          }
          if (typeof data5 == "number" && isFinite(data5)) {
            if (data5 > 9007199254740991 || isNaN(data5)) {
              const err26 = { instancePath: instancePath + "/totalGenerationTokens", schemaPath: "#/definitions/CacheTokenCount/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err26];
              } else {
                vErrors.push(err26);
              }
              errors++;
            }
            if (data5 < 0 || isNaN(data5)) {
              const err27 = { instancePath: instancePath + "/totalGenerationTokens", schemaPath: "#/definitions/CacheTokenCount/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err27];
              } else {
                vErrors.push(err27);
              }
              errors++;
            }
          }
          var _valid0 = _errs14 === errors;
          valid1 = valid1 || _valid0;
          if (!valid1) {
            const _errs17 = errors;
            if (data5 !== null) {
              const err28 = { instancePath: instancePath + "/totalGenerationTokens", schemaPath: "#/properties/totalGenerationTokens/anyOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
              if (vErrors === null) {
                vErrors = [err28];
              } else {
                vErrors.push(err28);
              }
              errors++;
            }
            var _valid0 = _errs17 === errors;
            valid1 = valid1 || _valid0;
          }
          if (!valid1) {
            const err29 = { instancePath: instancePath + "/totalGenerationTokens", schemaPath: "#/properties/totalGenerationTokens/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
            if (vErrors === null) {
              vErrors = [err29];
            } else {
              vErrors.push(err29);
            }
            errors++;
          } else {
            errors = _errs13;
            if (vErrors !== null) {
              if (_errs13) {
                vErrors.length = _errs13;
              } else {
                vErrors = null;
              }
            }
          }
        }
        if (data.reasoningTokens !== void 0) {
          let data6 = data.reasoningTokens;
          const _errs20 = errors;
          let valid3 = false;
          const _errs21 = errors;
          if (!(typeof data6 == "number" && (!(data6 % 1) && !isNaN(data6)) && isFinite(data6))) {
            const err30 = { instancePath: instancePath + "/reasoningTokens", schemaPath: "#/definitions/CacheTokenCount/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err30];
            } else {
              vErrors.push(err30);
            }
            errors++;
          }
          if (typeof data6 == "number" && isFinite(data6)) {
            if (data6 > 9007199254740991 || isNaN(data6)) {
              const err31 = { instancePath: instancePath + "/reasoningTokens", schemaPath: "#/definitions/CacheTokenCount/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err31];
              } else {
                vErrors.push(err31);
              }
              errors++;
            }
            if (data6 < 0 || isNaN(data6)) {
              const err32 = { instancePath: instancePath + "/reasoningTokens", schemaPath: "#/definitions/CacheTokenCount/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err32];
              } else {
                vErrors.push(err32);
              }
              errors++;
            }
          }
          var _valid1 = _errs21 === errors;
          valid3 = valid3 || _valid1;
          if (!valid3) {
            const _errs24 = errors;
            if (data6 !== null) {
              const err33 = { instancePath: instancePath + "/reasoningTokens", schemaPath: "#/properties/reasoningTokens/anyOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
              if (vErrors === null) {
                vErrors = [err33];
              } else {
                vErrors.push(err33);
              }
              errors++;
            }
            var _valid1 = _errs24 === errors;
            valid3 = valid3 || _valid1;
          }
          if (!valid3) {
            const err34 = { instancePath: instancePath + "/reasoningTokens", schemaPath: "#/properties/reasoningTokens/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
            if (vErrors === null) {
              vErrors = [err34];
            } else {
              vErrors.push(err34);
            }
            errors++;
          } else {
            errors = _errs20;
            if (vErrors !== null) {
              if (_errs20) {
                vErrors.length = _errs20;
              } else {
                vErrors = null;
              }
            }
          }
        }
        if (data.nonReasoningOutputTokens !== void 0) {
          let data7 = data.nonReasoningOutputTokens;
          const _errs27 = errors;
          let valid5 = false;
          const _errs28 = errors;
          if (!(typeof data7 == "number" && (!(data7 % 1) && !isNaN(data7)) && isFinite(data7))) {
            const err35 = { instancePath: instancePath + "/nonReasoningOutputTokens", schemaPath: "#/definitions/CacheTokenCount/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err35];
            } else {
              vErrors.push(err35);
            }
            errors++;
          }
          if (typeof data7 == "number" && isFinite(data7)) {
            if (data7 > 9007199254740991 || isNaN(data7)) {
              const err36 = { instancePath: instancePath + "/nonReasoningOutputTokens", schemaPath: "#/definitions/CacheTokenCount/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err36];
              } else {
                vErrors.push(err36);
              }
              errors++;
            }
            if (data7 < 0 || isNaN(data7)) {
              const err37 = { instancePath: instancePath + "/nonReasoningOutputTokens", schemaPath: "#/definitions/CacheTokenCount/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err37];
              } else {
                vErrors.push(err37);
              }
              errors++;
            }
          }
          var _valid2 = _errs28 === errors;
          valid5 = valid5 || _valid2;
          if (!valid5) {
            const _errs31 = errors;
            if (data7 !== null) {
              const err38 = { instancePath: instancePath + "/nonReasoningOutputTokens", schemaPath: "#/properties/nonReasoningOutputTokens/anyOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
              if (vErrors === null) {
                vErrors = [err38];
              } else {
                vErrors.push(err38);
              }
              errors++;
            }
            var _valid2 = _errs31 === errors;
            valid5 = valid5 || _valid2;
          }
          if (!valid5) {
            const err39 = { instancePath: instancePath + "/nonReasoningOutputTokens", schemaPath: "#/properties/nonReasoningOutputTokens/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
            if (vErrors === null) {
              vErrors = [err39];
            } else {
              vErrors.push(err39);
            }
            errors++;
          } else {
            errors = _errs27;
            if (vErrors !== null) {
              if (_errs27) {
                vErrors.length = _errs27;
              } else {
                vErrors = null;
              }
            }
          }
        }
        if (data.totalTokens !== void 0) {
          let data8 = data.totalTokens;
          const _errs34 = errors;
          let valid7 = false;
          const _errs35 = errors;
          if (!(typeof data8 == "number" && (!(data8 % 1) && !isNaN(data8)) && isFinite(data8))) {
            const err40 = { instancePath: instancePath + "/totalTokens", schemaPath: "#/definitions/CacheTokenCount/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err40];
            } else {
              vErrors.push(err40);
            }
            errors++;
          }
          if (typeof data8 == "number" && isFinite(data8)) {
            if (data8 > 9007199254740991 || isNaN(data8)) {
              const err41 = { instancePath: instancePath + "/totalTokens", schemaPath: "#/definitions/CacheTokenCount/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err41];
              } else {
                vErrors.push(err41);
              }
              errors++;
            }
            if (data8 < 0 || isNaN(data8)) {
              const err42 = { instancePath: instancePath + "/totalTokens", schemaPath: "#/definitions/CacheTokenCount/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err42];
              } else {
                vErrors.push(err42);
              }
              errors++;
            }
          }
          var _valid3 = _errs35 === errors;
          valid7 = valid7 || _valid3;
          if (!valid7) {
            const _errs38 = errors;
            if (data8 !== null) {
              const err43 = { instancePath: instancePath + "/totalTokens", schemaPath: "#/properties/totalTokens/anyOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
              if (vErrors === null) {
                vErrors = [err43];
              } else {
                vErrors.push(err43);
              }
              errors++;
            }
            var _valid3 = _errs38 === errors;
            valid7 = valid7 || _valid3;
          }
          if (!valid7) {
            const err44 = { instancePath: instancePath + "/totalTokens", schemaPath: "#/properties/totalTokens/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
            if (vErrors === null) {
              vErrors = [err44];
            } else {
              vErrors.push(err44);
            }
            errors++;
          } else {
            errors = _errs34;
            if (vErrors !== null) {
              if (_errs34) {
                vErrors.length = _errs34;
              } else {
                vErrors = null;
              }
            }
          }
        }
        if (data.coverage !== void 0) {
          let data9 = data.coverage;
          if (typeof data9 !== "string") {
            const err45 = { instancePath: instancePath + "/coverage", schemaPath: "#/definitions/MetricsCoverage/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err45];
            } else {
              vErrors.push(err45);
            }
            errors++;
          }
          if (!(data9 === "complete" || data9 === "partial" || data9 === "unavailable")) {
            const err46 = { instancePath: instancePath + "/coverage", schemaPath: "#/definitions/MetricsCoverage/enum", keyword: "enum", params: { allowedValues: schema17.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err46];
            } else {
              vErrors.push(err46);
            }
            errors++;
          }
        }
        if (data.cacheMeasuredCalls !== void 0) {
          let data10 = data.cacheMeasuredCalls;
          if (!(typeof data10 == "number" && (!(data10 % 1) && !isNaN(data10)) && isFinite(data10))) {
            const err47 = { instancePath: instancePath + "/cacheMeasuredCalls", schemaPath: "#/properties/cacheMeasuredCalls/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err47];
            } else {
              vErrors.push(err47);
            }
            errors++;
          }
          if (typeof data10 == "number" && isFinite(data10)) {
            if (data10 > 9007199254740991 || isNaN(data10)) {
              const err48 = { instancePath: instancePath + "/cacheMeasuredCalls", schemaPath: "#/properties/cacheMeasuredCalls/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err48];
              } else {
                vErrors.push(err48);
              }
              errors++;
            }
            if (data10 < 0 || isNaN(data10)) {
              const err49 = { instancePath: instancePath + "/cacheMeasuredCalls", schemaPath: "#/properties/cacheMeasuredCalls/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err49];
              } else {
                vErrors.push(err49);
              }
              errors++;
            }
          }
        }
        if (data.cacheExcludedCalls !== void 0) {
          let data11 = data.cacheExcludedCalls;
          if (!(typeof data11 == "number" && (!(data11 % 1) && !isNaN(data11)) && isFinite(data11))) {
            const err50 = { instancePath: instancePath + "/cacheExcludedCalls", schemaPath: "#/properties/cacheExcludedCalls/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err50];
            } else {
              vErrors.push(err50);
            }
            errors++;
          }
          if (typeof data11 == "number" && isFinite(data11)) {
            if (data11 > 9007199254740991 || isNaN(data11)) {
              const err51 = { instancePath: instancePath + "/cacheExcludedCalls", schemaPath: "#/properties/cacheExcludedCalls/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err51];
              } else {
                vErrors.push(err51);
              }
              errors++;
            }
            if (data11 < 0 || isNaN(data11)) {
              const err52 = { instancePath: instancePath + "/cacheExcludedCalls", schemaPath: "#/properties/cacheExcludedCalls/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err52];
              } else {
                vErrors.push(err52);
              }
              errors++;
            }
          }
        }
        if (data.cachedInputTokens !== void 0) {
          let data12 = data.cachedInputTokens;
          const _errs48 = errors;
          let valid10 = false;
          const _errs49 = errors;
          if (!(typeof data12 == "number" && (!(data12 % 1) && !isNaN(data12)) && isFinite(data12))) {
            const err53 = { instancePath: instancePath + "/cachedInputTokens", schemaPath: "#/definitions/CacheTokenCount/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err53];
            } else {
              vErrors.push(err53);
            }
            errors++;
          }
          if (typeof data12 == "number" && isFinite(data12)) {
            if (data12 > 9007199254740991 || isNaN(data12)) {
              const err54 = { instancePath: instancePath + "/cachedInputTokens", schemaPath: "#/definitions/CacheTokenCount/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err54];
              } else {
                vErrors.push(err54);
              }
              errors++;
            }
            if (data12 < 0 || isNaN(data12)) {
              const err55 = { instancePath: instancePath + "/cachedInputTokens", schemaPath: "#/definitions/CacheTokenCount/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err55];
              } else {
                vErrors.push(err55);
              }
              errors++;
            }
          }
          var _valid4 = _errs49 === errors;
          valid10 = valid10 || _valid4;
          if (!valid10) {
            const _errs52 = errors;
            if (data12 !== null) {
              const err56 = { instancePath: instancePath + "/cachedInputTokens", schemaPath: "#/properties/cachedInputTokens/anyOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
              if (vErrors === null) {
                vErrors = [err56];
              } else {
                vErrors.push(err56);
              }
              errors++;
            }
            var _valid4 = _errs52 === errors;
            valid10 = valid10 || _valid4;
          }
          if (!valid10) {
            const err57 = { instancePath: instancePath + "/cachedInputTokens", schemaPath: "#/properties/cachedInputTokens/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
            if (vErrors === null) {
              vErrors = [err57];
            } else {
              vErrors.push(err57);
            }
            errors++;
          } else {
            errors = _errs48;
            if (vErrors !== null) {
              if (_errs48) {
                vErrors.length = _errs48;
              } else {
                vErrors = null;
              }
            }
          }
        }
        if (data.cacheMeasuredInputTokens !== void 0) {
          let data13 = data.cacheMeasuredInputTokens;
          const _errs55 = errors;
          let valid12 = false;
          const _errs56 = errors;
          if (!(typeof data13 == "number" && (!(data13 % 1) && !isNaN(data13)) && isFinite(data13))) {
            const err58 = { instancePath: instancePath + "/cacheMeasuredInputTokens", schemaPath: "#/definitions/CacheTokenCount/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err58];
            } else {
              vErrors.push(err58);
            }
            errors++;
          }
          if (typeof data13 == "number" && isFinite(data13)) {
            if (data13 > 9007199254740991 || isNaN(data13)) {
              const err59 = { instancePath: instancePath + "/cacheMeasuredInputTokens", schemaPath: "#/definitions/CacheTokenCount/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err59];
              } else {
                vErrors.push(err59);
              }
              errors++;
            }
            if (data13 < 0 || isNaN(data13)) {
              const err60 = { instancePath: instancePath + "/cacheMeasuredInputTokens", schemaPath: "#/definitions/CacheTokenCount/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err60];
              } else {
                vErrors.push(err60);
              }
              errors++;
            }
          }
          var _valid5 = _errs56 === errors;
          valid12 = valid12 || _valid5;
          if (!valid12) {
            const _errs59 = errors;
            if (data13 !== null) {
              const err61 = { instancePath: instancePath + "/cacheMeasuredInputTokens", schemaPath: "#/properties/cacheMeasuredInputTokens/anyOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
              if (vErrors === null) {
                vErrors = [err61];
              } else {
                vErrors.push(err61);
              }
              errors++;
            }
            var _valid5 = _errs59 === errors;
            valid12 = valid12 || _valid5;
          }
          if (!valid12) {
            const err62 = { instancePath: instancePath + "/cacheMeasuredInputTokens", schemaPath: "#/properties/cacheMeasuredInputTokens/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
            if (vErrors === null) {
              vErrors = [err62];
            } else {
              vErrors.push(err62);
            }
            errors++;
          } else {
            errors = _errs55;
            if (vErrors !== null) {
              if (_errs55) {
                vErrors.length = _errs55;
              } else {
                vErrors = null;
              }
            }
          }
        }
        if (data.cacheHitRate !== void 0) {
          let data14 = data.cacheHitRate;
          if (!(typeof data14 == "number" && isFinite(data14)) && data14 !== null) {
            const err63 = { instancePath: instancePath + "/cacheHitRate", schemaPath: "#/properties/cacheHitRate/type", keyword: "type", params: { type: schema22.properties.cacheHitRate.type }, message: "must be number,null" };
            if (vErrors === null) {
              vErrors = [err63];
            } else {
              vErrors.push(err63);
            }
            errors++;
          }
        }
        if (data.throughputMeasuredCalls !== void 0) {
          let data15 = data.throughputMeasuredCalls;
          if (!(typeof data15 == "number" && (!(data15 % 1) && !isNaN(data15)) && isFinite(data15))) {
            const err64 = { instancePath: instancePath + "/throughputMeasuredCalls", schemaPath: "#/properties/throughputMeasuredCalls/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err64];
            } else {
              vErrors.push(err64);
            }
            errors++;
          }
          if (typeof data15 == "number" && isFinite(data15)) {
            if (data15 > 9007199254740991 || isNaN(data15)) {
              const err65 = { instancePath: instancePath + "/throughputMeasuredCalls", schemaPath: "#/properties/throughputMeasuredCalls/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err65];
              } else {
                vErrors.push(err65);
              }
              errors++;
            }
            if (data15 < 0 || isNaN(data15)) {
              const err66 = { instancePath: instancePath + "/throughputMeasuredCalls", schemaPath: "#/properties/throughputMeasuredCalls/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err66];
              } else {
                vErrors.push(err66);
              }
              errors++;
            }
          }
        }
        if (data.throughputExcludedCalls !== void 0) {
          let data16 = data.throughputExcludedCalls;
          if (!(typeof data16 == "number" && (!(data16 % 1) && !isNaN(data16)) && isFinite(data16))) {
            const err67 = { instancePath: instancePath + "/throughputExcludedCalls", schemaPath: "#/properties/throughputExcludedCalls/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err67];
            } else {
              vErrors.push(err67);
            }
            errors++;
          }
          if (typeof data16 == "number" && isFinite(data16)) {
            if (data16 > 9007199254740991 || isNaN(data16)) {
              const err68 = { instancePath: instancePath + "/throughputExcludedCalls", schemaPath: "#/properties/throughputExcludedCalls/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err68];
              } else {
                vErrors.push(err68);
              }
              errors++;
            }
            if (data16 < 0 || isNaN(data16)) {
              const err69 = { instancePath: instancePath + "/throughputExcludedCalls", schemaPath: "#/properties/throughputExcludedCalls/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err69];
              } else {
                vErrors.push(err69);
              }
              errors++;
            }
          }
        }
        if (data.tokensPerSecond !== void 0) {
          let data17 = data.tokensPerSecond;
          if (!(typeof data17 == "number" && isFinite(data17)) && data17 !== null) {
            const err70 = { instancePath: instancePath + "/tokensPerSecond", schemaPath: "#/properties/tokensPerSecond/type", keyword: "type", params: { type: schema22.properties.tokensPerSecond.type }, message: "must be number,null" };
            if (vErrors === null) {
              vErrors = [err70];
            } else {
              vErrors.push(err70);
            }
            errors++;
          }
        }
        if (data.runId !== void 0) {
          let data18 = data.runId;
          if (typeof data18 === "string") {
            if (!pattern0.test(data18)) {
              const err71 = { instancePath: instancePath + "/runId", schemaPath: "#/properties/runId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err71];
              } else {
                vErrors.push(err71);
              }
              errors++;
            }
          } else {
            const err72 = { instancePath: instancePath + "/runId", schemaPath: "#/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err72];
            } else {
              vErrors.push(err72);
            }
            errors++;
          }
        }
      } else {
        const err73 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err73];
        } else {
          vErrors.push(err73);
        }
        errors++;
      }
      validate12.errors = vErrors;
      return errors === 0;
    }
    function validate11(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.cacheExcludedCalls === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "cacheExcludedCalls" }, message: "must have required property 'cacheExcludedCalls'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.cacheHitRate === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "cacheHitRate" }, message: "must have required property 'cacheHitRate'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.cacheMeasuredCalls === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "cacheMeasuredCalls" }, message: "must have required property 'cacheMeasuredCalls'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.contextCapacity === void 0) {
          const err3 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "contextCapacity" }, message: "must have required property 'contextCapacity'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        if (data.coverage === void 0) {
          const err4 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "coverage" }, message: "must have required property 'coverage'" };
          if (vErrors === null) {
            vErrors = [err4];
          } else {
            vErrors.push(err4);
          }
          errors++;
        }
        if (data.goalId === void 0) {
          const err5 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
          if (vErrors === null) {
            vErrors = [err5];
          } else {
            vErrors.push(err5);
          }
          errors++;
        }
        if (data.inputTokens === void 0) {
          const err6 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "inputTokens" }, message: "must have required property 'inputTokens'" };
          if (vErrors === null) {
            vErrors = [err6];
          } else {
            vErrors.push(err6);
          }
          errors++;
        }
        if (data.missingCalls === void 0) {
          const err7 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "missingCalls" }, message: "must have required property 'missingCalls'" };
          if (vErrors === null) {
            vErrors = [err7];
          } else {
            vErrors.push(err7);
          }
          errors++;
        }
        if (data.outputTokens === void 0) {
          const err8 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "outputTokens" }, message: "must have required property 'outputTokens'" };
          if (vErrors === null) {
            vErrors = [err8];
          } else {
            vErrors.push(err8);
          }
          errors++;
        }
        if (data.reportedCalls === void 0) {
          const err9 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "reportedCalls" }, message: "must have required property 'reportedCalls'" };
          if (vErrors === null) {
            vErrors = [err9];
          } else {
            vErrors.push(err9);
          }
          errors++;
        }
        if (data.roundCount === void 0) {
          const err10 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "roundCount" }, message: "must have required property 'roundCount'" };
          if (vErrors === null) {
            vErrors = [err10];
          } else {
            vErrors.push(err10);
          }
          errors++;
        }
        if (data.runs === void 0) {
          const err11 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "runs" }, message: "must have required property 'runs'" };
          if (vErrors === null) {
            vErrors = [err11];
          } else {
            vErrors.push(err11);
          }
          errors++;
        }
        if (data.stepCount === void 0) {
          const err12 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "stepCount" }, message: "must have required property 'stepCount'" };
          if (vErrors === null) {
            vErrors = [err12];
          } else {
            vErrors.push(err12);
          }
          errors++;
        }
        if (data.throughputExcludedCalls === void 0) {
          const err13 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "throughputExcludedCalls" }, message: "must have required property 'throughputExcludedCalls'" };
          if (vErrors === null) {
            vErrors = [err13];
          } else {
            vErrors.push(err13);
          }
          errors++;
        }
        if (data.throughputMeasuredCalls === void 0) {
          const err14 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "throughputMeasuredCalls" }, message: "must have required property 'throughputMeasuredCalls'" };
          if (vErrors === null) {
            vErrors = [err14];
          } else {
            vErrors.push(err14);
          }
          errors++;
        }
        if (data.tokensPerSecond === void 0) {
          const err15 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "tokensPerSecond" }, message: "must have required property 'tokensPerSecond'" };
          if (vErrors === null) {
            vErrors = [err15];
          } else {
            vErrors.push(err15);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!func2.call(schema12.properties, key0)) {
            const err16 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err16];
            } else {
              vErrors.push(err16);
            }
            errors++;
          }
        }
        if (data.stepCount !== void 0) {
          let data0 = data.stepCount;
          if (!(typeof data0 == "number" && (!(data0 % 1) && !isNaN(data0)) && isFinite(data0))) {
            const err17 = { instancePath: instancePath + "/stepCount", schemaPath: "#/properties/stepCount/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err17];
            } else {
              vErrors.push(err17);
            }
            errors++;
          }
          if (typeof data0 == "number" && isFinite(data0)) {
            if (data0 > 9007199254740991 || isNaN(data0)) {
              const err18 = { instancePath: instancePath + "/stepCount", schemaPath: "#/properties/stepCount/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err18];
              } else {
                vErrors.push(err18);
              }
              errors++;
            }
            if (data0 < 0 || isNaN(data0)) {
              const err19 = { instancePath: instancePath + "/stepCount", schemaPath: "#/properties/stepCount/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err19];
              } else {
                vErrors.push(err19);
              }
              errors++;
            }
          }
        }
        if (data.reportedCalls !== void 0) {
          let data1 = data.reportedCalls;
          if (!(typeof data1 == "number" && (!(data1 % 1) && !isNaN(data1)) && isFinite(data1))) {
            const err20 = { instancePath: instancePath + "/reportedCalls", schemaPath: "#/properties/reportedCalls/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err20];
            } else {
              vErrors.push(err20);
            }
            errors++;
          }
          if (typeof data1 == "number" && isFinite(data1)) {
            if (data1 > 9007199254740991 || isNaN(data1)) {
              const err21 = { instancePath: instancePath + "/reportedCalls", schemaPath: "#/properties/reportedCalls/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err21];
              } else {
                vErrors.push(err21);
              }
              errors++;
            }
            if (data1 < 0 || isNaN(data1)) {
              const err22 = { instancePath: instancePath + "/reportedCalls", schemaPath: "#/properties/reportedCalls/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err22];
              } else {
                vErrors.push(err22);
              }
              errors++;
            }
          }
        }
        if (data.missingCalls !== void 0) {
          let data2 = data.missingCalls;
          if (!(typeof data2 == "number" && (!(data2 % 1) && !isNaN(data2)) && isFinite(data2))) {
            const err23 = { instancePath: instancePath + "/missingCalls", schemaPath: "#/properties/missingCalls/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err23];
            } else {
              vErrors.push(err23);
            }
            errors++;
          }
          if (typeof data2 == "number" && isFinite(data2)) {
            if (data2 > 9007199254740991 || isNaN(data2)) {
              const err24 = { instancePath: instancePath + "/missingCalls", schemaPath: "#/properties/missingCalls/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err24];
              } else {
                vErrors.push(err24);
              }
              errors++;
            }
            if (data2 < 0 || isNaN(data2)) {
              const err25 = { instancePath: instancePath + "/missingCalls", schemaPath: "#/properties/missingCalls/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err25];
              } else {
                vErrors.push(err25);
              }
              errors++;
            }
          }
        }
        if (data.inputTokens !== void 0) {
          let data3 = data.inputTokens;
          if (!(typeof data3 == "number" && isFinite(data3)) && data3 !== null) {
            const err26 = { instancePath: instancePath + "/inputTokens", schemaPath: "#/properties/inputTokens/type", keyword: "type", params: { type: schema12.properties.inputTokens.type }, message: "must be number,null" };
            if (vErrors === null) {
              vErrors = [err26];
            } else {
              vErrors.push(err26);
            }
            errors++;
          }
        }
        if (data.outputTokens !== void 0) {
          let data4 = data.outputTokens;
          if (!(typeof data4 == "number" && isFinite(data4)) && data4 !== null) {
            const err27 = { instancePath: instancePath + "/outputTokens", schemaPath: "#/properties/outputTokens/type", keyword: "type", params: { type: schema12.properties.outputTokens.type }, message: "must be number,null" };
            if (vErrors === null) {
              vErrors = [err27];
            } else {
              vErrors.push(err27);
            }
            errors++;
          }
        }
        if (data.totalGenerationTokens !== void 0) {
          let data5 = data.totalGenerationTokens;
          const _errs13 = errors;
          let valid1 = false;
          const _errs14 = errors;
          if (!(typeof data5 == "number" && (!(data5 % 1) && !isNaN(data5)) && isFinite(data5))) {
            const err28 = { instancePath: instancePath + "/totalGenerationTokens", schemaPath: "#/definitions/CacheTokenCount/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err28];
            } else {
              vErrors.push(err28);
            }
            errors++;
          }
          if (typeof data5 == "number" && isFinite(data5)) {
            if (data5 > 9007199254740991 || isNaN(data5)) {
              const err29 = { instancePath: instancePath + "/totalGenerationTokens", schemaPath: "#/definitions/CacheTokenCount/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err29];
              } else {
                vErrors.push(err29);
              }
              errors++;
            }
            if (data5 < 0 || isNaN(data5)) {
              const err30 = { instancePath: instancePath + "/totalGenerationTokens", schemaPath: "#/definitions/CacheTokenCount/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err30];
              } else {
                vErrors.push(err30);
              }
              errors++;
            }
          }
          var _valid0 = _errs14 === errors;
          valid1 = valid1 || _valid0;
          if (!valid1) {
            const _errs17 = errors;
            if (data5 !== null) {
              const err31 = { instancePath: instancePath + "/totalGenerationTokens", schemaPath: "#/properties/totalGenerationTokens/anyOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
              if (vErrors === null) {
                vErrors = [err31];
              } else {
                vErrors.push(err31);
              }
              errors++;
            }
            var _valid0 = _errs17 === errors;
            valid1 = valid1 || _valid0;
          }
          if (!valid1) {
            const err32 = { instancePath: instancePath + "/totalGenerationTokens", schemaPath: "#/properties/totalGenerationTokens/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
            if (vErrors === null) {
              vErrors = [err32];
            } else {
              vErrors.push(err32);
            }
            errors++;
          } else {
            errors = _errs13;
            if (vErrors !== null) {
              if (_errs13) {
                vErrors.length = _errs13;
              } else {
                vErrors = null;
              }
            }
          }
        }
        if (data.reasoningTokens !== void 0) {
          let data6 = data.reasoningTokens;
          const _errs20 = errors;
          let valid3 = false;
          const _errs21 = errors;
          if (!(typeof data6 == "number" && (!(data6 % 1) && !isNaN(data6)) && isFinite(data6))) {
            const err33 = { instancePath: instancePath + "/reasoningTokens", schemaPath: "#/definitions/CacheTokenCount/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err33];
            } else {
              vErrors.push(err33);
            }
            errors++;
          }
          if (typeof data6 == "number" && isFinite(data6)) {
            if (data6 > 9007199254740991 || isNaN(data6)) {
              const err34 = { instancePath: instancePath + "/reasoningTokens", schemaPath: "#/definitions/CacheTokenCount/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err34];
              } else {
                vErrors.push(err34);
              }
              errors++;
            }
            if (data6 < 0 || isNaN(data6)) {
              const err35 = { instancePath: instancePath + "/reasoningTokens", schemaPath: "#/definitions/CacheTokenCount/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err35];
              } else {
                vErrors.push(err35);
              }
              errors++;
            }
          }
          var _valid1 = _errs21 === errors;
          valid3 = valid3 || _valid1;
          if (!valid3) {
            const _errs24 = errors;
            if (data6 !== null) {
              const err36 = { instancePath: instancePath + "/reasoningTokens", schemaPath: "#/properties/reasoningTokens/anyOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
              if (vErrors === null) {
                vErrors = [err36];
              } else {
                vErrors.push(err36);
              }
              errors++;
            }
            var _valid1 = _errs24 === errors;
            valid3 = valid3 || _valid1;
          }
          if (!valid3) {
            const err37 = { instancePath: instancePath + "/reasoningTokens", schemaPath: "#/properties/reasoningTokens/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
            if (vErrors === null) {
              vErrors = [err37];
            } else {
              vErrors.push(err37);
            }
            errors++;
          } else {
            errors = _errs20;
            if (vErrors !== null) {
              if (_errs20) {
                vErrors.length = _errs20;
              } else {
                vErrors = null;
              }
            }
          }
        }
        if (data.nonReasoningOutputTokens !== void 0) {
          let data7 = data.nonReasoningOutputTokens;
          const _errs27 = errors;
          let valid5 = false;
          const _errs28 = errors;
          if (!(typeof data7 == "number" && (!(data7 % 1) && !isNaN(data7)) && isFinite(data7))) {
            const err38 = { instancePath: instancePath + "/nonReasoningOutputTokens", schemaPath: "#/definitions/CacheTokenCount/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err38];
            } else {
              vErrors.push(err38);
            }
            errors++;
          }
          if (typeof data7 == "number" && isFinite(data7)) {
            if (data7 > 9007199254740991 || isNaN(data7)) {
              const err39 = { instancePath: instancePath + "/nonReasoningOutputTokens", schemaPath: "#/definitions/CacheTokenCount/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err39];
              } else {
                vErrors.push(err39);
              }
              errors++;
            }
            if (data7 < 0 || isNaN(data7)) {
              const err40 = { instancePath: instancePath + "/nonReasoningOutputTokens", schemaPath: "#/definitions/CacheTokenCount/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err40];
              } else {
                vErrors.push(err40);
              }
              errors++;
            }
          }
          var _valid2 = _errs28 === errors;
          valid5 = valid5 || _valid2;
          if (!valid5) {
            const _errs31 = errors;
            if (data7 !== null) {
              const err41 = { instancePath: instancePath + "/nonReasoningOutputTokens", schemaPath: "#/properties/nonReasoningOutputTokens/anyOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
              if (vErrors === null) {
                vErrors = [err41];
              } else {
                vErrors.push(err41);
              }
              errors++;
            }
            var _valid2 = _errs31 === errors;
            valid5 = valid5 || _valid2;
          }
          if (!valid5) {
            const err42 = { instancePath: instancePath + "/nonReasoningOutputTokens", schemaPath: "#/properties/nonReasoningOutputTokens/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
            if (vErrors === null) {
              vErrors = [err42];
            } else {
              vErrors.push(err42);
            }
            errors++;
          } else {
            errors = _errs27;
            if (vErrors !== null) {
              if (_errs27) {
                vErrors.length = _errs27;
              } else {
                vErrors = null;
              }
            }
          }
        }
        if (data.totalTokens !== void 0) {
          let data8 = data.totalTokens;
          const _errs34 = errors;
          let valid7 = false;
          const _errs35 = errors;
          if (!(typeof data8 == "number" && (!(data8 % 1) && !isNaN(data8)) && isFinite(data8))) {
            const err43 = { instancePath: instancePath + "/totalTokens", schemaPath: "#/definitions/CacheTokenCount/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err43];
            } else {
              vErrors.push(err43);
            }
            errors++;
          }
          if (typeof data8 == "number" && isFinite(data8)) {
            if (data8 > 9007199254740991 || isNaN(data8)) {
              const err44 = { instancePath: instancePath + "/totalTokens", schemaPath: "#/definitions/CacheTokenCount/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err44];
              } else {
                vErrors.push(err44);
              }
              errors++;
            }
            if (data8 < 0 || isNaN(data8)) {
              const err45 = { instancePath: instancePath + "/totalTokens", schemaPath: "#/definitions/CacheTokenCount/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err45];
              } else {
                vErrors.push(err45);
              }
              errors++;
            }
          }
          var _valid3 = _errs35 === errors;
          valid7 = valid7 || _valid3;
          if (!valid7) {
            const _errs38 = errors;
            if (data8 !== null) {
              const err46 = { instancePath: instancePath + "/totalTokens", schemaPath: "#/properties/totalTokens/anyOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
              if (vErrors === null) {
                vErrors = [err46];
              } else {
                vErrors.push(err46);
              }
              errors++;
            }
            var _valid3 = _errs38 === errors;
            valid7 = valid7 || _valid3;
          }
          if (!valid7) {
            const err47 = { instancePath: instancePath + "/totalTokens", schemaPath: "#/properties/totalTokens/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
            if (vErrors === null) {
              vErrors = [err47];
            } else {
              vErrors.push(err47);
            }
            errors++;
          } else {
            errors = _errs34;
            if (vErrors !== null) {
              if (_errs34) {
                vErrors.length = _errs34;
              } else {
                vErrors = null;
              }
            }
          }
        }
        if (data.coverage !== void 0) {
          let data9 = data.coverage;
          if (typeof data9 !== "string") {
            const err48 = { instancePath: instancePath + "/coverage", schemaPath: "#/definitions/MetricsCoverage/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err48];
            } else {
              vErrors.push(err48);
            }
            errors++;
          }
          if (!(data9 === "complete" || data9 === "partial" || data9 === "unavailable")) {
            const err49 = { instancePath: instancePath + "/coverage", schemaPath: "#/definitions/MetricsCoverage/enum", keyword: "enum", params: { allowedValues: schema17.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err49];
            } else {
              vErrors.push(err49);
            }
            errors++;
          }
        }
        if (data.cacheMeasuredCalls !== void 0) {
          let data10 = data.cacheMeasuredCalls;
          if (!(typeof data10 == "number" && (!(data10 % 1) && !isNaN(data10)) && isFinite(data10))) {
            const err50 = { instancePath: instancePath + "/cacheMeasuredCalls", schemaPath: "#/properties/cacheMeasuredCalls/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err50];
            } else {
              vErrors.push(err50);
            }
            errors++;
          }
          if (typeof data10 == "number" && isFinite(data10)) {
            if (data10 > 9007199254740991 || isNaN(data10)) {
              const err51 = { instancePath: instancePath + "/cacheMeasuredCalls", schemaPath: "#/properties/cacheMeasuredCalls/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err51];
              } else {
                vErrors.push(err51);
              }
              errors++;
            }
            if (data10 < 0 || isNaN(data10)) {
              const err52 = { instancePath: instancePath + "/cacheMeasuredCalls", schemaPath: "#/properties/cacheMeasuredCalls/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err52];
              } else {
                vErrors.push(err52);
              }
              errors++;
            }
          }
        }
        if (data.cacheExcludedCalls !== void 0) {
          let data11 = data.cacheExcludedCalls;
          if (!(typeof data11 == "number" && (!(data11 % 1) && !isNaN(data11)) && isFinite(data11))) {
            const err53 = { instancePath: instancePath + "/cacheExcludedCalls", schemaPath: "#/properties/cacheExcludedCalls/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err53];
            } else {
              vErrors.push(err53);
            }
            errors++;
          }
          if (typeof data11 == "number" && isFinite(data11)) {
            if (data11 > 9007199254740991 || isNaN(data11)) {
              const err54 = { instancePath: instancePath + "/cacheExcludedCalls", schemaPath: "#/properties/cacheExcludedCalls/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err54];
              } else {
                vErrors.push(err54);
              }
              errors++;
            }
            if (data11 < 0 || isNaN(data11)) {
              const err55 = { instancePath: instancePath + "/cacheExcludedCalls", schemaPath: "#/properties/cacheExcludedCalls/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err55];
              } else {
                vErrors.push(err55);
              }
              errors++;
            }
          }
        }
        if (data.cachedInputTokens !== void 0) {
          let data12 = data.cachedInputTokens;
          const _errs48 = errors;
          let valid10 = false;
          const _errs49 = errors;
          if (!(typeof data12 == "number" && (!(data12 % 1) && !isNaN(data12)) && isFinite(data12))) {
            const err56 = { instancePath: instancePath + "/cachedInputTokens", schemaPath: "#/definitions/CacheTokenCount/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err56];
            } else {
              vErrors.push(err56);
            }
            errors++;
          }
          if (typeof data12 == "number" && isFinite(data12)) {
            if (data12 > 9007199254740991 || isNaN(data12)) {
              const err57 = { instancePath: instancePath + "/cachedInputTokens", schemaPath: "#/definitions/CacheTokenCount/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err57];
              } else {
                vErrors.push(err57);
              }
              errors++;
            }
            if (data12 < 0 || isNaN(data12)) {
              const err58 = { instancePath: instancePath + "/cachedInputTokens", schemaPath: "#/definitions/CacheTokenCount/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err58];
              } else {
                vErrors.push(err58);
              }
              errors++;
            }
          }
          var _valid4 = _errs49 === errors;
          valid10 = valid10 || _valid4;
          if (!valid10) {
            const _errs52 = errors;
            if (data12 !== null) {
              const err59 = { instancePath: instancePath + "/cachedInputTokens", schemaPath: "#/properties/cachedInputTokens/anyOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
              if (vErrors === null) {
                vErrors = [err59];
              } else {
                vErrors.push(err59);
              }
              errors++;
            }
            var _valid4 = _errs52 === errors;
            valid10 = valid10 || _valid4;
          }
          if (!valid10) {
            const err60 = { instancePath: instancePath + "/cachedInputTokens", schemaPath: "#/properties/cachedInputTokens/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
            if (vErrors === null) {
              vErrors = [err60];
            } else {
              vErrors.push(err60);
            }
            errors++;
          } else {
            errors = _errs48;
            if (vErrors !== null) {
              if (_errs48) {
                vErrors.length = _errs48;
              } else {
                vErrors = null;
              }
            }
          }
        }
        if (data.cacheMeasuredInputTokens !== void 0) {
          let data13 = data.cacheMeasuredInputTokens;
          const _errs55 = errors;
          let valid12 = false;
          const _errs56 = errors;
          if (!(typeof data13 == "number" && (!(data13 % 1) && !isNaN(data13)) && isFinite(data13))) {
            const err61 = { instancePath: instancePath + "/cacheMeasuredInputTokens", schemaPath: "#/definitions/CacheTokenCount/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err61];
            } else {
              vErrors.push(err61);
            }
            errors++;
          }
          if (typeof data13 == "number" && isFinite(data13)) {
            if (data13 > 9007199254740991 || isNaN(data13)) {
              const err62 = { instancePath: instancePath + "/cacheMeasuredInputTokens", schemaPath: "#/definitions/CacheTokenCount/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err62];
              } else {
                vErrors.push(err62);
              }
              errors++;
            }
            if (data13 < 0 || isNaN(data13)) {
              const err63 = { instancePath: instancePath + "/cacheMeasuredInputTokens", schemaPath: "#/definitions/CacheTokenCount/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err63];
              } else {
                vErrors.push(err63);
              }
              errors++;
            }
          }
          var _valid5 = _errs56 === errors;
          valid12 = valid12 || _valid5;
          if (!valid12) {
            const _errs59 = errors;
            if (data13 !== null) {
              const err64 = { instancePath: instancePath + "/cacheMeasuredInputTokens", schemaPath: "#/properties/cacheMeasuredInputTokens/anyOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
              if (vErrors === null) {
                vErrors = [err64];
              } else {
                vErrors.push(err64);
              }
              errors++;
            }
            var _valid5 = _errs59 === errors;
            valid12 = valid12 || _valid5;
          }
          if (!valid12) {
            const err65 = { instancePath: instancePath + "/cacheMeasuredInputTokens", schemaPath: "#/properties/cacheMeasuredInputTokens/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
            if (vErrors === null) {
              vErrors = [err65];
            } else {
              vErrors.push(err65);
            }
            errors++;
          } else {
            errors = _errs55;
            if (vErrors !== null) {
              if (_errs55) {
                vErrors.length = _errs55;
              } else {
                vErrors = null;
              }
            }
          }
        }
        if (data.cacheHitRate !== void 0) {
          let data14 = data.cacheHitRate;
          if (!(typeof data14 == "number" && isFinite(data14)) && data14 !== null) {
            const err66 = { instancePath: instancePath + "/cacheHitRate", schemaPath: "#/properties/cacheHitRate/type", keyword: "type", params: { type: schema12.properties.cacheHitRate.type }, message: "must be number,null" };
            if (vErrors === null) {
              vErrors = [err66];
            } else {
              vErrors.push(err66);
            }
            errors++;
          }
        }
        if (data.throughputMeasuredCalls !== void 0) {
          let data15 = data.throughputMeasuredCalls;
          if (!(typeof data15 == "number" && (!(data15 % 1) && !isNaN(data15)) && isFinite(data15))) {
            const err67 = { instancePath: instancePath + "/throughputMeasuredCalls", schemaPath: "#/properties/throughputMeasuredCalls/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err67];
            } else {
              vErrors.push(err67);
            }
            errors++;
          }
          if (typeof data15 == "number" && isFinite(data15)) {
            if (data15 > 9007199254740991 || isNaN(data15)) {
              const err68 = { instancePath: instancePath + "/throughputMeasuredCalls", schemaPath: "#/properties/throughputMeasuredCalls/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err68];
              } else {
                vErrors.push(err68);
              }
              errors++;
            }
            if (data15 < 0 || isNaN(data15)) {
              const err69 = { instancePath: instancePath + "/throughputMeasuredCalls", schemaPath: "#/properties/throughputMeasuredCalls/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err69];
              } else {
                vErrors.push(err69);
              }
              errors++;
            }
          }
        }
        if (data.throughputExcludedCalls !== void 0) {
          let data16 = data.throughputExcludedCalls;
          if (!(typeof data16 == "number" && (!(data16 % 1) && !isNaN(data16)) && isFinite(data16))) {
            const err70 = { instancePath: instancePath + "/throughputExcludedCalls", schemaPath: "#/properties/throughputExcludedCalls/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err70];
            } else {
              vErrors.push(err70);
            }
            errors++;
          }
          if (typeof data16 == "number" && isFinite(data16)) {
            if (data16 > 9007199254740991 || isNaN(data16)) {
              const err71 = { instancePath: instancePath + "/throughputExcludedCalls", schemaPath: "#/properties/throughputExcludedCalls/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err71];
              } else {
                vErrors.push(err71);
              }
              errors++;
            }
            if (data16 < 0 || isNaN(data16)) {
              const err72 = { instancePath: instancePath + "/throughputExcludedCalls", schemaPath: "#/properties/throughputExcludedCalls/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
              if (vErrors === null) {
                vErrors = [err72];
              } else {
                vErrors.push(err72);
              }
              errors++;
            }
          }
        }
        if (data.tokensPerSecond !== void 0) {
          let data17 = data.tokensPerSecond;
          if (!(typeof data17 == "number" && isFinite(data17)) && data17 !== null) {
            const err73 = { instancePath: instancePath + "/tokensPerSecond", schemaPath: "#/properties/tokensPerSecond/type", keyword: "type", params: { type: schema12.properties.tokensPerSecond.type }, message: "must be number,null" };
            if (vErrors === null) {
              vErrors = [err73];
            } else {
              vErrors.push(err73);
            }
            errors++;
          }
        }
        if (data.goalId !== void 0) {
          let data18 = data.goalId;
          if (typeof data18 === "string") {
            if (!pattern0.test(data18)) {
              const err74 = { instancePath: instancePath + "/goalId", schemaPath: "#/properties/goalId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err74];
              } else {
                vErrors.push(err74);
              }
              errors++;
            }
          } else {
            const err75 = { instancePath: instancePath + "/goalId", schemaPath: "#/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err75];
            } else {
              vErrors.push(err75);
            }
            errors++;
          }
        }
        if (data.roundCount !== void 0) {
          let data19 = data.roundCount;
          if (!(typeof data19 == "number" && (!(data19 % 1) && !isNaN(data19)) && isFinite(data19))) {
            const err76 = { instancePath: instancePath + "/roundCount", schemaPath: "#/properties/roundCount/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err76];
            } else {
              vErrors.push(err76);
            }
            errors++;
          }
          if (typeof data19 == "number" && isFinite(data19)) {
            if (data19 > 9007199254740991 || isNaN(data19)) {
              const err77 = { instancePath: instancePath + "/roundCount", schemaPath: "#/properties/roundCount/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err77];
              } else {
                vErrors.push(err77);
              }
              errors++;
            }
          }
        }
        if (data.contextCapacity !== void 0) {
          let data20 = data.contextCapacity;
          const _errs74 = errors;
          let valid14 = false;
          const _errs75 = errors;
          if (data20 && typeof data20 == "object" && !Array.isArray(data20)) {
            if (data20.capacityTokens === void 0) {
              const err78 = { instancePath: instancePath + "/contextCapacity", schemaPath: "#/definitions/SessionMetricsContextCapacity/required", keyword: "required", params: { missingProperty: "capacityTokens" }, message: "must have required property 'capacityTokens'" };
              if (vErrors === null) {
                vErrors = [err78];
              } else {
                vErrors.push(err78);
              }
              errors++;
            }
            if (data20.source === void 0) {
              const err79 = { instancePath: instancePath + "/contextCapacity", schemaPath: "#/definitions/SessionMetricsContextCapacity/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
              if (vErrors === null) {
                vErrors = [err79];
              } else {
                vErrors.push(err79);
              }
              errors++;
            }
            for (const key1 in data20) {
              if (!(key1 === "capacityTokens" || key1 === "source")) {
                const err80 = { instancePath: instancePath + "/contextCapacity", schemaPath: "#/definitions/SessionMetricsContextCapacity/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err80];
                } else {
                  vErrors.push(err80);
                }
                errors++;
              }
            }
            if (data20.capacityTokens !== void 0) {
              let data21 = data20.capacityTokens;
              if (!(typeof data21 == "number" && (!(data21 % 1) && !isNaN(data21)) && isFinite(data21))) {
                const err81 = { instancePath: instancePath + "/contextCapacity/capacityTokens", schemaPath: "#/definitions/SessionMetricsContextCapacity/properties/capacityTokens/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                if (vErrors === null) {
                  vErrors = [err81];
                } else {
                  vErrors.push(err81);
                }
                errors++;
              }
              if (typeof data21 == "number" && isFinite(data21)) {
                if (data21 > 9007199254740991 || isNaN(data21)) {
                  const err82 = { instancePath: instancePath + "/contextCapacity/capacityTokens", schemaPath: "#/definitions/SessionMetricsContextCapacity/properties/capacityTokens/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                  if (vErrors === null) {
                    vErrors = [err82];
                  } else {
                    vErrors.push(err82);
                  }
                  errors++;
                }
                if (data21 < 1 || isNaN(data21)) {
                  const err83 = { instancePath: instancePath + "/contextCapacity/capacityTokens", schemaPath: "#/definitions/SessionMetricsContextCapacity/properties/capacityTokens/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
                  if (vErrors === null) {
                    vErrors = [err83];
                  } else {
                    vErrors.push(err83);
                  }
                  errors++;
                }
              }
            }
            if (data20.source !== void 0) {
              let data22 = data20.source;
              if (typeof data22 !== "string") {
                const err84 = { instancePath: instancePath + "/contextCapacity/source", schemaPath: "#/definitions/SessionMetricsContextCapacity/properties/source/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err84];
                } else {
                  vErrors.push(err84);
                }
                errors++;
              }
              if (!(data22 === "model" || data22 === "configured")) {
                const err85 = { instancePath: instancePath + "/contextCapacity/source", schemaPath: "#/definitions/SessionMetricsContextCapacity/properties/source/enum", keyword: "enum", params: { allowedValues: schema20.properties.source.enum }, message: "must be equal to one of the allowed values" };
                if (vErrors === null) {
                  vErrors = [err85];
                } else {
                  vErrors.push(err85);
                }
                errors++;
              }
            }
          } else {
            const err86 = { instancePath: instancePath + "/contextCapacity", schemaPath: "#/definitions/SessionMetricsContextCapacity/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err86];
            } else {
              vErrors.push(err86);
            }
            errors++;
          }
          var _valid6 = _errs75 === errors;
          valid14 = valid14 || _valid6;
          if (!valid14) {
            const _errs83 = errors;
            if (data20 !== null) {
              const err87 = { instancePath: instancePath + "/contextCapacity", schemaPath: "#/properties/contextCapacity/anyOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
              if (vErrors === null) {
                vErrors = [err87];
              } else {
                vErrors.push(err87);
              }
              errors++;
            }
            var _valid6 = _errs83 === errors;
            valid14 = valid14 || _valid6;
          }
          if (!valid14) {
            const err88 = { instancePath: instancePath + "/contextCapacity", schemaPath: "#/properties/contextCapacity/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
            if (vErrors === null) {
              vErrors = [err88];
            } else {
              vErrors.push(err88);
            }
            errors++;
          } else {
            errors = _errs74;
            if (vErrors !== null) {
              if (_errs74) {
                vErrors.length = _errs74;
              } else {
                vErrors = null;
              }
            }
          }
        }
        if (data.contextUsage !== void 0) {
          let data23 = data.contextUsage;
          const _errs86 = errors;
          let valid17 = false;
          const _errs87 = errors;
          if (data23 && typeof data23 == "object" && !Array.isArray(data23)) {
            if (data23.usedPercent === void 0) {
              const err89 = { instancePath: instancePath + "/contextUsage", schemaPath: "#/definitions/SessionMetricsContextUsage/required", keyword: "required", params: { missingProperty: "usedPercent" }, message: "must have required property 'usedPercent'" };
              if (vErrors === null) {
                vErrors = [err89];
              } else {
                vErrors.push(err89);
              }
              errors++;
            }
            if (data23.capacityTokens === void 0) {
              const err90 = { instancePath: instancePath + "/contextUsage", schemaPath: "#/definitions/SessionMetricsContextUsage/required", keyword: "required", params: { missingProperty: "capacityTokens" }, message: "must have required property 'capacityTokens'" };
              if (vErrors === null) {
                vErrors = [err90];
              } else {
                vErrors.push(err90);
              }
              errors++;
            }
            if (data23.source === void 0) {
              const err91 = { instancePath: instancePath + "/contextUsage", schemaPath: "#/definitions/SessionMetricsContextUsage/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
              if (vErrors === null) {
                vErrors = [err91];
              } else {
                vErrors.push(err91);
              }
              errors++;
            }
            if (data23.estimated === void 0) {
              const err92 = { instancePath: instancePath + "/contextUsage", schemaPath: "#/definitions/SessionMetricsContextUsage/required", keyword: "required", params: { missingProperty: "estimated" }, message: "must have required property 'estimated'" };
              if (vErrors === null) {
                vErrors = [err92];
              } else {
                vErrors.push(err92);
              }
              errors++;
            }
            for (const key2 in data23) {
              if (!(key2 === "usedPercent" || key2 === "capacityTokens" || key2 === "source" || key2 === "estimated")) {
                const err93 = { instancePath: instancePath + "/contextUsage", schemaPath: "#/definitions/SessionMetricsContextUsage/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err93];
                } else {
                  vErrors.push(err93);
                }
                errors++;
              }
            }
            if (data23.usedPercent !== void 0) {
              let data24 = data23.usedPercent;
              if (!(typeof data24 == "number" && isFinite(data24))) {
                const err94 = { instancePath: instancePath + "/contextUsage/usedPercent", schemaPath: "#/definitions/SessionMetricsContextUsage/properties/usedPercent/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err94];
                } else {
                  vErrors.push(err94);
                }
                errors++;
              }
            }
            if (data23.capacityTokens !== void 0) {
              let data25 = data23.capacityTokens;
              if (!(typeof data25 == "number" && isFinite(data25))) {
                const err95 = { instancePath: instancePath + "/contextUsage/capacityTokens", schemaPath: "#/definitions/SessionMetricsContextUsage/properties/capacityTokens/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err95];
                } else {
                  vErrors.push(err95);
                }
                errors++;
              }
            }
            if (data23.source !== void 0) {
              let data26 = data23.source;
              if (typeof data26 !== "string") {
                const err96 = { instancePath: instancePath + "/contextUsage/source", schemaPath: "#/definitions/SessionMetricsContextUsage/properties/source/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err96];
                } else {
                  vErrors.push(err96);
                }
                errors++;
              }
              if (!(data26 === "model" || data26 === "configured")) {
                const err97 = { instancePath: instancePath + "/contextUsage/source", schemaPath: "#/definitions/SessionMetricsContextUsage/properties/source/enum", keyword: "enum", params: { allowedValues: schema21.properties.source.enum }, message: "must be equal to one of the allowed values" };
                if (vErrors === null) {
                  vErrors = [err97];
                } else {
                  vErrors.push(err97);
                }
                errors++;
              }
            }
            if (data23.estimated !== void 0) {
              if (typeof data23.estimated !== "boolean") {
                const err98 = { instancePath: instancePath + "/contextUsage/estimated", schemaPath: "#/definitions/SessionMetricsContextUsage/properties/estimated/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                if (vErrors === null) {
                  vErrors = [err98];
                } else {
                  vErrors.push(err98);
                }
                errors++;
              }
            }
          } else {
            const err99 = { instancePath: instancePath + "/contextUsage", schemaPath: "#/definitions/SessionMetricsContextUsage/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err99];
            } else {
              vErrors.push(err99);
            }
            errors++;
          }
          var _valid7 = _errs87 === errors;
          valid17 = valid17 || _valid7;
          if (!valid17) {
            const _errs99 = errors;
            if (data23 !== null) {
              const err100 = { instancePath: instancePath + "/contextUsage", schemaPath: "#/properties/contextUsage/anyOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
              if (vErrors === null) {
                vErrors = [err100];
              } else {
                vErrors.push(err100);
              }
              errors++;
            }
            var _valid7 = _errs99 === errors;
            valid17 = valid17 || _valid7;
          }
          if (!valid17) {
            const err101 = { instancePath: instancePath + "/contextUsage", schemaPath: "#/properties/contextUsage/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
            if (vErrors === null) {
              vErrors = [err101];
            } else {
              vErrors.push(err101);
            }
            errors++;
          } else {
            errors = _errs86;
            if (vErrors !== null) {
              if (_errs86) {
                vErrors.length = _errs86;
              } else {
                vErrors = null;
              }
            }
          }
        }
        if (data.runs !== void 0) {
          let data28 = data.runs;
          if (Array.isArray(data28)) {
            const len0 = data28.length;
            for (let i0 = 0; i0 < len0; i0++) {
              if (!validate12(data28[i0], { instancePath: instancePath + "/runs/" + i0, parentData: data28, parentDataProperty: i0, rootData })) {
                vErrors = vErrors === null ? validate12.errors : vErrors.concat(validate12.errors);
                errors = vErrors.length;
              }
            }
          } else {
            const err102 = { instancePath: instancePath + "/runs", schemaPath: "#/properties/runs/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err102];
            } else {
              vErrors.push(err102);
            }
            errors++;
          }
        }
      } else {
        const err103 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err103];
        } else {
          vErrors.push(err103);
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
export default require_SessionMetricsSnapshot_validator();
