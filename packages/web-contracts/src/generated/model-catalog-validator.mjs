var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// BrowserModelCatalog-validator.cjs
var require_BrowserModelCatalog_validator = __commonJS({
  "BrowserModelCatalog-validator.cjs"(exports, module) {
    module.exports = validate10;
    module.exports.default = validate10;
    var schema14 = { "type": "string", "enum": ["provider_changed", "model_unavailable"], "description": "\u9ED8\u8BA4\u6A21\u578B\u63D0\u793A\u544A\u8B66\u5206\u7C7B\u3002" };
    var pattern0 = new RegExp("\\S", "u");
    var schema15 = { "type": "object", "properties": { "reasoningEfforts": { "type": "array", "items": { "$ref": "#/definitions/BrowserReasoningEffort" }, "description": "\u8BE5\u8FDE\u63A5\u4E0E\u6A21\u578B\u652F\u6301\u7684\u663E\u5F0F\u8BF7\u6C42\u6863\u4F4D\uFF0C\u7701\u7565\u65F6\u6CA1\u6709\u53EF\u9009\u6863\u4F4D\u3002" }, "id": { "type": "string", "pattern": "\\S" }, "displayName": { "type": "string", "pattern": "\\S" }, "availabilitySource": { "$ref": "#/definitions/BrowserModelAvailabilitySource" }, "metadataSource": { "$ref": "#/definitions/BrowserModelMetadataSource" }, "agentCapabilitiesConfirmed": { "type": "boolean", "description": "\u76EE\u5F55\u660E\u786E\u58F0\u660E\u652F\u6301\u6587\u672C\u751F\u6210\u4E0E\u5DE5\u5177\u8C03\u7528\uFF1B\u672A\u77E5\u4ECD\u53EF\u624B\u52A8\u9009\u62E9\uFF0C\u4F46\u4E0D\u7528\u4E8E\u9996\u4E2A\u8349\u7A3F\u9884\u9009\u3002" }, "selectable": { "type": "boolean" }, "contextWindowTokens": { "type": "integer", "maximum": 9007199254740991, "minimum": 1 }, "maxOutputTokens": { "type": "integer", "maximum": 9007199254740991, "minimum": 1 }, "reasoning": { "type": "boolean" }, "vision": { "type": "boolean" }, "unavailableReason": { "type": "string" } }, "required": ["id", "displayName", "availabilitySource", "metadataSource", "selectable"], "additionalProperties": false, "description": "\u5019\u9009\u6A21\u578B\u9879\u7684\u5C55\u793A\u5C5E\u6027\u3002" };
    var schema16 = { "type": "string", "enum": ["none", "low", "medium", "high", "xhigh", "max"], "description": "\u5355\u6B21 Run \u7684\u663E\u5F0F\u6A21\u578B\u63A8\u7406\u6863\u4F4D\uFF0C\u7701\u7565\u65F6\u7531\u8FDE\u63A5\u91C7\u7528\u4F9B\u5E94\u5546\u9ED8\u8BA4\u503C\u3002" };
    var schema17 = { "type": "string", "enum": ["live", "catalog", "configured"], "description": "\u6A21\u578B\u53EF\u7528\u6027\u6765\u6E90\u3002" };
    var schema18 = { "type": "string", "enum": ["live", "catalog", "execution", "configured", "mixed"], "description": "\u6A21\u578B\u5143\u6570\u636E\u6765\u6E90\u5206\u7C7B\u3002" };
    var func2 = Object.prototype.hasOwnProperty;
    function validate12(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.id === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.displayName === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "displayName" }, message: "must have required property 'displayName'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.availabilitySource === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "availabilitySource" }, message: "must have required property 'availabilitySource'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.metadataSource === void 0) {
          const err3 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "metadataSource" }, message: "must have required property 'metadataSource'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        if (data.selectable === void 0) {
          const err4 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "selectable" }, message: "must have required property 'selectable'" };
          if (vErrors === null) {
            vErrors = [err4];
          } else {
            vErrors.push(err4);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!func2.call(schema15.properties, key0)) {
            const err5 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
        if (data.reasoningEfforts !== void 0) {
          let data0 = data.reasoningEfforts;
          if (Array.isArray(data0)) {
            const len0 = data0.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data1 = data0[i0];
              if (typeof data1 !== "string") {
                const err6 = { instancePath: instancePath + "/reasoningEfforts/" + i0, schemaPath: "#/definitions/BrowserReasoningEffort/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err6];
                } else {
                  vErrors.push(err6);
                }
                errors++;
              }
              if (!(data1 === "none" || data1 === "low" || data1 === "medium" || data1 === "high" || data1 === "xhigh" || data1 === "max")) {
                const err7 = { instancePath: instancePath + "/reasoningEfforts/" + i0, schemaPath: "#/definitions/BrowserReasoningEffort/enum", keyword: "enum", params: { allowedValues: schema16.enum }, message: "must be equal to one of the allowed values" };
                if (vErrors === null) {
                  vErrors = [err7];
                } else {
                  vErrors.push(err7);
                }
                errors++;
              }
            }
          } else {
            const err8 = { instancePath: instancePath + "/reasoningEfforts", schemaPath: "#/properties/reasoningEfforts/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
        }
        if (data.id !== void 0) {
          let data2 = data.id;
          if (typeof data2 === "string") {
            if (!pattern0.test(data2)) {
              const err9 = { instancePath: instancePath + "/id", schemaPath: "#/properties/id/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err9];
              } else {
                vErrors.push(err9);
              }
              errors++;
            }
          } else {
            const err10 = { instancePath: instancePath + "/id", schemaPath: "#/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err10];
            } else {
              vErrors.push(err10);
            }
            errors++;
          }
        }
        if (data.displayName !== void 0) {
          let data3 = data.displayName;
          if (typeof data3 === "string") {
            if (!pattern0.test(data3)) {
              const err11 = { instancePath: instancePath + "/displayName", schemaPath: "#/properties/displayName/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err11];
              } else {
                vErrors.push(err11);
              }
              errors++;
            }
          } else {
            const err12 = { instancePath: instancePath + "/displayName", schemaPath: "#/properties/displayName/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err12];
            } else {
              vErrors.push(err12);
            }
            errors++;
          }
        }
        if (data.availabilitySource !== void 0) {
          let data4 = data.availabilitySource;
          if (typeof data4 !== "string") {
            const err13 = { instancePath: instancePath + "/availabilitySource", schemaPath: "#/definitions/BrowserModelAvailabilitySource/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err13];
            } else {
              vErrors.push(err13);
            }
            errors++;
          }
          if (!(data4 === "live" || data4 === "catalog" || data4 === "configured")) {
            const err14 = { instancePath: instancePath + "/availabilitySource", schemaPath: "#/definitions/BrowserModelAvailabilitySource/enum", keyword: "enum", params: { allowedValues: schema17.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err14];
            } else {
              vErrors.push(err14);
            }
            errors++;
          }
        }
        if (data.metadataSource !== void 0) {
          let data5 = data.metadataSource;
          if (typeof data5 !== "string") {
            const err15 = { instancePath: instancePath + "/metadataSource", schemaPath: "#/definitions/BrowserModelMetadataSource/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err15];
            } else {
              vErrors.push(err15);
            }
            errors++;
          }
          if (!(data5 === "live" || data5 === "catalog" || data5 === "execution" || data5 === "configured" || data5 === "mixed")) {
            const err16 = { instancePath: instancePath + "/metadataSource", schemaPath: "#/definitions/BrowserModelMetadataSource/enum", keyword: "enum", params: { allowedValues: schema18.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err16];
            } else {
              vErrors.push(err16);
            }
            errors++;
          }
        }
        if (data.agentCapabilitiesConfirmed !== void 0) {
          if (typeof data.agentCapabilitiesConfirmed !== "boolean") {
            const err17 = { instancePath: instancePath + "/agentCapabilitiesConfirmed", schemaPath: "#/properties/agentCapabilitiesConfirmed/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
            if (vErrors === null) {
              vErrors = [err17];
            } else {
              vErrors.push(err17);
            }
            errors++;
          }
        }
        if (data.selectable !== void 0) {
          if (typeof data.selectable !== "boolean") {
            const err18 = { instancePath: instancePath + "/selectable", schemaPath: "#/properties/selectable/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
            if (vErrors === null) {
              vErrors = [err18];
            } else {
              vErrors.push(err18);
            }
            errors++;
          }
        }
        if (data.contextWindowTokens !== void 0) {
          let data8 = data.contextWindowTokens;
          if (!(typeof data8 == "number" && (!(data8 % 1) && !isNaN(data8)) && isFinite(data8))) {
            const err19 = { instancePath: instancePath + "/contextWindowTokens", schemaPath: "#/properties/contextWindowTokens/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err19];
            } else {
              vErrors.push(err19);
            }
            errors++;
          }
          if (typeof data8 == "number" && isFinite(data8)) {
            if (data8 > 9007199254740991 || isNaN(data8)) {
              const err20 = { instancePath: instancePath + "/contextWindowTokens", schemaPath: "#/properties/contextWindowTokens/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err20];
              } else {
                vErrors.push(err20);
              }
              errors++;
            }
            if (data8 < 1 || isNaN(data8)) {
              const err21 = { instancePath: instancePath + "/contextWindowTokens", schemaPath: "#/properties/contextWindowTokens/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
              if (vErrors === null) {
                vErrors = [err21];
              } else {
                vErrors.push(err21);
              }
              errors++;
            }
          }
        }
        if (data.maxOutputTokens !== void 0) {
          let data9 = data.maxOutputTokens;
          if (!(typeof data9 == "number" && (!(data9 % 1) && !isNaN(data9)) && isFinite(data9))) {
            const err22 = { instancePath: instancePath + "/maxOutputTokens", schemaPath: "#/properties/maxOutputTokens/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
            if (vErrors === null) {
              vErrors = [err22];
            } else {
              vErrors.push(err22);
            }
            errors++;
          }
          if (typeof data9 == "number" && isFinite(data9)) {
            if (data9 > 9007199254740991 || isNaN(data9)) {
              const err23 = { instancePath: instancePath + "/maxOutputTokens", schemaPath: "#/properties/maxOutputTokens/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
              if (vErrors === null) {
                vErrors = [err23];
              } else {
                vErrors.push(err23);
              }
              errors++;
            }
            if (data9 < 1 || isNaN(data9)) {
              const err24 = { instancePath: instancePath + "/maxOutputTokens", schemaPath: "#/properties/maxOutputTokens/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
              if (vErrors === null) {
                vErrors = [err24];
              } else {
                vErrors.push(err24);
              }
              errors++;
            }
          }
        }
        if (data.reasoning !== void 0) {
          if (typeof data.reasoning !== "boolean") {
            const err25 = { instancePath: instancePath + "/reasoning", schemaPath: "#/properties/reasoning/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
            if (vErrors === null) {
              vErrors = [err25];
            } else {
              vErrors.push(err25);
            }
            errors++;
          }
        }
        if (data.vision !== void 0) {
          if (typeof data.vision !== "boolean") {
            const err26 = { instancePath: instancePath + "/vision", schemaPath: "#/properties/vision/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
            if (vErrors === null) {
              vErrors = [err26];
            } else {
              vErrors.push(err26);
            }
            errors++;
          }
        }
        if (data.unavailableReason !== void 0) {
          if (typeof data.unavailableReason !== "string") {
            const err27 = { instancePath: instancePath + "/unavailableReason", schemaPath: "#/properties/unavailableReason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err27];
            } else {
              vErrors.push(err27);
            }
            errors++;
          }
        }
      } else {
        const err28 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err28];
        } else {
          vErrors.push(err28);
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
        if (data.provider === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "provider" }, message: "must have required property 'provider'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.currentModelId === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "currentModelId" }, message: "must have required property 'currentModelId'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.models === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "models" }, message: "must have required property 'models'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "provider" || key0 === "name" || key0 === "sources" || key0 === "currentModelId" || key0 === "defaultModelNotice" || key0 === "models")) {
            const err3 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
        }
        if (data.provider !== void 0) {
          let data0 = data.provider;
          if (typeof data0 === "string") {
            if (!pattern0.test(data0)) {
              const err4 = { instancePath: instancePath + "/provider", schemaPath: "#/properties/provider/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err4];
              } else {
                vErrors.push(err4);
              }
              errors++;
            }
          } else {
            const err5 = { instancePath: instancePath + "/provider", schemaPath: "#/properties/provider/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
        if (data.name !== void 0) {
          let data1 = data.name;
          if (typeof data1 === "string") {
            if (!pattern0.test(data1)) {
              const err6 = { instancePath: instancePath + "/name", schemaPath: "#/properties/name/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err6];
              } else {
                vErrors.push(err6);
              }
              errors++;
            }
          } else {
            const err7 = { instancePath: instancePath + "/name", schemaPath: "#/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
        }
        if (data.sources !== void 0) {
          let data2 = data.sources;
          if (Array.isArray(data2)) {
            const len0 = data2.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data3 = data2[i0];
              if (data3 && typeof data3 == "object" && !Array.isArray(data3)) {
                if (data3.kind === void 0) {
                  const err8 = { instancePath: instancePath + "/sources/" + i0, schemaPath: "#/definitions/BrowserModelSourceRef/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                  if (vErrors === null) {
                    vErrors = [err8];
                  } else {
                    vErrors.push(err8);
                  }
                  errors++;
                }
                if (data3.label === void 0) {
                  const err9 = { instancePath: instancePath + "/sources/" + i0, schemaPath: "#/definitions/BrowserModelSourceRef/required", keyword: "required", params: { missingProperty: "label" }, message: "must have required property 'label'" };
                  if (vErrors === null) {
                    vErrors = [err9];
                  } else {
                    vErrors.push(err9);
                  }
                  errors++;
                }
                if (data3.active === void 0) {
                  const err10 = { instancePath: instancePath + "/sources/" + i0, schemaPath: "#/definitions/BrowserModelSourceRef/required", keyword: "required", params: { missingProperty: "active" }, message: "must have required property 'active'" };
                  if (vErrors === null) {
                    vErrors = [err10];
                  } else {
                    vErrors.push(err10);
                  }
                  errors++;
                }
                for (const key1 in data3) {
                  if (!(key1 === "name" || key1 === "kind" || key1 === "label" || key1 === "active")) {
                    const err11 = { instancePath: instancePath + "/sources/" + i0, schemaPath: "#/definitions/BrowserModelSourceRef/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err11];
                    } else {
                      vErrors.push(err11);
                    }
                    errors++;
                  }
                }
                if (data3.name !== void 0) {
                  let data4 = data3.name;
                  if (typeof data4 === "string") {
                    if (!pattern0.test(data4)) {
                      const err12 = { instancePath: instancePath + "/sources/" + i0 + "/name", schemaPath: "#/definitions/BrowserModelSourceRef/properties/name/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err12];
                      } else {
                        vErrors.push(err12);
                      }
                      errors++;
                    }
                  } else {
                    const err13 = { instancePath: instancePath + "/sources/" + i0 + "/name", schemaPath: "#/definitions/BrowserModelSourceRef/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err13];
                    } else {
                      vErrors.push(err13);
                    }
                    errors++;
                  }
                }
                if (data3.kind !== void 0) {
                  if (typeof data3.kind !== "string") {
                    const err14 = { instancePath: instancePath + "/sources/" + i0 + "/kind", schemaPath: "#/definitions/BrowserModelSourceRef/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err14];
                    } else {
                      vErrors.push(err14);
                    }
                    errors++;
                  }
                }
                if (data3.label !== void 0) {
                  if (typeof data3.label !== "string") {
                    const err15 = { instancePath: instancePath + "/sources/" + i0 + "/label", schemaPath: "#/definitions/BrowserModelSourceRef/properties/label/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err15];
                    } else {
                      vErrors.push(err15);
                    }
                    errors++;
                  }
                }
                if (data3.active !== void 0) {
                  if (typeof data3.active !== "boolean") {
                    const err16 = { instancePath: instancePath + "/sources/" + i0 + "/active", schemaPath: "#/definitions/BrowserModelSourceRef/properties/active/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                    if (vErrors === null) {
                      vErrors = [err16];
                    } else {
                      vErrors.push(err16);
                    }
                    errors++;
                  }
                }
              } else {
                const err17 = { instancePath: instancePath + "/sources/" + i0, schemaPath: "#/definitions/BrowserModelSourceRef/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err17];
                } else {
                  vErrors.push(err17);
                }
                errors++;
              }
            }
          } else {
            const err18 = { instancePath: instancePath + "/sources", schemaPath: "#/properties/sources/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err18];
            } else {
              vErrors.push(err18);
            }
            errors++;
          }
        }
        if (data.currentModelId !== void 0) {
          let data8 = data.currentModelId;
          if (typeof data8 === "string") {
            if (!pattern0.test(data8)) {
              const err19 = { instancePath: instancePath + "/currentModelId", schemaPath: "#/properties/currentModelId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err19];
              } else {
                vErrors.push(err19);
              }
              errors++;
            }
          } else {
            const err20 = { instancePath: instancePath + "/currentModelId", schemaPath: "#/properties/currentModelId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err20];
            } else {
              vErrors.push(err20);
            }
            errors++;
          }
        }
        if (data.defaultModelNotice !== void 0) {
          let data9 = data.defaultModelNotice;
          if (typeof data9 !== "string") {
            const err21 = { instancePath: instancePath + "/defaultModelNotice", schemaPath: "#/definitions/BrowserModelCatalogNotice/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err21];
            } else {
              vErrors.push(err21);
            }
            errors++;
          }
          if (!(data9 === "provider_changed" || data9 === "model_unavailable")) {
            const err22 = { instancePath: instancePath + "/defaultModelNotice", schemaPath: "#/definitions/BrowserModelCatalogNotice/enum", keyword: "enum", params: { allowedValues: schema14.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err22];
            } else {
              vErrors.push(err22);
            }
            errors++;
          }
        }
        if (data.models !== void 0) {
          let data10 = data.models;
          if (Array.isArray(data10)) {
            const len1 = data10.length;
            for (let i1 = 0; i1 < len1; i1++) {
              if (!validate12(data10[i1], { instancePath: instancePath + "/models/" + i1, parentData: data10, parentDataProperty: i1, rootData })) {
                vErrors = vErrors === null ? validate12.errors : vErrors.concat(validate12.errors);
                errors = vErrors.length;
              }
            }
          } else {
            const err23 = { instancePath: instancePath + "/models", schemaPath: "#/properties/models/type", keyword: "type", params: { type: "array" }, message: "must be array" };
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
export default require_BrowserModelCatalog_validator();
