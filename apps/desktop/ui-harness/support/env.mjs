/** 读取 harness 入口注入的环境变量。 */
export function required(name) {
  const value = process.env[name];
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`${name} is not set; run the UI harness through \`npm --prefix apps/desktop run test:ui-harness\``);
  }
  return value;
}
