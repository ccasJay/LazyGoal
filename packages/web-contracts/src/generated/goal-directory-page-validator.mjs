var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// BrowserGoalDirectoryPage-validator.cjs
var require_BrowserGoalDirectoryPage_validator = __commonJS({
  "BrowserGoalDirectoryPage-validator.cjs"(exports, module) {
    module.exports = validate10;
    module.exports.default = validate10;
    var schema12 = { "type": "object", "properties": { "path": { "type": "string", "description": "\u6240\u5217\u76EE\u5F55\u7684\u76F8\u5BF9\u8DEF\u5F84\uFF0C\u7A7A\u4E32\u8868\u793A\u6839\u3002" }, "entries": { "type": "array", "items": { "type": "object", "properties": { "name": { "type": "string" }, "path": { "type": "string" }, "kind": { "type": "string", "enum": ["directory", "file"] } }, "required": ["name", "path", "kind"], "additionalProperties": false }, "description": "\u4EC5\u8FD4\u56DE\u5F53\u524D\u9875\u7684\u53EF\u89C1\u666E\u901A\u76EE\u5F55\u4E0E\u6587\u4EF6\uFF0C\u4E0D\u5305\u542B\u6B63\u6587\u3002", "maxItems": 200 }, "nextCursor": { "type": "string", "description": "\u670D\u52A1\u7AEF\u751F\u6210\u7684\u7EED\u9875\u51ED\u636E\uFF1B\u4E0D\u5B58\u5728\u8868\u793A\u672C\u9875\u5DF2\u5230\u5E95\u3002" } }, "required": ["path", "entries"], "additionalProperties": false, "description": "Goal \u6267\u884C\u76EE\u5F55\u4E2D\u67D0\u4E00\u5C42\u7684\u53EF\u89C1\u76F4\u63A5\u5B50\u9879\uFF1B\u8DEF\u5F84\u5747\u76F8\u5BF9\u51BB\u7ED3\u6267\u884C\u6839\uFF0C\u6E38\u6807\u4E0D\u53EF\u8DE8\u76EE\u5F55\u6216\u9879\u76EE\u590D\u7528\u3002" };
    function validate10(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      ;
      let vErrors = null;
      let errors = 0;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.path === void 0) {
          const err0 = { instancePath, schemaPath: "#/definitions/BrowserGoalDirectoryPage/required", keyword: "required", params: { missingProperty: "path" }, message: "must have required property 'path'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.entries === void 0) {
          const err1 = { instancePath, schemaPath: "#/definitions/BrowserGoalDirectoryPage/required", keyword: "required", params: { missingProperty: "entries" }, message: "must have required property 'entries'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "path" || key0 === "entries" || key0 === "nextCursor")) {
            const err2 = { instancePath, schemaPath: "#/definitions/BrowserGoalDirectoryPage/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
        }
        if (data.path !== void 0) {
          if (typeof data.path !== "string") {
            const err3 = { instancePath: instancePath + "/path", schemaPath: "#/definitions/BrowserGoalDirectoryPage/properties/path/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
        }
        if (data.entries !== void 0) {
          let data1 = data.entries;
          if (Array.isArray(data1)) {
            if (data1.length > 200) {
              const err4 = { instancePath: instancePath + "/entries", schemaPath: "#/definitions/BrowserGoalDirectoryPage/properties/entries/maxItems", keyword: "maxItems", params: { limit: 200 }, message: "must NOT have more than 200 items" };
              if (vErrors === null) {
                vErrors = [err4];
              } else {
                vErrors.push(err4);
              }
              errors++;
            }
            const len0 = data1.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data2 = data1[i0];
              if (data2 && typeof data2 == "object" && !Array.isArray(data2)) {
                if (data2.name === void 0) {
                  const err5 = { instancePath: instancePath + "/entries/" + i0, schemaPath: "#/definitions/BrowserGoalDirectoryPage/properties/entries/items/required", keyword: "required", params: { missingProperty: "name" }, message: "must have required property 'name'" };
                  if (vErrors === null) {
                    vErrors = [err5];
                  } else {
                    vErrors.push(err5);
                  }
                  errors++;
                }
                if (data2.path === void 0) {
                  const err6 = { instancePath: instancePath + "/entries/" + i0, schemaPath: "#/definitions/BrowserGoalDirectoryPage/properties/entries/items/required", keyword: "required", params: { missingProperty: "path" }, message: "must have required property 'path'" };
                  if (vErrors === null) {
                    vErrors = [err6];
                  } else {
                    vErrors.push(err6);
                  }
                  errors++;
                }
                if (data2.kind === void 0) {
                  const err7 = { instancePath: instancePath + "/entries/" + i0, schemaPath: "#/definitions/BrowserGoalDirectoryPage/properties/entries/items/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                  if (vErrors === null) {
                    vErrors = [err7];
                  } else {
                    vErrors.push(err7);
                  }
                  errors++;
                }
                for (const key1 in data2) {
                  if (!(key1 === "name" || key1 === "path" || key1 === "kind")) {
                    const err8 = { instancePath: instancePath + "/entries/" + i0, schemaPath: "#/definitions/BrowserGoalDirectoryPage/properties/entries/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err8];
                    } else {
                      vErrors.push(err8);
                    }
                    errors++;
                  }
                }
                if (data2.name !== void 0) {
                  if (typeof data2.name !== "string") {
                    const err9 = { instancePath: instancePath + "/entries/" + i0 + "/name", schemaPath: "#/definitions/BrowserGoalDirectoryPage/properties/entries/items/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err9];
                    } else {
                      vErrors.push(err9);
                    }
                    errors++;
                  }
                }
                if (data2.path !== void 0) {
                  if (typeof data2.path !== "string") {
                    const err10 = { instancePath: instancePath + "/entries/" + i0 + "/path", schemaPath: "#/definitions/BrowserGoalDirectoryPage/properties/entries/items/properties/path/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err10];
                    } else {
                      vErrors.push(err10);
                    }
                    errors++;
                  }
                }
                if (data2.kind !== void 0) {
                  let data5 = data2.kind;
                  if (typeof data5 !== "string") {
                    const err11 = { instancePath: instancePath + "/entries/" + i0 + "/kind", schemaPath: "#/definitions/BrowserGoalDirectoryPage/properties/entries/items/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err11];
                    } else {
                      vErrors.push(err11);
                    }
                    errors++;
                  }
                  if (!(data5 === "directory" || data5 === "file")) {
                    const err12 = { instancePath: instancePath + "/entries/" + i0 + "/kind", schemaPath: "#/definitions/BrowserGoalDirectoryPage/properties/entries/items/properties/kind/enum", keyword: "enum", params: { allowedValues: schema12.properties.entries.items.properties.kind.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err12];
                    } else {
                      vErrors.push(err12);
                    }
                    errors++;
                  }
                }
              } else {
                const err13 = { instancePath: instancePath + "/entries/" + i0, schemaPath: "#/definitions/BrowserGoalDirectoryPage/properties/entries/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err13];
                } else {
                  vErrors.push(err13);
                }
                errors++;
              }
            }
          } else {
            const err14 = { instancePath: instancePath + "/entries", schemaPath: "#/definitions/BrowserGoalDirectoryPage/properties/entries/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err14];
            } else {
              vErrors.push(err14);
            }
            errors++;
          }
        }
        if (data.nextCursor !== void 0) {
          if (typeof data.nextCursor !== "string") {
            const err15 = { instancePath: instancePath + "/nextCursor", schemaPath: "#/definitions/BrowserGoalDirectoryPage/properties/nextCursor/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err15];
            } else {
              vErrors.push(err15);
            }
            errors++;
          }
        }
      } else {
        const err16 = { instancePath, schemaPath: "#/definitions/BrowserGoalDirectoryPage/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err16];
        } else {
          vErrors.push(err16);
        }
        errors++;
      }
      validate10.errors = vErrors;
      return errors === 0;
    }
  }
});
export default require_BrowserGoalDirectoryPage_validator();
