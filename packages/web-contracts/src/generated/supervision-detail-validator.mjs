var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// SupervisionDetail-validator.cjs
var require_SupervisionDetail_validator = __commonJS({
  "SupervisionDetail-validator.cjs"(exports, module) {
    module.exports = validate10;
    module.exports.default = validate10;
    var schema12 = { "anyOf": [{ "type": "object", "properties": { "kind": { "type": "string", "const": "timeline" }, "events": { "type": "array", "items": { "type": "object", "properties": { "id": { "type": "number" }, "at": { "type": "number" }, "kind": { "type": "string", "enum": ["dispatch", "status", "tool", "output", "message"] }, "title": { "type": "string" }, "text": { "type": "string" }, "peer": { "type": "string" }, "incoming": { "type": "boolean" } }, "required": ["id", "at", "kind", "title", "text", "peer", "incoming"], "additionalProperties": false } } }, "required": ["kind", "events"], "additionalProperties": false }, { "type": "object", "properties": { "kind": { "type": "string", "const": "results" }, "candidate": { "type": "string" }, "patch": { "type": "string" }, "files": { "type": "array", "items": { "type": "object", "properties": { "path": { "type": "string" }, "text": { "type": ["string", "null"] } }, "required": ["path", "text"], "additionalProperties": false } } }, "required": ["kind", "candidate", "patch", "files"], "additionalProperties": false }], "description": "\u6309\u73AF\u5883\u4E0E Goal \u67E5\u8BE2\u3002\u4EC5\u8FD4\u56DE\u9009\u4E2D\u59D4\u6D3E\u7684\u516C\u5F00\u4E8B\u4EF6\uFF0C\u6216\u5DF2\u9A8C\u6536\u5019\u9009\u76F8\u5BF9\u57FA\u7EBF\u7684\u6388\u6743\u6587\u672C\u53D8\u66F4\u3002" };
    function validate10(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      ;
      let vErrors = null;
      let errors = 0;
      const _errs1 = errors;
      let valid1 = false;
      const _errs2 = errors;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.kind === void 0) {
          const err0 = { instancePath, schemaPath: "#/definitions/SupervisionDetail/anyOf/0/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.events === void 0) {
          const err1 = { instancePath, schemaPath: "#/definitions/SupervisionDetail/anyOf/0/required", keyword: "required", params: { missingProperty: "events" }, message: "must have required property 'events'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "kind" || key0 === "events")) {
            const err2 = { instancePath, schemaPath: "#/definitions/SupervisionDetail/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
        }
        if (data.kind !== void 0) {
          let data0 = data.kind;
          if (typeof data0 !== "string") {
            const err3 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/SupervisionDetail/anyOf/0/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
          if ("timeline" !== data0) {
            const err4 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/SupervisionDetail/anyOf/0/properties/kind/const", keyword: "const", params: { allowedValue: "timeline" }, message: "must be equal to constant" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
        }
        if (data.events !== void 0) {
          let data1 = data.events;
          if (Array.isArray(data1)) {
            const len0 = data1.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data2 = data1[i0];
              if (data2 && typeof data2 == "object" && !Array.isArray(data2)) {
                if (data2.id === void 0) {
                  const err5 = { instancePath: instancePath + "/events/" + i0, schemaPath: "#/definitions/SupervisionDetail/anyOf/0/properties/events/items/required", keyword: "required", params: { missingProperty: "id" }, message: "must have required property 'id'" };
                  if (vErrors === null) {
                    vErrors = [err5];
                  } else {
                    vErrors.push(err5);
                  }
                  errors++;
                }
                if (data2.at === void 0) {
                  const err6 = { instancePath: instancePath + "/events/" + i0, schemaPath: "#/definitions/SupervisionDetail/anyOf/0/properties/events/items/required", keyword: "required", params: { missingProperty: "at" }, message: "must have required property 'at'" };
                  if (vErrors === null) {
                    vErrors = [err6];
                  } else {
                    vErrors.push(err6);
                  }
                  errors++;
                }
                if (data2.kind === void 0) {
                  const err7 = { instancePath: instancePath + "/events/" + i0, schemaPath: "#/definitions/SupervisionDetail/anyOf/0/properties/events/items/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
                  if (vErrors === null) {
                    vErrors = [err7];
                  } else {
                    vErrors.push(err7);
                  }
                  errors++;
                }
                if (data2.title === void 0) {
                  const err8 = { instancePath: instancePath + "/events/" + i0, schemaPath: "#/definitions/SupervisionDetail/anyOf/0/properties/events/items/required", keyword: "required", params: { missingProperty: "title" }, message: "must have required property 'title'" };
                  if (vErrors === null) {
                    vErrors = [err8];
                  } else {
                    vErrors.push(err8);
                  }
                  errors++;
                }
                if (data2.text === void 0) {
                  const err9 = { instancePath: instancePath + "/events/" + i0, schemaPath: "#/definitions/SupervisionDetail/anyOf/0/properties/events/items/required", keyword: "required", params: { missingProperty: "text" }, message: "must have required property 'text'" };
                  if (vErrors === null) {
                    vErrors = [err9];
                  } else {
                    vErrors.push(err9);
                  }
                  errors++;
                }
                if (data2.peer === void 0) {
                  const err10 = { instancePath: instancePath + "/events/" + i0, schemaPath: "#/definitions/SupervisionDetail/anyOf/0/properties/events/items/required", keyword: "required", params: { missingProperty: "peer" }, message: "must have required property 'peer'" };
                  if (vErrors === null) {
                    vErrors = [err10];
                  } else {
                    vErrors.push(err10);
                  }
                  errors++;
                }
                if (data2.incoming === void 0) {
                  const err11 = { instancePath: instancePath + "/events/" + i0, schemaPath: "#/definitions/SupervisionDetail/anyOf/0/properties/events/items/required", keyword: "required", params: { missingProperty: "incoming" }, message: "must have required property 'incoming'" };
                  if (vErrors === null) {
                    vErrors = [err11];
                  } else {
                    vErrors.push(err11);
                  }
                  errors++;
                }
                for (const key1 in data2) {
                  if (!(key1 === "id" || key1 === "at" || key1 === "kind" || key1 === "title" || key1 === "text" || key1 === "peer" || key1 === "incoming")) {
                    const err12 = { instancePath: instancePath + "/events/" + i0, schemaPath: "#/definitions/SupervisionDetail/anyOf/0/properties/events/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err12];
                    } else {
                      vErrors.push(err12);
                    }
                    errors++;
                  }
                }
                if (data2.id !== void 0) {
                  let data3 = data2.id;
                  if (!(typeof data3 == "number" && isFinite(data3))) {
                    const err13 = { instancePath: instancePath + "/events/" + i0 + "/id", schemaPath: "#/definitions/SupervisionDetail/anyOf/0/properties/events/items/properties/id/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err13];
                    } else {
                      vErrors.push(err13);
                    }
                    errors++;
                  }
                }
                if (data2.at !== void 0) {
                  let data4 = data2.at;
                  if (!(typeof data4 == "number" && isFinite(data4))) {
                    const err14 = { instancePath: instancePath + "/events/" + i0 + "/at", schemaPath: "#/definitions/SupervisionDetail/anyOf/0/properties/events/items/properties/at/type", keyword: "type", params: { type: "number" }, message: "must be number" };
                    if (vErrors === null) {
                      vErrors = [err14];
                    } else {
                      vErrors.push(err14);
                    }
                    errors++;
                  }
                }
                if (data2.kind !== void 0) {
                  let data5 = data2.kind;
                  if (typeof data5 !== "string") {
                    const err15 = { instancePath: instancePath + "/events/" + i0 + "/kind", schemaPath: "#/definitions/SupervisionDetail/anyOf/0/properties/events/items/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err15];
                    } else {
                      vErrors.push(err15);
                    }
                    errors++;
                  }
                  if (!(data5 === "dispatch" || data5 === "status" || data5 === "tool" || data5 === "output" || data5 === "message")) {
                    const err16 = { instancePath: instancePath + "/events/" + i0 + "/kind", schemaPath: "#/definitions/SupervisionDetail/anyOf/0/properties/events/items/properties/kind/enum", keyword: "enum", params: { allowedValues: schema12.anyOf[0].properties.events.items.properties.kind.enum }, message: "must be equal to one of the allowed values" };
                    if (vErrors === null) {
                      vErrors = [err16];
                    } else {
                      vErrors.push(err16);
                    }
                    errors++;
                  }
                }
                if (data2.title !== void 0) {
                  if (typeof data2.title !== "string") {
                    const err17 = { instancePath: instancePath + "/events/" + i0 + "/title", schemaPath: "#/definitions/SupervisionDetail/anyOf/0/properties/events/items/properties/title/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err17];
                    } else {
                      vErrors.push(err17);
                    }
                    errors++;
                  }
                }
                if (data2.text !== void 0) {
                  if (typeof data2.text !== "string") {
                    const err18 = { instancePath: instancePath + "/events/" + i0 + "/text", schemaPath: "#/definitions/SupervisionDetail/anyOf/0/properties/events/items/properties/text/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err18];
                    } else {
                      vErrors.push(err18);
                    }
                    errors++;
                  }
                }
                if (data2.peer !== void 0) {
                  if (typeof data2.peer !== "string") {
                    const err19 = { instancePath: instancePath + "/events/" + i0 + "/peer", schemaPath: "#/definitions/SupervisionDetail/anyOf/0/properties/events/items/properties/peer/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err19];
                    } else {
                      vErrors.push(err19);
                    }
                    errors++;
                  }
                }
                if (data2.incoming !== void 0) {
                  if (typeof data2.incoming !== "boolean") {
                    const err20 = { instancePath: instancePath + "/events/" + i0 + "/incoming", schemaPath: "#/definitions/SupervisionDetail/anyOf/0/properties/events/items/properties/incoming/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                    if (vErrors === null) {
                      vErrors = [err20];
                    } else {
                      vErrors.push(err20);
                    }
                    errors++;
                  }
                }
              } else {
                const err21 = { instancePath: instancePath + "/events/" + i0, schemaPath: "#/definitions/SupervisionDetail/anyOf/0/properties/events/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err21];
                } else {
                  vErrors.push(err21);
                }
                errors++;
              }
            }
          } else {
            const err22 = { instancePath: instancePath + "/events", schemaPath: "#/definitions/SupervisionDetail/anyOf/0/properties/events/type", keyword: "type", params: { type: "array" }, message: "must be array" };
            if (vErrors === null) {
              vErrors = [err22];
            } else {
              vErrors.push(err22);
            }
            errors++;
          }
        }
      } else {
        const err23 = { instancePath, schemaPath: "#/definitions/SupervisionDetail/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err23];
        } else {
          vErrors.push(err23);
        }
        errors++;
      }
      var _valid0 = _errs2 === errors;
      valid1 = valid1 || _valid0;
      if (!valid1) {
        const _errs26 = errors;
        if (data && typeof data == "object" && !Array.isArray(data)) {
          if (data.kind === void 0) {
            const err24 = { instancePath, schemaPath: "#/definitions/SupervisionDetail/anyOf/1/required", keyword: "required", params: { missingProperty: "kind" }, message: "must have required property 'kind'" };
            if (vErrors === null) {
              vErrors = [err24];
            } else {
              vErrors.push(err24);
            }
            errors++;
          }
          if (data.candidate === void 0) {
            const err25 = { instancePath, schemaPath: "#/definitions/SupervisionDetail/anyOf/1/required", keyword: "required", params: { missingProperty: "candidate" }, message: "must have required property 'candidate'" };
            if (vErrors === null) {
              vErrors = [err25];
            } else {
              vErrors.push(err25);
            }
            errors++;
          }
          if (data.patch === void 0) {
            const err26 = { instancePath, schemaPath: "#/definitions/SupervisionDetail/anyOf/1/required", keyword: "required", params: { missingProperty: "patch" }, message: "must have required property 'patch'" };
            if (vErrors === null) {
              vErrors = [err26];
            } else {
              vErrors.push(err26);
            }
            errors++;
          }
          if (data.files === void 0) {
            const err27 = { instancePath, schemaPath: "#/definitions/SupervisionDetail/anyOf/1/required", keyword: "required", params: { missingProperty: "files" }, message: "must have required property 'files'" };
            if (vErrors === null) {
              vErrors = [err27];
            } else {
              vErrors.push(err27);
            }
            errors++;
          }
          for (const key2 in data) {
            if (!(key2 === "kind" || key2 === "candidate" || key2 === "patch" || key2 === "files")) {
              const err28 = { instancePath, schemaPath: "#/definitions/SupervisionDetail/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
              if (vErrors === null) {
                vErrors = [err28];
              } else {
                vErrors.push(err28);
              }
              errors++;
            }
          }
          if (data.kind !== void 0) {
            let data10 = data.kind;
            if (typeof data10 !== "string") {
              const err29 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/SupervisionDetail/anyOf/1/properties/kind/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err29];
              } else {
                vErrors.push(err29);
              }
              errors++;
            }
            if ("results" !== data10) {
              const err30 = { instancePath: instancePath + "/kind", schemaPath: "#/definitions/SupervisionDetail/anyOf/1/properties/kind/const", keyword: "const", params: { allowedValue: "results" }, message: "must be equal to constant" };
              if (vErrors === null) {
                vErrors = [err30];
              } else {
                vErrors.push(err30);
              }
              errors++;
            }
          }
          if (data.candidate !== void 0) {
            if (typeof data.candidate !== "string") {
              const err31 = { instancePath: instancePath + "/candidate", schemaPath: "#/definitions/SupervisionDetail/anyOf/1/properties/candidate/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err31];
              } else {
                vErrors.push(err31);
              }
              errors++;
            }
          }
          if (data.patch !== void 0) {
            if (typeof data.patch !== "string") {
              const err32 = { instancePath: instancePath + "/patch", schemaPath: "#/definitions/SupervisionDetail/anyOf/1/properties/patch/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err32];
              } else {
                vErrors.push(err32);
              }
              errors++;
            }
          }
          if (data.files !== void 0) {
            let data13 = data.files;
            if (Array.isArray(data13)) {
              const len1 = data13.length;
              for (let i1 = 0; i1 < len1; i1++) {
                let data14 = data13[i1];
                if (data14 && typeof data14 == "object" && !Array.isArray(data14)) {
                  if (data14.path === void 0) {
                    const err33 = { instancePath: instancePath + "/files/" + i1, schemaPath: "#/definitions/SupervisionDetail/anyOf/1/properties/files/items/required", keyword: "required", params: { missingProperty: "path" }, message: "must have required property 'path'" };
                    if (vErrors === null) {
                      vErrors = [err33];
                    } else {
                      vErrors.push(err33);
                    }
                    errors++;
                  }
                  if (data14.text === void 0) {
                    const err34 = { instancePath: instancePath + "/files/" + i1, schemaPath: "#/definitions/SupervisionDetail/anyOf/1/properties/files/items/required", keyword: "required", params: { missingProperty: "text" }, message: "must have required property 'text'" };
                    if (vErrors === null) {
                      vErrors = [err34];
                    } else {
                      vErrors.push(err34);
                    }
                    errors++;
                  }
                  for (const key3 in data14) {
                    if (!(key3 === "path" || key3 === "text")) {
                      const err35 = { instancePath: instancePath + "/files/" + i1, schemaPath: "#/definitions/SupervisionDetail/anyOf/1/properties/files/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err35];
                      } else {
                        vErrors.push(err35);
                      }
                      errors++;
                    }
                  }
                  if (data14.path !== void 0) {
                    if (typeof data14.path !== "string") {
                      const err36 = { instancePath: instancePath + "/files/" + i1 + "/path", schemaPath: "#/definitions/SupervisionDetail/anyOf/1/properties/files/items/properties/path/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err36];
                      } else {
                        vErrors.push(err36);
                      }
                      errors++;
                    }
                  }
                  if (data14.text !== void 0) {
                    let data16 = data14.text;
                    if (typeof data16 !== "string" && data16 !== null) {
                      const err37 = { instancePath: instancePath + "/files/" + i1 + "/text", schemaPath: "#/definitions/SupervisionDetail/anyOf/1/properties/files/items/properties/text/type", keyword: "type", params: { type: schema12.anyOf[1].properties.files.items.properties.text.type }, message: "must be string,null" };
                      if (vErrors === null) {
                        vErrors = [err37];
                      } else {
                        vErrors.push(err37);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err38 = { instancePath: instancePath + "/files/" + i1, schemaPath: "#/definitions/SupervisionDetail/anyOf/1/properties/files/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err38];
                  } else {
                    vErrors.push(err38);
                  }
                  errors++;
                }
              }
            } else {
              const err39 = { instancePath: instancePath + "/files", schemaPath: "#/definitions/SupervisionDetail/anyOf/1/properties/files/type", keyword: "type", params: { type: "array" }, message: "must be array" };
              if (vErrors === null) {
                vErrors = [err39];
              } else {
                vErrors.push(err39);
              }
              errors++;
            }
          }
        } else {
          const err40 = { instancePath, schemaPath: "#/definitions/SupervisionDetail/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err40];
          } else {
            vErrors.push(err40);
          }
          errors++;
        }
        var _valid0 = _errs26 === errors;
        valid1 = valid1 || _valid0;
      }
      if (!valid1) {
        const err41 = { instancePath, schemaPath: "#/definitions/SupervisionDetail/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
        if (vErrors === null) {
          vErrors = [err41];
        } else {
          vErrors.push(err41);
        }
        errors++;
      } else {
        errors = _errs1;
        if (vErrors !== null) {
          if (_errs1) {
            vErrors.length = _errs1;
          } else {
            vErrors = null;
          }
        }
      }
      validate10.errors = vErrors;
      return errors === 0;
    }
  }
});
export default require_SupervisionDetail_validator();
