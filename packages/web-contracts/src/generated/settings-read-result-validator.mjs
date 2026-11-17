var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// BrowserSettingsReadResult-validator.cjs
var require_BrowserSettingsReadResult_validator = __commonJS({
  "BrowserSettingsReadResult-validator.cjs"(exports, module) {
    module.exports = validate10;
    module.exports.default = validate10;
    var schema20 = { "type": "string", "enum": ["settings_conflict", "settings_invalid", "settings_path_not_writable", "settings_unavailable"], "description": "\u8BBE\u7F6E\u8BFB\u5199\u7684\u7A33\u5B9A\u5931\u8D25\u5206\u7C7B\u3002" };
    var pattern0 = new RegExp("^[0-9a-f]{64}$", "u");
    var pattern1 = new RegExp("\\S", "u");
    var schema16 = { "type": "object", "properties": { "id": { "type": "string", "pattern": "\\S" }, "displayName": { "type": "string", "pattern": "\\S" }, "contextWindowTokens": { "type": "number", "maximum": 9007199254740991, "minimum": 1 }, "maxOutputTokens": { "type": "number", "maximum": 9007199254740991, "minimum": 1 }, "reasoning": { "type": "boolean" }, "vision": { "type": "boolean" }, "tools": { "type": "boolean" }, "supportsRequiredToolChoice": { "type": "boolean" }, "nativeStructuredOutput": { "type": "boolean" } }, "required": ["id", "displayName", "contextWindowTokens"], "additionalProperties": false, "description": "\u8BBE\u7F6E\u6587\u4EF6\u4E2D\u58F0\u660E\u7684\u6A21\u578B\u4E8B\u5B9E\u3002" };
    var func2 = Object.prototype.hasOwnProperty;
    function validate13(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.family === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "family" }, message: "must have required property 'family'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.name === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.hasApiKey === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "hasApiKey" }, message: "must have required property 'hasApiKey'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.apiKeyMask === void 0) {
          const err3 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "apiKeyMask" }, message: "must have required property 'apiKeyMask'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        if (data.models === void 0) {
          const err4 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "models" }, message: "must have required property 'models'" };
          if (vErrors === null) {
            vErrors = [err4];
          } else {
            vErrors.push(err4);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "family" || key0 === "name" || key0 === "baseURL" || key0 === "hasApiKey" || key0 === "apiKeyMask" || key0 === "models")) {
            const err5 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
        if (data.family !== void 0) {
          let data0 = data.family;
          if (typeof data0 === "string") {
            if (!pattern1.test(data0)) {
              const err6 = { instancePath: instancePath + "/family", schemaPath: "#/properties/family/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err6];
              } else {
                vErrors.push(err6);
              }
              errors++;
            }
          } else {
            const err7 = { instancePath: instancePath + "/family", schemaPath: "#/properties/family/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
        }
        if (data.name !== void 0) {
          let data1 = data.name;
          if (typeof data1 === "string") {
            if (!pattern1.test(data1)) {
              const err8 = { instancePath: instancePath + "/name", schemaPath: "#/properties/name/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err8];
              } else {
                vErrors.push(err8);
              }
              errors++;
            }
          } else {
            const err9 = { instancePath: instancePath + "/name", schemaPath: "#/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err9];
            } else {
              vErrors.push(err9);
            }
            errors++;
          }
        }
        if (data.baseURL !== void 0) {
          let data2 = data.baseURL;
          if (typeof data2 === "string") {
            if (!pattern1.test(data2)) {
              const err10 = { instancePath: instancePath + "/baseURL", schemaPath: "#/properties/baseURL/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err10];
              } else {
                vErrors.push(err10);
              }
              errors++;
            }
          } else {
            const err11 = { instancePath: instancePath + "/baseURL", schemaPath: "#/properties/baseURL/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err11];
            } else {
              vErrors.push(err11);
            }
            errors++;
          }
        }
        if (data.hasApiKey !== void 0) {
          if (typeof data.hasApiKey !== "boolean") {
            const err12 = { instancePath: instancePath + "/hasApiKey", schemaPath: "#/properties/hasApiKey/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
            if (vErrors === null) {
              vErrors = [err12];
            } else {
              vErrors.push(err12);
            }
            errors++;
          }
        }
        if (data.apiKeyMask !== void 0) {
          if (typeof data.apiKeyMask !== "string") {
            const err13 = { instancePath: instancePath + "/apiKeyMask", schemaPath: "#/properties/apiKeyMask/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err13];
            } else {
              vErrors.push(err13);
            }
            errors++;
          }
        }
        if (data.models !== void 0) {
          let data5 = data.models;
          if (Array.isArray(data5)) {
            const len0 = data5.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data6 = data5[i0];
              if (data6 && typeof data6 == "object" && !Array.isArray(data6)) {
                if (data6.id === void 0) {
                  const err14 = { instancePath: instancePath + "/models/" + i0, schemaPath: "#/definitions/BrowserSettingsModel/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                  if (vErrors === null) {
                    vErrors = [err14];
                  } else {
                    vErrors.push(err14);
                  }
                  errors++;
                }
                if (data6.displayName === void 0) {
                  const err15 = { instancePath: instancePath + "/models/" + i0, schemaPath: "#/definitions/BrowserSettingsModel/required", keyword: "required", params: { missingProperty: "displayName" }, message: "must have required property 'displayName'" };
                  if (vErrors === null) {
                    vErrors = [err15];
                  } else {
                    vErrors.push(err15);
                  }
                  errors++;
                }
                if (data6.contextWindowTokens === void 0) {
                  const err16 = { instancePath: instancePath + "/models/" + i0, schemaPath: "#/definitions/BrowserSettingsModel/required", keyword: "required", params: { missingProperty: "contextWindowTokens" }, message: "must have required property 'contextWindowTokens'" };
                  if (vErrors === null) {
                    vErrors = [err16];
                  } else {
                    vErrors.push(err16);
                  }
                  errors++;
                }
                for (const key1 in data6) {
                  if (!func2.call(schema16.properties, key1)) {
                    const err17 = { instancePath: instancePath + "/models/" + i0, schemaPath: "#/definitions/BrowserSettingsModel/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err17];
                    } else {
                      vErrors.push(err17);
                    }
                    errors++;
                  }
                }
                if (data6.id !== void 0) {
                  let data7 = data6.id;
                  if (typeof data7 === "string") {
                    if (!pattern1.test(data7)) {
                      const err18 = { instancePath: instancePath + "/models/" + i0 + "/id", schemaPath: "#/definitions/BrowserSettingsModel/properties/id/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err18];
                      } else {
                        vErrors.push(err18);
                      }
                      errors++;
                    }
                  } else {
                    const err19 = { instancePath: instancePath + "/models/" + i0 + "/id", schemaPath: "#/definitions/BrowserSettingsModel/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err19];
                    } else {
                      vErrors.push(err19);
                    }
                    errors++;
                  }
                }
                if (data6.displayName !== void 0) {
                  let data8 = data6.displayName;
                  if (typeof data8 === "string") {
                    if (!pattern1.test(data8)) {
                      const err20 = { instancePath: instancePath + "/models/" + i0 + "/displayName", schemaPath: "#/definitions/BrowserSettingsModel/properties/displayName/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err20];
                      } else {
                        vErrors.push(err20);
                      }
                      errors++;
                    }
                  } else {
                    const err21 = { instancePath: instancePath + "/models/" + i0 + "/displayName", schemaPath: "#/definitions/BrowserSettingsModel/properties/displayName/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err21];
                    } else {
                      vErrors.push(err21);
                    }
                    errors++;
                  }
                }
                if (data6.contextWindowTokens !== void 0) {
                  let data9 = data6.contextWindowTokens;
                  if (typeof data9 == "number" && isFinite(data9)) {
                    if (data9 > 9007199254740991 || isNaN(data9)) {
                      const err22 = { instancePath: instancePath + "/models/" + i0 + "/contextWindowTokens", schemaPath: "#/definitions/BrowserSettingsModel/properties/contextWindowTokens/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                      if (vErrors === null) {
                        vErrors = [err22];
                      } else {
                        vErrors.push(err22);
                      }
                      errors++;
                    }
                    if (data9 < 1 || isNaN(data9)) {
                      const err23 = { instancePath: instancePath + "/models/" + i0 + "/contextWindowTokens", schemaPath: "#/definitions/BrowserSettingsModel/properties/contextWindowTokens/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
                      if (vErrors === null) {
                        vErrors = [err23];
                      } else {
                        vErrors.push(err23);
                      }
                      errors++;
                    }
                  } else {
                    const err24 = { instancePath: instancePath + "/models/" + i0 + "/contextWindowTokens", schemaPath: "#/definitions/BrowserSettingsModel/properties/contextWindowTokens/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err24];
                    } else {
                      vErrors.push(err24);
                    }
                    errors++;
                  }
                }
                if (data6.maxOutputTokens !== void 0) {
                  let data10 = data6.maxOutputTokens;
                  if (typeof data10 == "number" && isFinite(data10)) {
                    if (data10 > 9007199254740991 || isNaN(data10)) {
                      const err25 = { instancePath: instancePath + "/models/" + i0 + "/maxOutputTokens", schemaPath: "#/definitions/BrowserSettingsModel/properties/maxOutputTokens/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                      if (vErrors === null) {
                        vErrors = [err25];
                      } else {
                        vErrors.push(err25);
                      }
                      errors++;
                    }
                    if (data10 < 1 || isNaN(data10)) {
                      const err26 = { instancePath: instancePath + "/models/" + i0 + "/maxOutputTokens", schemaPath: "#/definitions/BrowserSettingsModel/properties/maxOutputTokens/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
                      if (vErrors === null) {
                        vErrors = [err26];
                      } else {
                        vErrors.push(err26);
                      }
                      errors++;
                    }
                  } else {
                    const err27 = { instancePath: instancePath + "/models/" + i0 + "/maxOutputTokens", schemaPath: "#/definitions/BrowserSettingsModel/properties/maxOutputTokens/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err27];
                    } else {
                      vErrors.push(err27);
                    }
                    errors++;
                  }
                }
                if (data6.reasoning !== void 0) {
                  if (typeof data6.reasoning !== "boolean") {
                    const err28 = { instancePath: instancePath + "/models/" + i0 + "/reasoning", schemaPath: "#/definitions/BrowserSettingsModel/properties/reasoning/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                    if (vErrors === null) {
                      vErrors = [err28];
                    } else {
                      vErrors.push(err28);
                    }
                    errors++;
                  }
                }
                if (data6.vision !== void 0) {
                  if (typeof data6.vision !== "boolean") {
                    const err29 = { instancePath: instancePath + "/models/" + i0 + "/vision", schemaPath: "#/definitions/BrowserSettingsModel/properties/vision/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                    if (vErrors === null) {
                      vErrors = [err29];
                    } else {
                      vErrors.push(err29);
                    }
                    errors++;
                  }
                }
                if (data6.tools !== void 0) {
                  if (typeof data6.tools !== "boolean") {
                    const err30 = { instancePath: instancePath + "/models/" + i0 + "/tools", schemaPath: "#/definitions/BrowserSettingsModel/properties/tools/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                    if (vErrors === null) {
                      vErrors = [err30];
                    } else {
                      vErrors.push(err30);
                    }
                    errors++;
                  }
                }
                if (data6.supportsRequiredToolChoice !== void 0) {
                  if (typeof data6.supportsRequiredToolChoice !== "boolean") {
                    const err31 = { instancePath: instancePath + "/models/" + i0 + "/supportsRequiredToolChoice", schemaPath: "#/definitions/BrowserSettingsModel/properties/supportsRequiredToolChoice/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                    if (vErrors === null) {
                      vErrors = [err31];
                    } else {
                      vErrors.push(err31);
                    }
                    errors++;
                  }
                }
                if (data6.nativeStructuredOutput !== void 0) {
                  if (typeof data6.nativeStructuredOutput !== "boolean") {
                    const err32 = { instancePath: instancePath + "/models/" + i0 + "/nativeStructuredOutput", schemaPath: "#/definitions/BrowserSettingsModel/properties/nativeStructuredOutput/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                    if (vErrors === null) {
                      vErrors = [err32];
                    } else {
                      vErrors.push(err32);
                    }
                    errors++;
                  }
                }
              } else {
                const err33 = { instancePath: instancePath + "/models/" + i0, schemaPath: "#/definitions/BrowserSettingsModel/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err33];
                } else {
                  vErrors.push(err33);
                }
                errors++;
              }
            }
          } else {
            const err34 = { instancePath: instancePath + "/models", schemaPath: "#/properties/models/type", keyword: "type", params: { type: "array" }, message: "must be array" };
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
      validate13.errors = vErrors;
      return errors === 0;
    }
    function validate12(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.version === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "version" }, message: "must have required property 'version'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.providers === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "providers" }, message: "must have required property 'providers'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.diagnostics === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "diagnostics" }, message: "must have required property 'diagnostics'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "version" || key0 === "providers" || key0 === "selection" || key0 === "gepa" || key0 === "context" || key0 === "executionMode" || key0 === "workspaceRoot" || key0 === "diagnostics")) {
            const err3 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
        }
        if (data.version !== void 0) {
          let data0 = data.version;
          if (data0 && typeof data0 == "object" && !Array.isArray(data0)) {
            if (data0.mtimeMs === void 0) {
              const err4 = { instancePath: instancePath + "/version", schemaPath: "#/definitions/BrowserSettingsVersion/required", keyword: "required", params: { missingProperty: "mtimeMs" }, message: "must have required property 'mtimeMs'" };
              if (vErrors === null) {
                vErrors = [err4];
              } else {
                vErrors.push(err4);
              }
              errors++;
            }
            if (data0.sha256 === void 0) {
              const err5 = { instancePath: instancePath + "/version", schemaPath: "#/definitions/BrowserSettingsVersion/required", keyword: "required", params: { missingProperty: "sha256" }, message: "must have required property 'sha256'" };
              if (vErrors === null) {
                vErrors = [err5];
              } else {
                vErrors.push(err5);
              }
              errors++;
            }
            for (const key1 in data0) {
              if (!(key1 === "mtimeMs" || key1 === "sha256")) {
                const err6 = { instancePath: instancePath + "/version", schemaPath: "#/definitions/BrowserSettingsVersion/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err6];
                } else {
                  vErrors.push(err6);
                }
                errors++;
              }
            }
            if (data0.mtimeMs !== void 0) {
              let data1 = data0.mtimeMs;
              if (!(typeof data1 == "number" && isFinite(data1))) {
                const err7 = { instancePath: instancePath + "/version/mtimeMs", schemaPath: "#/definitions/BrowserSettingsVersion/properties/mtimeMs/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err7];
                } else {
                  vErrors.push(err7);
                }
                errors++;
              }
            }
            if (data0.sha256 !== void 0) {
              let data2 = data0.sha256;
              if (typeof data2 === "string") {
                if (!pattern0.test(data2)) {
                  const err8 = { instancePath: instancePath + "/version/sha256", schemaPath: "#/definitions/BrowserSettingsVersion/properties/sha256/pattern", keyword: "pattern", params: { pattern: "^[0-9a-f]{64}$" }, message: 'must match pattern "^[0-9a-f]{64}$"' };
                  if (vErrors === null) {
                    vErrors = [err8];
                  } else {
                    vErrors.push(err8);
                  }
                  errors++;
                }
              } else {
                const err9 = { instancePath: instancePath + "/version/sha256", schemaPath: "#/definitions/BrowserSettingsVersion/properties/sha256/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err9];
                } else {
                  vErrors.push(err9);
                }
                errors++;
              }
            }
          } else {
            const err10 = { instancePath: instancePath + "/version", schemaPath: "#/definitions/BrowserSettingsVersion/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err10];
            } else {
              vErrors.push(err10);
            }
            errors++;
          }
        }
        if (data.providers !== void 0) {
          let data3 = data.providers;
          if (Array.isArray(data3)) {
            const len0 = data3.length;
            for (let i0 = 0; i0 < len0; i0++) {
              if (!validate13(data3[i0], { instancePath: instancePath + "/providers/" + i0, parentData: data3, parentDataProperty: i0, rootData })) {
                vErrors = vErrors === null ? validate13.errors : vErrors.concat(validate13.errors);
                errors = vErrors.length;
              }
            }
          } else {
            const err11 = { instancePath: instancePath + "/providers", schemaPath: "#/properties/providers/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err11];
            } else {
              vErrors.push(err11);
            }
            errors++;
          }
        }
        if (data.selection !== void 0) {
          let data5 = data.selection;
          if (data5 && typeof data5 == "object" && !Array.isArray(data5)) {
            if (data5.family === void 0) {
              const err12 = { instancePath: instancePath + "/selection", schemaPath: "#/definitions/BrowserSettingsSelection/required", keyword: "required", params: { missingProperty: "family" }, message: "must have required property 'family'" };
              if (vErrors === null) {
                vErrors = [err12];
              } else {
                vErrors.push(err12);
              }
              errors++;
            }
            if (data5.name === void 0) {
              const err13 = { instancePath: instancePath + "/selection", schemaPath: "#/definitions/BrowserSettingsSelection/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
              if (vErrors === null) {
                vErrors = [err13];
              } else {
                vErrors.push(err13);
              }
              errors++;
            }
            if (data5.model === void 0) {
              const err14 = { instancePath: instancePath + "/selection", schemaPath: "#/definitions/BrowserSettingsSelection/required", keyword: "required", params: { missingProperty: "model" }, message: "must have required property 'model'" };
              if (vErrors === null) {
                vErrors = [err14];
              } else {
                vErrors.push(err14);
              }
              errors++;
            }
            for (const key2 in data5) {
              if (!(key2 === "family" || key2 === "name" || key2 === "model")) {
                const err15 = { instancePath: instancePath + "/selection", schemaPath: "#/definitions/BrowserSettingsSelection/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err15];
                } else {
                  vErrors.push(err15);
                }
                errors++;
              }
            }
            if (data5.family !== void 0) {
              let data6 = data5.family;
              if (typeof data6 === "string") {
                if (!pattern1.test(data6)) {
                  const err16 = { instancePath: instancePath + "/selection/family", schemaPath: "#/definitions/BrowserSettingsSelection/properties/family/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                  if (vErrors === null) {
                    vErrors = [err16];
                  } else {
                    vErrors.push(err16);
                  }
                  errors++;
                }
              } else {
                const err17 = { instancePath: instancePath + "/selection/family", schemaPath: "#/definitions/BrowserSettingsSelection/properties/family/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err17];
                } else {
                  vErrors.push(err17);
                }
                errors++;
              }
            }
            if (data5.name !== void 0) {
              let data7 = data5.name;
              if (typeof data7 === "string") {
                if (!pattern1.test(data7)) {
                  const err18 = { instancePath: instancePath + "/selection/name", schemaPath: "#/definitions/BrowserSettingsSelection/properties/name/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                  if (vErrors === null) {
                    vErrors = [err18];
                  } else {
                    vErrors.push(err18);
                  }
                  errors++;
                }
              } else {
                const err19 = { instancePath: instancePath + "/selection/name", schemaPath: "#/definitions/BrowserSettingsSelection/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err19];
                } else {
                  vErrors.push(err19);
                }
                errors++;
              }
            }
            if (data5.model !== void 0) {
              let data8 = data5.model;
              if (typeof data8 === "string") {
                if (!pattern1.test(data8)) {
                  const err20 = { instancePath: instancePath + "/selection/model", schemaPath: "#/definitions/BrowserSettingsSelection/properties/model/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                  if (vErrors === null) {
                    vErrors = [err20];
                  } else {
                    vErrors.push(err20);
                  }
                  errors++;
                }
              } else {
                const err21 = { instancePath: instancePath + "/selection/model", schemaPath: "#/definitions/BrowserSettingsSelection/properties/model/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err21];
                } else {
                  vErrors.push(err21);
                }
                errors++;
              }
            }
          } else {
            const err22 = { instancePath: instancePath + "/selection", schemaPath: "#/definitions/BrowserSettingsSelection/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err22];
            } else {
              vErrors.push(err22);
            }
            errors++;
          }
        }
        if (data.gepa !== void 0) {
          let data9 = data.gepa;
          if (data9 && typeof data9 == "object" && !Array.isArray(data9)) {
            for (const key3 in data9) {
              if (!(key3 === "reflection")) {
                const err23 = { instancePath: instancePath + "/gepa", schemaPath: "#/properties/gepa/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err23];
                } else {
                  vErrors.push(err23);
                }
                errors++;
              }
            }
            if (data9.reflection !== void 0) {
              let data10 = data9.reflection;
              if (data10 && typeof data10 == "object" && !Array.isArray(data10)) {
                if (data10.family === void 0) {
                  const err24 = { instancePath: instancePath + "/gepa/reflection", schemaPath: "#/definitions/BrowserSettingsSelection/required", keyword: "required", params: { missingProperty: "family" }, message: "must have required property 'family'" };
                  if (vErrors === null) {
                    vErrors = [err24];
                  } else {
                    vErrors.push(err24);
                  }
                  errors++;
                }
                if (data10.name === void 0) {
                  const err25 = { instancePath: instancePath + "/gepa/reflection", schemaPath: "#/definitions/BrowserSettingsSelection/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                  if (vErrors === null) {
                    vErrors = [err25];
                  } else {
                    vErrors.push(err25);
                  }
                  errors++;
                }
                if (data10.model === void 0) {
                  const err26 = { instancePath: instancePath + "/gepa/reflection", schemaPath: "#/definitions/BrowserSettingsSelection/required", keyword: "required", params: { missingProperty: "model" }, message: "must have required property 'model'" };
                  if (vErrors === null) {
                    vErrors = [err26];
                  } else {
                    vErrors.push(err26);
                  }
                  errors++;
                }
                for (const key4 in data10) {
                  if (!(key4 === "family" || key4 === "name" || key4 === "model")) {
                    const err27 = { instancePath: instancePath + "/gepa/reflection", schemaPath: "#/definitions/BrowserSettingsSelection/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key4 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err27];
                    } else {
                      vErrors.push(err27);
                    }
                    errors++;
                  }
                }
                if (data10.family !== void 0) {
                  let data11 = data10.family;
                  if (typeof data11 === "string") {
                    if (!pattern1.test(data11)) {
                      const err28 = { instancePath: instancePath + "/gepa/reflection/family", schemaPath: "#/definitions/BrowserSettingsSelection/properties/family/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err28];
                      } else {
                        vErrors.push(err28);
                      }
                      errors++;
                    }
                  } else {
                    const err29 = { instancePath: instancePath + "/gepa/reflection/family", schemaPath: "#/definitions/BrowserSettingsSelection/properties/family/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err29];
                    } else {
                      vErrors.push(err29);
                    }
                    errors++;
                  }
                }
                if (data10.name !== void 0) {
                  let data12 = data10.name;
                  if (typeof data12 === "string") {
                    if (!pattern1.test(data12)) {
                      const err30 = { instancePath: instancePath + "/gepa/reflection/name", schemaPath: "#/definitions/BrowserSettingsSelection/properties/name/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err30];
                      } else {
                        vErrors.push(err30);
                      }
                      errors++;
                    }
                  } else {
                    const err31 = { instancePath: instancePath + "/gepa/reflection/name", schemaPath: "#/definitions/BrowserSettingsSelection/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err31];
                    } else {
                      vErrors.push(err31);
                    }
                    errors++;
                  }
                }
                if (data10.model !== void 0) {
                  let data13 = data10.model;
                  if (typeof data13 === "string") {
                    if (!pattern1.test(data13)) {
                      const err32 = { instancePath: instancePath + "/gepa/reflection/model", schemaPath: "#/definitions/BrowserSettingsSelection/properties/model/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err32];
                      } else {
                        vErrors.push(err32);
                      }
                      errors++;
                    }
                  } else {
                    const err33 = { instancePath: instancePath + "/gepa/reflection/model", schemaPath: "#/definitions/BrowserSettingsSelection/properties/model/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err33];
                    } else {
                      vErrors.push(err33);
                    }
                    errors++;
                  }
                }
              } else {
                const err34 = { instancePath: instancePath + "/gepa/reflection", schemaPath: "#/definitions/BrowserSettingsSelection/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err34];
                } else {
                  vErrors.push(err34);
                }
                errors++;
              }
            }
          } else {
            const err35 = { instancePath: instancePath + "/gepa", schemaPath: "#/properties/gepa/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err35];
            } else {
              vErrors.push(err35);
            }
            errors++;
          }
        }
        if (data.context !== void 0) {
          let data14 = data.context;
          if (data14 && typeof data14 == "object" && !Array.isArray(data14)) {
            for (const key5 in data14) {
              if (!(key5 === "epochLimitTokens" || key5 === "compactThresholdPercent")) {
                const err36 = { instancePath: instancePath + "/context", schemaPath: "#/properties/context/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key5 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err36];
                } else {
                  vErrors.push(err36);
                }
                errors++;
              }
            }
            if (data14.epochLimitTokens !== void 0) {
              let data15 = data14.epochLimitTokens;
              if (!(typeof data15 == "number" && isFinite(data15))) {
                const err37 = { instancePath: instancePath + "/context/epochLimitTokens", schemaPath: "#/properties/context/properties/epochLimitTokens/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err37];
                } else {
                  vErrors.push(err37);
                }
                errors++;
              }
            }
            if (data14.compactThresholdPercent !== void 0) {
              let data16 = data14.compactThresholdPercent;
              if (!(typeof data16 == "number" && isFinite(data16))) {
                const err38 = { instancePath: instancePath + "/context/compactThresholdPercent", schemaPath: "#/properties/context/properties/compactThresholdPercent/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err38];
                } else {
                  vErrors.push(err38);
                }
                errors++;
              }
            }
          } else {
            const err39 = { instancePath: instancePath + "/context", schemaPath: "#/properties/context/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err39];
            } else {
              vErrors.push(err39);
            }
            errors++;
          }
        }
        if (data.executionMode !== void 0) {
          let data17 = data.executionMode;
          if (typeof data17 === "string") {
            if (!pattern1.test(data17)) {
              const err40 = { instancePath: instancePath + "/executionMode", schemaPath: "#/properties/executionMode/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err40];
              } else {
                vErrors.push(err40);
              }
              errors++;
            }
          } else {
            const err41 = { instancePath: instancePath + "/executionMode", schemaPath: "#/properties/executionMode/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err41];
            } else {
              vErrors.push(err41);
            }
            errors++;
          }
        }
        if (data.workspaceRoot !== void 0) {
          let data18 = data.workspaceRoot;
          if (typeof data18 === "string") {
            if (!pattern1.test(data18)) {
              const err42 = { instancePath: instancePath + "/workspaceRoot", schemaPath: "#/properties/workspaceRoot/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err42];
              } else {
                vErrors.push(err42);
              }
              errors++;
            }
          } else {
            const err43 = { instancePath: instancePath + "/workspaceRoot", schemaPath: "#/properties/workspaceRoot/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err43];
            } else {
              vErrors.push(err43);
            }
            errors++;
          }
        }
        if (data.diagnostics !== void 0) {
          let data19 = data.diagnostics;
          if (Array.isArray(data19)) {
            const len1 = data19.length;
            for (let i1 = 0; i1 < len1; i1++) {
              let data20 = data19[i1];
              if (data20 && typeof data20 == "object" && !Array.isArray(data20)) {
                if (data20.path === void 0) {
                  const err44 = { instancePath: instancePath + "/diagnostics/" + i1, schemaPath: "#/definitions/BrowserSettingsDiagnostic/required", keyword: "required", params: { missingProperty: "path" }, message: "must have required property 'path'" };
                  if (vErrors === null) {
                    vErrors = [err44];
                  } else {
                    vErrors.push(err44);
                  }
                  errors++;
                }
                if (data20.message === void 0) {
                  const err45 = { instancePath: instancePath + "/diagnostics/" + i1, schemaPath: "#/definitions/BrowserSettingsDiagnostic/required", keyword: "required", params: { missingProperty: "message" }, message: "must have required property 'message'" };
                  if (vErrors === null) {
                    vErrors = [err45];
                  } else {
                    vErrors.push(err45);
                  }
                  errors++;
                }
                for (const key6 in data20) {
                  if (!(key6 === "path" || key6 === "message")) {
                    const err46 = { instancePath: instancePath + "/diagnostics/" + i1, schemaPath: "#/definitions/BrowserSettingsDiagnostic/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key6 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err46];
                    } else {
                      vErrors.push(err46);
                    }
                    errors++;
                  }
                }
                if (data20.path !== void 0) {
                  let data21 = data20.path;
                  if (typeof data21 === "string") {
                    if (!pattern1.test(data21)) {
                      const err47 = { instancePath: instancePath + "/diagnostics/" + i1 + "/path", schemaPath: "#/definitions/BrowserSettingsDiagnostic/properties/path/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err47];
                      } else {
                        vErrors.push(err47);
                      }
                      errors++;
                    }
                  } else {
                    const err48 = { instancePath: instancePath + "/diagnostics/" + i1 + "/path", schemaPath: "#/definitions/BrowserSettingsDiagnostic/properties/path/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err48];
                    } else {
                      vErrors.push(err48);
                    }
                    errors++;
                  }
                }
                if (data20.message !== void 0) {
                  let data22 = data20.message;
                  if (typeof data22 === "string") {
                    if (!pattern1.test(data22)) {
                      const err49 = { instancePath: instancePath + "/diagnostics/" + i1 + "/message", schemaPath: "#/definitions/BrowserSettingsDiagnostic/properties/message/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err49];
                      } else {
                        vErrors.push(err49);
                      }
                      errors++;
                    }
                  } else {
                    const err50 = { instancePath: instancePath + "/diagnostics/" + i1 + "/message", schemaPath: "#/definitions/BrowserSettingsDiagnostic/properties/message/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err50];
                    } else {
                      vErrors.push(err50);
                    }
                    errors++;
                  }
                }
              } else {
                const err51 = { instancePath: instancePath + "/diagnostics/" + i1, schemaPath: "#/definitions/BrowserSettingsDiagnostic/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err51];
                } else {
                  vErrors.push(err51);
                }
                errors++;
              }
            }
          } else {
            const err52 = { instancePath: instancePath + "/diagnostics", schemaPath: "#/properties/diagnostics/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err52];
            } else {
              vErrors.push(err52);
            }
            errors++;
          }
        }
      } else {
        const err53 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err53];
        } else {
          vErrors.push(err53);
        }
        errors++;
      }
      validate12.errors = vErrors;
      return errors === 0;
    }
    function validate11(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      const _errs0 = errors;
      let valid0 = false;
      const _errs1 = errors;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.ok === void 0) {
          const err0 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "ok" }, message: "must have required property 'ok'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.settings === void 0) {
          const err1 = { instancePath, schemaPath: "#/anyOf/0/required", keyword: "required", params: { missingProperty: "settings" }, message: "must have required property 'settings'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "ok" || key0 === "settings")) {
            const err2 = { instancePath, schemaPath: "#/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
        }
        if (data.ok !== void 0) {
          let data0 = data.ok;
          if (typeof data0 !== "boolean") {
            const err3 = { instancePath: instancePath + "/ok", schemaPath: "#/anyOf/0/properties/ok/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
          if (true !== data0) {
            const err4 = { instancePath: instancePath + "/ok", schemaPath: "#/anyOf/0/properties/ok/const", keyword: "const", params: { allowedValue: true }, message: "must be equal to constant" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
        }
        if (data.settings !== void 0) {
          if (!validate12(data.settings, { instancePath: instancePath + "/settings", parentData: data, parentDataProperty: "settings", rootData })) {
            vErrors = vErrors === null ? validate12.errors : vErrors.concat(validate12.errors);
            errors = vErrors.length;
          }
        }
      } else {
        const err5 = { instancePath, schemaPath: "#/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err5];
        } else {
          vErrors.push(err5);
        }
        errors++;
      }
      var _valid0 = _errs1 === errors;
      valid0 = valid0 || _valid0;
      if (!valid0) {
        const _errs7 = errors;
        if (data && typeof data == "object" && !Array.isArray(data)) {
          if (data.ok === void 0) {
            const err6 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "ok" }, message: "must have required property 'ok'" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
          if (data.error === void 0) {
            const err7 = { instancePath, schemaPath: "#/anyOf/1/required", keyword: "required", params: { missingProperty: "error" }, message: "must have required property 'error'" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
          for (const key1 in data) {
            if (!(key1 === "ok" || key1 === "error")) {
              const err8 = { instancePath, schemaPath: "#/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
              if (vErrors === null) {
                vErrors = [err8];
              } else {
                vErrors.push(err8);
              }
              errors++;
            }
          }
          if (data.ok !== void 0) {
            let data2 = data.ok;
            if (typeof data2 !== "boolean") {
              const err9 = { instancePath: instancePath + "/ok", schemaPath: "#/anyOf/1/properties/ok/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
              if (vErrors === null) {
                vErrors = [err9];
              } else {
                vErrors.push(err9);
              }
              errors++;
            }
            if (false !== data2) {
              const err10 = { instancePath: instancePath + "/ok", schemaPath: "#/anyOf/1/properties/ok/const", keyword: "const", params: { allowedValue: false }, message: "must be equal to constant" };
              if (vErrors === null) {
                vErrors = [err10];
              } else {
                vErrors.push(err10);
              }
              errors++;
            }
          }
          if (data.error !== void 0) {
            let data3 = data.error;
            if (typeof data3 !== "string") {
              const err11 = { instancePath: instancePath + "/error", schemaPath: "#/definitions/BrowserSettingsError/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err11];
              } else {
                vErrors.push(err11);
              }
              errors++;
            }
            if (!(data3 === "settings_conflict" || data3 === "settings_invalid" || data3 === "settings_path_not_writable" || data3 === "settings_unavailable")) {
              const err12 = { instancePath: instancePath + "/error", schemaPath: "#/definitions/BrowserSettingsError/enum", keyword: "enum", params: { allowedValues: schema20.enum }, message: "must be equal to one of the allowed values" };
              if (vErrors === null) {
                vErrors = [err12];
              } else {
                vErrors.push(err12);
              }
              errors++;
            }
          }
        } else {
          const err13 = { instancePath, schemaPath: "#/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err13];
          } else {
            vErrors.push(err13);
          }
          errors++;
        }
        var _valid0 = _errs7 === errors;
        valid0 = valid0 || _valid0;
      }
      if (!valid0) {
        const err14 = { instancePath, schemaPath: "#/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
        if (vErrors === null) {
          vErrors = [err14];
        } else {
          vErrors.push(err14);
        }
        errors++;
      } else {
        errors = _errs0;
        if (vErrors !== null) {
          if (_errs0) {
            vErrors.length = _errs0;
          } else {
            vErrors = null;
          }
        }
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
export default require_BrowserSettingsReadResult_validator();
