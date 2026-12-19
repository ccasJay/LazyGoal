/** SuperGoal 请求宿主执行的单个任务；不接受路径、选型或权限参数。
 * @example
 * const input: DelegateGoalInput = { task: "Read notes.txt and report the release." };
 */
export interface DelegateGoalInput {
    /** 委派任务描述。
     * @minLength 1
     * @maxLength 4000 */
    readonly task: string;
}
