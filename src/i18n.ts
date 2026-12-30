import { useSyncExternalStore } from 'react'

// Use the original UI copy as a typed key. User-provided text only enters as a value.
const english = {
  '间隔 {seconds} 秒': '{seconds}s delay',
  开启: 'On',
  关闭输入输出视图后即可拖放组件: 'Turn off I/O view to drag components',
  '隐藏输入输出，恢复自由拖放': 'Hide inputs and outputs to drag steps freely',

  '无法打开本地流程。请确认服务正在运行，并让 Agent 重新获取完整链接。':
    'Cannot open this workflow. Check the local service and ask the agent for a fresh link.',
  '正在打开本地流程…': 'Opening local workflow…',
  '另一个编辑者已更新流程，本页修改尚未保存。':
    'Another editor updated the workflow. Your changes are unsaved.',
  '预览已更新，请重新查看。': 'The preview changed. Review it again.',
  '本地服务未连接，修改尚未保存。': 'Local service disconnected. Your changes are unsaved.',
  重新加载: 'Reload',
  '重新加载会丢弃本页未保存的修改，确定继续吗？': 'Reload and lose your unsaved changes?',
  'AI 修改待确认，当前流程只读': 'Read-only until you review the AI changes',
  查看变更: 'Review changes',
  'AI 修改预览': 'Preview AI changes',
  变更摘要: 'Change summary',
  查看修改后: 'Show changes',
  对比原流程: 'Compare original',
  原流程: 'Original',
  修改后: 'Proposed',
  放弃修改: 'Discard changes',
  接受修改: 'Accept changes',
  说明内容: 'Instructions',
  模型设置: 'Model',
  折叠状态: 'Collapsed state',
  节点: 'Step',
  '调整了 {count} 个节点的位置': 'Repositioned {count} steps',
  本地工作区: 'Local workspace',
  '保存中…': 'Saving…',

  并行调研与汇总: 'Parallel research',
  '同时检索两个来源，重试失败的请求，汇合后生成报告。':
    'Check two sources at once, retry failed requests and write a report after both finish.',
  '# add_join 为自定义协调器，每轮只放行一次，忽略迟到结果。':
    '# Implement add_join as a coordinator. Release once per run and ignore late results.',
  '# run_with_retry 需实现单次超时、间隔和重试，耗尽次数后抛出异常。':
    '# Implement run_with_retry with per-attempt timeouts and delays. Raise after the last failure.',
  调研主题: 'Topic',
  内部资料: 'Internal sources',
  公开资料: 'Public sources',
  调研报告: 'Research report',
  检索内部知识库: 'Search internal knowledge',
  搜索公开资料: 'Search public sources',
  生成报告: 'Write report',
  '对照两个来源，总结结论并标出分歧。': 'Compare both sources. Summarize conclusions and flag disagreements.',

  汇合策略: 'Join policy',
  等待全部完成: 'Wait for all',
  任一完成: 'First to finish',
  指定数量完成: 'Wait for a count',
  超时后使用已有结果: 'Use available results at timeout',
  完成路径数: 'Paths to wait for',
  '等待上限（秒）': 'Wait limit (seconds)',
  '达到汇合条件后继续一次，迟到的结果不会重复触发后续步骤。':
    'Continue once when the condition is met. Late results will not trigger another run.',
  异常处理: 'Error handling',
  自定义异常处理: 'Custom error handling',
  '单次超时（秒）': 'Timeout per attempt (s)',
  失败重试次数: 'Retries',
  '重试间隔（秒）': 'Retry delay (s)',
  最终失败后: 'On final failure',
  终止流程: 'Stop workflow',
  跳过当前步骤: 'Skip this step',
  进入指定节点: 'Go to a step',
  异常处理节点: 'Recovery step',
  选择节点: 'Select a step',
  '配置用于流程设计和伪代码。重试有副作用的工具前，请确保重复调用不会重复执行操作。':
    'These settings appear in the design and pseudocode. Before retrying, make sure repeating a call cannot duplicate its effects.',
  各路径结果: 'Path results',
  流程上下文: 'Workflow context',
  最终结果: 'Final result',
  选中路径: 'Selected path',
  所有路径: 'All paths',
  节点结果: 'Step result',
  输入: 'Input',
  输出: 'Output',
  显示输入输出: 'Show inputs and outputs',
  '完成 {count} 条路径': 'Wait for {count} paths',
  '最多等待 {seconds} 秒': 'Wait up to {seconds}s',
  '{seconds} 秒 · 重试 {count} 次': '{seconds}s · {count} retries',
  失败后转交: 'On failure',
  '「{name}」需要至少两条并行路径。': '“{name}” needs at least two parallel paths.',
  '「{name}」需要至少两条汇入路径。': '“{name}” needs at least two incoming paths.',
  '「{name}」的完成数量超过汇入路径数。': '“{name}” requires more results than incoming paths.',
  '「{name}」直接等待条件分支，未命中的路径可能无法到达。':
    '“{name}” waits directly on a branch. Paths that are skipped may never arrive.',
  '请为「{name}」设置有效的异常处理节点。': 'Choose a valid recovery step for “{name}”.',
  '「{name}」的异常路径和正常路径指向同一节点。': '“{name}” sends both success and failure to the same step.',
  并行分发: 'Parallel split',
  同时启动多条路径: 'Run paths together',
  分发说明: 'Split instructions',
  '连接多个后续节点，所有路径同时启动。可用汇合节点收集结果。':
    'Connect several steps to start them together. Use a Join to collect their results.',
  结果汇合: 'Join',
  按策略汇总并行结果: 'Collect parallel results',
  汇合说明: 'Join instructions',
  '连接多条并行路径的最后一步，设置何时继续。':
    'Connect the last step of each parallel path and choose when to continue.',
  '并行分发 · {count} 条路径': 'Parallel · {count} paths',
  隐藏输入输出: 'Hide inputs and outputs',
  输入输出: 'I/O',
  '「{name}」没有上游写入，请绑定开始节点或前序节点的输出。':
    '“{name}” has no upstream value. Bind it to Start or to an earlier output.',
  '另一路径已设为默认，请先修改那条路径。': 'Another path is already the fallback. Change it first.',
  '新名称会让提示词超过 5000 字，请缩短名称。':
    'This name would take a prompt over 5,000 characters. Use a shorter name.',
  '提示词过长，无法插入变量。': 'The variable would exceed the prompt length limit.',
  '# read_input 提供初始值。结构化调用需按 output_schema 返回字典。':
    '# read_input supplies initial values. Structured calls must return a dictionary matching output_schema.',
  '重命名会更新引用。切换模式前的绑定也会保留，请切回原模式解除绑定。':
    'Renaming updates references. Switch back to the previous mode to remove any saved bindings.',

  '没有匹配路径，请补充条件或设置默认路径。': 'No path matched. Add a condition or a fallback.',
  '点击路径设置变量判断或默认路径。': 'Click a path to set a rule or a fallback.',
  判断方式: 'Branch mode',
  调研与准出判断: 'Research review loop',
  '用模型输出决定生成报告、补充调研或转人工。':
    'Use model output to report, research further or request a review.',
  流程变量: 'Variables',
  '需要传递数据时，展开节点的「输入与输出」。在提示词中输入 {{ 插入变量，点击条件连线设置判断方式。可在模板库体验「调研与准出判断」。':
    'To pass data, expand Inputs & outputs on a node. Type {{ in a prompt to insert a variable. Click a branch connection to set a rule. Try the Research review loop template.',
  '使用中英文、数字、空格或下划线，避开系统保留名。':
    'Use letters, digits, spaces or underscores. Avoid reserved names.',
  已存在同名变量: 'This name is already taken.',
  变量名称: 'Variable name',
  '例如，是否完成': 'e.g. Complete',
  类型: 'Type',
  '说明（可选）': 'Description (optional)',
  描述这个值的业务含义: 'Describe what this value means',
  '重命名会同步更新引用。解除引用后可修改类型。':
    'Renaming updates all references. Remove bindings before changing the type.',
  保存修改: 'Save changes',
  创建并使用: 'Create & use',
  创建变量: 'Create variable',
  '变量保存流程中的信息。节点可以写入结果，后续步骤可以读取或判断这些值。':
    'Variables hold workflow data. Steps can save results for later steps to read or use in decisions.',
  '各 Agent 独立读写变量，跨区传值请配置 Agent 连线。':
    'Each agent has its own values. Configure handoffs on agent connections to pass data.',
  搜索变量: 'Search variables',
  新建变量: 'New variable',
  还没有流程变量: 'No variables yet',
  '可以从这里新建，也可以在节点的「输入与输出」中直接添加。':
    'Add one here or in a node’s Inputs & outputs section.',
  写入节点: 'Written by',
  读取节点: 'Read by',
  编辑变量: 'Edit variable',
  删除变量: 'Delete variable',
  '变量仍被引用。请先移除节点或分支中的绑定，再删除变量。':
    'This variable is still in use. Remove the node or branch bindings first.',
  '确定删除「{name}」？': 'Delete “{name}”?',
  确认删除: 'Delete',
  没有匹配的变量: 'No matching variables',
  插入变量: 'Insert variable',
  在提示词中删除引用即可移除: 'Remove the reference in the prompt first',
  解除绑定: 'Unbind',
  更换变量: 'Replace variable',
  选择变量: 'Select variable',
  输入与输出: 'Inputs & outputs',
  结构化输出: 'Structured output',
  默认: 'Default',
  输入变量: 'Input variables',
  输出格式: 'Output format',
  自由文本: 'Free text',
  初始变量: 'Initial variables',
  输出字段: 'Output fields',
  写入变量: 'Save result to',
  '在流程开始时提供这些变量的值。': 'Supply these values at the start of the workflow.',
  '选择最终返回的变量，留空时保留完整结果。':
    'Select which values to return, or leave blank for the complete result.',
  '每个输出字段写入同名变量，后续步骤可以直接引用。':
    'Each field is saved to a variable with the same name for later steps.',
  '留空时沿用默认输入与输出。': 'Leave blank for the default inputs and outputs.',
  文字描述: 'Description',
  变量判断: 'Variable rule',
  默认路径: 'Fallback',
  '其他条件都不满足时走这条路径。每个分支只能有一条默认路径。':
    'Used when no other path matches. Each branch can have one fallback.',
  '全部满足（且）': 'All (AND)',
  '任一满足（或）': 'Any (OR)',
  条件变量: 'Condition variable',
  移除条件: 'Remove condition',
  比较方式: 'Operator',
  比较值: 'Value',
  添加条件: 'Add condition',
  '按连线创建顺序选择首个匹配的路径，默认路径始终最后判断。':
    'The first match wins in connection order. The fallback is always last.',
  打开上一版: 'Open previous version',
  '上一版会在新标签页打开，两版的自动保存相互独立。新版画布会保留。':
    'The previous version opens in a new tab. Each version saves separately, so your current canvas stays here.',
  '想把当前流程带回上一版？下载兼容副本，在上一版中打开它。变量绑定会移除，判断规则转为文字，长条件最多保留 120 个字符。':
    'To take this workflow back, download a compatible copy and open it in the previous version. The copy omits variable bindings and converts rules to labels of up to 120 characters.',
  下载兼容副本: 'Compatible copy',
  准出条件: 'Exit criteria',
  调研资料: 'Research notes',
  调研轮次: 'Round',
  调研完成: 'Complete',
  待补充信息: 'Gaps',
  '例如，覆盖五家竞品的定价、功能和来源。':
    'For example, include prices, features and sources for five competitors.',
  '提供调研主题和准出条件。': 'Provide the topic and exit criteria.',
  搜索调研资料: 'Research topic',
  '根据用户的调研主题搜索资料，保留来源。':
    'Search for information on the user’s topic and keep the sources.',
  记录调研轮次: 'Count rounds',
  '每轮将调研轮次加一，初始值为零。': 'Increment the round number by one each time, starting at zero.',
  评估调研结果: 'Evaluate research',
  '逐项核对以下要求，全部满足才算完成。列出缺失信息。':
    'Check each criterion. Mark complete only if all are met. List missing information.',
  是否达到准出条件: 'Check completion',
  '最多调研五轮。': 'Run at most five rounds.',
  生成调研报告: 'Write report',
  '整理结论并列出来源。': 'Summarize the findings and cite sources.',
  补充调研: 'Fill research gaps',
  '根据缺失信息补查，合并已有资料并保留来源。':
    'Research the gaps, merge with earlier findings and retain sources.',
  人工复核: 'Manual review',
  '达到轮次上限，请人工确认尚未解决的问题。': 'Round limit reached. Review the unresolved questions.',
  '交付调研报告或人工复核结果。': 'Return the report or review outcome.',
  文本: 'Text',
  数字: 'Number',
  布尔值: 'Boolean',
  列表: 'List',
  对象: 'Object',
  等于: 'Equals',
  不等于: 'Not equal',
  大于: 'Greater than',
  大于等于: 'At least',
  小于: 'Less than',
  小于等于: 'At most',
  包含: 'Contains',
  为真: 'Is true',
  为假: 'Is false',
  有值: 'Has a value',
  无值: 'No value',
  ' 且 ': ' AND ',
  ' 或 ': ' OR ',
  '「{name}」尚未添加结构化输出字段。': '“{name}” needs at least one structured output field.',
  '找不到变量「{name}」，请添加变量或修改引用。':
    'Variable “{name}” is missing. Add it or update the reference.',
  '请补全分支中的变量、比较方式和值。': 'Complete the variable, operator and value in the branch rule.',
  输入端: 'Input',
  输出端: 'Output',
  左侧连接点: 'Left handle',
  右侧连接点: 'Right handle',
  '{count} 个节点': '{count} node(s)',
  '展开 Agent': 'Expand agent',
  '折叠 Agent': 'Collapse agent',
  编辑节点: 'Edit node',
  伪代码: 'Pseudocode',
  图片: 'Image',
  '流程图 · .mmd': 'Flowchart · .mmd',
  '可编辑项目 · .json': 'Editable project · .json',
  '大模型 大语言模型 AI': 'large language model AI',
  组件库: 'Components',
  收起组件库: 'Collapse library',
  搜索组件: 'Search components',
  清空搜索: 'Clear search',
  '\n点击追加步骤，或拖入画布': '\nClick to append or drag onto the canvas',
  '、连线': ' or a connection',
  没有找到匹配的组件: 'No matching components',
  显示全部: 'Show all',
  使用指南: 'User guide',
  填写条件: 'Add condition',
  分支条件: 'Branch condition',
  节点设置: 'Node settings',
  连线设置: 'Connection settings',
  'Agent 分区': 'Agent group',
  'Agent 连线': 'Agent connection',
  关闭设置: 'Close settings',
  'Agent 名称': 'Agent name',
  节点名称: 'Node name',
  模型名称: 'Model name',
  输入模型名称: 'Enter a model name',
  'Agent 备注': 'Agent notes',
  '描述职责、交接内容或依赖…': 'Describe responsibilities, handoffs or dependencies…',
  '描述这个步骤的业务要求…': 'Describe what this step should do…',
  节点备注: 'Node notes',
  '记录设计思路或待确认事项（可选）': 'Add design notes or open questions (optional)',
  '后续 Agent': 'Next agents',
  后续节点: 'Next nodes',
  断开连线: 'Disconnect',
  '连接到 Agent': 'Connect to agent',
  连接到节点: 'Connect to node',
  选择后续节点: 'Select the next node',
  '多条出线将并行执行。如需选择其中一条，请使用条件分支。':
    'Multiple paths run in parallel. Use a branch to select one path.',
  '通过工具栏的「分区」可添加另一个 Agent。': 'Add another agent using Group in the toolbar.',
  '添加其他组件后，从圆点拖出连线。': 'Add another component, then drag from a handle to connect it.',
  调度方式: 'Routing',
  '按创建顺序选择首个满足条件的 Agent，均不满足时结束。':
    'Try agents in creation order. Stop at the first match or finish if none match.',
  '当前 Agent 完成后，交给下一个 Agent。': 'Hand off to the next agent when this one finishes.',
  '所有满足条件的后续 Agent 同时开始。': 'Start all matching agents at the same time.',
  '同一 Agent 的所有出线共用调度方式。':
    'All outgoing connections from this agent share the same routing mode.',
  交接条件: 'Handoff condition',
  '第 {index} / {total} 条': '{index} of {total}',
  '填写条件，例如，答复需要复核': 'Enter a condition, e.g. the reply needs review',
  '可选，留空则直接交接': 'Optional. Leave blank to always hand off.',
  传递内容: 'Data to pass',
  '例如，用户问题、答复初稿、引用资料': 'e.g. Original question, draft reply, references',
  '原始问题始终共享。留空时传递全部业务结果。':
    'The original question is always shared. Leave blank to pass all results.',
  连线说明: 'Connection label',
  '例如，用户需要人工服务': 'e.g. The user requests live support',
  '可选，说明这条连线的含义': 'Optional description',
  '说明显示在连线上，不参与条件判断。': 'Labels appear on the line and do not affect routing.',
  '当条件满足时，流程将沿这条路径执行。': 'Follow this path when the condition is met.',
  '连线说明用于标注。若要按条件选择路径，请使用条件分支组件。':
    'Labels describe a connection. Use a branch to route by condition.',
  '保持连线选中，点击组件库中的功能节点即可插入这一步。':
    'Click a component in the library to insert it on this connection.',
  '移除 Agent 外框和对外连线，保留内部流程':
    'Remove the group and its external connections while keeping its workflow',
  解除分区: 'Ungroup',
  展开: 'Expand',
  折叠: 'Collapse',
  复制节点: 'Duplicate node',
  删除节点: 'Delete node',
  删除连线: 'Delete connection',
  完成: 'Done',
  关闭: 'Close',
  '已圈选的 {count} 个节点': '{count} selected node(s)',
  '全部未分区节点（{count}）': 'All ungrouped nodes ({count})',
  '新流程 · 开始 → 结束': 'New workflow · Start → End',
  '从模板添加 · ': 'From template · ',
  未命名流程: 'Untitled workflow',
  '创建 Agent 分区': 'Create agent group',
  流程来源: 'Workflow source',
  '将所选流程包装为可折叠的 Agent，保留内部节点与连线。':
    'Group the selected workflow into a collapsible agent with its nodes and connections intact.',
  '在当前画布旁添加独立流程，保留画布上的已有内容。': 'Add a separate workflow next to the existing one.',
  '例如，意图识别助手': 'e.g. Intent classifier',
  '说明 Agent 的职责与交接内容（可选）': 'Describe the agent’s role and handoffs (optional)',
  取消: 'Cancel',
  '创建 Agent': 'Create agent',
  '仅导出尚未打包的节点与内部连线。': 'Export only ungrouped nodes and their internal connections.',
  '仅导出所选 Agent，不含跨区连线。': 'Export only this agent and its internal connections.',
  '生成主图与子图。未分区的草稿不参与调度。':
    'Includes the main graph and subgraphs. Ungrouped drafts are excluded from routing.',
  '主图负责调度，各 Agent 分别生成子图。':
    'The main graph routes between agents. Each agent has its own subgraph.',
  '保留画布上各 Agent 的展开或折叠状态。': 'Keep agents expanded or collapsed as shown on the canvas.',
  '展开各 Agent 的内部流程，保留跨区连线。': 'Expand agent workflows and keep connections between agents.',
  '包含所有分区、连线、交接设置和画布布局。':
    'Includes all groups, connections, handoffs and canvas positions.',
  '生成失败，请检查画布大小后重试。': 'Export failed. Check the canvas size and try again.',
  '已选中内容，请按 ⌘ / Ctrl + C 复制。': 'Content selected. Press ⌘ / Ctrl + C to copy.',
  导出流程: 'Export workflow',
  导出范围: 'Export scope',
  '整体系统 · {count} 个 Agent': 'Entire system · {count} agent(s)',
  未分区流程: 'Ungrouped workflow',
  '流程有 {count} 处待完善，可先导出草稿。': '{count} issue(s) found. You can still export a draft.',
  显示节点备注: 'Show node notes',
  '{count} 个节点有备注': '{count} node(s) with notes',
  当前范围暂无可见备注: 'No visible notes in this view',
  适应窗口: 'Fit to window',
  放大预览: 'Zoom in',
  布局方向: 'Direction',
  自动识别: 'Auto',
  从上到下: 'Top to bottom',
  从左到右: 'Left to right',
  '多 Agent 混合布局': 'Mixed layout',
  'Agent 横向排列，内部流程从上到下': 'Arrange agents horizontally with vertical workflows inside',
  '选择包含多个 Agent 的整体系统后可用': 'Select the entire system with multiple agents to use this layout',
  '备注显示在对应节点下方。图片已自动排版，画布布局保持不变。':
    'Notes appear below each node. Spacing adjusts in the image only.',
  '图片包含所选范围，自动隐藏画布工具与网格。':
    'Includes the selected workflow without the grid or canvas controls.',
  '基于 LangGraph 的 Python 伪代码，需补充业务函数后运行。':
    'LangGraph Python pseudocode. Implement the business functions before running it.',
  '从流程名称菜单选择「打开流程文件」，可继续编辑。':
    'To keep editing, choose Open workflow from the workflow menu.',
  '将代码粘贴至支持 Mermaid 的编辑器，即可渲染流程图。':
    'Paste this code into a Mermaid editor to render the diagram.',
  已复制: 'Copied',
  复制代码: 'Copy code',
  下载图片: 'Download image',
  下载文件: 'Download file',
  流程模板: 'Workflow templates',
  '选择模板替换当前画布，可通过撤销恢复。':
    'Choose a template to replace the canvas. Undo to restore the previous workflow.',
  空白流程: 'Blank workflow',
  '从空白画布开始，自由添加组件。': 'Start with an empty canvas and add components.',
  流程检查: 'Workflow check',
  '有 {count} 处需要完善': '{count} issue(s) to review',
  流程结构检查通过: 'Workflow structure looks good',
  '{count} 条连线': '{count} connection(s)',
  '所有节点都能从入口到达并通往出口，分支条件已填写且没有重名。业务逻辑仍需在开发时验证。':
    'Every node is reachable from the start and has a path to the end. Branch conditions are complete and unique. Verify business logic during development.',
  返回画布: 'Back to canvas',
  搭建流程: 'Build a workflow',
  '连续点击组件可顺序添加并连线。也可以自由拖入组件，从下方或左右的圆点拖到下一节点上方或左右的圆点。把新步骤拖到连线上即可插入。':
    'Click components to connect them in sequence, or drag them onto the canvas. Drag from a bottom or side handle to a top or side handle on the next node. Drop a step on a connection to insert it.',
  描述业务要求: 'Describe what each step does',
  '点击节点编辑名称和执行说明。填写节点备注后，悬停或点按节点上的气泡按钮即可查看。节点备注保存在项目中，不参与执行。':
    'Click a node to edit its name and instructions. Hover over or tap its speech bubble to read notes. Notes stay in the project and do not affect execution.',
  选择路径或并行处理: 'Choose a path or run steps in parallel',
  '条件分支按条件选择一条路径。其他节点有多条出线时，后续步骤并行执行。回连上游节点可表达循环。':
    'A branch selects one path by condition. Multiple paths from other nodes run in parallel. Connect back to an earlier step to create a loop.',
  '在空白处拖动，圈选一段包含开始和结束的完整流程，点击「分区」。也可从模板追加 Agent。拖动标题可整体移动，通过边框圆点连接其他 Agent。点击跨区连线可配置调度方式、交接条件和传递内容。导出时可选择整体系统或单个 Agent。':
    'Drag on empty space to select a workflow including Start and End, then click Group. You can also add an agent from a template. Drag an agent’s title to move it. Connect agents using the handles on their borders. Click a connection to set routing, conditions and data. Export the entire system or an individual agent.',
  交付设计: 'Share your design',
  '检查流程后导出伪代码、PNG、Mermaid 或 JSON。要继续编辑，可从流程名称菜单打开 JSON 文件。':
    'Check the workflow and export pseudocode, PNG, Mermaid or JSON. Open a JSON file from the workflow menu to keep editing.',
  '撤销 / 重做': 'Undo / Redo',
  拖动画布: 'Pan canvas',
  '空格 + 拖动': 'Space + drag',
  删除选中项: 'Delete selection',
  适应画布: 'Fit to view',
  '查看 Agent 备注': 'View agent notes',
  查看节点备注: 'View node notes',
  ' · 未分区': ' · Ungrouped',
  顺序: 'Sequence',
  条件: 'Condition',
  并行: 'Parallel',
  '请先圈选一个流程。': 'Select a workflow first.',
  '请选择尚未分区的节点，Agent 之间可以直接连线。':
    'Select ungrouped nodes. You can connect agents directly.',
  '每个 Agent 需要恰好一个开始节点和一个结束节点。': 'Each agent needs exactly one Start and one End.',
  '选区有连线通往外部，请选中完整流程或断开跨区连线。':
    'Some connections extend beyond the selection. Select the entire workflow or disconnect those paths.',
  'Agent 之间存在无条件循环，请为回到上游的连线设置交接条件。':
    'Agents form an unconditional loop. Add a condition to the return path.',
  ' · 无法从入口到达，请从没有入线的 Agent 接入。':
    ' · Unreachable. Connect a path from an agent without incoming connections.',
  ' · 交接条件重复，请区分各条路径。':
    ' · Duplicate handoff conditions. Use a different condition for each path.',
  ' · 请填写条件路由的交接条件。': ' · Add a handoff condition for conditional routing.',
  '%% 备注 · ': '%% Notes · ',
  '    %% 传递内容 · ': '    %% Data to pass · ',
  待指定: 'To be specified',
  '# 1. 共享状态，每个步骤写入独立字段': '# 1. Shared state, with a separate field for each step',
  开始: 'Start',
  用户输入: 'User input',
  '# 2. 节点逻辑': '# 2. Node logic',
  '路径 ': 'Path ',
  '（待修改）': ' (edit me)',
  '# 3. 注册节点': '# 3. Register nodes',
  '# 4. 流程连线，普通节点的多条出线并行执行':
    '# 4. Connect nodes. Multiple paths from a regular node run in parallel.',
  结束: 'End',
  返回最终状态中的业务结果: 'Return the final result from the workflow state',
  '# 系统主图 · 每个 Agent 单独保存结果与发往下游的数据。':
    '# Main graph · Each agent stores its own results and outgoing data.',
  '# select_payload(result, fields) 按交接说明提取字段，matches_condition(result, rule) 实现业务判断。':
    '# select_payload(result, fields) extracts requested fields. matches_condition(result, rule) evaluates routing rules.',
  '# 原始用户输入始终共享。仅将命中的交接内容传给下游。':
    '# Always share the original input. Pass data only to matching agents.',
  '# 未分区流程仅作草稿，不参与主图调度，可单独导出。':
    '# Ungrouped drafts are excluded from routing and can be exported separately.',
  '# 子图 · ': '# Subgraph · ',
  '# 备注 · ': '# Notes · ',
  '    # 上游未命中时仅通知汇合点，不执行此 Agent。':
    '    # If no upstream path matched, notify the join without executing this agent.',
  '  # 待填写交接条件': '  # Add a handoff condition',
  '# 主图调度 · 没有入线的 Agent 同时启动。':
    '# Routing · Start all agents without incoming connections together.',
  '# 等待并行路径全部完成': '# Wait for all parallel paths to finish',
  ' · LangGraph Python 伪代码': ' · LangGraph Python pseudocode',
  '# 模型、检索、工具和业务函数为占位实现，需要接入实际服务。':
    '# Connect model, retrieval, tool and business functions to real services.',
  '# 待完善 · ': '# To review · ',
  '# 5. 编译与调用': '# 5. Compile and run',
  封装一段完整流程: 'Group a workflow',
  备注: 'Notes',
  '拖动分区标题可整体移动，点击折叠图标可切换视图。通过边框上的圆点连接其他 Agent。':
    'Drag the title to move the group. Use the collapse button to switch views. Connect agents using the handles on their borders.',
  '接收输入，启动流程': 'Start the workflow',
  输入内容: 'Input',
  '流程的入口。描述用户提供的信息，连到第一个需要执行的节点。每个流程只需一个入口。':
    'Describe what the user provides. Connect this node to the first step. Each workflow needs one start.',
  '返回结果，结束流程': 'Return the result',
  返回内容: 'Output',
  '流程的出口。描述最终交付给用户的内容，多条路径可以连接到同一个结束节点。':
    'Describe what the user receives. Multiple paths can lead to the same end.',
  模型调用: 'LLM',
  '理解意图，生成内容': 'Generate text',
  提示词: 'Prompt',
  '用自然语言说明希望模型完成的任务。例如，判断问题类型，或根据检索结果生成一段答复。':
    'Describe the model’s task in plain language. For example, classify a question or draft a reply using search results.',
  工具调用: 'Tool call',
  '调用外部工具或 API': 'Call a tool or API',
  调用说明: 'Tool instructions',
  '调用已有服务完成具体操作，例如根据订单号查询物流。写清需要的参数和预期结果。':
    'Use a service to perform an action, such as looking up tracking details by order ID. Specify inputs and expected results.',
  知识检索: 'Retrieval',
  从知识库查找相关信息: 'Find documents',
  检索说明: 'Search instructions',
  '根据问题从知识库中找出相关资料，提供给后续节点作为回答依据。':
    'Find relevant material in a knowledge base for later steps to use in an answer.',
  人工介入: 'Human review',
  '暂停流程，等待人工处理': 'Wait for a person',
  人工处理要求: 'Review instructions',
  '暂停自动执行，等待人员审核、补充信息或做出决定。收到人工结果后继续。':
    'Pause for a person to review, provide information or decide. Continue once they respond.',
  条件分支: 'Branch',
  根据条件选择执行路径: 'Choose a path',
  判断依据: 'Decision rule',
  '根据已有信息选择一条路径。为每条出线填写不同的条件，并考虑未命中时的去向。':
    'Select a path using existing information. Give each outgoing connection a unique condition and plan for unmatched cases.',
  自定义节点: 'Custom node',
  定义业务逻辑或数据处理: 'Apply business logic',
  处理逻辑: 'Processing instructions',
  '用自己的话描述一段处理逻辑，例如将不同格式的数据整理成统一的表格。':
    'Describe the logic in your own words, such as combining different formats into one table.',
  基础组件: 'Basics',
  功能节点: 'Actions',
  流程控制: 'Flow control',
  顺序执行: 'Sequential',
  条件路由: 'Conditional',
  并行执行: 'Parallel',
  '条件分支 · {count} 条路径': 'Branch · {count} path(s)',
  智能客服助手: 'Customer support',
  用户的咨询内容和会话记录: 'The user’s question and conversation history',
  识别用户意图: 'Identify intent',
  '将用户请求归类为知识咨询、订单查询或人工服务。意图不明确时转人工服务。':
    'Classify the request as a product question, order inquiry or request for live support. Escalate unclear requests to a person.',
  意图路由: 'Route by intent',
  '根据识别出的用户意图，选择对应的服务路径。': 'Select a service based on the user’s intent.',
  检索知识库: 'Search help center',
  '根据用户问题在产品文档与常见问题库中查找相关内容和来源。':
    'Find relevant information and sources in product documentation and FAQs.',
  查询订单状态: 'Check order status',
  '根据已验证的用户身份和订单号调用订单接口，返回最新状态与物流信息。':
    'Use the verified customer and order IDs to get the latest order and shipping status.',
  转接人工客服: 'Contact support',
  '将会话记录交给客服，等待人工处理结果。':
    'Share the conversation history with a support specialist and wait for their response.',
  生成回复: 'Draft reply',
  '基于对应服务返回的真实信息生成简洁友好的答复，缺少信息时向用户追问。':
    'Write a short, friendly reply using the service results. Ask for missing details.',
  向用户返回最终回复: 'Send the final reply to the user',
  知识咨询: 'Product question',
  订单查询: 'Order inquiry',
  人工服务: 'Live support',
  '识别咨询意图，分配到知识库、订单或人工服务。':
    'Route requests to the help center, order service or live support.',
  '检索相关资料，结合原始问题生成有依据的回复。':
    'Find relevant material and answer the original question with sources.',
  知识库问答: 'Knowledge base Q&A',
  用户的问题: 'The user’s question',
  改写查询: 'Rewrite query',
  '结合上下文将问题改写为简短、独立的检索语句。':
    'Turn the question into a concise standalone search query using the conversation context.',
  查找相关文档: 'Find documents',
  '检索内部知识库，选出最匹配的 5 个片段并保留来源。':
    'Retrieve the five best matches from the internal knowledge base and keep their sources.',
  生成带来源的回答: 'Answer with sources',
  '仅使用检索到的内容回答并附上来源。没有依据时明确说明。':
    'Use only the retrieved content and cite sources. Say when there is insufficient evidence.',
  返回回答与引用: 'Return the answer and citations',
  '生成内容后由人工审核，未通过时返回修改。':
    'Draft content and send it back for revisions until a reviewer approves.',
  内容审核与修改: 'Content review',
  创作要求: 'Writing brief',
  撰写或修改草稿: 'Draft or revise',
  '根据创作要求撰写草稿。如有审核意见，优先依据意见修改。':
    'Write a draft based on the brief. Follow reviewer feedback when available.',
  审核草稿: 'Review draft',
  '请审核内容，返回是否通过与修改意见。': 'Review the content and return a decision and feedback.',
  是否通过审核: 'Check approval',
  '按人工审核结果分流。': 'Choose a path based on the reviewer’s decision.',
  通过审核的成稿: 'Approved draft',
  退回修改: 'Revise',
  审核通过: 'Approved',
  '画布上有多个入口或出口，请圈选各自的流程并打包为 Agent。':
    'Multiple starts or ends found. Select each workflow and group it as an agent.',
  '添加一个「开始」节点，作为流程入口。': 'Add a Start node to begin the workflow.',
  '添加一个「结束」节点，作为流程出口。': 'Add an End node to finish the workflow.',
  '从开始节点无法到达「{name}」。': '“{name}” cannot be reached from Start.',
  '「{name}」没有通向结束节点的路径。': '“{name}” has no path to End.',
  '「{name}」需要至少两条出线。': '“{name}” needs at least two outgoing connections.',
  '「{name}」有重复的分支条件。': '“{name}” has duplicate branch conditions.',
  '「{name}」有未填写的分支条件。': '“{name}” has a missing branch condition.',
  '已打开流程，可撤销恢复原画布': 'Workflow opened. Undo to restore the previous canvas.',
  '无法读取，请选择 Lite LangGrapher 保存的 JSON 流程文件':
    'Choose a valid JSON workflow saved by Lite LangGrapher.',
  '已解除分区并保留内部流程，可撤销恢复': 'Agent ungrouped. Undo to restore it.',
  'Agent 之间的连线仅表示交接关系，请在分区内部添加步骤':
    'Add steps inside the agent. Connections between agents represent handoffs.',
  '这个 Agent 已有「{name}」节点': 'This agent already has a “{name}” node.',
  ' 副本': ' copy',
  '请先展开 Agent 再添加节点': 'Expand the agent before adding a node.',
  已插入节点并自动布局: 'Node inserted and layout updated.',
  '跨分区请连接两个 Agent 边框上的圆点': 'Use the handles on the agent borders to connect groups.',
  请从输出端拖向输入端: 'Drag from an output to an input.',
  请连接两个不同的节点: 'Connect two different nodes.',
  两个节点已连接: 'These nodes are already connected.',
  点击连线可设置调度方式和传递内容: 'Click the connection to configure routing and data.',
  请填写新路径的分支条件: 'Enter a condition for the new path.',
  '请在 Agent 设置中解除分区，内部流程会保留': 'Ungroup the agent in its settings to keep the workflow.',
  已自动排列节点: 'Nodes arranged',
  流程菜单: 'Workflow menu',
  重命名: 'Rename',
  新建流程: 'New workflow',
  打开流程文件: 'Open workflow',
  '另存为 JSON': 'Save as JSON',
  保存在当前浏览器本地: 'Saved in this browser',
  '请手动保存 JSON 文件': 'Save a JSON copy manually',
  已自动保存: 'Autosaved',
  本地保存不可用: 'Local save unavailable',
  模板库: 'Templates',
  检查流程: 'Check flow',
  导出: 'Export',
  关闭组件库: 'Close library',
  流程缩略图: 'Workflow overview',
  打开组件库: 'Open library',
  '选择 (V)': 'Select (V)',
  '拖动画布 (H)': 'Pan (H)',
  '撤销 (⌘ / Ctrl Z)': 'Undo (⌘ / Ctrl Z)',
  '重做 (⌘ / Ctrl ⇧ Z)': 'Redo (⌘ / Ctrl ⇧ Z)',
  自动布局: 'Auto layout',
  '圈选流程，创建 Agent 分区 (G)': 'Select a workflow to create an agent group (G)',
  '打包为 Agent': 'Group as agent',
  分区: 'Group',
  缩小: 'Zoom out',
  '重置至 100%': 'Reset to 100%',
  放大: 'Zoom in',
  '适应画布 (F)': 'Fit to view (F)',
  隐藏缩略图: 'Hide minimap',
  显示缩略图: 'Show minimap',
  从第一个组件开始: 'Start with a component',
  '拖入或点击「开始」，再添加下一步': 'Click or drag Start, then add the next step',
  添加开始节点: 'Add Start',
  选择模板: 'Use template',
  'Agent 分区已创建，拖动标题可整体移动': 'Agent created. Drag its title to move the group.',
  重命名流程: 'Rename workflow',
  流程名称: 'Workflow name',
  '新流程会替换当前画布。可撤销恢复，或先另存为 JSON。':
    'A new workflow replaces the canvas. Undo to restore it, or save a JSON copy first.',
  确定: 'Confirm',
  无效的流程文件: 'Invalid workflow file',
  智能体流程设计: 'Agent workflow designer',
  '自动识别会参考节点位置和连线方向。具体排版由 Mermaid 决定。':
    'Auto uses node positions and connection directions. Mermaid determines the final layout.',
  'Agent 横向排列，内部流程纵向排列。具体排版由 Mermaid 决定。':
    'Agents run left to right, with each workflow arranged vertically. Mermaid determines the final layout.',
  待添加节点: 'Add a node',
  '以上游 Agent 编号为键的交接内容': 'Handoff data keyed by upstream agent ID',
  '主图缺少入口，请先指定没有入线的 Agent。': 'No entry point. Choose an agent without incoming connections.',
  '主图存在无条件循环，请先设置退出条件。': 'Unconditional loop in the main graph. Add an exit condition.',
} as const
export type Locale = 'zh-CN' | 'en'
export type Translator = (key: keyof typeof english, values?: Record<string, string | number>) => string
export function translator(language: Locale): Translator {
  return (key, values) => {
    const text = language === 'en' ? english[key] : key
    if (!values) return text
    return text
      .replaceAll('(s)', values.count === 1 ? '' : 's')
      .replace(/\{(\w+)\}/g, (_, name) => String(values[name]))
  }
}

const storageKey = 'langgraph-builder:locale'
let locale: Locale = 'en'
try {
  if (typeof window !== 'undefined' && window.localStorage.getItem(storageKey) === 'zh-CN') locale = 'zh-CN'
} catch {
  // Storage may be disabled for local files or private windows.
}
const listeners = new Set<() => void>()
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
export const getLocale = () => locale
export const useLocale = () => useSyncExternalStore(subscribe, getLocale)
export let t = translator(locale)
export function setLocale(next: Locale) {
  if (next === locale) return
  locale = next
  t = translator(next)
  try {
    if (typeof window !== 'undefined') window.localStorage.setItem(storageKey, next)
  } catch {
    // Keep the switch usable in memory.
  }
  listeners.forEach((notify) => notify())
}
