# 内置工具

本包实现文件、Shell、编辑和网页等可供 Agent 调用的工具。[公开入口](../src/index.ts) 导出具体实现及其 Input Contract；通用注册和单次校验边界由 [Tool Core](../../tool-core/README.md) 拥有。文件名发现由 `find_files` 提供，正文定位由 `search_code` 提供。进程工具（`process_start`/`process_read`/`process_stop`）同样属于本包，但它们调用 [进程会话运行时](../../process-runtime/README.md) 的共享管理器；会话归属、额度与自有句柄结算不由工具实现决定。

## 输入契约

每个工具的输入以源码中的 TS interface 与 JSDoc 定义，并在 [Catalog](../../../contracts/catalog/tools.json) 登记 `typescript-binding` 身份、版本和生成制品。`contracts/catalog/tools.json` 是工具输入生成登记的唯一来源；生成绑定位于各源文件旁的 `generated/` 目录，不由工具代码维护第二份字段表。全部实际注册工具输入已启用生成并消费真实 `ContractBinding`；工具注册、`prepare` 与模型声明在 Tool Core 接缝消费同一绑定。

## 执行边界

文件工具的路径须通过 [Workspace Sandbox](../../sandbox/README.md) 限定，Shell 执行受超时与输出上限控制；Bash 只移除 macOS 系统 Git 启动器在 Seatbelt 下固定出现的 xcrun 缓存写入噪声，其余 stderr 原样保留。Tool 的 Observation 是执行结果，只有 Runtime 成功提交后才能成为当前 Run 的证据。权限授予和恢复重放由 [Runtime](../../runtime/README.md) 管理，不由工具实现决定。

`write_file`、`edit_file` 和 `apply_patch` 分别声明创建或保存文件、修改文件、应用补丁的中英文发现别名。[Runtime 工具发现](../../runtime/src/tool-discovery.ts)只搜索当前授权目录，命中不会执行写入或绕过审批。

宿主可通过 [beginFileChange](../src/internal/file-change.ts) 在 `write_file`、`edit_file` 和 `apply_patch` 真实写入前采集旧版本，落盘后核验新版本。精确与容错编辑都使用本次读取的原文摘要和实际替换结果；已应用的重放不写入。补丁逐文件报告，后续操作失败不抹去已经写入的文件。采集缺失或失败不改变工具结果，也不触发重试。配置了核验入口的工具实例声明 `exactFileChanges`，Runner 据此优先采用逐文件精确引用；未配置、拒绝记录或核验失败时通过 `recordFileChangeUnavailable` 报告本次精确引用不完整，Runner 不以缺失引用推断无写入，而是回退或标记工作区增量覆盖不足。

[apply_patch](../src/apply-patch.ts) 接受统一 diff、Git diff 和 Begin Patch 文本。Begin Patch 支持创建、更新和删除文件，更新块可用原文锚点与文件末尾定位。移动文件不受支持。两种语法共用路径、唯一匹配、版本和写前预检，已应用的文件会保留各自的写入证据。解析错误返回 `PATCH_PARSE_FAILED` 与格式示例。授权后可从文件头或补丁块中的路径核验主执行根内的目标，版本摘要区分文件缺失和普通文件的节点、大小及时间戳。核验不读取正文，不缓存结果，不能确认目标时不提供版本。部分写入和结果未知不属于解析失败。

`list_directory`、`find_files`、`search_code` 和 `read_file` 声明允许与其他此类只读调用并行。该声明仅供调度使用，每次调用仍须通过授权、审批与沙箱检查。其他工具未作并行声明。

支持多根的工具可以共享一组附加工作区根目录：文件类工具把它并入沙箱越界判定，Bash 与长进程工具把它并入 Seatbelt 读写范围、`.git` 保护范围与已核准计划的根目录匹配，`createDefaultToolRegistrations` 的 `additionalRoots` 负责统一透传。多根只扩大合法路径集合，权限与审批裁决不变。这些文件类工具的输入路径可以相对主根，也可以是指向主根或附加工作区根目录的绝对路径：静态校验按根目录集合做词法判定，解析后的真实路径仍须落在集合内，因此符号链接逃逸在解析阶段被拒绝。`apply_patch` 的补丁头路径遵循同一规则。

[`search_code`](../src/search-code.ts) 是默认 Profile 的可发现只读能力，不改变已有 Goal 或显式 Profile 的授权。它只遍历宿主绑定的单个执行根（包括已选 worktree），不遍历附加根，也不启用 Shell、子进程或网络。优先遍历常见源码目录，按单行、区分大小写的字面量定位源码及文档，返回相对路径、1 起始行号和有界片段。相对子目录仅缩小范围；不接受绝对路径、URL、includes、正则或扩大访问的参数。忽略隐藏、依赖、构建和生成目录，使用共享文件边界跳过已知凭据路径、符号链接、文件硬链接、私钥块与非 UTF-8 文件。

`scannedFiles` 统计尝试过的候选文件，不等于读完的文件数。仅当 `truncated=false` 时，空结果才表示本次可搜索范围内没有匹配。部分结果没有游标，`partialReasons` 区分命中数、结果字节、目录深度、目录项、文件数、读取字节、耗时、单文件大小和条目不可用。可缩小目录以节省扫描额度，或收窄查询以减少命中。`oversizedFiles` 汇总因超过 256 KiB 而跳过的候选文件数，不公开跳过的路径或内容；缩小目录不能改变单文件上限。已知候选文件且获准读取时，可用 `read_file` 按行核对。

[Bash](../src/bash.ts) 声明中英文运行测试和执行命令的发现别名，由 [Runtime](../../runtime/src/tool-discovery.ts) 在已授权范围内匹配；不改变工作目录、输出、超时、Seatbelt 边界和 bundled `rg` 解析，正文搜索无需先运行 Shell 诊断。

Bash 默认保留输出首尾和有界的中间失败诊断，也可选择仅保留尾部。输出超过保留范围时，成功结果的 `outputTruncation` 或失败详情中的同名字段分别给出受影响流的原始和省略字符数。未保留的 Shell 输出无法从该结果恢复。需要完整结果时，可在执行前将输出写入获准的文件，再用 `read_file` 游标分段读取。工具不会自动重跑命令。

## 网页工具

`web_search` 未注入后端时使用 [DuckDuckGo HTML 后端](../src/web/search-duckduckgo.ts)：解析结果页并区分明确零结果与不可识别结构。成功但无法识别的响应返回 `WEB_SEARCH_UNRECOGNIZED_RESPONSE`；429/5xx 与网络瞬态失败仍抛出 `TransientToolExecutionFailure`，由 Runner 安全重试。

`web_fetch` 未注入 handler 时使用[默认抓取 handler](../src/web/fetch-default.ts)。它只接受 `http`/`https`，拒绝 URL 凭据、`localhost`、本机、私网、链路本地、组播、未指定和常见保留地址；每跳解析全部 A/AAAA，任一地址受限即失败，并把该跳的连接绑定到已验证地址集合。重定向手动逐跳重新校验，最多 5 跳。连接保留原 URL 的 Host、原域名 TLS SNI 与证书主机名校验；抓取请求只使用请求自有 dispatcher，并在加载 npm `undici` 后恢复 Node 内置 fetch 原本的环境代理 dispatcher，避免 `undici@8` 覆盖 `NODE_USE_ENV_PROXY` 槽位、使后续 Provider 请求绕过代理。成功消费正文后关闭请求自有 dispatcher；失败、取消、超时和正文超限时销毁连接并释放未消费正文。正文只读取 `text/html`、`application/xhtml+xml`、`text/plain`、`application/json`、`application/xml` 与其它 `text/*`，按响应 charset、HTML `<meta charset>` 前 1 KiB、UTF-8 的顺序解码；`Content-Length` 与读取累计上限均为 2 MiB，单次请求超时为 30 秒。

HTML 可见文本由 [html-to-text 抽取](../src/web/html-extract.ts) 产生：排除 `script`、`style`、`img`，保留表格、列表、标题和实体，再折叠为单行；`htmlToPlainText` 只委托该实现。抓取失败码包括 `WEB_FETCH_TIMEOUT`、`WEB_RESPONSE_TOO_LARGE`、`WEB_FETCH_FAILED`、`WEB_FETCH_BLOCKED_URL`、`WEB_FETCH_UNSUPPORTED_CONTENT_TYPE`、`WEB_FETCH_REDIRECT_LIMIT` 和 `WEB_FETCH_HTTP_ERROR`；429/5xx 仍映射为瞬态失败。

上述 URL 策略是 Tool 层纵深防御，不提供内核级域名隔离，也不替代 [Sandbox](../../sandbox/README.md) 的 `SANDBOX_APPROVAL_REQUIRED` 与 `all_outbound` 审批。

`load_skill` 通过[生成输入契约](../src/load-skill-input.ts)仅接受有来源的目录 ID 和 SHA-256，不接受文件路径。这个只读工具由宿主为当前 Goal 检查可见性；成功的 Observation 仅含引用，不含 Markdown。它属于默认 Agent 工具，显式配置的 Profile 不自动扩权。

## 验证命令收据

[Bash](../src/bash.ts) 对已绑定执行根且没有额外沙箱授权的[直接验证命令](../../runtime/src/verification-kind.ts)记录文件版本。构建可产生新文件，取结束时版本。其他检查要求执行前后印记相同。印记缺失不改变命令退出状态。
