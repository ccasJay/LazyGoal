/**
 * Provider 动作端点的数据传输对象 (DTO)。
 *
 * @remarks
 * 类型与约束的唯一来源是 [`wire.ts`](./wire.ts)；本模块只保留既有公开导入路径。
 * 动作端点只做在线列模型与连接测试，不写入设置文件；任何投影都不含明文凭据。
 */

export type {
    BrowserProviderConnectionTestError,
    BrowserProviderConnectionTestResult,
    BrowserProviderModel,
    BrowserProviderModelQuery,
    BrowserProviderModels,
} from "./wire";
