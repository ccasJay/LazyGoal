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

// BrowserCreateSessionCommand-validator.cjs
var require_BrowserCreateSessionCommand_validator = __commonJS({
  "BrowserCreateSessionCommand-validator.cjs"(exports, module) {
    module.exports = validate10;
    module.exports.default = validate10;
    var schema12 = { "type": "object", "properties": { "goalMode": { "type": "string", "enum": ["harness", "supergoal"], "description": "\u4EC5\u521B\u5EFA\u65F6\u8BBE\u7F6E\uFF1B\u7701\u7565\u4E3A\u666E\u901A Harness\u3002" }, "textAttachments": { "type": "array", "items": { "$ref": "#/definitions/BrowserTextAttachment" }, "description": "\u53D1\u9001\u65F6\u968F\u9996\u6761\u6D88\u606F\u63D0\u4EA4\u7684\u5916\u90E8\u6587\u4EF6\u5FEB\u7167\uFF1B\u65B0\u5EFA Goal \u5C1A\u65E0\u6587\u4EF6\u5F15\u7528\u4F5C\u7528\u57DF\u3002", "maxItems": 4 }, "skillSelection": { "anyOf": [{ "$ref": "#/definitions/BrowserSkillSelection" }, { "type": "null" }] }, "reasoningEffort": { "$ref": "#/definitions/BrowserReasoningEffort", "description": "\u9996\u4E2A Run \u7684\u63A8\u7406\u6863\u4F4D\uFF0C\u987B\u7531\u6240\u9009\u6A21\u578B\u58F0\u660E\u652F\u6301\u3002" }, "goalId": { "type": "string", "pattern": "\\S" }, "inputId": { "type": "string", "pattern": "\\S" }, "intent": { "type": "string", "pattern": "\\S" }, "modelId": { "type": "string", "description": "\u9996\u4E2A Run \u7684\u6A21\u578B ID\uFF1B\u7701\u7565\u65F6\u4F7F\u7528\u5F53\u524D\u521B\u5EFA\u9ED8\u8BA4\u503C\u3002", "pattern": "\\S" }, "name": { "type": "string", "description": "\u5DF2\u4FDD\u5B58\u7684\u8FDE\u63A5\u540D\uFF1B\u63D0\u4F9B\u65F6\u987B\u540C\u65F6\u6307\u5B9A `modelId`\u3002", "pattern": "\\S", "maxLength": 128 } }, "required": ["goalId", "inputId", "intent"], "additionalProperties": false, "description": "\u521B\u5EFA Session \u5E76\u4E3A\u9996\u4E2A Run \u7ED1\u5B9A\u6A21\u578B\u3002" };
    var schema15 = { "type": "string", "enum": ["none", "low", "medium", "high", "xhigh", "max"], "description": "\u5355\u6B21 Run \u7684\u663E\u5F0F\u6A21\u578B\u63A8\u7406\u6863\u4F4D\uFF0C\u7701\u7565\u65F6\u7531\u8FDE\u63A5\u91C7\u7528\u4F9B\u5E94\u5546\u9ED8\u8BA4\u503C\u3002" };
    var func2 = Object.prototype.hasOwnProperty;
    var func3 = require_ucs2length().default;
    var pattern0 = new RegExp("^[A-Za-z0-9_-]{1,256}$", "u");
    var pattern1 = new RegExp("\\S", "u");
    var pattern5 = new RegExp("^[0-9a-f]{64}$", "u");
    var pattern6 = new RegExp("^(?:global|project):(?=[a-z0-9-]{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$", "u");
    function validate11(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.goalId === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "goalId" }, message: "must have required property 'goalId'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.inputId === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "inputId" }, message: "must have required property 'inputId'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.intent === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "intent" }, message: "must have required property 'intent'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!func2.call(schema12.properties, key0)) {
            const err3 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
        }
        if (data.goalMode !== void 0) {
          let data0 = data.goalMode;
          if (typeof data0 !== "string") {
            const err4 = { instancePath: instancePath + "/goalMode", schemaPath: "#/properties/goalMode/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
          if (!(data0 === "harness" || data0 === "supergoal")) {
            const err5 = { instancePath: instancePath + "/goalMode", schemaPath: "#/properties/goalMode/enum", keyword: "enum", params: { allowedValues: schema12.properties.goalMode.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
        if (data.textAttachments !== void 0) {
          let data1 = data.textAttachments;
          if (Array.isArray(data1)) {
            if (data1.length > 4) {
              const err6 = { instancePath: instancePath + "/textAttachments", schemaPath: "#/properties/textAttachments/maxItems", keyword: "maxItems", params: { limit: 4 }, message: "must NOT have more than 4 items" };
              if (vErrors === null) {
                vErrors = [err6];
              } else {
                vErrors.push(err6);
              }
              errors++;
            }
            const len0 = data1.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data2 = data1[i0];
              const _errs8 = errors;
              let valid4 = false;
              const _errs9 = errors;
              if (data2 && typeof data2 == "object" && !Array.isArray(data2)) {
                if (data2.kind === void 0) {
                  const err7 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                  if (vErrors === null) {
                    vErrors = [err7];
                  } else {
                    vErrors.push(err7);
                  }
                  errors++;
                }
                if (data2.runId === void 0) {
                  const err8 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/required", keyword: "required", params: { missingProperty: "runId" }, message: "must have required property 'runId'" };
                  if (vErrors === null) {
                    vErrors = [err8];
                  } else {
                    vErrors.push(err8);
                  }
                  errors++;
                }
                if (data2.sequence === void 0) {
                  const err9 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/required", keyword: "required", params: { missingProperty: "sequence" }, message: "must have required property 'sequence'" };
                  if (vErrors === null) {
                    vErrors = [err9];
                  } else {
                    vErrors.push(err9);
                  }
                  errors++;
                }
                for (const key1 in data2) {
                  if (!(key1 === "kind" || key1 === "runId" || key1 === "sequence")) {
                    const err10 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err10];
                    } else {
                      vErrors.push(err10);
                    }
                    errors++;
                  }
                }
                if (data2.kind !== void 0) {
                  let data3 = data2.kind;
                  if (typeof data3 !== "string") {
                    const err11 = { instancePath: instancePath + "/textAttachments/" + i0 + "/kind", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err11];
                    } else {
                      vErrors.push(err11);
                    }
                    errors++;
                  }
                  if ("architecture-implementation" !== data3) {
                    const err12 = { instancePath: instancePath + "/textAttachments/" + i0 + "/kind", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/properties/kind/const", keyword: "const", params: { allowedValue: "architecture-implementation" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err12];
                    } else {
                      vErrors.push(err12);
                    }
                    errors++;
                  }
                }
                if (data2.runId !== void 0) {
                  let data4 = data2.runId;
                  if (typeof data4 === "string") {
                    if (!pattern0.test(data4)) {
                      const err13 = { instancePath: instancePath + "/textAttachments/" + i0 + "/runId", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/properties/runId/pattern", keyword: "pattern", params: { pattern: "^[A-Za-z0-9_-]{1,256}$" }, message: 'must match pattern "^[A-Za-z0-9_-]{1,256}$"' };
                      if (vErrors === null) {
                        vErrors = [err13];
                      } else {
                        vErrors.push(err13);
                      }
                      errors++;
                    }
                  } else {
                    const err14 = { instancePath: instancePath + "/textAttachments/" + i0 + "/runId", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/properties/runId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err14];
                    } else {
                      vErrors.push(err14);
                    }
                    errors++;
                  }
                }
                if (data2.sequence !== void 0) {
                  let data5 = data2.sequence;
                  if (!(typeof data5 == "number" && (!(data5 % 1) && !isNaN(data5)) && isFinite(data5))) {
                    const err15 = { instancePath: instancePath + "/textAttachments/" + i0 + "/sequence", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/properties/sequence/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
                    if (vErrors === null) {
                      vErrors = [err15];
                    } else {
                      vErrors.push(err15);
                    }
                    errors++;
                  }
                  if (typeof data5 == "number" && isFinite(data5)) {
                    if (data5 > 9007199254740991 || isNaN(data5)) {
                      const err16 = { instancePath: instancePath + "/textAttachments/" + i0 + "/sequence", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/properties/sequence/maximum", keyword: "maximum", params: { comparison: "<=", limit: 9007199254740991 }, message: "must be <= 9007199254740991" };
                      if (vErrors === null) {
                        vErrors = [err16];
                      } else {
                        vErrors.push(err16);
                      }
                      errors++;
                    }
                    if (data5 < 1 || isNaN(data5)) {
                      const err17 = { instancePath: instancePath + "/textAttachments/" + i0 + "/sequence", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/properties/sequence/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
                      if (vErrors === null) {
                        vErrors = [err17];
                      } else {
                        vErrors.push(err17);
                      }
                      errors++;
                    }
                  }
                }
              } else {
                const err18 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err18];
                } else {
                  vErrors.push(err18);
                }
                errors++;
              }
              var _valid0 = _errs9 === errors;
              valid4 = valid4 || _valid0;
              if (!valid4) {
                const _errs18 = errors;
                if (data2 && typeof data2 == "object" && !Array.isArray(data2)) {
                  if (data2.kind === void 0) {
                    const err19 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                    if (vErrors === null) {
                      vErrors = [err19];
                    } else {
                      vErrors.push(err19);
                    }
                    errors++;
                  }
                  if (data2.reference === void 0) {
                    const err20 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/required", keyword: "required", params: { missingProperty: "reference" }, message: "must have required property 'reference'" };
                    if (vErrors === null) {
                      vErrors = [err20];
                    } else {
                      vErrors.push(err20);
                    }
                    errors++;
                  }
                  for (const key2 in data2) {
                    if (!(key2 === "kind" || key2 === "reference" || key2 === "propose")) {
                      const err21 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err21];
                      } else {
                        vErrors.push(err21);
                      }
                      errors++;
                    }
                  }
                  if (data2.kind !== void 0) {
                    let data6 = data2.kind;
                    if (typeof data6 !== "string") {
                      const err22 = { instancePath: instancePath + "/textAttachments/" + i0 + "/kind", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err22];
                      } else {
                        vErrors.push(err22);
                      }
                      errors++;
                    }
                    if ("architecture" !== data6) {
                      const err23 = { instancePath: instancePath + "/textAttachments/" + i0 + "/kind", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/kind/const", keyword: "const", params: { allowedValue: "architecture" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err23];
                      } else {
                        vErrors.push(err23);
                      }
                      errors++;
                    }
                  }
                  if (data2.reference !== void 0) {
                    let data7 = data2.reference;
                    if (typeof data7 === "string") {
                      if (func3(data7) > 2048) {
                        const err24 = { instancePath: instancePath + "/textAttachments/" + i0 + "/reference", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/reference/maxLength", keyword: "maxLength", params: { limit: 2048 }, message: "must NOT have more than 2048 characters" };
                        if (vErrors === null) {
                          vErrors = [err24];
                        } else {
                          vErrors.push(err24);
                        }
                        errors++;
                      }
                      if (func3(data7) < 1) {
                        const err25 = { instancePath: instancePath + "/textAttachments/" + i0 + "/reference", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/reference/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                        if (vErrors === null) {
                          vErrors = [err25];
                        } else {
                          vErrors.push(err25);
                        }
                        errors++;
                      }
                    } else {
                      const err26 = { instancePath: instancePath + "/textAttachments/" + i0 + "/reference", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/reference/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err26];
                      } else {
                        vErrors.push(err26);
                      }
                      errors++;
                    }
                  }
                  if (data2.propose !== void 0) {
                    let data8 = data2.propose;
                    if (typeof data8 !== "boolean") {
                      const err27 = { instancePath: instancePath + "/textAttachments/" + i0 + "/propose", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/propose/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                      if (vErrors === null) {
                        vErrors = [err27];
                      } else {
                        vErrors.push(err27);
                      }
                      errors++;
                    }
                    if (true !== data8) {
                      const err28 = { instancePath: instancePath + "/textAttachments/" + i0 + "/propose", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/propose/const", keyword: "const", params: { allowedValue: true }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err28];
                      } else {
                        vErrors.push(err28);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err29 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err29];
                  } else {
                    vErrors.push(err29);
                  }
                  errors++;
                }
                var _valid0 = _errs18 === errors;
                valid4 = valid4 || _valid0;
                if (!valid4) {
                  const _errs27 = errors;
                  if (data2 && typeof data2 == "object" && !Array.isArray(data2)) {
                    if (data2.kind === void 0) {
                      const err30 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                      if (vErrors === null) {
                        vErrors = [err30];
                      } else {
                        vErrors.push(err30);
                      }
                      errors++;
                    }
                    if (data2.name === void 0) {
                      const err31 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                      if (vErrors === null) {
                        vErrors = [err31];
                      } else {
                        vErrors.push(err31);
                      }
                      errors++;
                    }
                    if (data2.text === void 0) {
                      const err32 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/required", keyword: "required", params: { missingProperty: "text" }, message: "must have required property 'text'" };
                      if (vErrors === null) {
                        vErrors = [err32];
                      } else {
                        vErrors.push(err32);
                      }
                      errors++;
                    }
                    for (const key3 in data2) {
                      if (!(key3 === "kind" || key3 === "name" || key3 === "text")) {
                        const err33 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err33];
                        } else {
                          vErrors.push(err33);
                        }
                        errors++;
                      }
                    }
                    if (data2.kind !== void 0) {
                      let data9 = data2.kind;
                      if (typeof data9 !== "string") {
                        const err34 = { instancePath: instancePath + "/textAttachments/" + i0 + "/kind", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err34];
                        } else {
                          vErrors.push(err34);
                        }
                        errors++;
                      }
                      if ("upload" !== data9) {
                        const err35 = { instancePath: instancePath + "/textAttachments/" + i0 + "/kind", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/properties/kind/const", keyword: "const", params: { allowedValue: "upload" }, message: "must be equal to constant" };
                        if (vErrors === null) {
                          vErrors = [err35];
                        } else {
                          vErrors.push(err35);
                        }
                        errors++;
                      }
                    }
                    if (data2.name !== void 0) {
                      let data10 = data2.name;
                      if (typeof data10 === "string") {
                        if (func3(data10) > 255) {
                          const err36 = { instancePath: instancePath + "/textAttachments/" + i0 + "/name", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/properties/name/maxLength", keyword: "maxLength", params: { limit: 255 }, message: "must NOT have more than 255 characters" };
                          if (vErrors === null) {
                            vErrors = [err36];
                          } else {
                            vErrors.push(err36);
                          }
                          errors++;
                        }
                        if (!pattern1.test(data10)) {
                          const err37 = { instancePath: instancePath + "/textAttachments/" + i0 + "/name", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/properties/name/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                          if (vErrors === null) {
                            vErrors = [err37];
                          } else {
                            vErrors.push(err37);
                          }
                          errors++;
                        }
                      } else {
                        const err38 = { instancePath: instancePath + "/textAttachments/" + i0 + "/name", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err38];
                        } else {
                          vErrors.push(err38);
                        }
                        errors++;
                      }
                    }
                    if (data2.text !== void 0) {
                      let data11 = data2.text;
                      if (typeof data11 === "string") {
                        if (func3(data11) > 32768) {
                          const err39 = { instancePath: instancePath + "/textAttachments/" + i0 + "/text", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/properties/text/maxLength", keyword: "maxLength", params: { limit: 32768 }, message: "must NOT have more than 32768 characters" };
                          if (vErrors === null) {
                            vErrors = [err39];
                          } else {
                            vErrors.push(err39);
                          }
                          errors++;
                        }
                      } else {
                        const err40 = { instancePath: instancePath + "/textAttachments/" + i0 + "/text", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/properties/text/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err40];
                        } else {
                          vErrors.push(err40);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err41 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err41];
                    } else {
                      vErrors.push(err41);
                    }
                    errors++;
                  }
                  var _valid0 = _errs27 === errors;
                  valid4 = valid4 || _valid0;
                  if (!valid4) {
                    const _errs36 = errors;
                    if (data2 && typeof data2 == "object" && !Array.isArray(data2)) {
                      if (data2.kind === void 0) {
                        const err42 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/3/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                        if (vErrors === null) {
                          vErrors = [err42];
                        } else {
                          vErrors.push(err42);
                        }
                        errors++;
                      }
                      if (data2.name === void 0) {
                        const err43 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/3/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                        if (vErrors === null) {
                          vErrors = [err43];
                        } else {
                          vErrors.push(err43);
                        }
                        errors++;
                      }
                      if (data2.path === void 0) {
                        const err44 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/3/required", keyword: "required", params: { missingProperty: "path" }, message: "must have required property 'path'" };
                        if (vErrors === null) {
                          vErrors = [err44];
                        } else {
                          vErrors.push(err44);
                        }
                        errors++;
                      }
                      if (data2.startLine === void 0) {
                        const err45 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/3/required", keyword: "required", params: { missingProperty: "startLine" }, message: "must have required property 'startLine'" };
                        if (vErrors === null) {
                          vErrors = [err45];
                        } else {
                          vErrors.push(err45);
                        }
                        errors++;
                      }
                      if (data2.endLine === void 0) {
                        const err46 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/3/required", keyword: "required", params: { missingProperty: "endLine" }, message: "must have required property 'endLine'" };
                        if (vErrors === null) {
                          vErrors = [err46];
                        } else {
                          vErrors.push(err46);
                        }
                        errors++;
                      }
                      if (data2.text === void 0) {
                        const err47 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/3/required", keyword: "required", params: { missingProperty: "text" }, message: "must have required property 'text'" };
                        if (vErrors === null) {
                          vErrors = [err47];
                        } else {
                          vErrors.push(err47);
                        }
                        errors++;
                      }
                      for (const key4 in data2) {
                        if (!(key4 === "kind" || key4 === "name" || key4 === "path" || key4 === "startLine" || key4 === "endLine" || key4 === "text")) {
                          const err48 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/3/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key4 }, message: "must NOT have additional properties" };
                          if (vErrors === null) {
                            vErrors = [err48];
                          } else {
                            vErrors.push(err48);
                          }
                          errors++;
                        }
                      }
                      if (data2.kind !== void 0) {
                        let data12 = data2.kind;
                        if (typeof data12 !== "string") {
                          const err49 = { instancePath: instancePath + "/textAttachments/" + i0 + "/kind", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/3/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err49];
                          } else {
                            vErrors.push(err49);
                          }
                          errors++;
                        }
                        if ("selection" !== data12) {
                          const err50 = { instancePath: instancePath + "/textAttachments/" + i0 + "/kind", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/3/properties/kind/const", keyword: "const", params: { allowedValue: "selection" }, message: "must be equal to constant" };
                          if (vErrors === null) {
                            vErrors = [err50];
                          } else {
                            vErrors.push(err50);
                          }
                          errors++;
                        }
                      }
                      if (data2.name !== void 0) {
                        let data13 = data2.name;
                        if (typeof data13 === "string") {
                          if (func3(data13) > 255) {
                            const err51 = { instancePath: instancePath + "/textAttachments/" + i0 + "/name", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/3/properties/name/maxLength", keyword: "maxLength", params: { limit: 255 }, message: "must NOT have more than 255 characters" };
                            if (vErrors === null) {
                              vErrors = [err51];
                            } else {
                              vErrors.push(err51);
                            }
                            errors++;
                          }
                          if (!pattern1.test(data13)) {
                            const err52 = { instancePath: instancePath + "/textAttachments/" + i0 + "/name", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/3/properties/name/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                            if (vErrors === null) {
                              vErrors = [err52];
                            } else {
                              vErrors.push(err52);
                            }
                            errors++;
                          }
                        } else {
                          const err53 = { instancePath: instancePath + "/textAttachments/" + i0 + "/name", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/3/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err53];
                          } else {
                            vErrors.push(err53);
                          }
                          errors++;
                        }
                      }
                      if (data2.path !== void 0) {
                        let data14 = data2.path;
                        if (typeof data14 === "string") {
                          if (func3(data14) > 1024) {
                            const err54 = { instancePath: instancePath + "/textAttachments/" + i0 + "/path", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/3/properties/path/maxLength", keyword: "maxLength", params: { limit: 1024 }, message: "must NOT have more than 1024 characters" };
                            if (vErrors === null) {
                              vErrors = [err54];
                            } else {
                              vErrors.push(err54);
                            }
                            errors++;
                          }
                          if (!pattern1.test(data14)) {
                            const err55 = { instancePath: instancePath + "/textAttachments/" + i0 + "/path", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/3/properties/path/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                            if (vErrors === null) {
                              vErrors = [err55];
                            } else {
                              vErrors.push(err55);
                            }
                            errors++;
                          }
                        } else {
                          const err56 = { instancePath: instancePath + "/textAttachments/" + i0 + "/path", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/3/properties/path/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err56];
                          } else {
                            vErrors.push(err56);
                          }
                          errors++;
                        }
                      }
                      if (data2.startLine !== void 0) {
                        let data15 = data2.startLine;
                        if (typeof data15 == "number" && isFinite(data15)) {
                          if (data15 > 1e7 || isNaN(data15)) {
                            const err57 = { instancePath: instancePath + "/textAttachments/" + i0 + "/startLine", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/3/properties/startLine/maximum", keyword: "maximum", params: { comparison: "<=", limit: 1e7 }, message: "must be <= 10000000" };
                            if (vErrors === null) {
                              vErrors = [err57];
                            } else {
                              vErrors.push(err57);
                            }
                            errors++;
                          }
                          if (data15 < 1 || isNaN(data15)) {
                            const err58 = { instancePath: instancePath + "/textAttachments/" + i0 + "/startLine", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/3/properties/startLine/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
                            if (vErrors === null) {
                              vErrors = [err58];
                            } else {
                              vErrors.push(err58);
                            }
                            errors++;
                          }
                        } else {
                          const err59 = { instancePath: instancePath + "/textAttachments/" + i0 + "/startLine", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/3/properties/startLine/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                          if (vErrors === null) {
                            vErrors = [err59];
                          } else {
                            vErrors.push(err59);
                          }
                          errors++;
                        }
                      }
                      if (data2.endLine !== void 0) {
                        let data16 = data2.endLine;
                        if (typeof data16 == "number" && isFinite(data16)) {
                          if (data16 > 1e7 || isNaN(data16)) {
                            const err60 = { instancePath: instancePath + "/textAttachments/" + i0 + "/endLine", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/3/properties/endLine/maximum", keyword: "maximum", params: { comparison: "<=", limit: 1e7 }, message: "must be <= 10000000" };
                            if (vErrors === null) {
                              vErrors = [err60];
                            } else {
                              vErrors.push(err60);
                            }
                            errors++;
                          }
                          if (data16 < 1 || isNaN(data16)) {
                            const err61 = { instancePath: instancePath + "/textAttachments/" + i0 + "/endLine", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/3/properties/endLine/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
                            if (vErrors === null) {
                              vErrors = [err61];
                            } else {
                              vErrors.push(err61);
                            }
                            errors++;
                          }
                        } else {
                          const err62 = { instancePath: instancePath + "/textAttachments/" + i0 + "/endLine", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/3/properties/endLine/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                          if (vErrors === null) {
                            vErrors = [err62];
                          } else {
                            vErrors.push(err62);
                          }
                          errors++;
                        }
                      }
                      if (data2.text !== void 0) {
                        let data17 = data2.text;
                        if (typeof data17 === "string") {
                          if (func3(data17) > 32768) {
                            const err63 = { instancePath: instancePath + "/textAttachments/" + i0 + "/text", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/3/properties/text/maxLength", keyword: "maxLength", params: { limit: 32768 }, message: "must NOT have more than 32768 characters" };
                            if (vErrors === null) {
                              vErrors = [err63];
                            } else {
                              vErrors.push(err63);
                            }
                            errors++;
                          }
                        } else {
                          const err64 = { instancePath: instancePath + "/textAttachments/" + i0 + "/text", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/3/properties/text/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err64];
                          } else {
                            vErrors.push(err64);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err65 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/3/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                      if (vErrors === null) {
                        vErrors = [err65];
                      } else {
                        vErrors.push(err65);
                      }
                      errors++;
                    }
                    var _valid0 = _errs36 === errors;
                    valid4 = valid4 || _valid0;
                    if (!valid4) {
                      const _errs51 = errors;
                      if (data2 && typeof data2 == "object" && !Array.isArray(data2)) {
                        if (data2.kind === void 0) {
                          const err66 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/4/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                          if (vErrors === null) {
                            vErrors = [err66];
                          } else {
                            vErrors.push(err66);
                          }
                          errors++;
                        }
                        if (data2.path === void 0) {
                          const err67 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/4/required", keyword: "required", params: { missingProperty: "path" }, message: "must have required property 'path'" };
                          if (vErrors === null) {
                            vErrors = [err67];
                          } else {
                            vErrors.push(err67);
                          }
                          errors++;
                        }
                        if (data2.digest === void 0) {
                          const err68 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/4/required", keyword: "required", params: { missingProperty: "digest" }, message: "must have required property 'digest'" };
                          if (vErrors === null) {
                            vErrors = [err68];
                          } else {
                            vErrors.push(err68);
                          }
                          errors++;
                        }
                        for (const key5 in data2) {
                          if (!(key5 === "kind" || key5 === "path" || key5 === "digest")) {
                            const err69 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/4/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key5 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err69];
                            } else {
                              vErrors.push(err69);
                            }
                            errors++;
                          }
                        }
                        if (data2.kind !== void 0) {
                          let data18 = data2.kind;
                          if (typeof data18 !== "string") {
                            const err70 = { instancePath: instancePath + "/textAttachments/" + i0 + "/kind", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/4/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err70];
                            } else {
                              vErrors.push(err70);
                            }
                            errors++;
                          }
                          if ("workspace-file" !== data18) {
                            const err71 = { instancePath: instancePath + "/textAttachments/" + i0 + "/kind", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/4/properties/kind/const", keyword: "const", params: { allowedValue: "workspace-file" }, message: "must be equal to constant" };
                            if (vErrors === null) {
                              vErrors = [err71];
                            } else {
                              vErrors.push(err71);
                            }
                            errors++;
                          }
                        }
                        if (data2.path !== void 0) {
                          let data19 = data2.path;
                          if (typeof data19 === "string") {
                            if (func3(data19) > 1024) {
                              const err72 = { instancePath: instancePath + "/textAttachments/" + i0 + "/path", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/4/properties/path/maxLength", keyword: "maxLength", params: { limit: 1024 }, message: "must NOT have more than 1024 characters" };
                              if (vErrors === null) {
                                vErrors = [err72];
                              } else {
                                vErrors.push(err72);
                              }
                              errors++;
                            }
                            if (!pattern1.test(data19)) {
                              const err73 = { instancePath: instancePath + "/textAttachments/" + i0 + "/path", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/4/properties/path/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                              if (vErrors === null) {
                                vErrors = [err73];
                              } else {
                                vErrors.push(err73);
                              }
                              errors++;
                            }
                          } else {
                            const err74 = { instancePath: instancePath + "/textAttachments/" + i0 + "/path", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/4/properties/path/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err74];
                            } else {
                              vErrors.push(err74);
                            }
                            errors++;
                          }
                        }
                        if (data2.digest !== void 0) {
                          let data20 = data2.digest;
                          if (typeof data20 === "string") {
                            if (!pattern5.test(data20)) {
                              const err75 = { instancePath: instancePath + "/textAttachments/" + i0 + "/digest", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/4/properties/digest/pattern", keyword: "pattern", params: { pattern: "^[0-9a-f]{64}$" }, message: 'must match pattern "^[0-9a-f]{64}$"' };
                              if (vErrors === null) {
                                vErrors = [err75];
                              } else {
                                vErrors.push(err75);
                              }
                              errors++;
                            }
                          } else {
                            const err76 = { instancePath: instancePath + "/textAttachments/" + i0 + "/digest", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/4/properties/digest/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                            if (vErrors === null) {
                              vErrors = [err76];
                            } else {
                              vErrors.push(err76);
                            }
                            errors++;
                          }
                        }
                      } else {
                        const err77 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/4/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                        if (vErrors === null) {
                          vErrors = [err77];
                        } else {
                          vErrors.push(err77);
                        }
                        errors++;
                      }
                      var _valid0 = _errs51 === errors;
                      valid4 = valid4 || _valid0;
                    }
                  }
                }
              }
              if (!valid4) {
                const err78 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                if (vErrors === null) {
                  vErrors = [err78];
                } else {
                  vErrors.push(err78);
                }
                errors++;
              } else {
                errors = _errs8;
                if (vErrors !== null) {
                  if (_errs8) {
                    vErrors.length = _errs8;
                  } else {
                    vErrors = null;
                  }
                }
              }
            }
          } else {
            const err79 = { instancePath: instancePath + "/textAttachments", schemaPath: "#/properties/textAttachments/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err79];
            } else {
              vErrors.push(err79);
            }
            errors++;
          }
        }
        if (data.skillSelection !== void 0) {
          let data21 = data.skillSelection;
          const _errs61 = errors;
          let valid10 = false;
          const _errs62 = errors;
          if (data21 && typeof data21 == "object" && !Array.isArray(data21)) {
            if (data21.id === void 0) {
              const err80 = { instancePath: instancePath + "/skillSelection", schemaPath: "#/definitions/BrowserSkillSelection/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
              if (vErrors === null) {
                vErrors = [err80];
              } else {
                vErrors.push(err80);
              }
              errors++;
            }
            if (data21.version === void 0) {
              const err81 = { instancePath: instancePath + "/skillSelection", schemaPath: "#/definitions/BrowserSkillSelection/required", keyword: "required", params: { missingProperty: "version" }, message: "must have required property 'version'" };
              if (vErrors === null) {
                vErrors = [err81];
              } else {
                vErrors.push(err81);
              }
              errors++;
            }
            for (const key6 in data21) {
              if (!(key6 === "id" || key6 === "version")) {
                const err82 = { instancePath: instancePath + "/skillSelection", schemaPath: "#/definitions/BrowserSkillSelection/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key6 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err82];
                } else {
                  vErrors.push(err82);
                }
                errors++;
              }
            }
            if (data21.id !== void 0) {
              let data22 = data21.id;
              if (typeof data22 === "string") {
                if (!pattern6.test(data22)) {
                  const err83 = { instancePath: instancePath + "/skillSelection/id", schemaPath: "#/definitions/BrowserSkillSelection/properties/id/pattern", keyword: "pattern", params: { pattern: "^(?:global|project):(?=[a-z0-9-]{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$" }, message: 'must match pattern "^(?:global|project):(?=[a-z0-9-]{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$"' };
                  if (vErrors === null) {
                    vErrors = [err83];
                  } else {
                    vErrors.push(err83);
                  }
                  errors++;
                }
              } else {
                const err84 = { instancePath: instancePath + "/skillSelection/id", schemaPath: "#/definitions/BrowserSkillSelection/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err84];
                } else {
                  vErrors.push(err84);
                }
                errors++;
              }
            }
            if (data21.version !== void 0) {
              let data23 = data21.version;
              if (typeof data23 === "string") {
                if (!pattern5.test(data23)) {
                  const err85 = { instancePath: instancePath + "/skillSelection/version", schemaPath: "#/definitions/BrowserSkillSelection/properties/version/pattern", keyword: "pattern", params: { pattern: "^[0-9a-f]{64}$" }, message: 'must match pattern "^[0-9a-f]{64}$"' };
                  if (vErrors === null) {
                    vErrors = [err85];
                  } else {
                    vErrors.push(err85);
                  }
                  errors++;
                }
              } else {
                const err86 = { instancePath: instancePath + "/skillSelection/version", schemaPath: "#/definitions/BrowserSkillSelection/properties/version/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err86];
                } else {
                  vErrors.push(err86);
                }
                errors++;
              }
            }
          } else {
            const err87 = { instancePath: instancePath + "/skillSelection", schemaPath: "#/definitions/BrowserSkillSelection/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err87];
            } else {
              vErrors.push(err87);
            }
            errors++;
          }
          var _valid1 = _errs62 === errors;
          valid10 = valid10 || _valid1;
          if (!valid10) {
            const _errs70 = errors;
            if (data21 !== null) {
              const err88 = { instancePath: instancePath + "/skillSelection", schemaPath: "#/properties/skillSelection/anyOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
              if (vErrors === null) {
                vErrors = [err88];
              } else {
                vErrors.push(err88);
              }
              errors++;
            }
            var _valid1 = _errs70 === errors;
            valid10 = valid10 || _valid1;
          }
          if (!valid10) {
            const err89 = { instancePath: instancePath + "/skillSelection", schemaPath: "#/properties/skillSelection/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
            if (vErrors === null) {
              vErrors = [err89];
            } else {
              vErrors.push(err89);
            }
            errors++;
          } else {
            errors = _errs61;
            if (vErrors !== null) {
              if (_errs61) {
                vErrors.length = _errs61;
              } else {
                vErrors = null;
              }
            }
          }
        }
        if (data.reasoningEffort !== void 0) {
          let data24 = data.reasoningEffort;
          if (typeof data24 !== "string") {
            const err90 = { instancePath: instancePath + "/reasoningEffort", schemaPath: "#/definitions/BrowserReasoningEffort/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err90];
            } else {
              vErrors.push(err90);
            }
            errors++;
          }
          if (!(data24 === "none" || data24 === "low" || data24 === "medium" || data24 === "high" || data24 === "xhigh" || data24 === "max")) {
            const err91 = { instancePath: instancePath + "/reasoningEffort", schemaPath: "#/definitions/BrowserReasoningEffort/enum", keyword: "enum", params: { allowedValues: schema15.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err91];
            } else {
              vErrors.push(err91);
            }
            errors++;
          }
        }
        if (data.goalId !== void 0) {
          let data25 = data.goalId;
          if (typeof data25 === "string") {
            if (!pattern1.test(data25)) {
              const err92 = { instancePath: instancePath + "/goalId", schemaPath: "#/properties/goalId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err92];
              } else {
                vErrors.push(err92);
              }
              errors++;
            }
          } else {
            const err93 = { instancePath: instancePath + "/goalId", schemaPath: "#/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err93];
            } else {
              vErrors.push(err93);
            }
            errors++;
          }
        }
        if (data.inputId !== void 0) {
          let data26 = data.inputId;
          if (typeof data26 === "string") {
            if (!pattern1.test(data26)) {
              const err94 = { instancePath: instancePath + "/inputId", schemaPath: "#/properties/inputId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err94];
              } else {
                vErrors.push(err94);
              }
              errors++;
            }
          } else {
            const err95 = { instancePath: instancePath + "/inputId", schemaPath: "#/properties/inputId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err95];
            } else {
              vErrors.push(err95);
            }
            errors++;
          }
        }
        if (data.intent !== void 0) {
          let data27 = data.intent;
          if (typeof data27 === "string") {
            if (!pattern1.test(data27)) {
              const err96 = { instancePath: instancePath + "/intent", schemaPath: "#/properties/intent/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err96];
              } else {
                vErrors.push(err96);
              }
              errors++;
            }
          } else {
            const err97 = { instancePath: instancePath + "/intent", schemaPath: "#/properties/intent/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err97];
            } else {
              vErrors.push(err97);
            }
            errors++;
          }
        }
        if (data.modelId !== void 0) {
          let data28 = data.modelId;
          if (typeof data28 === "string") {
            if (!pattern1.test(data28)) {
              const err98 = { instancePath: instancePath + "/modelId", schemaPath: "#/properties/modelId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err98];
              } else {
                vErrors.push(err98);
              }
              errors++;
            }
          } else {
            const err99 = { instancePath: instancePath + "/modelId", schemaPath: "#/properties/modelId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err99];
            } else {
              vErrors.push(err99);
            }
            errors++;
          }
        }
        if (data.name !== void 0) {
          let data29 = data.name;
          if (typeof data29 === "string") {
            if (func3(data29) > 128) {
              const err100 = { instancePath: instancePath + "/name", schemaPath: "#/properties/name/maxLength", keyword: "maxLength", params: { limit: 128 }, message: "must NOT have more than 128 characters" };
              if (vErrors === null) {
                vErrors = [err100];
              } else {
                vErrors.push(err100);
              }
              errors++;
            }
            if (!pattern1.test(data29)) {
              const err101 = { instancePath: instancePath + "/name", schemaPath: "#/properties/name/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err101];
              } else {
                vErrors.push(err101);
              }
              errors++;
            }
          } else {
            const err102 = { instancePath: instancePath + "/name", schemaPath: "#/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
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
export default require_BrowserCreateSessionCommand_validator();
