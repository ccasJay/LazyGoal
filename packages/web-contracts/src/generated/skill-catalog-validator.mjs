var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// BrowserSkillCatalog-validator.cjs
var require_BrowserSkillCatalog_validator = __commonJS({
  "BrowserSkillCatalog-validator.cjs"(exports, module) {
    module.exports = validate10;
    module.exports.default = validate10;
    var schema12 = { "type": "object", "properties": { "skills": { "type": "array", "items": { "type": "object", "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "description": { "type": "string" }, "scope": { "type": "string", "enum": ["global", "project"] }, "version": { "type": "string" } }, "required": ["id", "name", "description", "scope", "version"], "additionalProperties": false } }, "active": { "anyOf": [{ "type": "object", "properties": { "id": { "type": "string" }, "version": { "type": "string" }, "source": { "type": "string", "enum": ["user", "agent"] } }, "required": ["id", "version", "source"], "additionalProperties": false }, { "type": "null" }] } }, "required": ["skills", "active"], "additionalProperties": false, "description": "\u5F53\u524D\u4F5C\u7528\u57DF\u7684\u5019\u9009\u76EE\u5F55\u548C Goal \u5DF2\u63D0\u4EA4\u7684\u7ED1\u5B9A\u3002\u5019\u9009\u4E0D\u542B\u6B63\u6587\uFF0Cactive \u4E0D\u8868\u793A\u65B0\u4E00\u6B21\u8C03\u7528\u3002" };
    function validate10(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      ;
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.skills === void 0) {
          const err0 = { instancePath, schemaPath: "#/definitions/BrowserSkillCatalog/required", keyword: "required", params: { missingProperty: "skills" }, message: "must have required property 'skills'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.active === void 0) {
          const err1 = { instancePath, schemaPath: "#/definitions/BrowserSkillCatalog/required", keyword: "required", params: { missingProperty: "active" }, message: "must have required property 'active'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "skills" || key0 === "active")) {
            const err2 = { instancePath, schemaPath: "#/definitions/BrowserSkillCatalog/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
        }
        if (data.skills !== void 0) {
          let data0 = data.skills;
          if (Array.isArray(data0)) {
            const len0 = data0.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data1 = data0[i0];
              if (data1 && typeof data1 == "object" && !Array.isArray(data1)) {
                if (data1.id === void 0) {
                  const err3 = { instancePath: instancePath + "/skills/" + i0, schemaPath: "#/definitions/BrowserSkillCatalog/properties/skills/items/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                  if (vErrors === null) {
                    vErrors = [err3];
                  } else {
                    vErrors.push(err3);
                  }
                  errors++;
                }
                if (data1.name === void 0) {
                  const err4 = { instancePath: instancePath + "/skills/" + i0, schemaPath: "#/definitions/BrowserSkillCatalog/properties/skills/items/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                  if (vErrors === null) {
                    vErrors = [err4];
                  } else {
                    vErrors.push(err4);
                  }
                  errors++;
                }
                if (data1.description === void 0) {
                  const err5 = { instancePath: instancePath + "/skills/" + i0, schemaPath: "#/definitions/BrowserSkillCatalog/properties/skills/items/required", keyword: "required", params: { missingProperty: "description" }, message: "must have required property 'description'" };
                  if (vErrors === null) {
                    vErrors = [err5];
                  } else {
                    vErrors.push(err5);
                  }
                  errors++;
                }
                if (data1.scope === void 0) {
                  const err6 = { instancePath: instancePath + "/skills/" + i0, schemaPath: "#/definitions/BrowserSkillCatalog/properties/skills/items/required", keyword: "required", params: { missingProperty: "scope" }, message: "must have required property 'scope'" };
                  if (vErrors === null) {
                    vErrors = [err6];
                  } else {
                    vErrors.push(err6);
                  }
                  errors++;
                }
                if (data1.version === void 0) {
                  const err7 = { instancePath: instancePath + "/skills/" + i0, schemaPath: "#/definitions/BrowserSkillCatalog/properties/skills/items/required", keyword: "required", params: { missingProperty: "version" }, message: "must have required property 'version'" };
                  if (vErrors === null) {
                    vErrors = [err7];
                  } else {
                    vErrors.push(err7);
                  }
                  errors++;
                }
                for (const key1 in data1) {
                  if (!(key1 === "id" || key1 === "name" || key1 === "description" || key1 === "scope" || key1 === "version")) {
                    const err8 = { instancePath: instancePath + "/skills/" + i0, schemaPath: "#/definitions/BrowserSkillCatalog/properties/skills/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err8];
                    } else {
                      vErrors.push(err8);
                    }
                    errors++;
                  }
                }
                if (data1.id !== void 0) {
                  if (typeof data1.id !== "string") {
                    const err9 = { instancePath: instancePath + "/skills/" + i0 + "/id", schemaPath: "#/definitions/BrowserSkillCatalog/properties/skills/items/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err9];
                    } else {
                      vErrors.push(err9);
                    }
                    errors++;
                  }
                }
                if (data1.name !== void 0) {
                  if (typeof data1.name !== "string") {
                    const err10 = { instancePath: instancePath + "/skills/" + i0 + "/name", schemaPath: "#/definitions/BrowserSkillCatalog/properties/skills/items/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err10];
                    } else {
                      vErrors.push(err10);
                    }
                    errors++;
                  }
                }
                if (data1.description !== void 0) {
                  if (typeof data1.description !== "string") {
                    const err11 = { instancePath: instancePath + "/skills/" + i0 + "/description", schemaPath: "#/definitions/BrowserSkillCatalog/properties/skills/items/properties/description/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err11];
                    } else {
                      vErrors.push(err11);
                    }
                    errors++;
                  }
                }
                if (data1.scope !== void 0) {
                  let data5 = data1.scope;
                  if (typeof data5 !== "string") {
                    const err12 = { instancePath: instancePath + "/skills/" + i0 + "/scope", schemaPath: "#/definitions/BrowserSkillCatalog/properties/skills/items/properties/scope/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err12];
                    } else {
                      vErrors.push(err12);
                    }
                    errors++;
                  }
                  if (!(data5 === "global" || data5 === "project")) {
                    const err13 = { instancePath: instancePath + "/skills/" + i0 + "/scope", schemaPath: "#/definitions/BrowserSkillCatalog/properties/skills/items/properties/scope/enum", keyword: "enum", params: { allowedValues: schema12.properties.skills.items.properties.scope.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err13];
                    } else {
                      vErrors.push(err13);
                    }
                    errors++;
                  }
                }
                if (data1.version !== void 0) {
                  if (typeof data1.version !== "string") {
                    const err14 = { instancePath: instancePath + "/skills/" + i0 + "/version", schemaPath: "#/definitions/BrowserSkillCatalog/properties/skills/items/properties/version/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err14];
                    } else {
                      vErrors.push(err14);
                    }
                    errors++;
                  }
                }
              } else {
                const err15 = { instancePath: instancePath + "/skills/" + i0, schemaPath: "#/definitions/BrowserSkillCatalog/properties/skills/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err15];
                } else {
                  vErrors.push(err15);
                }
                errors++;
              }
            }
          } else {
            const err16 = { instancePath: instancePath + "/skills", schemaPath: "#/definitions/BrowserSkillCatalog/properties/skills/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err16];
            } else {
              vErrors.push(err16);
            }
            errors++;
          }
        }
        if (data.active !== void 0) {
          let data7 = data.active;
          const _errs19 = errors;
          let valid5 = false;
          const _errs20 = errors;
          if (data7 && typeof data7 == "object" && !Array.isArray(data7)) {
            if (data7.id === void 0) {
              const err17 = { instancePath: instancePath + "/active", schemaPath: "#/definitions/BrowserSkillCatalog/properties/active/anyOf/0/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
              if (vErrors === null) {
                vErrors = [err17];
              } else {
                vErrors.push(err17);
              }
              errors++;
            }
            if (data7.version === void 0) {
              const err18 = { instancePath: instancePath + "/active", schemaPath: "#/definitions/BrowserSkillCatalog/properties/active/anyOf/0/required", keyword: "required", params: { missingProperty: "version" }, message: "must have required property 'version'" };
              if (vErrors === null) {
                vErrors = [err18];
              } else {
                vErrors.push(err18);
              }
              errors++;
            }
            if (data7.source === void 0) {
              const err19 = { instancePath: instancePath + "/active", schemaPath: "#/definitions/BrowserSkillCatalog/properties/active/anyOf/0/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
              if (vErrors === null) {
                vErrors = [err19];
              } else {
                vErrors.push(err19);
              }
              errors++;
            }
            for (const key2 in data7) {
              if (!(key2 === "id" || key2 === "version" || key2 === "source")) {
                const err20 = { instancePath: instancePath + "/active", schemaPath: "#/definitions/BrowserSkillCatalog/properties/active/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err20];
                } else {
                  vErrors.push(err20);
                }
                errors++;
              }
            }
            if (data7.id !== void 0) {
              if (typeof data7.id !== "string") {
                const err21 = { instancePath: instancePath + "/active/id", schemaPath: "#/definitions/BrowserSkillCatalog/properties/active/anyOf/0/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err21];
                } else {
                  vErrors.push(err21);
                }
                errors++;
              }
            }
            if (data7.version !== void 0) {
              if (typeof data7.version !== "string") {
                const err22 = { instancePath: instancePath + "/active/version", schemaPath: "#/definitions/BrowserSkillCatalog/properties/active/anyOf/0/properties/version/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err22];
                } else {
                  vErrors.push(err22);
                }
                errors++;
              }
            }
            if (data7.source !== void 0) {
              let data10 = data7.source;
              if (typeof data10 !== "string") {
                const err23 = { instancePath: instancePath + "/active/source", schemaPath: "#/definitions/BrowserSkillCatalog/properties/active/anyOf/0/properties/source/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err23];
                } else {
                  vErrors.push(err23);
                }
                errors++;
              }
              if (!(data10 === "user" || data10 === "agent")) {
                const err24 = { instancePath: instancePath + "/active/source", schemaPath: "#/definitions/BrowserSkillCatalog/properties/active/anyOf/0/properties/source/enum", keyword: "enum", params: { allowedValues: schema12.properties.active.anyOf[0].properties.source.enum }, message: "must be equal to one of the allowed values" };
                if (vErrors === null) {
                  vErrors = [err24];
                } else {
                  vErrors.push(err24);
                }
                errors++;
              }
            }
          } else {
            const err25 = { instancePath: instancePath + "/active", schemaPath: "#/definitions/BrowserSkillCatalog/properties/active/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err25];
            } else {
              vErrors.push(err25);
            }
            errors++;
          }
          var _valid0 = _errs20 === errors;
          valid5 = valid5 || _valid0;
          if (!valid5) {
            const _errs29 = errors;
            if (data7 !== null) {
              const err26 = { instancePath: instancePath + "/active", schemaPath: "#/definitions/BrowserSkillCatalog/properties/active/anyOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
              if (vErrors === null) {
                vErrors = [err26];
              } else {
                vErrors.push(err26);
              }
              errors++;
            }
            var _valid0 = _errs29 === errors;
            valid5 = valid5 || _valid0;
          }
          if (!valid5) {
            const err27 = { instancePath: instancePath + "/active", schemaPath: "#/definitions/BrowserSkillCatalog/properties/active/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
            if (vErrors === null) {
              vErrors = [err27];
            } else {
              vErrors.push(err27);
            }
            errors++;
          } else {
            errors = _errs19;
            if (vErrors !== null) {
              if (_errs19) {
                vErrors.length = _errs19;
              } else {
                vErrors = null;
              }
            }
          }
        }
      } else {
        const err28 = { instancePath, schemaPath: "#/definitions/BrowserSkillCatalog/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err28];
        } else {
          vErrors.push(err28);
        }
        errors++;
      }
      validate10.errors = vErrors;
      return errors === 0;
    }
  }
});
export default require_BrowserSkillCatalog_validator();
