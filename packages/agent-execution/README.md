# 独立执行核心

供宿主推进单个 Run，无运行时包依赖。模型、授权、工具和持久化由宿主提供。通过包公开入口使用 `executeSession`；已有检查点协议的宿主可以直接适配同一个 `driveExecution` 循环，不用维护第二份状态。

```sh
npm install
npm test
```

测试仅用离线模型：在不同 Node 进程中打开同一 Run，核对已提交写入不重放，并在一次真实进程退出后从收据核实工具结果。测试用到 Node 24 的内置 SQLite。

阅读[模块说明](notes/overview.md)和[语义表](notes/semantics.md)。
