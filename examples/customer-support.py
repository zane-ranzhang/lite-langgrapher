# 智能客服助手 · LangGraph Python 伪代码
# 模型、检索、工具和业务函数为占位实现，需要接入实际服务。

from typing import Any, TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.types import interrupt, Command
from langgraph.checkpoint.memory import InMemorySaver

# 1. 共享状态，每个步骤写入独立字段
class State(TypedDict, total=False):
    user_input: str  # 开始 · 用户的咨询内容和会话记录
    llm_1_result: Any  # 识别用户意图
    branch_2_result: str  # 意图路由
    retriever_3_result: Any  # 检索知识库
    tool_4_result: Any  # 查询订单状态
    human_5_result: Any  # 转接人工客服
    llm_6_result: Any  # 生成回复

# 2. 节点逻辑
# 识别用户意图 · 模型调用
def llm_1(state: State):
    result = call_llm(model="GPT-4o", prompt="将用户请求归类为知识咨询、订单查询或人工服务。意图不明确时转人工服务。", state=state)
    return {"llm_1_result": result}

# 意图路由 · 条件分支
def branch_2(state: State):
    result = choose_path(state, rule="根据识别出的用户意图，选择对应的服务路径。", options=["知识咨询","订单查询","人工服务"])
    return {"branch_2_result": result}

# 检索知识库 · 知识检索
def retriever_3(state: State):
    result = retrieve(instruction="根据用户问题在产品文档与常见问题库中查找相关内容和来源。", state=state)
    return {"retriever_3_result": result}

# 查询订单状态 · 工具调用
def tool_4(state: State):
    result = call_tool(name="查询订单状态", instruction="根据已验证的用户身份和订单号调用订单接口，返回最新状态与物流信息。", state=state)
    return {"tool_4_result": result}

# 转接人工客服 · 人工介入
def human_5(state: State):
    result = interrupt({"request": "将会话记录交给客服，等待人工处理结果。", "context": state})
    return {"human_5_result": result}

# 生成回复 · 模型调用
def llm_6(state: State):
    result = call_llm(model="GPT-4o", prompt="基于对应服务返回的真实信息生成简洁友好的答复，缺少信息时向用户追问。", state=state)
    return {"llm_6_result": result}

# 3. 注册节点
builder = StateGraph(State)
builder.add_node("llm_1", llm_1)
builder.add_node("branch_2", branch_2)
builder.add_node("retriever_3", retriever_3)
builder.add_node("tool_4", tool_4)
builder.add_node("human_5", human_5)
builder.add_node("llm_6", llm_6)

# 4. 流程连线，普通节点的多条出线并行执行
builder.add_edge(START, "llm_1")
builder.add_edge("llm_1", "branch_2")
builder.add_conditional_edges(
    "branch_2",
    lambda state: state["branch_2_result"],
    {
        "知识咨询": "retriever_3",
        "订单查询": "tool_4",
        "人工服务": "human_5",
    },
)
builder.add_edge("retriever_3", "llm_6")
builder.add_edge("tool_4", "llm_6")
builder.add_edge("human_5", "llm_6")
builder.add_edge("llm_6", END)
# 结束 · 向用户返回最终回复

# 5. 编译与调用
app = builder.compile(checkpointer=InMemorySaver())
config = {"configurable": {"thread_id": "demo-1"}}
result = app.invoke({"user_input": "用户输入"}, config=config)
while result.get("__interrupt__"):
    reply = {item.id: wait_for_human(item.value) for item in result["__interrupt__"]}
    result = app.invoke(Command(resume=reply), config=config)
