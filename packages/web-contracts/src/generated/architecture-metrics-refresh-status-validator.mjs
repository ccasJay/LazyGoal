var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// BrowserArchitectureMetricsRefreshStatus-validator.cjs
var require_BrowserArchitectureMetricsRefreshStatus_validator = __commonJS({
  "BrowserArchitectureMetricsRefreshStatus-validator.cjs"(exports, module) {
    module.exports = validate10;
    module.exports.default = validate10;
    function validate10(data, { instancePath = "", parentData, parentDataProperty, rootData = data } = {}) {
      ;
      let vErrors = null;
      let errors = 0;
      const _errs1 = errors;
      let valid1 = false;
      const _errs2 = errors;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.scope === void 0) {
          const err0 = { instancePath, schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf/0/required", keyword: "required", params: { missingProperty: "scope" }, message: "must have required property 'scope'" };
          if (vErrors === null) {
            vErrors = [err0];
          } else {
            vErrors.push(err0);
          }
          errors++;
        }
        if (data.state === void 0) {
          const err1 = { instancePath, schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf/0/required", keyword: "required", params: { missingProperty: "state" }, message: "must have required property 'state'" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        for (const key0 in data) {
          if (!(key0 === "scope" || key0 === "state")) {
            const err2 = { instancePath, schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
        }
        if (data.scope !== void 0) {
          if (typeof data.scope !== "string") {
            const err3 = { instancePath: instancePath + "/scope", schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf/0/properties/scope/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
        }
        if (data.state !== void 0) {
          let data1 = data.state;
          if (typeof data1 !== "string") {
            const err4 = { instancePath: instancePath + "/state", schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf/0/properties/state/type", keyword: "type", params: { type: "string" }, message: "must be string" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
          if ("idle" !== data1) {
            const err5 = { instancePath: instancePath + "/state", schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf/0/properties/state/const", keyword: "const", params: { allowedValue: "idle" }, message: "must be equal to constant" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
        }
      } else {
        const err6 = { instancePath, schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
        if (vErrors === null) {
          vErrors = [err6];
        } else {
          vErrors.push(err6);
        }
        errors++;
      }
      var _valid0 = _errs2 === errors;
      valid1 = valid1 || _valid0;
      if (!valid1) {
        const _errs9 = errors;
        if (data && typeof data == "object" && !Array.isArray(data)) {
          if (data.scope === void 0) {
            const err7 = { instancePath, schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf/1/required", keyword: "required", params: { missingProperty: "scope" }, message: "must have required property 'scope'" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
          if (data.state === void 0) {
            const err8 = { instancePath, schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf/1/required", keyword: "required", params: { missingProperty: "state" }, message: "must have required property 'state'" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
          for (const key1 in data) {
            if (!(key1 === "scope" || key1 === "state")) {
              const err9 = { instancePath, schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
              if (vErrors === null) {
                vErrors = [err9];
              } else {
                vErrors.push(err9);
              }
              errors++;
            }
          }
          if (data.scope !== void 0) {
            if (typeof data.scope !== "string") {
              const err10 = { instancePath: instancePath + "/scope", schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf/1/properties/scope/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err10];
              } else {
                vErrors.push(err10);
              }
              errors++;
            }
          }
          if (data.state !== void 0) {
            let data3 = data.state;
            if (typeof data3 !== "string") {
              const err11 = { instancePath: instancePath + "/state", schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf/1/properties/state/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err11];
              } else {
                vErrors.push(err11);
              }
              errors++;
            }
            if ("running" !== data3) {
              const err12 = { instancePath: instancePath + "/state", schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf/1/properties/state/const", keyword: "const", params: { allowedValue: "running" }, message: "must be equal to constant" };
              if (vErrors === null) {
                vErrors = [err12];
              } else {
                vErrors.push(err12);
              }
              errors++;
            }
          }
        } else {
          const err13 = { instancePath, schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err13];
          } else {
            vErrors.push(err13);
          }
          errors++;
        }
        var _valid0 = _errs9 === errors;
        valid1 = valid1 || _valid0;
        if (!valid1) {
          const _errs16 = errors;
          if (data && typeof data == "object" && !Array.isArray(data)) {
            if (data.scope === void 0) {
              const err14 = { instancePath, schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf/2/required", keyword: "required", params: { missingProperty: "scope" }, message: "must have required property 'scope'" };
              if (vErrors === null) {
                vErrors = [err14];
              } else {
                vErrors.push(err14);
              }
              errors++;
            }
            if (data.state === void 0) {
              const err15 = { instancePath, schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf/2/required", keyword: "required", params: { missingProperty: "state" }, message: "must have required property 'state'" };
              if (vErrors === null) {
                vErrors = [err15];
              } else {
                vErrors.push(err15);
              }
              errors++;
            }
            if (data.collectedAt === void 0) {
              const err16 = { instancePath, schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf/2/required", keyword: "required", params: { missingProperty: "collectedAt" }, message: "must have required property 'collectedAt'" };
              if (vErrors === null) {
                vErrors = [err16];
              } else {
                vErrors.push(err16);
              }
              errors++;
            }
            for (const key2 in data) {
              if (!(key2 === "scope" || key2 === "state" || key2 === "collectedAt")) {
                const err17 = { instancePath, schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                if (vErrors === null) {
                  vErrors = [err17];
                } else {
                  vErrors.push(err17);
                }
                errors++;
              }
            }
            if (data.scope !== void 0) {
              if (typeof data.scope !== "string") {
                const err18 = { instancePath: instancePath + "/scope", schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf/2/properties/scope/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err18];
                } else {
                  vErrors.push(err18);
                }
                errors++;
              }
            }
            if (data.state !== void 0) {
              let data5 = data.state;
              if (typeof data5 !== "string") {
                const err19 = { instancePath: instancePath + "/state", schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf/2/properties/state/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err19];
                } else {
                  vErrors.push(err19);
                }
                errors++;
              }
              if ("succeeded" !== data5) {
                const err20 = { instancePath: instancePath + "/state", schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf/2/properties/state/const", keyword: "const", params: { allowedValue: "succeeded" }, message: "must be equal to constant" };
                if (vErrors === null) {
                  vErrors = [err20];
                } else {
                  vErrors.push(err20);
                }
                errors++;
              }
            }
            if (data.collectedAt !== void 0) {
              if (typeof data.collectedAt !== "string") {
                const err21 = { instancePath: instancePath + "/collectedAt", schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf/2/properties/collectedAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err21];
                } else {
                  vErrors.push(err21);
                }
                errors++;
              }
            }
          } else {
            const err22 = { instancePath, schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
            if (vErrors === null) {
              vErrors = [err22];
            } else {
              vErrors.push(err22);
            }
            errors++;
          }
          var _valid0 = _errs16 === errors;
          valid1 = valid1 || _valid0;
          if (!valid1) {
            const _errs25 = errors;
            if (data && typeof data == "object" && !Array.isArray(data)) {
              if (data.scope === void 0) {
                const err23 = { instancePath, schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf/3/required", keyword: "required", params: { missingProperty: "scope" }, message: "must have required property 'scope'" };
                if (vErrors === null) {
                  vErrors = [err23];
                } else {
                  vErrors.push(err23);
                }
                errors++;
              }
              if (data.state === void 0) {
                const err24 = { instancePath, schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf/3/required", keyword: "required", params: { missingProperty: "state" }, message: "must have required property 'state'" };
                if (vErrors === null) {
                  vErrors = [err24];
                } else {
                  vErrors.push(err24);
                }
                errors++;
              }
              if (data.error === void 0) {
                const err25 = { instancePath, schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf/3/required", keyword: "required", params: { missingProperty: "error" }, message: "must have required property 'error'" };
                if (vErrors === null) {
                  vErrors = [err25];
                } else {
                  vErrors.push(err25);
                }
                errors++;
              }
              for (const key3 in data) {
                if (!(key3 === "scope" || key3 === "state" || key3 === "error")) {
                  const err26 = { instancePath, schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf/3/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err26];
                  } else {
                    vErrors.push(err26);
                  }
                  errors++;
                }
              }
              if (data.scope !== void 0) {
                if (typeof data.scope !== "string") {
                  const err27 = { instancePath: instancePath + "/scope", schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf/3/properties/scope/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err27];
                  } else {
                    vErrors.push(err27);
                  }
                  errors++;
                }
              }
              if (data.state !== void 0) {
                let data8 = data.state;
                if (typeof data8 !== "string") {
                  const err28 = { instancePath: instancePath + "/state", schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf/3/properties/state/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err28];
                  } else {
                    vErrors.push(err28);
                  }
                  errors++;
                }
                if ("failed" !== data8) {
                  const err29 = { instancePath: instancePath + "/state", schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf/3/properties/state/const", keyword: "const", params: { allowedValue: "failed" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err29];
                  } else {
                    vErrors.push(err29);
                  }
                  errors++;
                }
              }
              if (data.error !== void 0) {
                if (typeof data.error !== "string") {
                  const err30 = { instancePath: instancePath + "/error", schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf/3/properties/error/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err30];
                  } else {
                    vErrors.push(err30);
                  }
                  errors++;
                }
              }
            } else {
              const err31 = { instancePath, schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf/3/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err31];
              } else {
                vErrors.push(err31);
              }
              errors++;
            }
            var _valid0 = _errs25 === errors;
            valid1 = valid1 || _valid0;
          }
        }
      }
      if (!valid1) {
        const err32 = { instancePath, schemaPath: "#/definitions/BrowserArchitectureMetricsRefreshStatus/anyOf", keyword: "anyOf", params: {}, message: "must match a schema in anyOf" };
        if (vErrors === null) {
          vErrors = [err32];
        } else {
          vErrors.push(err32);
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
export default require_BrowserArchitectureMetricsRefreshStatus_validator();
