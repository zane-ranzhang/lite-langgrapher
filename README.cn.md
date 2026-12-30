<p align="center">
  <img src="src/lite-langgrapher.svg" alt="" width="72" height="72">
</p>

<h1 align="center">Lite LangGrapher</h1>

<p align="center"><strong>轻量级、开源的 LangGraph 可视化设计工具</strong></p>

<p align="center">
  <a href="https://github.com/zane-ranzhang/lite-langgrapher/raw/refs/heads/main/Lite-LangGrapher-offline.zip"><strong>下载离线版</strong></a> ·
  <a href="GUIDE.md">使用指南</a> ·
  <a href="examples/">流程示例</a> ·
  <a href="MCP.md">接入 MCP</a> ·
  <a href="README.md">English</a>
</p>

从拖出第一个节点，到设计一组协作的 Agent，Lite LangGrapher 用一张画布覆盖完整的 LangGraph 工作流设计过程。先画清楚每一步做什么、接下来往哪走，再按需展开 State、条件路由、并行汇合和异常处理。

**解压离线包，用浏览器打开 `index.html` 就能开始。** 无需注册、部署服务或配置模型密钥。首次打开默认显示英文。点击顶部的「English」可切换到「简体中文」，浏览器会记住你的选择。

![Lite LangGrapher 编辑器中的智能客服助手。意图路由将请求分到知识检索、订单查询或人工服务，再汇总生成回复。](docs/editor.png)

## 让复杂度按需展开

你可以在连线上写一句「资料不够就继续查」，等规则确定后，再把它变成可检查的变量条件。整个过程都在原图上完成，无需重画。

| 设计进展 | 在画布上怎么做 |
| --- | --- |
| 先把路径画通 | 点击组件连续添加步骤，或把新节点拖到已有连线上。靠近其他节点时自动对齐，也可以一键布局。 |
| 说清数据怎么传 | 展开节点的「输入与输出」，定义 State 和模型的结构化输出。在提示词中输入 `{{` 引用已有变量。 |
| 检查判断依据 | 将文字条件切换为「变量判断」。打开「输入输出」视图，沿着连线核对每个字段由谁写入、由谁读取。关闭视图后恢复原布局。 |
| 考虑并行和失败 | 用「并行分发」和「结果汇合」定义等待策略。在需要的节点展开「异常处理」，指定超时、重试、跳过或转交路径。 |
| 拆成多个 Agent | 框选包含开始和结束的流程，按 `G` 创建分区。折叠后看整体协作，展开后看内部细节。分区之间可指定交接内容、条件和调度方式。 |

## 试一试，调研什么时候可以结束？

切换到简体中文后，打开 **模板库 → 调研与准出判断**。也可以下载[英文示例 JSON](examples/research-review.json)，从左上角流程名称菜单选择「打开流程文件」。导入会替换当前画布，已有设计请先另存。

1. **给出标准。** 在「开始」节点定义 `准出条件`，例如「覆盖五家竞品，每家都要有价格、核心功能和来源链接」。
2. **让模型判断。** 「评估调研结果」读取 `{{准出条件}}` 和 `{{调研资料}}`，输出布尔值 `调研完成` 和列表 `待补充信息`。
3. **让分支决定下一步。** 达标就生成报告。未达标且调研不足五轮，就根据缺项继续补查。其余情况交给人工复核。

想把上限从五轮改成三轮？只需修改通往「补充调研」的连线条件。模型的评估提示词可以保持原样。

点击「检查流程」，可以定位缺少入口、不可达节点、上游未写入的变量和不完整的条件。结构检查不会实际运行模型或工具。

## 同一份设计，四种输出

- **JSON** 保留可编辑的画布、变量、分区和交接设置，适合备份与版本管理。
- **PNG** 导出完整流程图，按需显示节点备注和输入输出，自动为额外内容留出空间。
- **Mermaid** 生成可放入 Markdown 的流程图，支持上下、左右和混合布局。
- **Python 伪代码** 展示 State、节点函数、条件边和 Agent 调用关系，作为实现起点。模型、工具、业务规则和部分同步策略仍需用代码实现。

多个 Agent 可以整体导出，也可以单独导出某个分区。

| 可编辑示例（英文） | 设计重点 | 查看输出 |
| --- | --- | --- |
| [智能客服助手](examples/customer-support.json) | 意图分类、工具调用和人工服务 | [PNG](examples/customer-support.png) · [带备注的 PNG](examples/customer-support-remarks.png) · [Mermaid](examples/customer-support.mmd) · [伪代码](examples/customer-support.py) |
| [调研与准出判断](examples/research-review.json) | 结构化输出、循环上限、人工复核 | [PNG](examples/research-review.png) · [Mermaid](examples/research-review.mmd) · [伪代码](examples/research-review.py) |
| [并行调研与汇总](examples/parallel-research.json) | 多路检索、等待结果、失败重试 | [PNG](examples/parallel-research.png) · [Mermaid](examples/parallel-research.mmd) · [伪代码](examples/parallel-research.py) |
| [双 Agent 协作](examples/multi-agent.json) | 分区、答复交接与复核 | [PNG](examples/multi-agent.png) · [Mermaid](examples/multi-agent.mmd) · [伪代码](examples/multi-agent.py) |

## 让 Agent 一起画图

可选的本地 MCP 服务通过 stdio 提供 10 个工具。接入后，可以直接向你的 Agent 描述需求。

> 并行查询内部知识库和公开资料，等两路都返回后再生成摘要。公开搜索超时后重试两次，仍失败就转人工。请帮我画好流程、自动布局、检查连线，再给我本地编辑链接。

新流程可以直接在浏览器中打开。对已有流程的 AI 修改会先生成草稿，你可以查看变更摘要、对照原图，再决定接受或放弃。详见 [MCP 接入指南与工具清单](MCP.md)。

离线画布自动保存在当前浏览器。MCP 项目使用本机 SQLite，默认目录为 `~/Lite LangGrapher`，可通过 `--workspace` 修改。两种存储相互独立，可通过 JSON 迁移。使用外部 Agent 时，请留意其模型会接收的内容，避免将密钥写入设计。

## 从源码运行

项目使用 React、TypeScript、React Flow、Dagre 和 Vite，在 Node.js 22.20 上验证过。

```sh
git clone https://github.com/zane-ranzhang/lite-langgrapher.git
cd lite-langgrapher
npm ci
npm run dev
```

浏览器打开终端显示的本地地址。构建离线版和运行测试时，在项目目录执行以下命令。

```sh
npm run build
npm test
npm run test:browser
npm run test:mcp
```

构建产物为 `dist/index.html`，同目录的 `previous.html` 用于打开上一版。浏览器测试需要 Google Chrome 和 Python 3，MCP 集成测试也会启动本机 Chrome。

## 参与贡献

欢迎提交 [Issue](https://github.com/zane-ranzhang/lite-langgrapher/issues) 或 Pull Request。反馈流程设计问题时，一份去掉敏感信息的最小 JSON 示例和预期的路径就很有帮助。

离线包所用第三方组件的许可信息见 [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt)。
