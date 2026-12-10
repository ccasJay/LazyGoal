/** 从当前 Goal 可见的全局或项目目录中按固定版本加载技能；不接受任意文件路径。 */
export interface LoadSkillInput {
    /** 来源限定的调用名称。
     * @pattern ^(global|project):[a-z0-9]+(-[a-z0-9]+)*$
     * @maxLength 72 */
    readonly id: string;
    /** 文件内容的 SHA-256。
     * @pattern ^[a-f0-9]{64}$ */
    readonly version: string;
}
