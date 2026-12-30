# Lite LangGrapher 本地 MCP 服务

在支持 stdio 的 Agent 客户端中添加一次服务。之后直接用自然语言描述业务需求，Agent 负责理解需求、调用设计工具、检查流程并把本地链接交给你。服务不需要模型密钥，也不会执行设计图里的工具、代码或模型调用。

## 接入

本项目已在 Node.js 22.20 上验证。第一次从源码安装时，在项目目录运行以下命令。已有依赖和最新 `dist/index.html` 时可直接运行最后一行。

```sh
npm ci
npm run build
npm run --silent mcp:config
```

最后一行输出本机可用的配置，包含 Node 和服务入口的绝对路径。把 `lite-langgrapher` 这一项合并到客户端的 `mcpServers` 中，保留其他已有服务。如果使用图形设置界面，选择本地 stdio，分别填写 `command` 和 `args` 中的各项参数。重启连接后，应能看到下表中的 10 个工具。无需另开开发服务器。

```json
{
  "mcpServers": {
    "lite-langgrapher": {
      "command": "node",
      "args": ["--experimental-strip-types", "/absolute/path/server/index.mjs"]
    }
  }
}
```

上面的路径仅作示意。移动项目或更换 Node 后可重新生成配置。直接运行 `npm run --silent mcp` 会等待标准输入上的 MCP 消息，终端不会弹出页面。SQLite 的实验性提示写到标准错误，不占用协议输出。

### 工作区

- 默认在个人目录创建 `Lite LangGrapher/workflows.sqlite`，保存正式版本、历史快照和待确认修改。服务在客户端连接期间自动启动本地网页。选择路径只需在配置中追加 `"--workspace", "/自选目录"` 两个参数。也可以用下方命令直接生成带路径的配置。
- 每个目录是独立工作区。切换目录会打开那个目录里的数据。若需要搬迁，先关闭相关客户端，再把工作区文件夹整体复制过去。旧流程不会随路径切换自动迁移。
- 离线 HTML 和开发网页保留原有浏览器存储。要带入离线项目，先另存 JSON，请 Agent 新建一个空流程并返回链接，在这个新页面用「打开流程文件」导入。导入和模板会替换这个链接对应的画布。
- 项目数据保存在本机。客户端所用的模型能看到你让它读取的内容，请避免在流程中存放密钥。单个流程序列化后最多 5 MB。工作区会随编辑保留历史快照，重要项目建议另存 JSON。

```sh
npm run --silent mcp:config -- --workspace "$HOME/Design/LangGraphs"
```

## 试用

可以向 Agent 发送这段需求。

> 用 Lite LangGrapher 设计一个竞品调研流程。开始时输入主题和准出要求，并行查询内部知识库和公开资料。公开搜索每次超时 30 秒，失败后间隔 3 秒重试两次。等待两路完成后，由大模型输出布尔变量「达标」和缺项列表。达标就生成报告，未达标交给人工复核。请自动布局、检查流程，返回完整的本地编辑链接。

打开后，可以再要求 Agent 修改。

> 把公开搜索的重试次数改成 3 次，并在报告节点增加一条提醒核实数据日期的备注。保留其他内容，给我看变更预览。

新流程直接生成第 1 版。对已有流程的 AI 修改先写入一份待确认草稿。浏览器会自动检测变更，打开「AI 修改预览」。展开变更行可查看具体内容，「对比原流程」可切换前后图。接受后生成新版本，放弃则保留原稿。关闭预览可查看原稿，处理草稿后恢复编辑。手动编辑会自动保存，遇到版本冲突时可以先下载自己的 JSON。

本地链接包含访问凭据，请保留 `#` 后的完整内容并仅在本机使用。服务只监听 `127.0.0.1` 的动态端口，浏览器接口按流程校验凭据。客户端关闭 stdio 连接后，旧链接随本次服务停止。重新连接后，可让 Agent 用 `list_workflows` 查找项目，再用 `open_workflow` 获取新链接。版本和草稿仍在磁盘上。

## 工具约定

| 工具 | 用途 |
| --- | --- |
| `get_components` | 查询组件、State 类型、比较运算符和一份可直接新建的条件分支示例 |
| `list_workflows` | 查看当前工作区项目、正式版本号和草稿标识 |
| `create_workflow` | 提交流程名、变量、节点和连线，默认自动布局，返回结果和本地链接 |
| `get_workflow` | 读取可编辑定义、版本和变更摘要 |
| `edit_workflow` | 一次提议增改节点与连线、删除指定元素、更新变量和条件、重命名 |
| `auto_layout` | 对工作副本进行自动布局 |
| `validate_workflow` | 检查入口、出口、连通性、条件、变量、汇合和异常路径 |
| `export_workflow` | 返回 `mermaid`、`pseudocode`、`json` 文本或 `png` 图像 |
| `open_workflow` | 返回本地编辑器链接和待确认状态 |
| `restore_version` | 把历史版本作为修改提案，接受后生成新版本 |

### Agent 调用顺序

1. 读取 `get_components`。按需求生成完整 `create_workflow` 请求，示例见下文。用 `validate_workflow` 检查，按需编辑。把返回的 `url` 原样交给用户。
2. 修改时先调用 `get_workflow`。写操作传 `workflow_id` 和 `base_version`，取值为最新的 `version`。有待确认修改时，同时提供最新的 `draft_id`。每次提交后都使用新的返回值。冲突后重新读取再判断。服务没有“自动接受”工具。
3. `edit_workflow` 通过 `nodes`、`edges` 按 ID 新增或局部更新，未提及的元素保持原样。新节点要指定 `type`，新边需要 `source` 和 `target`。节点和边的 ID 不可重复。传 `remove_nodes` 或 `remove_edges` 可按 ID 删除，删除节点时连带删除普通连线。可选属性如 `failure`、`output`、`rule` 传 `null` 解除配置。传 `variables` 时替换整张变量表，需在同一批修改中更新相关引用。
4. `auto_layout` 和 `edit_workflow` 延续现有草稿，`restore_version` 用指定的 `version` 替换草稿。正式版本从 1 连续编号。读、检查和导出默认使用最新草稿，`committed: true` 只读取已确认版本。
5. Mermaid 支持 `direction` 为 `auto`、`TD`、`LR` 或 `mixed`。PNG 支持 `show_io` 和 `show_remarks`，均默认关闭。服务端 PNG 使用本机 Google Chrome 和项目的 playwright-core 依赖。直接在编辑器里导出图片只需浏览器。

### 最小条件分支请求

```json
{
  "name": "调研准出",
  "variables": [{ "name": "达标", "type": "boolean" }],
  "nodes": [
    { "id": "s", "type": "start" },
    { "id": "judge", "type": "llm", "name": "核对准出要求", "note": "判断调研是否满足全部准出条件。", "structured": true, "outputs": ["达标"] },
    { "id": "route", "type": "branch" },
    { "id": "review", "type": "human", "name": "人工复核" },
    { "id": "e", "type": "end" }
  ],
  "edges": [
    { "source": "s", "target": "judge" },
    { "source": "judge", "target": "route" },
    { "source": "route", "target": "e", "rule": { "mode": "all", "tests": [{ "variable": "达标", "op": "yes" }] } },
    { "source": "route", "target": "review", "rule": { "mode": "default" } },
    { "source": "review", "target": "e" }
  ]
}
```
