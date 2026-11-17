/** 工作区模型偏好文件的持久化 DTO。 */
export interface ModelPreferenceFile {
    readonly version: 1;
    /** @minLength 1 */
    readonly family: string;
    /** 连接实例名；环境变量启动连接省略。
     * @minLength 1 */
    readonly name?: string;
    /** @minLength 1 */
    readonly modelId: string;
}
