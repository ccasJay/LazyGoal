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

// BrowserArchitectureProposalReview-validator.cjs
var require_BrowserArchitectureProposalReview_validator = __commonJS({
  "BrowserArchitectureProposalReview-validator.cjs"(exports, module) {
    module.exports = validate10;
    module.exports.default = validate10;
    var schema14 = { "type": "object", "properties": { "relationships": { "type": "number" }, "actualViolations": { "type": "number" }, "crossLayer": { "type": "number" }, "outward": { "type": "number" }, "unranked": { "type": "number" }, "ruleStatus": { "type": "string", "enum": ["loaded", "missing", "invalid"] } }, "required": ["relationships", "actualViolations", "crossLayer", "outward", "unranked", "ruleStatus"], "additionalProperties": false, "description": "\u626B\u63CF\u4E0E\u865A\u62DF\u6295\u5F71\u7684\u9759\u6001\u5173\u7CFB\u8BA1\u6570\uFF0C\u672A\u5206\u5C42\u8FB9\u4E0D\u53C2\u4E0E\u65B9\u5411\u89C4\u5219\u5224\u5B9A\u3002" };
    var func2 = require_ucs2length().default;
    function validate11(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.title === void 0) {
          const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "title" }, message: "must have required property 'title'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.baselineRevision === void 0) {
          const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "baselineRevision" }, message: "must have required property 'baselineRevision'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        if (data.currentRevision === void 0) {
          const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "currentRevision" }, message: "must have required property 'currentRevision'" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data.layers === void 0) {
          const err3 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "layers" }, message: "must have required property 'layers'" };
          if (vErrors === null) {
            vErrors = [err3];
          } else {
            vErrors.push(err3);
          }
          errors++;
        }
        if (data.baseline === void 0) {
          const err4 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "baseline" }, message: "must have required property 'baseline'" };
          if (vErrors === null) {
            vErrors = [err4];
          } else {
            vErrors.push(err4);
          }
          errors++;
        }
        if (data.current === void 0) {
          const err5 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "current" }, message: "must have required property 'current'" };
          if (vErrors === null) {
            vErrors = [err5];
          } else {
            vErrors.push(err5);
          }
          errors++;
        }
        if (data.missing === void 0) {
          const err6 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "missing" }, message: "must have required property 'missing'" };
          if (vErrors === null) {
            vErrors = [err6];
          } else {
            vErrors.push(err6);
          }
          errors++;
        }
        if (data.implementationAllowed === void 0) {
          const err7 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "implementationAllowed" }, message: "must have required property 'implementationAllowed'" };
          if (vErrors === null) {
            vErrors = [err7];
          } else {
            vErrors.push(err7);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "title" || key0 === "baselineRevision" || key0 === "currentRevision" || key0 === "layers" || key0 === "baseline" || key0 === "current" || key0 === "missing" || key0 === "implementationAllowed")) {
            const err8 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
        }
        if (data.title !== void 0) {
          if (typeof data.title !== "string") {
            const err9 = { instancePath: instancePath + "/title", schemaPath: "#/properties/title/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err9];
            } else {
              vErrors.push(err9);
            }
            errors++;
          }
        }
        if (data.baselineRevision !== void 0) {
          if (typeof data.baselineRevision !== "string") {
            const err10 = { instancePath: instancePath + "/baselineRevision", schemaPath: "#/properties/baselineRevision/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err10];
            } else {
              vErrors.push(err10);
            }
            errors++;
          }
        }
        if (data.currentRevision !== void 0) {
          if (typeof data.currentRevision !== "string") {
            const err11 = { instancePath: instancePath + "/currentRevision", schemaPath: "#/properties/currentRevision/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err11];
            } else {
              vErrors.push(err11);
            }
            errors++;
          }
        }
        if (data.layers !== void 0) {
          let data3 = data.layers;
          if (Array.isArray(data3)) {
            if (data3.length > 10) {
              const err12 = { instancePath: instancePath + "/layers", schemaPath: "#/properties/layers/maxItems", keyword: "maxItems", params: { limit: 10 }, message: "must NOT have more than 10 items" };
              if (vErrors === null) {
                vErrors = [err12];
              } else {
                vErrors.push(err12);
              }
              errors++;
            }
            if (data3.length < 1) {
              const err13 = { instancePath: instancePath + "/layers", schemaPath: "#/properties/layers/minItems", keyword: "minItems", params: { limit: 1 }, message: "must NOT have fewer than 1 items" };
              if (vErrors === null) {
                vErrors = [err13];
              } else {
                vErrors.push(err13);
              }
              errors++;
            }
            const len0 = data3.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data4 = data3[i0];
              if (data4 && typeof data4 == "object" && !Array.isArray(data4)) {
                if (data4.name === void 0) {
                  const err14 = { instancePath: instancePath + "/layers/" + i0, schemaPath: "#/definitions/BrowserArchitectureProposalLayer/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                  if (vErrors === null) {
                    vErrors = [err14];
                  } else {
                    vErrors.push(err14);
                  }
                  errors++;
                }
                if (data4.components === void 0) {
                  const err15 = { instancePath: instancePath + "/layers/" + i0, schemaPath: "#/definitions/BrowserArchitectureProposalLayer/required", keyword: "required", params: { missingProperty: "components" }, message: "must have required property 'components'" };
                  if (vErrors === null) {
                    vErrors = [err15];
                  } else {
                    vErrors.push(err15);
                  }
                  errors++;
                }
                for (const key1 in data4) {
                  if (!(key1 === "name" || key1 === "components")) {
                    const err16 = { instancePath: instancePath + "/layers/" + i0, schemaPath: "#/definitions/BrowserArchitectureProposalLayer/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err16];
                    } else {
                      vErrors.push(err16);
                    }
                    errors++;
                  }
                }
                if (data4.name !== void 0) {
                  let data5 = data4.name;
                  if (typeof data5 === "string") {
                    if (func2(data5) > 50) {
                      const err17 = { instancePath: instancePath + "/layers/" + i0 + "/name", schemaPath: "#/definitions/BrowserArchitectureProposalLayer/properties/name/maxLength", keyword: "maxLength", params: { limit: 50 }, message: "must NOT have more than 50 characters" };
                      if (vErrors === null) {
                        vErrors = [err17];
                      } else {
                        vErrors.push(err17);
                      }
                      errors++;
                    }
                    if (func2(data5) < 1) {
                      const err18 = { instancePath: instancePath + "/layers/" + i0 + "/name", schemaPath: "#/definitions/BrowserArchitectureProposalLayer/properties/name/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                      if (vErrors === null) {
                        vErrors = [err18];
                      } else {
                        vErrors.push(err18);
                      }
                      errors++;
                    }
                  } else {
                    const err19 = { instancePath: instancePath + "/layers/" + i0 + "/name", schemaPath: "#/definitions/BrowserArchitectureProposalLayer/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err19];
                    } else {
                      vErrors.push(err19);
                    }
                    errors++;
                  }
                }
                if (data4.components !== void 0) {
                  let data6 = data4.components;
                  if (Array.isArray(data6)) {
                    if (data6.length > 24) {
                      const err20 = { instancePath: instancePath + "/layers/" + i0 + "/components", schemaPath: "#/definitions/BrowserArchitectureProposalLayer/properties/components/maxItems", keyword: "maxItems", params: { limit: 24 }, message: "must NOT have more than 24 items" };
                      if (vErrors === null) {
                        vErrors = [err20];
                      } else {
                        vErrors.push(err20);
                      }
                      errors++;
                    }
                    if (data6.length < 1) {
                      const err21 = { instancePath: instancePath + "/layers/" + i0 + "/components", schemaPath: "#/definitions/BrowserArchitectureProposalLayer/properties/components/minItems", keyword: "minItems", params: { limit: 1 }, message: "must NOT have fewer than 1 items" };
                      if (vErrors === null) {
                        vErrors = [err21];
                      } else {
                        vErrors.push(err21);
                      }
                      errors++;
                    }
                    const len1 = data6.length;
                    for (let i1 = 0; i1 < len1; i1++) {
                      if (typeof data6[i1] !== "string") {
                        const err22 = { instancePath: instancePath + "/layers/" + i0 + "/components/" + i1, schemaPath: "#/definitions/BrowserArchitectureProposalLayer/properties/components/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                        if (vErrors === null) {
                          vErrors = [err22];
                        } else {
                          vErrors.push(err22);
                        }
                        errors++;
                      }
                    }
                  } else {
                    const err23 = { instancePath: instancePath + "/layers/" + i0 + "/components", schemaPath: "#/definitions/BrowserArchitectureProposalLayer/properties/components/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                    if (vErrors === null) {
                      vErrors = [err23];
                    } else {
                      vErrors.push(err23);
                    }
                    errors++;
                  }
                }
              } else {
                const err24 = { instancePath: instancePath + "/layers/" + i0, schemaPath: "#/definitions/BrowserArchitectureProposalLayer/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err24];
                } else {
                  vErrors.push(err24);
                }
                errors++;
              }
            }
          } else {
            const err25 = { instancePath: instancePath + "/layers", schemaPath: "#/properties/layers/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err25];
            } else {
              vErrors.push(err25);
            }
            errors++;
          }
        }
        if (data.baseline !== void 0) {
          let data8 = data.baseline;
          if (data8 && typeof data8 == "object" && !Array.isArray(data8)) {
            if (data8.relationships === void 0) {
              const err26 = { instancePath: instancePath + "/baseline", schemaPath: "#/definitions/BrowserArchitectureProposalCounts/required", keyword: "required", params: { missingProperty: "relationships" }, message: "must have required property 'relationships'" };
              if (vErrors === null) {
                vErrors = [err26];
              } else {
                vErrors.push(err26);
              }
              errors++;
            }
            if (data8.actualViolations === void 0) {
              const err27 = { instancePath: instancePath + "/baseline", schemaPath: "#/definitions/BrowserArchitectureProposalCounts/required", keyword: "required", params: { missingProperty: "actualViolations" }, message: "must have required property 'actualViolations'" };
              if (vErrors === null) {
                vErrors = [err27];
              } else {
                vErrors.push(err27);
              }
              errors++;
            }
            if (data8.crossLayer === void 0) {
              const err28 = { instancePath: instancePath + "/baseline", schemaPath: "#/definitions/BrowserArchitectureProposalCounts/required", keyword: "required", params: { missingProperty: "crossLayer" }, message: "must have required property 'crossLayer'" };
              if (vErrors === null) {
                vErrors = [err28];
              } else {
                vErrors.push(err28);
              }
              errors++;
            }
            if (data8.outward === void 0) {
              const err29 = { instancePath: instancePath + "/baseline", schemaPath: "#/definitions/BrowserArchitectureProposalCounts/required", keyword: "required", params: { missingProperty: "outward" }, message: "must have required property 'outward'" };
              if (vErrors === null) {
                vErrors = [err29];
              } else {
                vErrors.push(err29);
              }
              errors++;
            }
            if (data8.unranked === void 0) {
              const err30 = { instancePath: instancePath + "/baseline", schemaPath: "#/definitions/BrowserArchitectureProposalCounts/required", keyword: "required", params: { missingProperty: "unranked" }, message: "must have required property 'unranked'" };
              if (vErrors === null) {
                vErrors = [err30];
              } else {
                vErrors.push(err30);
              }
              errors++;
            }
            if (data8.ruleStatus === void 0) {
              const err31 = { instancePath: instancePath + "/baseline", schemaPath: "#/definitions/BrowserArchitectureProposalCounts/required", keyword: "required", params: { missingProperty: "ruleStatus" }, message: "must have required property 'ruleStatus'" };
              if (vErrors === null) {
                vErrors = [err31];
              } else {
                vErrors.push(err31);
              }
              errors++;
            }
            for (const key2 in data8) {
              if (!(key2 === "relationships" || key2 === "actualViolations" || key2 === "crossLayer" || key2 === "outward" || key2 === "unranked" || key2 === "ruleStatus")) {
                const err32 = { instancePath: instancePath + "/baseline", schemaPath: "#/definitions/BrowserArchitectureProposalCounts/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err32];
                } else {
                  vErrors.push(err32);
                }
                errors++;
              }
            }
            if (data8.relationships !== void 0) {
              let data9 = data8.relationships;
              if (!(typeof data9 == "number" && isFinite(data9))) {
                const err33 = { instancePath: instancePath + "/baseline/relationships", schemaPath: "#/definitions/BrowserArchitectureProposalCounts/properties/relationships/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err33];
                } else {
                  vErrors.push(err33);
                }
                errors++;
              }
            }
            if (data8.actualViolations !== void 0) {
              let data10 = data8.actualViolations;
              if (!(typeof data10 == "number" && isFinite(data10))) {
                const err34 = { instancePath: instancePath + "/baseline/actualViolations", schemaPath: "#/definitions/BrowserArchitectureProposalCounts/properties/actualViolations/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err34];
                } else {
                  vErrors.push(err34);
                }
                errors++;
              }
            }
            if (data8.crossLayer !== void 0) {
              let data11 = data8.crossLayer;
              if (!(typeof data11 == "number" && isFinite(data11))) {
                const err35 = { instancePath: instancePath + "/baseline/crossLayer", schemaPath: "#/definitions/BrowserArchitectureProposalCounts/properties/crossLayer/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err35];
                } else {
                  vErrors.push(err35);
                }
                errors++;
              }
            }
            if (data8.outward !== void 0) {
              let data12 = data8.outward;
              if (!(typeof data12 == "number" && isFinite(data12))) {
                const err36 = { instancePath: instancePath + "/baseline/outward", schemaPath: "#/definitions/BrowserArchitectureProposalCounts/properties/outward/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err36];
                } else {
                  vErrors.push(err36);
                }
                errors++;
              }
            }
            if (data8.unranked !== void 0) {
              let data13 = data8.unranked;
              if (!(typeof data13 == "number" && isFinite(data13))) {
                const err37 = { instancePath: instancePath + "/baseline/unranked", schemaPath: "#/definitions/BrowserArchitectureProposalCounts/properties/unranked/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err37];
                } else {
                  vErrors.push(err37);
                }
                errors++;
              }
            }
            if (data8.ruleStatus !== void 0) {
              let data14 = data8.ruleStatus;
              if (typeof data14 !== "string") {
                const err38 = { instancePath: instancePath + "/baseline/ruleStatus", schemaPath: "#/definitions/BrowserArchitectureProposalCounts/properties/ruleStatus/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err38];
                } else {
                  vErrors.push(err38);
                }
                errors++;
              }
              if (!(data14 === "loaded" || data14 === "missing" || data14 === "invalid")) {
                const err39 = { instancePath: instancePath + "/baseline/ruleStatus", schemaPath: "#/definitions/BrowserArchitectureProposalCounts/properties/ruleStatus/enum", keyword: "enum", params: { allowedValues: schema14.properties.ruleStatus.enum }, message: "must be equal to one of the allowed values" };
                if (vErrors === null) {
                  vErrors = [err39];
                } else {
                  vErrors.push(err39);
                }
                errors++;
              }
            }
          } else {
            const err40 = { instancePath: instancePath + "/baseline", schemaPath: "#/definitions/BrowserArchitectureProposalCounts/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err40];
            } else {
              vErrors.push(err40);
            }
            errors++;
          }
        }
        if (data.current !== void 0) {
          let data15 = data.current;
          if (data15 && typeof data15 == "object" && !Array.isArray(data15)) {
            if (data15.relationships === void 0) {
              const err41 = { instancePath: instancePath + "/current", schemaPath: "#/definitions/BrowserArchitectureProposalCounts/required", keyword: "required", params: { missingProperty: "relationships" }, message: "must have required property 'relationships'" };
              if (vErrors === null) {
                vErrors = [err41];
              } else {
                vErrors.push(err41);
              }
              errors++;
            }
            if (data15.actualViolations === void 0) {
              const err42 = { instancePath: instancePath + "/current", schemaPath: "#/definitions/BrowserArchitectureProposalCounts/required", keyword: "required", params: { missingProperty: "actualViolations" }, message: "must have required property 'actualViolations'" };
              if (vErrors === null) {
                vErrors = [err42];
              } else {
                vErrors.push(err42);
              }
              errors++;
            }
            if (data15.crossLayer === void 0) {
              const err43 = { instancePath: instancePath + "/current", schemaPath: "#/definitions/BrowserArchitectureProposalCounts/required", keyword: "required", params: { missingProperty: "crossLayer" }, message: "must have required property 'crossLayer'" };
              if (vErrors === null) {
                vErrors = [err43];
              } else {
                vErrors.push(err43);
              }
              errors++;
            }
            if (data15.outward === void 0) {
              const err44 = { instancePath: instancePath + "/current", schemaPath: "#/definitions/BrowserArchitectureProposalCounts/required", keyword: "required", params: { missingProperty: "outward" }, message: "must have required property 'outward'" };
              if (vErrors === null) {
                vErrors = [err44];
              } else {
                vErrors.push(err44);
              }
              errors++;
            }
            if (data15.unranked === void 0) {
              const err45 = { instancePath: instancePath + "/current", schemaPath: "#/definitions/BrowserArchitectureProposalCounts/required", keyword: "required", params: { missingProperty: "unranked" }, message: "must have required property 'unranked'" };
              if (vErrors === null) {
                vErrors = [err45];
              } else {
                vErrors.push(err45);
              }
              errors++;
            }
            if (data15.ruleStatus === void 0) {
              const err46 = { instancePath: instancePath + "/current", schemaPath: "#/definitions/BrowserArchitectureProposalCounts/required", keyword: "required", params: { missingProperty: "ruleStatus" }, message: "must have required property 'ruleStatus'" };
              if (vErrors === null) {
                vErrors = [err46];
              } else {
                vErrors.push(err46);
              }
              errors++;
            }
            for (const key3 in data15) {
              if (!(key3 === "relationships" || key3 === "actualViolations" || key3 === "crossLayer" || key3 === "outward" || key3 === "unranked" || key3 === "ruleStatus")) {
                const err47 = { instancePath: instancePath + "/current", schemaPath: "#/definitions/BrowserArchitectureProposalCounts/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err47];
                } else {
                  vErrors.push(err47);
                }
                errors++;
              }
            }
            if (data15.relationships !== void 0) {
              let data16 = data15.relationships;
              if (!(typeof data16 == "number" && isFinite(data16))) {
                const err48 = { instancePath: instancePath + "/current/relationships", schemaPath: "#/definitions/BrowserArchitectureProposalCounts/properties/relationships/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err48];
                } else {
                  vErrors.push(err48);
                }
                errors++;
              }
            }
            if (data15.actualViolations !== void 0) {
              let data17 = data15.actualViolations;
              if (!(typeof data17 == "number" && isFinite(data17))) {
                const err49 = { instancePath: instancePath + "/current/actualViolations", schemaPath: "#/definitions/BrowserArchitectureProposalCounts/properties/actualViolations/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err49];
                } else {
                  vErrors.push(err49);
                }
                errors++;
              }
            }
            if (data15.crossLayer !== void 0) {
              let data18 = data15.crossLayer;
              if (!(typeof data18 == "number" && isFinite(data18))) {
                const err50 = { instancePath: instancePath + "/current/crossLayer", schemaPath: "#/definitions/BrowserArchitectureProposalCounts/properties/crossLayer/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err50];
                } else {
                  vErrors.push(err50);
                }
                errors++;
              }
            }
            if (data15.outward !== void 0) {
              let data19 = data15.outward;
              if (!(typeof data19 == "number" && isFinite(data19))) {
                const err51 = { instancePath: instancePath + "/current/outward", schemaPath: "#/definitions/BrowserArchitectureProposalCounts/properties/outward/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err51];
                } else {
                  vErrors.push(err51);
                }
                errors++;
              }
            }
            if (data15.unranked !== void 0) {
              let data20 = data15.unranked;
              if (!(typeof data20 == "number" && isFinite(data20))) {
                const err52 = { instancePath: instancePath + "/current/unranked", schemaPath: "#/definitions/BrowserArchitectureProposalCounts/properties/unranked/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                if (vErrors === null) {
                  vErrors = [err52];
                } else {
                  vErrors.push(err52);
                }
                errors++;
              }
            }
            if (data15.ruleStatus !== void 0) {
              let data21 = data15.ruleStatus;
              if (typeof data21 !== "string") {
                const err53 = { instancePath: instancePath + "/current/ruleStatus", schemaPath: "#/definitions/BrowserArchitectureProposalCounts/properties/ruleStatus/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err53];
                } else {
                  vErrors.push(err53);
                }
                errors++;
              }
              if (!(data21 === "loaded" || data21 === "missing" || data21 === "invalid")) {
                const err54 = { instancePath: instancePath + "/current/ruleStatus", schemaPath: "#/definitions/BrowserArchitectureProposalCounts/properties/ruleStatus/enum", keyword: "enum", params: { allowedValues: schema14.properties.ruleStatus.enum }, message: "must be equal to one of the allowed values" };
                if (vErrors === null) {
                  vErrors = [err54];
                } else {
                  vErrors.push(err54);
                }
                errors++;
              }
            }
          } else {
            const err55 = { instancePath: instancePath + "/current", schemaPath: "#/definitions/BrowserArchitectureProposalCounts/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err55];
            } else {
              vErrors.push(err55);
            }
            errors++;
          }
        }
        if (data.missing !== void 0) {
          let data22 = data.missing;
          if (Array.isArray(data22)) {
            const len2 = data22.length;
            for (let i2 = 0; i2 < len2; i2++) {
              if (typeof data22[i2] !== "string") {
                const err56 = { instancePath: instancePath + "/missing/" + i2, schemaPath: "#/properties/missing/items/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err56];
                } else {
                  vErrors.push(err56);
                }
                errors++;
              }
            }
          } else {
            const err57 = { instancePath: instancePath + "/missing", schemaPath: "#/properties/missing/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err57];
            } else {
              vErrors.push(err57);
            }
            errors++;
          }
        }
        if (data.implementationAllowed !== void 0) {
          if (typeof data.implementationAllowed !== "boolean") {
            const err58 = { instancePath: instancePath + "/implementationAllowed", schemaPath: "#/properties/implementationAllowed/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
            if (vErrors === null) {
              vErrors = [err58];
            } else {
              vErrors.push(err58);
            }
            errors++;
          }
        }
      } else {
        const err59 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err59];
        } else {
          vErrors.push(err59);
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
export default require_BrowserArchitectureProposalReview_validator();
