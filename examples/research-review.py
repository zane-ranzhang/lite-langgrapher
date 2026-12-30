# 调研与准出判断 · LangGraph Python 伪代码
# 模型、检索、工具和业务函数为占位实现，需要接入实际服务。
# read_input 提供初始值。结构化调用需按 output_schema 返回字典。

from typing import Any, TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.types import interrupt, Command
from langgraph.checkpoint.memory import InMemorySaver

# 1. 共享状态，每个步骤写入独立字段
Variables = TypedDict("Variables", {
    "准出条件": str,  # 例如，覆盖五家竞品的定价、功能和来源。
    "调研资料": str,
    "调研轮次": float,
    "调研完成": bool,
    "待补充信息": list[Any],
}, total=False)

class State(Variables, total=False):
    user_input: str  # 开始 · 提供调研主题和准出条件。
    tool_1_result: Any  # 搜索调研资料
    custom_2_result: Any  # 记录调研轮次
    llm_3_result: Any  # 评估调研结果
    branch_4_result: str  # 是否达到准出条件
    llm_5_result: Any  # 生成调研报告
    tool_6_result: Any  # 补充调研
    human_7_result: Any  # 人工复核

# 2. 节点逻辑
# 搜索调研资料 · 工具调用
def tool_1(state: State):
    result = call_tool(name="搜索调研资料", instruction="根据用户的调研主题搜索资料，保留来源。", state=state)
    return {"tool_1_result": result, "调研资料": result}

# 记录调研轮次 · 自定义节点
def custom_2(state: State):
    result = process(state, task="每轮将调研轮次加一，初始值为零。")
    return {"custom_2_result": result, "调研轮次": result}

# 评估调研结果 · 模型调用
def llm_3(state: State):
    Output = TypedDict("Output", {
        "调研完成": bool,
        "待补充信息": list[Any],
    })
    result = call_llm(model="GPT-4o", prompt="逐项核对以下要求，全部满足才算完成。列出缺失信息。\n" + str(state["准出条件"]) + "\n" + str(state["调研资料"]), state={key: state[key] for key in ["准出条件","调研资料"]}, output_schema=Output)
    return {"llm_3_result": result, "调研完成": result["调研完成"], "待补充信息": result["待补充信息"]}

# 是否达到准出条件 · 条件分支
def branch_4(state: State):
    if state.get("调研完成") is True:
        result = "调研完成 为真"
    elif state.get("调研完成") is False and (state.get("调研轮次") is not None and state.get("调研轮次") < 5):
        result = "调研完成 为假 且 调研轮次 < 5"
    else:
        result = "默认路径"
    return {"branch_4_result": result}

# 生成调研报告 · 模型调用
def llm_5(state: State):
    result = call_llm(model="GPT-4o", prompt="整理结论并列出来源。\n" + str(state["调研资料"]), state={key: state[key] for key in ["调研资料"]})
    return {"llm_5_result": result}

# 补充调研 · 工具调用
def tool_6(state: State):
    result = call_tool(name="补充调研", instruction="根据缺失信息补查，合并已有资料并保留来源。", state={key: state[key] for key in ["调研资料","待补充信息"]})
    return {"tool_6_result": result, "调研资料": result}

# 人工复核 · 人工介入
def human_7(state: State):
    result = interrupt({"request": "达到轮次上限，请人工确认尚未解决的问题。", "context": {key: state[key] for key in ["调研资料","待补充信息"]}})
    return {"human_7_result": result}

# 3. 注册节点
builder = StateGraph(State)
builder.add_node("tool_1", tool_1)
builder.add_node("custom_2", custom_2)
builder.add_node("llm_3", llm_3)
builder.add_node("branch_4", branch_4)
builder.add_node("llm_5", llm_5)
builder.add_node("tool_6", tool_6)
builder.add_node("human_7", human_7)

# 4. 流程连线，普通节点的多条出线并行执行
builder.add_edge(START, "tool_1")
builder.add_edge("tool_1", "custom_2")
builder.add_edge("custom_2", "llm_3")
builder.add_edge("llm_3", "branch_4")
builder.add_conditional_edges(
    "branch_4",
    lambda state: state["branch_4_result"],
    {
        "调研完成 为真": "llm_5",
        "调研完成 为假 且 调研轮次 < 5": "tool_6",
        "默认路径": "human_7",
    },
)
builder.add_edge("llm_5", END)
builder.add_edge("tool_6", "custom_2")
builder.add_edge("human_7", END)
# 结束 · 交付调研报告或人工复核结果。

# 5. 编译与调用
app = builder.compile(checkpointer=InMemorySaver())
config = {"configurable": {"thread_id": "demo-1"}}
result = app.invoke({"user_input": "用户输入", "准出条件": read_input("准出条件", str)}, config=config)
while result.get("__interrupt__"):
    reply = {item.id: wait_for_human(item.value) for item in result["__interrupt__"]}
    result = app.invoke(Command(resume=reply), config=config)
