export async function unexpectedModelStageRetry(): Promise<never> {
    throw new Error("This fixture does not exercise failed model stage retries");
}
