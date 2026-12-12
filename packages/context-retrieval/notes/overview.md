# 上下文检索

对历史上下文建立索引并执行 BM25-lite 检索，不拥有持久化。本文描述当前实现、使用边界与限制；[公开入口](../src/index.ts)。


## 职责

`@lazygoal/context-retrieval` 是历史上下文检索的独立算法与索引核心。它仅依赖 `@lazygoal/contracts`（共享 JSON 原语与类型）和 `@lazygoal/model-contracts`（请求与过滤类型），不反向依赖 `packages/runtime` 或 `packages/storage`，不执行文件 I/O、不感知 Goal/Run 状态机，亦不直接访问持久化存储。

历史查询的数组过滤字段为空时等同于省略；非空过滤字段及有效的 sequence 区间继续生效。检索协议在生成查询身份前规范化这些字段，排序器直接调用也遵循相同语义；Runtime 负责提交请求与结果事实。

## 核心组件与两层接口

1. **分词器（FieldTokenizer）**：基于 `Intl.Segmenter` 和精确正则切分 path、camelCase、snake_case、数字与自然语言，保留原词与小写形态，提供确定性分词输出。
2. **倒排索引（ContextInvertedIndex）**：为文档集构建 term 倒排表、文档长度统计与平均字段长度（`schemaVersion: 1`）。
3. **BM25-lite 排序器（FieldedBm25LiteRanker）**：对字段加权（`body: 1.0`, `path: 2.0`, `errorCode: 2.0` 等）计算 BM25-lite 分数（`k1 = 1.2`, `b = 0.75`），执行过滤前置、精确标识加分与 6 位有效小数舍入。分数舍入由 [`score-rounding.ts`](../src/score-rounding.ts) 唯一拥有：`roundRankedScore`（含 `Number.EPSILON`）供排序与 Lookup Result 使用，`roundScore`（不含该修正）供 Context Lookup 协议与 Runtime 复用；两者都是无副作用纯函数，有限性与非负断言留在各调用点。
4. **查询缓存与会话（ContextRetrievalIndexSession / ContextRetrievalQueryCache）**：以 64 项 LRU 维护规范化查询缓存，支持落后 Sidecar 的增量补齐与损坏重建。
5. **检索器抽象（ContextRetriever）**：定义无领域绑定的标准检索接口 `ContextRetriever.retrieve(input: ContextRetrieverInput)`。`IndexedContextRetriever` 为默认 BM25-lite 实现。
6. **Runtime 适配层**：Runtime 通过 `RuntimeContextLookupAdapter` 将 Goal/Trajectory 投影后委托给 `ContextRetriever`，并在 `IndexedContextLookupService` 中默认组装。所有检索结果在被接纳前均通过 Runtime Evidence Gate 边界校验。

## 目录与来源回读

同一 [Context Lookup 协议](../src/context-protocol.ts) 校验历史搜索、目录浏览／搜索和来源展开的互斥结果，再由 Runtime 核验 Goal、Run 和提交水位。目录条目数与来源正文的 UTF-16 偏移是两种单位，所有结果同时受 UTF-8 JSON 字节预算。目录游标绑定筛选条件和有序目录，不受检索自身追加的事实影响；目录内容或查询变动会使旧游标失效。

来源展开可按引用回读已提交的阶段、重要信息、对话消息和宿主明确提供的观察正文，而不是任意轨迹载荷。分段读取使用返回的 nextOffset；展开结果仍是历史信息，不验证当前工作区。

## 固定语料评测

评测套件位于 `test/evaluation-corpus.ts` 与 `test/retrieval-evaluation.test.ts`，支持通过 `npm run benchmark:context-retrieval` 独立执行：

- **无 Runtime 启动**：评测直接基于纯数据（`ContextRetrievalTrajectoryEvent[]` 与 `ContextRetrievalMessage[]`）运行，无需实例化 Goal、Coordinator 或 Runner。
- **基线指标**：确定性断言 Recall@5、MRR 与负查询判定率不低于迁移前基线（均为 100%）。
- **性能统计**：独立记录分词与查询耗时，不施加机器相关的脆弱硬阈值断言。

## 相关入口

- [检索接口与实现](../src/context-retriever.ts)：`ContextRetriever`、`IndexedContextRetriever`。
- [文档构建](../src/context-document.ts)：执行单元事实与对话文档构建器。
- [倒排索引与分词](../src/context-tokenizer.ts)：字段分词器与倒排索引构建。
- [BM25-lite 排序](../src/context-ranking.ts)：字段加权排序器。
- [分数舍入](../src/score-rounding.ts)：排序与协议两种六位小数舍入语义的唯一实现。
- [评测与基准脚本](../../../scripts/benchmark-context-retrieval.ts)：独立固定语料评测入口。
