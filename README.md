# LazyGoal

LazyGoal 是给开发者用的本地 AI 工作台。在项目目录里给 Agent 一个任务（Goal），你可以查看它做了哪些操作、得到什么结果，稍后再回到同一个 Goal 继续。

第一次可以从一个只读任务开始：**“找出这个项目的测试入口，告诉我怎么运行，先不要改文件。”**

## 试用桌面端

完整桌面端目前是面向 **Apple Silicon Mac** 的源码开发预览，没有正式安装包。桌面源码在 `dev`，不在这个默认的 `main` 分支。要试用，请从 `dev` 克隆：

```bash
git clone --branch dev https://github.com/ccasJay/LazyGoal.git
```

接着按[桌面端开发说明](https://github.com/ccasJay/LazyGoal/blob/dev/apps/desktop/README.md#开发)准备环境并启动应用。发送第一条 Goal 前，需要连接一个可用的模型。要了解各模块怎么协作，见 [`dev` 项目说明](https://github.com/ccasJay/LazyGoal/blob/dev/README.md)。
