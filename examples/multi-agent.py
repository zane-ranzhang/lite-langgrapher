# 知识问答与人工复核 · LangGraph Python 伪代码
# 模型、检索、工具和业务函数为占位实现，需要接入实际服务。

from typing import Any, TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.types import interrupt, Command
from langgraph.checkpoint.memory import InMemorySaver

# 系统主图 · 每个 Agent 单独保存结果与发往下游的数据。
# select_payload(result, fields) 按交接说明提取字段，matches_condition(result, rule) 实现业务判断。
# 原始用户输入始终共享。仅将命中的交接内容传给下游。
class SystemState(TypedDict, total=False):
    user_input: str
    agent_1_result: dict[str, Any]  # 知识问答助手
    agent_1_outbox: dict[str, Any]
    agent_2_result: dict[str, Any]  # 答复复核助手

# 子图 · 知识问答助手
# 备注 · 检索文档，起草带引用的回答
def build_agent_1():
    # 1. 共享状态，每个步骤写入独立字段
    class State(TypedDict, total=False):
        user_input: str  # 开始 · 用户的问题
        handoff: dict[str, Any]  # 以上游 Agent 编号为键的交接内容
        llm_1_result: Any  # 改写查询
        retriever_2_result: Any  # 查找相关文档
        llm_3_result: Any  # 生成带引用的答复

    # 2. 节点逻辑
    # 改写查询 · 模型调用
    def llm_1(state: State):
        result = call_llm(model="GPT-4o", prompt="结合上下文将问题改写为简短、独立的检索语句。", state=state)
        return {"llm_1_result": result}

    # 查找相关文档 · 知识检索
    def retriever_2(state: State):
        result = retrieve(instruction="检索内部知识库，选出最匹配的 5 个片段并保留来源。", state=state)
        return {"retriever_2_result": result}

    # 生成带引用的答复 · 模型调用
    def llm_3(state: State):
        result = call_llm(model="GPT-4o", prompt="依据文档起草带引用的答复。资料不足时标记待补充的问题。", state=state)
        return {"llm_3_result": result}

    # 3. 注册节点
    builder = StateGraph(State)
    builder.add_node("llm_1", llm_1)
    builder.add_node("retriever_2", retriever_2)
    builder.add_node("llm_3", llm_3)

    # 4. 流程连线，普通节点的多条出线并行执行
    builder.add_edge(START, "llm_1")
    builder.add_edge("llm_1", "retriever_2")
    builder.add_edge("retriever_2", "llm_3")
    builder.add_edge("llm_3", END)
    # 结束 · 把答复初稿、引用和原始问题交给复核助手
    return builder.compile()

agent_1_graph = build_agent_1()

def run_agent_1(state: SystemState):
    handoff = {}
    result = agent_1_graph.invoke({"user_input": state["user_input"], "handoff": handoff})
    # 顺序执行
    outbox = {}
    # 答复初稿
    outbox["agent_2"] = select_payload(result, fields="用户问题、答复初稿、引用资料")
    return {"agent_1_result": result, "agent_1_outbox": outbox}

# 子图 · 答复复核助手
# 备注 · 核对信息并交由人工审核
def build_agent_2():
    # 1. 共享状态，每个步骤写入独立字段
    class State(TypedDict, total=False):
        user_input: str  # 开始 · 接收用户问题、答复初稿和引用
        handoff: dict[str, Any]  # 以上游 Agent 编号为键的交接内容
        llm_1_result: Any  # 核对与修订
        human_2_result: Any  # 审核草稿
        branch_3_result: str  # 是否通过审核

    # 2. 节点逻辑
    # 核对与修订 · 模型调用
    def llm_1(state: State):
        result = call_llm(model="GPT-4o", prompt="核对答复和来源是否一致。如有审核意见，根据意见修改。", state=state)
        return {"llm_1_result": result}

    # 审核草稿 · 人工介入
    def human_2(state: State):
        result = interrupt({"request": "请审核内容，返回是否通过与修改意见。", "context": state})
        return {"human_2_result": result}

    # 是否通过审核 · 条件分支
    def branch_3(state: State):
        result = choose_path(state, rule="按人工审核结果分流。", options=["退回修改","审核通过"])
        return {"branch_3_result": result}

    # 3. 注册节点
    builder = StateGraph(State)
    builder.add_node("llm_1", llm_1)
    builder.add_node("human_2", human_2)
    builder.add_node("branch_3", branch_3)

    # 4. 流程连线，普通节点的多条出线并行执行
    builder.add_edge(START, "llm_1")
    builder.add_edge("llm_1", "human_2")
    builder.add_edge("human_2", "branch_3")
    builder.add_conditional_edges(
        "branch_3",
        lambda state: state["branch_3_result"],
        {
            "退回修改": "llm_1",
            "审核通过": END,
        },
    )
    # 结束 · 通过审核的成稿
    return builder.compile()

agent_2_graph = build_agent_2()

def run_agent_2(state: SystemState):
    handoff = {}
    if "agent_2" in state.get("agent_1_outbox", {}):
        handoff["agent_1"] = state["agent_1_outbox"]["agent_2"]
    result = agent_2_graph.invoke({"user_input": state["user_input"], "handoff": handoff})
    return {"agent_2_result": result}

# 主图调度 · 没有入线的 Agent 同时启动。
builder = StateGraph(SystemState)
builder.add_node("agent_1", run_agent_1)
builder.add_node("agent_2", run_agent_2)
builder.add_edge(START, "agent_1")
builder.add_edge("agent_1", "agent_2")
builder.add_edge("agent_2", END)

# 5. 编译与调用
app = builder.compile(checkpointer=InMemorySaver())
config = {"configurable": {"thread_id": "demo-1"}}
result = app.invoke({"user_input": "用户输入"}, config=config)
while result.get("__interrupt__"):
    reply = {item.id: wait_for_human(item.value) for item in result["__interrupt__"]}
    result = app.invoke(Command(resume=reply), config=config)
