# 并行调研与汇总 · LangGraph Python 伪代码
# 模型、检索、工具和业务函数为占位实现，需要接入实际服务。
# read_input 提供初始值。结构化调用需按 output_schema 返回字典。

from typing import Any, TypedDict
from langgraph.graph import StateGraph, START, END
# run_with_retry 需实现单次超时、间隔和重试，耗尽次数后抛出异常。

# 1. 共享状态，每个步骤写入独立字段
Variables = TypedDict("Variables", {
    "调研主题": str,
    "内部资料": str,
    "公开资料": str,
    "调研报告": str,
}, total=False)

class State(Variables, total=False):
    user_input: str  # 开始 · 用户输入
    parallel_1_result: Any  # 并行分发
    retriever_2_result: Any  # 检索内部知识库
    tool_3_result: Any  # 搜索公开资料
    join_4_result: Any  # 结果汇合
    llm_5_result: Any  # 生成报告

# 2. 节点逻辑
# 并行分发 · 并行分发
def parallel_1(state: State):
    return {}

# 检索内部知识库 · 知识检索
def retriever_2(state: State):
    result = retrieve(instruction="检索内部知识库", state={key: state[key] for key in ["调研主题"]})
    return {"retriever_2_result": result, "内部资料": result}

# 搜索公开资料 · 工具调用
def tool_3(state: State):
    result = run_with_retry(lambda: call_tool(name="搜索公开资料", instruction="搜索公开资料", state={key: state[key] for key in ["调研主题"]}), timeout_seconds=30, retries=2, delay_seconds=3)
    return {"tool_3_result": result, "公开资料": result}

# 结果汇合 · 结果汇合
def join_4(state: State):
    return {}

# 生成报告 · 模型调用
def llm_5(state: State):
    result = call_llm(model="GPT-4o", prompt="对照两个来源，总结结论并标出分歧。", state={key: state[key] for key in ["内部资料","公开资料"]})
    return {"llm_5_result": result, "调研报告": result}

# 3. 注册节点
builder = StateGraph(State)
builder.add_node("parallel_1", parallel_1)
builder.add_node("retriever_2", retriever_2)
builder.add_node("tool_3", tool_3)
builder.add_node("join_4", join_4)
builder.add_node("llm_5", llm_5)

# 4. 流程连线，普通节点的多条出线并行执行
builder.add_edge(["retriever_2", "tool_3"], "join_4")
builder.add_edge(START, "parallel_1")
builder.add_edge("parallel_1", "retriever_2")
builder.add_edge("parallel_1", "tool_3")
builder.add_edge("join_4", "llm_5")
builder.add_edge("llm_5", END)
# 结束 · 返回最终状态中的业务结果

# 5. 编译与调用
app = builder.compile()
result = app.invoke({"user_input": "用户输入", "调研主题": read_input("调研主题", str)})
result = {key: result[key] for key in ["调研报告"]}
