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
    var schema15 = { "type": "string", "enum": ["none", "low", "medium", "high", "xhigh", "max"], "description": "\u5355\u6B21 Run \u7684\u663E\u5F0F\u6A21\u578B\u63A8\u7406\u6863\u4F4D\uFF0C\u7701\u7565\u65F6\u7531\u8FDE\u63A5\u91C7\u7528\u4F9B\u5E94\u5546\u9ED8\u8BA4\u503C\u3002" };
    var func2 = require_ucs2length().default;
    var pattern0 = new RegExp("\\S", "u");
    var pattern4 = new RegExp("^[0-9a-f]{64}$", "u");
    var pattern5 = new RegExp("^(?:global|project):(?=[a-z0-9-]{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$", "u");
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
          if (!(key0 === "textAttachments" || key0 === "skillSelection" || key0 === "reasoningEffort" || key0 === "goalId" || key0 === "inputId" || key0 === "intent" || key0 === "modelId" || key0 === "name")) {
            const err3 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
        }
        if (data.textAttachments !== void 0) {
          let data0 = data.textAttachments;
          if (Array.isArray(data0)) {
            if (data0.length > 4) {
              const err4 = { instancePath: instancePath + "/textAttachments", schemaPath: "#/properties/textAttachments/maxItems", keyword: "maxItems", params: { limit: 4 }, message: "must NOT have more than 4 items" };
              if (vErrors === null) {
                vErrors = [err4];
              } else {
                vErrors.push(err4);
              }
              errors++;
            }
            const len0 = data0.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data1 = data0[i0];
              const _errs6 = errors;
              let valid4 = false;
              const _errs7 = errors;
              if (data1 && typeof data1 == "object" && !Array.isArray(data1)) {
                if (data1.kind === void 0) {
                  const err5 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                  if (vErrors === null) {
                    vErrors = [err5];
                  } else {
                    vErrors.push(err5);
                  }
                  errors++;
                }
                if (data1.name === void 0) {
                  const err6 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                  if (vErrors === null) {
                    vErrors = [err6];
                  } else {
                    vErrors.push(err6);
                  }
                  errors++;
                }
                if (data1.text === void 0) {
                  const err7 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/required", keyword: "required", params: { missingProperty: "text" }, message: "must have required property 'text'" };
                  if (vErrors === null) {
                    vErrors = [err7];
                  } else {
                    vErrors.push(err7);
                  }
                  errors++;
                }
                for (const key1 in data1) {
                  if (!(key1 === "kind" || key1 === "name" || key1 === "text")) {
                    const err8 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err8];
                    } else {
                      vErrors.push(err8);
                    }
                    errors++;
                  }
                }
                if (data1.kind !== void 0) {
                  let data2 = data1.kind;
                  if (typeof data2 !== "string") {
                    const err9 = { instancePath: instancePath + "/textAttachments/" + i0 + "/kind", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err9];
                    } else {
                      vErrors.push(err9);
                    }
                    errors++;
                  }
                  if ("upload" !== data2) {
                    const err10 = { instancePath: instancePath + "/textAttachments/" + i0 + "/kind", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/properties/kind/const", keyword: "const", params: { allowedValue: "upload" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err10];
                    } else {
                      vErrors.push(err10);
                    }
                    errors++;
                  }
                }
                if (data1.name !== void 0) {
                  let data3 = data1.name;
                  if (typeof data3 === "string") {
                    if (func2(data3) > 255) {
                      const err11 = { instancePath: instancePath + "/textAttachments/" + i0 + "/name", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/properties/name/maxLength", keyword: "maxLength", params: { limit: 255 }, message: "must NOT have more than 255 characters" };
                      if (vErrors === null) {
                        vErrors = [err11];
                      } else {
                        vErrors.push(err11);
                      }
                      errors++;
                    }
                    if (!pattern0.test(data3)) {
                      const err12 = { instancePath: instancePath + "/textAttachments/" + i0 + "/name", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/properties/name/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                      if (vErrors === null) {
                        vErrors = [err12];
                      } else {
                        vErrors.push(err12);
                      }
                      errors++;
                    }
                  } else {
                    const err13 = { instancePath: instancePath + "/textAttachments/" + i0 + "/name", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err13];
                    } else {
                      vErrors.push(err13);
                    }
                    errors++;
                  }
                }
                if (data1.text !== void 0) {
                  let data4 = data1.text;
                  if (typeof data4 === "string") {
                    if (func2(data4) > 32768) {
                      const err14 = { instancePath: instancePath + "/textAttachments/" + i0 + "/text", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/properties/text/maxLength", keyword: "maxLength", params: { limit: 32768 }, message: "must NOT have more than 32768 characters" };
                      if (vErrors === null) {
                        vErrors = [err14];
                      } else {
                        vErrors.push(err14);
                      }
                      errors++;
                    }
                  } else {
                    const err15 = { instancePath: instancePath + "/textAttachments/" + i0 + "/text", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/properties/text/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err15];
                    } else {
                      vErrors.push(err15);
                    }
                    errors++;
                  }
                }
              } else {
                const err16 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err16];
                } else {
                  vErrors.push(err16);
                }
                errors++;
              }
              var _valid0 = _errs7 === errors;
              valid4 = valid4 || _valid0;
              if (!valid4) {
                const _errs16 = errors;
                if (data1 && typeof data1 == "object" && !Array.isArray(data1)) {
                  if (data1.kind === void 0) {
                    const err17 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                    if (vErrors === null) {
                      vErrors = [err17];
                    } else {
                      vErrors.push(err17);
                    }
                    errors++;
                  }
                  if (data1.name === void 0) {
                    const err18 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                    if (vErrors === null) {
                      vErrors = [err18];
                    } else {
                      vErrors.push(err18);
                    }
                    errors++;
                  }
                  if (data1.path === void 0) {
                    const err19 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/required", keyword: "required", params: { missingProperty: "path" }, message: "must have required property 'path'" };
                    if (vErrors === null) {
                      vErrors = [err19];
                    } else {
                      vErrors.push(err19);
                    }
                    errors++;
                  }
                  if (data1.startLine === void 0) {
                    const err20 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/required", keyword: "required", params: { missingProperty: "startLine" }, message: "must have required property 'startLine'" };
                    if (vErrors === null) {
                      vErrors = [err20];
                    } else {
                      vErrors.push(err20);
                    }
                    errors++;
                  }
                  if (data1.endLine === void 0) {
                    const err21 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/required", keyword: "required", params: { missingProperty: "endLine" }, message: "must have required property 'endLine'" };
                    if (vErrors === null) {
                      vErrors = [err21];
                    } else {
                      vErrors.push(err21);
                    }
                    errors++;
                  }
                  if (data1.text === void 0) {
                    const err22 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/required", keyword: "required", params: { missingProperty: "text" }, message: "must have required property 'text'" };
                    if (vErrors === null) {
                      vErrors = [err22];
                    } else {
                      vErrors.push(err22);
                    }
                    errors++;
                  }
                  for (const key2 in data1) {
                    if (!(key2 === "kind" || key2 === "name" || key2 === "path" || key2 === "startLine" || key2 === "endLine" || key2 === "text")) {
                      const err23 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err23];
                      } else {
                        vErrors.push(err23);
                      }
                      errors++;
                    }
                  }
                  if (data1.kind !== void 0) {
                    let data5 = data1.kind;
                    if (typeof data5 !== "string") {
                      const err24 = { instancePath: instancePath + "/textAttachments/" + i0 + "/kind", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err24];
                      } else {
                        vErrors.push(err24);
                      }
                      errors++;
                    }
                    if ("selection" !== data5) {
                      const err25 = { instancePath: instancePath + "/textAttachments/" + i0 + "/kind", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/kind/const", keyword: "const", params: { allowedValue: "selection" }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err25];
                      } else {
                        vErrors.push(err25);
                      }
                      errors++;
                    }
                  }
                  if (data1.name !== void 0) {
                    let data6 = data1.name;
                    if (typeof data6 === "string") {
                      if (func2(data6) > 255) {
                        const err26 = { instancePath: instancePath + "/textAttachments/" + i0 + "/name", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/name/maxLength", keyword: "maxLength", params: { limit: 255 }, message: "must NOT have more than 255 characters" };
                        if (vErrors === null) {
                          vErrors = [err26];
                        } else {
                          vErrors.push(err26);
                        }
                        errors++;
                      }
                      if (!pattern0.test(data6)) {
                        const err27 = { instancePath: instancePath + "/textAttachments/" + i0 + "/name", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/name/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                        if (vErrors === null) {
                          vErrors = [err27];
                        } else {
                          vErrors.push(err27);
                        }
                        errors++;
                      }
                    } else {
                      const err28 = { instancePath: instancePath + "/textAttachments/" + i0 + "/name", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err28];
                      } else {
                        vErrors.push(err28);
                      }
                      errors++;
                    }
                  }
                  if (data1.path !== void 0) {
                    let data7 = data1.path;
                    if (typeof data7 === "string") {
                      if (func2(data7) > 1024) {
                        const err29 = { instancePath: instancePath + "/textAttachments/" + i0 + "/path", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/path/maxLength", keyword: "maxLength", params: { limit: 1024 }, message: "must NOT have more than 1024 characters" };
                        if (vErrors === null) {
                          vErrors = [err29];
                        } else {
                          vErrors.push(err29);
                        }
                        errors++;
                      }
                      if (!pattern0.test(data7)) {
                        const err30 = { instancePath: instancePath + "/textAttachments/" + i0 + "/path", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/path/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                        if (vErrors === null) {
                          vErrors = [err30];
                        } else {
                          vErrors.push(err30);
                        }
                        errors++;
                      }
                    } else {
                      const err31 = { instancePath: instancePath + "/textAttachments/" + i0 + "/path", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/path/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err31];
                      } else {
                        vErrors.push(err31);
                      }
                      errors++;
                    }
                  }
                  if (data1.startLine !== void 0) {
                    let data8 = data1.startLine;
                    if (typeof data8 == "number" && isFinite(data8)) {
                      if (data8 > 1e7 || isNaN(data8)) {
                        const err32 = { instancePath: instancePath + "/textAttachments/" + i0 + "/startLine", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/startLine/maximum", keyword: "maximum", params: { comparison: "<=", limit: 1e7 }, message: "must be <= 10000000" };
                        if (vErrors === null) {
                          vErrors = [err32];
                        } else {
                          vErrors.push(err32);
                        }
                        errors++;
                      }
                      if (data8 < 1 || isNaN(data8)) {
                        const err33 = { instancePath: instancePath + "/textAttachments/" + i0 + "/startLine", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/startLine/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
                        if (vErrors === null) {
                          vErrors = [err33];
                        } else {
                          vErrors.push(err33);
                        }
                        errors++;
                      }
                    } else {
                      const err34 = { instancePath: instancePath + "/textAttachments/" + i0 + "/startLine", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/startLine/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                      if (vErrors === null) {
                        vErrors = [err34];
                      } else {
                        vErrors.push(err34);
                      }
                      errors++;
                    }
                  }
                  if (data1.endLine !== void 0) {
                    let data9 = data1.endLine;
                    if (typeof data9 == "number" && isFinite(data9)) {
                      if (data9 > 1e7 || isNaN(data9)) {
                        const err35 = { instancePath: instancePath + "/textAttachments/" + i0 + "/endLine", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/endLine/maximum", keyword: "maximum", params: { comparison: "<=", limit: 1e7 }, message: "must be <= 10000000" };
                        if (vErrors === null) {
                          vErrors = [err35];
                        } else {
                          vErrors.push(err35);
                        }
                        errors++;
                      }
                      if (data9 < 1 || isNaN(data9)) {
                        const err36 = { instancePath: instancePath + "/textAttachments/" + i0 + "/endLine", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/endLine/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" };
                        if (vErrors === null) {
                          vErrors = [err36];
                        } else {
                          vErrors.push(err36);
                        }
                        errors++;
                      }
                    } else {
                      const err37 = { instancePath: instancePath + "/textAttachments/" + i0 + "/endLine", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/endLine/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                      if (vErrors === null) {
                        vErrors = [err37];
                      } else {
                        vErrors.push(err37);
                      }
                      errors++;
                    }
                  }
                  if (data1.text !== void 0) {
                    let data10 = data1.text;
                    if (typeof data10 === "string") {
                      if (func2(data10) > 32768) {
                        const err38 = { instancePath: instancePath + "/textAttachments/" + i0 + "/text", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/text/maxLength", keyword: "maxLength", params: { limit: 32768 }, message: "must NOT have more than 32768 characters" };
                        if (vErrors === null) {
                          vErrors = [err38];
                        } else {
                          vErrors.push(err38);
                        }
                        errors++;
                      }
                    } else {
                      const err39 = { instancePath: instancePath + "/textAttachments/" + i0 + "/text", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/properties/text/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err39];
                      } else {
                        vErrors.push(err39);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err40 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err40];
                  } else {
                    vErrors.push(err40);
                  }
                  errors++;
                }
                var _valid0 = _errs16 === errors;
                valid4 = valid4 || _valid0;
                if (!valid4) {
                  const _errs31 = errors;
                  if (data1 && typeof data1 == "object" && !Array.isArray(data1)) {
                    if (data1.kind === void 0) {
                      const err41 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                      if (vErrors === null) {
                        vErrors = [err41];
                      } else {
                        vErrors.push(err41);
                      }
                      errors++;
                    }
                    if (data1.path === void 0) {
                      const err42 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/required", keyword: "required", params: { missingProperty: "path" }, message: "must have required property 'path'" };
                      if (vErrors === null) {
                        vErrors = [err42];
                      } else {
                        vErrors.push(err42);
                      }
                      errors++;
                    }
                    if (data1.digest === void 0) {
                      const err43 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/required", keyword: "required", params: { missingProperty: "digest" }, message: "must have required property 'digest'" };
                      if (vErrors === null) {
                        vErrors = [err43];
                      } else {
                        vErrors.push(err43);
                      }
                      errors++;
                    }
                    for (const key3 in data1) {
                      if (!(key3 === "kind" || key3 === "path" || key3 === "digest")) {
                        const err44 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                        if (vErrors === null) {
                          vErrors = [err44];
                        } else {
                          vErrors.push(err44);
                        }
                        errors++;
                      }
                    }
                    if (data1.kind !== void 0) {
                      let data11 = data1.kind;
                      if (typeof data11 !== "string") {
                        const err45 = { instancePath: instancePath + "/textAttachments/" + i0 + "/kind", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err45];
                        } else {
                          vErrors.push(err45);
                        }
                        errors++;
                      }
                      if ("workspace-file" !== data11) {
                        const err46 = { instancePath: instancePath + "/textAttachments/" + i0 + "/kind", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/properties/kind/const", keyword: "const", params: { allowedValue: "workspace-file" }, message: "must be equal to constant" };
                        if (vErrors === null) {
                          vErrors = [err46];
                        } else {
                          vErrors.push(err46);
                        }
                        errors++;
                      }
                    }
                    if (data1.path !== void 0) {
                      let data12 = data1.path;
                      if (typeof data12 === "string") {
                        if (func2(data12) > 1024) {
                          const err47 = { instancePath: instancePath + "/textAttachments/" + i0 + "/path", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/properties/path/maxLength", keyword: "maxLength", params: { limit: 1024 }, message: "must NOT have more than 1024 characters" };
                          if (vErrors === null) {
                            vErrors = [err47];
                          } else {
                            vErrors.push(err47);
                          }
                          errors++;
                        }
                        if (!pattern0.test(data12)) {
                          const err48 = { instancePath: instancePath + "/textAttachments/" + i0 + "/path", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/properties/path/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
                          if (vErrors === null) {
                            vErrors = [err48];
                          } else {
                            vErrors.push(err48);
                          }
                          errors++;
                        }
                      } else {
                        const err49 = { instancePath: instancePath + "/textAttachments/" + i0 + "/path", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/properties/path/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err49];
                        } else {
                          vErrors.push(err49);
                        }
                        errors++;
                      }
                    }
                    if (data1.digest !== void 0) {
                      let data13 = data1.digest;
                      if (typeof data13 === "string") {
                        if (!pattern4.test(data13)) {
                          const err50 = { instancePath: instancePath + "/textAttachments/" + i0 + "/digest", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/properties/digest/pattern", keyword: "pattern", params: { pattern: "^[0-9a-f]{64}$" }, message: 'must match pattern "^[0-9a-f]{64}$"' };
                          if (vErrors === null) {
                            vErrors = [err50];
                          } else {
                            vErrors.push(err50);
                          }
                          errors++;
                        }
                      } else {
                        const err51 = { instancePath: instancePath + "/textAttachments/" + i0 + "/digest", schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/properties/digest/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err51];
                        } else {
                          vErrors.push(err51);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err52 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                    if (vErrors === null) {
                      vErrors = [err52];
                    } else {
                      vErrors.push(err52);
                    }
                    errors++;
                  }
                  var _valid0 = _errs31 === errors;
                  valid4 = valid4 || _valid0;
                }
              }
              if (!valid4) {
                const err53 = { instancePath: instancePath + "/textAttachments/" + i0, schemaPath: "#/definitions/BrowserTextAttachment/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
                if (vErrors === null) {
                  vErrors = [err53];
                } else {
                  vErrors.push(err53);
                }
                errors++;
              } else {
                errors = _errs6;
                if (vErrors !== null) {
                  if (_errs6) {
                    vErrors.length = _errs6;
                  } else {
                    vErrors = null;
                  }
                }
              }
            }
          } else {
            const err54 = { instancePath: instancePath + "/textAttachments", schemaPath: "#/properties/textAttachments/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err54];
            } else {
              vErrors.push(err54);
            }
            errors++;
          }
        }
        if (data.skillSelection !== void 0) {
          let data14 = data.skillSelection;
          const _errs41 = errors;
          let valid8 = false;
          const _errs42 = errors;
          if (data14 && typeof data14 == "object" && !Array.isArray(data14)) {
            if (data14.id === void 0) {
              const err55 = { instancePath: instancePath + "/skillSelection", schemaPath: "#/definitions/BrowserSkillSelection/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
              if (vErrors === null) {
                vErrors = [err55];
              } else {
                vErrors.push(err55);
              }
              errors++;
            }
            if (data14.version === void 0) {
              const err56 = { instancePath: instancePath + "/skillSelection", schemaPath: "#/definitions/BrowserSkillSelection/required", keyword: "required", params: { missingProperty: "version" }, message: "must have required property 'version'" };
              if (vErrors === null) {
                vErrors = [err56];
              } else {
                vErrors.push(err56);
              }
              errors++;
            }
            for (const key4 in data14) {
              if (!(key4 === "id" || key4 === "version")) {
                const err57 = { instancePath: instancePath + "/skillSelection", schemaPath: "#/definitions/BrowserSkillSelection/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key4 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err57];
                } else {
                  vErrors.push(err57);
                }
                errors++;
              }
            }
            if (data14.id !== void 0) {
              let data15 = data14.id;
              if (typeof data15 === "string") {
                if (!pattern5.test(data15)) {
                  const err58 = { instancePath: instancePath + "/skillSelection/id", schemaPath: "#/definitions/BrowserSkillSelection/properties/id/pattern", keyword: "pattern", params: { pattern: "^(?:global|project):(?=[a-z0-9-]{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$" }, message: 'must match pattern "^(?:global|project):(?=[a-z0-9-]{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$"' };
                  if (vErrors === null) {
                    vErrors = [err58];
                  } else {
                    vErrors.push(err58);
                  }
                  errors++;
                }
              } else {
                const err59 = { instancePath: instancePath + "/skillSelection/id", schemaPath: "#/definitions/BrowserSkillSelection/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err59];
                } else {
                  vErrors.push(err59);
                }
                errors++;
              }
            }
            if (data14.version !== void 0) {
              let data16 = data14.version;
              if (typeof data16 === "string") {
                if (!pattern4.test(data16)) {
                  const err60 = { instancePath: instancePath + "/skillSelection/version", schemaPath: "#/definitions/BrowserSkillSelection/properties/version/pattern", keyword: "pattern", params: { pattern: "^[0-9a-f]{64}$" }, message: 'must match pattern "^[0-9a-f]{64}$"' };
                  if (vErrors === null) {
                    vErrors = [err60];
                  } else {
                    vErrors.push(err60);
                  }
                  errors++;
                }
              } else {
                const err61 = { instancePath: instancePath + "/skillSelection/version", schemaPath: "#/definitions/BrowserSkillSelection/properties/version/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err61];
                } else {
                  vErrors.push(err61);
                }
                errors++;
              }
            }
          } else {
            const err62 = { instancePath: instancePath + "/skillSelection", schemaPath: "#/definitions/BrowserSkillSelection/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err62];
            } else {
              vErrors.push(err62);
            }
            errors++;
          }
          var _valid1 = _errs42 === errors;
          valid8 = valid8 || _valid1;
          if (!valid8) {
            const _errs50 = errors;
            if (data14 !== null) {
              const err63 = { instancePath: instancePath + "/skillSelection", schemaPath: "#/properties/skillSelection/anyOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
              if (vErrors === null) {
                vErrors = [err63];
              } else {
                vErrors.push(err63);
              }
              errors++;
            }
            var _valid1 = _errs50 === errors;
            valid8 = valid8 || _valid1;
          }
          if (!valid8) {
            const err64 = { instancePath: instancePath + "/skillSelection", schemaPath: "#/properties/skillSelection/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
            if (vErrors === null) {
              vErrors = [err64];
            } else {
              vErrors.push(err64);
            }
            errors++;
          } else {
            errors = _errs41;
            if (vErrors !== null) {
              if (_errs41) {
                vErrors.length = _errs41;
              } else {
                vErrors = null;
              }
            }
          }
        }
        if (data.reasoningEffort !== void 0) {
          let data17 = data.reasoningEffort;
          if (typeof data17 !== "string") {
            const err65 = { instancePath: instancePath + "/reasoningEffort", schemaPath: "#/definitions/BrowserReasoningEffort/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err65];
            } else {
              vErrors.push(err65);
            }
            errors++;
          }
          if (!(data17 === "none" || data17 === "low" || data17 === "medium" || data17 === "high" || data17 === "xhigh" || data17 === "max")) {
            const err66 = { instancePath: instancePath + "/reasoningEffort", schemaPath: "#/definitions/BrowserReasoningEffort/enum", keyword: "enum", params: { allowedValues: schema15.enum }, message: "must be equal to one of the allowed values" };
            if (vErrors === null) {
              vErrors = [err66];
            } else {
              vErrors.push(err66);
            }
            errors++;
          }
        }
        if (data.goalId !== void 0) {
          let data18 = data.goalId;
          if (typeof data18 === "string") {
            if (!pattern0.test(data18)) {
              const err67 = { instancePath: instancePath + "/goalId", schemaPath: "#/properties/goalId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err67];
              } else {
                vErrors.push(err67);
              }
              errors++;
            }
          } else {
            const err68 = { instancePath: instancePath + "/goalId", schemaPath: "#/properties/goalId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err68];
            } else {
              vErrors.push(err68);
            }
            errors++;
          }
        }
        if (data.inputId !== void 0) {
          let data19 = data.inputId;
          if (typeof data19 === "string") {
            if (!pattern0.test(data19)) {
              const err69 = { instancePath: instancePath + "/inputId", schemaPath: "#/properties/inputId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err69];
              } else {
                vErrors.push(err69);
              }
              errors++;
            }
          } else {
            const err70 = { instancePath: instancePath + "/inputId", schemaPath: "#/properties/inputId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err70];
            } else {
              vErrors.push(err70);
            }
            errors++;
          }
        }
        if (data.intent !== void 0) {
          let data20 = data.intent;
          if (typeof data20 === "string") {
            if (!pattern0.test(data20)) {
              const err71 = { instancePath: instancePath + "/intent", schemaPath: "#/properties/intent/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err71];
              } else {
                vErrors.push(err71);
              }
              errors++;
            }
          } else {
            const err72 = { instancePath: instancePath + "/intent", schemaPath: "#/properties/intent/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err72];
            } else {
              vErrors.push(err72);
            }
            errors++;
          }
        }
        if (data.modelId !== void 0) {
          let data21 = data.modelId;
          if (typeof data21 === "string") {
            if (!pattern0.test(data21)) {
              const err73 = { instancePath: instancePath + "/modelId", schemaPath: "#/properties/modelId/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err73];
              } else {
                vErrors.push(err73);
              }
              errors++;
            }
          } else {
            const err74 = { instancePath: instancePath + "/modelId", schemaPath: "#/properties/modelId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err74];
            } else {
              vErrors.push(err74);
            }
            errors++;
          }
        }
        if (data.name !== void 0) {
          let data22 = data.name;
          if (typeof data22 === "string") {
            if (func2(data22) > 128) {
              const err75 = { instancePath: instancePath + "/name", schemaPath: "#/properties/name/maxLength", keyword: "maxLength", params: { limit: 128 }, message: "must NOT have more than 128 characters" };
              if (vErrors === null) {
                vErrors = [err75];
              } else {
                vErrors.push(err75);
              }
              errors++;
            }
            if (!pattern0.test(data22)) {
              const err76 = { instancePath: instancePath + "/name", schemaPath: "#/properties/name/pattern", keyword: "pattern", params: { pattern: "\\S" }, message: 'must match pattern "\\S"' };
              if (vErrors === null) {
                vErrors = [err76];
              } else {
                vErrors.push(err76);
              }
              errors++;
            }
          } else {
            const err77 = { instancePath: instancePath + "/name", schemaPath: "#/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err77];
            } else {
              vErrors.push(err77);
            }
            errors++;
          }
        }
      } else {
        const err78 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err78];
        } else {
          vErrors.push(err78);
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
