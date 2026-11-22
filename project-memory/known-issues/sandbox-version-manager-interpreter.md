---
status: deferred
created_at: 2026-11-21
component: packages/sandbox, packages/tools
severity: high
---

# 待修复：沙箱可读白名单不含 $HOME，版本管理器解释器无法执行

## 现象

`workspace-write` 档位下，由版本管理器（pyenv / asdf / mise / nvm / rbenv / conda）管理的解释器无法运行：命令以退出码 126 失败，报 `Operation not permitted`，且错误不指向沙箱。

2026-11-21 一次真实 Goal 运行中，agent 执行 `python3 - <<'PY' ...` 得到：

```
COMMAND_FAILED :: 命令退出码 126: bash: /Users/sawyerlau/.pyenv/shims/python3: Operation not permitted
```

该 agent 随后放弃 Python 改用 `awk`，因此未暴露为阻塞，但 `python3` 实际完全不可用。

## 根因

`packages/sandbox/src/macos-seatbelt.ts` 的 `buildSeatbeltPolicy` 在 `workspace-write` 下把可读集合固定为：

```
/bin /sbin /usr /System /Library /opt /private/etc /etc /dev
+ 工作区 + 私有临时目录 + extraReadPaths
```

`(allow process-exec)` 本身是全开的，但内核加载可执行文件需要可读，因此 `$HOME` 下的 shim 及其真实解释器路径均被拒绝。`packages/tools/src/bash.ts` 从宿主环境继承 `PATH`，于是沙箱"看得见" `python3` 却跑不动它。

同一类拒绝也发生在普通文件读上（`cat <工作区外文件>` 同样报 `Operation not permitted`），当前两者无法区分，也都未说明是沙箱拦截。

## 实测结论（2026-11-21，macOS，Seatbelt 可用）

通过 `BashTool` 在临时工作区内验证：

| 命令 | 结果 |
| --- | --- |
| `python3`（pyenv shim） | 退出码 126，`Operation not permitted` |
| `/usr/bin/python3 --version` | 成功，Python 3.9.6 |
| `/usr/bin/python3 -m venv .venv` | 成功 |
| `.venv/bin/python -c 'import csv,json'` | 成功 |
| `.venv/bin/pip install requests` | 失败，DNS 解析被拦（默认 `network: "none"`） |

该机器 pyenv 版本为 3.10.12 与 3.14.0，系统 CLT 解释器为 3.9.6；venv 的 `python3` 软链指向 `/Library/Developer/CommandLineTools/usr/bin/python3`，该路径因 `/Library` 在白名单内而可执行。

## 已存在但不可发现的补救

- `bash` 入参支持 `sandboxAccess.files`（含 `access: read` 与 `kind: directory_tree`），可声明工作区外的只读路径。
- 权限层把工作区外路径归为越界并路由到审批或豁免（`packages/permission/src/permission-boundary.ts`）。

即 `~/.pyenv` 本可被授权，但模型没有任何信号去申请。

## 候选方向

| 方向 | 边界变化 | 代价 |
| --- | --- | --- |
| 仅诊断：失败消息说明沙箱拦截、被拦路径与两条既有补救 | 无 | 每次仍需模型自行声明 |
| 诊断 + 默认放开 PATH 解释器根目录只读 | 默认可读面扩至 `~/.pyenv` 等 | 无需审批，但默认放开了用户工具链目录 |
| 诊断 + 打包固定 CPython | 无 | 每平台约 30–60 MB，需分发与升级维护 |
| 诊断 + 钉 `/usr/bin/python3` | 无 | 版本锁为 3.9.6，且依赖已安装 Command Line Tools |

共同点：诊断是所有方向的前提。缺少信号时，agent 无法得知应改用沙箱内可读的解释器或申请 `sandboxAccess`。

## 相关已知限制

- venv 只能提供标准库环境；安装第三方包需要显式申请网络，而当前 `pip` 只报 DNS 错误，同样不指向沙箱。
- agent 常用管道（如 `pip install ... | tail -5`）会把真实退出码掩盖为 0，容易误判成功。

## Revisit When

- 决定是否放宽默认沙箱可读边界，或引入可配置的解释器发现机制时。
- `sandboxAccess` 的声明形态、权限越界分类或豁免流程变化时。
- 引入打包运行时（Python 或其它解释器）作为基准与工具依赖时。
- 需要统一沙箱拦截诊断（exec 拒绝与文件读拒绝同源）时。
