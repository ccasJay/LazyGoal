/** 一段尚未或部分显示的正文增量。 */
export interface TextRevealChunk {
  /** Runtime 正文来源，用于保持不同模型块的顺序与身份。 */
  readonly sourceKey: string;
  /** 所属的执行轮次。 */
  readonly runId: string;
  /** 正文或公开推理通道。 */
  readonly channel?: "text" | "reasoning";
  /** 真实执行单元；缺失时不推断。 */
  readonly executionUnitId?: string;
  /** 要逐步显示的 Unicode 文本。 */
  readonly text: string;
  /** 此增量是否是被截断来源的最后可见内容。 */
  readonly truncated: boolean;
}

/** 按来源排队、按 Unicode 字符取出正文片段的有序缓冲。 */
export interface TextRevealQueue {
  /** 将已接收的正文追加到显示队列；空文本不产生条目。 */
  push(chunk: TextRevealChunk): void;
  /**
   * 按 grapheme 数取出片段；指定来源时保留其它 Goal 的队列，并合并相邻的同源文本。
   * @param maxGraphemes - 本次最多取出的 grapheme 数。
   * @param sourceKeys - 可选来源白名单；省略时按队首顺序处理所有来源。
   * @returns 按队列顺序取出的正文片段；非正数预算返回空数组。
   */
  take(maxGraphemes: number, sourceKeys?: ReadonlySet<string>): readonly TextRevealChunk[];
  /** 当前尚未显示的文本长度；可按 Runtime 来源查询。 */
  pendingLength(sourceKey?: string): number;
  /** 查询一个来源或整个队列是否仍有待显示文本。 */
  hasPending(sourceKey?: string): boolean;
  /** 清空全部来源或只清空指定来源的排队文本。 */
  clear(sourceKey?: string): void;
}

/**
 * 创建有序的流式正文显示缓冲。
 *
 * @remarks
 * 保留接收顺序和来源身份。取出长度按完整 grapheme 计算，不拆开组合字符或 emoji ZWJ 序列；`truncated`
 * 只会随该输入片段的最后一段返回。该缓冲只用于显示，不改变 Runtime 的已接收或持久化正文。
 *
 * @example
 * ```ts
 * const reveal = createTextRevealQueue();
 * reveal.push({ sourceKey: "call-1:0", runId: "run-1", text: "你好", truncated: false });
 * const firstFrame = reveal.take(1); // [{ ..., text: "你", truncated: false }]
 * ```
 */
export function createTextRevealQueue(): TextRevealQueue {
  const pending: MutableTextRevealChunk[] = [];
  let queuedLength = 0;

  return {
    push(chunk) {
      if (chunk.text.length === 0) return;
      pending.push({ ...chunk, offset: 0 });
      queuedLength += chunk.text.length;
    },

    take(maxGraphemes, sourceKeys) {
      if (!Number.isFinite(maxGraphemes) || maxGraphemes <= 0) return [];
      let remaining = Math.floor(maxGraphemes);
      const result: TextRevealChunk[] = [];
      while (remaining > 0) {
        const headIndex = sourceKeys === undefined
          ? (pending.length === 0 ? -1 : 0)
          : pending.findIndex((chunk) => sourceKeys.has(chunk.sourceKey));
        if (headIndex < 0) break;
        const head = pending[headIndex]!;
        const { text, graphemes } = takeGraphemes(head.text, head.offset, remaining);
        if (text.length === 0) break;
        head.offset += text.length;
        remaining -= graphemes;
        queuedLength -= text.length;
        const finished = head.offset === head.text.length;
        const revealed: TextRevealChunk = {
          sourceKey: head.sourceKey,
          runId: head.runId,
          ...(head.channel === undefined ? {} : { channel: head.channel }),
          ...(head.executionUnitId === undefined ? {} : { executionUnitId: head.executionUnitId }),
          text,
          truncated: finished && head.truncated,
        };
        const previous = result.at(-1);
        if (previous !== undefined && sameTextRevealSource(previous, revealed)) {
          result[result.length - 1] = { ...previous, text: previous.text + text, truncated: revealed.truncated };
        } else {
          result.push(revealed);
        }
        if (finished) pending.splice(headIndex, 1);
      }
      return result;
    },

    pendingLength(sourceKey) {
      if (sourceKey === undefined) return queuedLength;
      return pending.reduce((length, chunk) => chunk.sourceKey === sourceKey
        ? length + chunk.text.length - chunk.offset
        : length, 0);
    },

    hasPending(sourceKey) {
      return sourceKey === undefined
        ? pending.length > 0
        : pending.some((chunk) => chunk.sourceKey === sourceKey);
    },

    clear(sourceKey) {
      if (sourceKey === undefined) {
        pending.length = 0;
        queuedLength = 0;
        return;
      }
      for (let index = pending.length - 1; index >= 0; index -= 1) {
        const chunk = pending[index]!;
        if (chunk.sourceKey !== sourceKey) continue;
        queuedLength -= chunk.text.length - chunk.offset;
        pending.splice(index, 1);
      }
    },
  };
}

/**
 * 读取指定来源或整个展示队列中的剩余文本。
 *
 * @remarks
 * 用于页面不可见时快速收敛已接收内容；顺序、来源和 grapheme 边界仍由队列维护。
 * 该操作只消费展示缓冲，不改变 Runtime 正文或持久化快照。
 * @param queue - 已接收文本的展示缓冲。
 * @returns 按队列顺序取出的所有剩余片段。
 * @example
 * ```ts
 * const visible = drainTextRevealQueue(queue);
 * ```
 */
export function drainTextRevealQueue(
  queue: TextRevealQueue,
): readonly TextRevealChunk[] {
  const chunks: TextRevealChunk[] = [];
  while (queue.hasPending()) chunks.push(...queue.take(Number.MAX_SAFE_INTEGER));
  return chunks;
}

/**
 * 计算成功结算后的单帧追赶量。
 *
 * @remarks
 * 根据剩余正文、帧间隔和距离硬截止时间的时长分配本帧预算；截止时间到达时返回全部剩余量。
 * 队列随后仍按 grapheme 取片，因 Unicode 字符长度差异可能早于截止时间排空。
 * @param pendingCodeUnits - 指定实时来源队列中待显示的 UTF-16 code unit 数。
 * @param elapsedMs - 距上一帧的时间。
 * @param remainingMs - 距追赶截止时间的时间。
 * @returns 本帧可取出的 grapheme 预算。
 * @example
 * ```ts
 * const budget = terminalRevealBudget(774, 16, 450); // 28 graphemes
 * ```
 */
export function terminalRevealBudget(pendingCodeUnits: number, elapsedMs: number, remainingMs: number): number {
  if (!Number.isFinite(pendingCodeUnits) || pendingCodeUnits <= 0) return 0;
  if (!Number.isFinite(remainingMs) || remainingMs <= 0) return Math.ceil(pendingCodeUnits);
  const elapsed = Number.isFinite(elapsedMs) ? Math.max(1, elapsedMs) : 1;
  return Math.max(1, Math.ceil(pendingCodeUnits * elapsed / remainingMs));
}

/**
 * 提交已从队列取出的单帧正文，再报告是否仍有排队内容。
 *
 * @remarks
 * `take` 可以刚好排空队列；此时仍必须先应用返回的末批正文，再以 `false` 表示后续无需排帧。
 * @param queue - 已经取出本帧正文的有序缓冲。
 * @param chunks - 本帧从缓冲取出的正文片段。
 * @param apply - 将片段提交到展示状态的回调。
 * @returns 队列是否还有待显示正文。
 * @example
 * ```ts
 * const pending = commitTextRevealFrame(queue, queue.take(20), apply);
 * ```
 */
export function commitTextRevealFrame(
  queue: TextRevealQueue,
  chunks: readonly TextRevealChunk[],
  apply: (chunks: readonly TextRevealChunk[]) => void,
): boolean {
  if (chunks.length > 0) apply(chunks);
  return queue.hasPending();
}

interface MutableTextRevealChunk extends Omit<TextRevealChunk, "truncated"> {
  readonly truncated: boolean;
  offset: number;
}

const graphemeSegmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

function takeGraphemes(
  text: string,
  offset: number,
  limit: number,
): { readonly text: string; readonly graphemes: number } {
  const suffix = text.slice(offset);
  let end = 0;
  let graphemes = 0;
  for (const segment of graphemeSegmenter.segment(suffix)) {
    if (graphemes >= limit) break;
    end = segment.index + segment.segment.length;
    graphemes += 1;
  }
  return { text: suffix.slice(0, end), graphemes };
}

function sameTextRevealSource(left: TextRevealChunk, right: TextRevealChunk): boolean {
  return left.sourceKey === right.sourceKey
    && left.runId === right.runId
    && left.channel === right.channel
    && left.executionUnitId === right.executionUnitId;
}
