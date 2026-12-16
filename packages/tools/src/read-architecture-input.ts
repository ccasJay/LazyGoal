/**
 * 查询当前 Goal 已授权执行根的架构。只接受图内目标；由宿主绑定项目、Goal、Run，
 * 不接受绝对路径、目录授权、外部服务或跨 Goal 参数。
 * @example
 * const request: ReadArchitectureInput = { view: "edge", target: "packages/a", destination: "packages/b" };
 */
export interface ReadArchitectureInput {
    /** 简览、单节点或一条定向连接。 */
    readonly view: "overview" | "node" | "edge";
    /** 节点身份，或连接的来源身份；overview 不提供。
     * @minLength 1
     * @maxLength 512 */
    readonly target?: string;
    /** 连接的目标身份；仅 edge 需要。
     * @minLength 1
     * @maxLength 512 */
    readonly destination?: string;
}

