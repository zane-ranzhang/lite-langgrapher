# Customer support · LangGraph Python pseudocode
# Connect model, retrieval, tool and business functions to real services.

from typing import Any, TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.types import interrupt, Command
from langgraph.checkpoint.memory import InMemorySaver

# 1. Shared state, with a separate field for each step
class State(TypedDict, total=False):
    user_input: str  # Start · The user’s question and conversation history
    llm_1_result: Any  # Identify intent
    branch_2_result: str  # Route by intent
    retriever_3_result: Any  # Search help center
    tool_4_result: Any  # Check order status
    human_5_result: Any  # Contact support
    llm_6_result: Any  # Draft reply

# 2. Node logic
# Identify intent · LLM
def llm_1(state: State):
    result = call_llm(model="GPT-4o", prompt="Classify the request as a product question, order inquiry or request for live support. Escalate unclear requests to a person.", state=state)
    return {"llm_1_result": result}

# Route by intent · Branch
def branch_2(state: State):
    result = choose_path(state, rule="Select a service based on the user’s intent.", options=["Product question","Order inquiry","Live support"])
    return {"branch_2_result": result}

# Search help center · Retrieval
def retriever_3(state: State):
    result = retrieve(instruction="Find relevant information and sources in product documentation and FAQs.", state=state)
    return {"retriever_3_result": result}

# Check order status · Tool call
def tool_4(state: State):
    result = call_tool(name="Check order status", instruction="Use the verified customer and order IDs to get the latest order and shipping status.", state=state)
    return {"tool_4_result": result}

# Contact support · Human review
def human_5(state: State):
    result = interrupt({"request": "Share the conversation history with a support specialist and wait for their response.", "context": state})
    return {"human_5_result": result}

# Draft reply · LLM
def llm_6(state: State):
    result = call_llm(model="GPT-4o", prompt="Write a short, friendly reply using the service results. Ask for missing details.", state=state)
    return {"llm_6_result": result}

# 3. Register nodes
builder = StateGraph(State)
builder.add_node("llm_1", llm_1)
builder.add_node("branch_2", branch_2)
builder.add_node("retriever_3", retriever_3)
builder.add_node("tool_4", tool_4)
builder.add_node("human_5", human_5)
builder.add_node("llm_6", llm_6)

# 4. Connect nodes. Multiple paths from a regular node run in parallel.
builder.add_edge(START, "llm_1")
builder.add_edge("llm_1", "branch_2")
builder.add_conditional_edges(
    "branch_2",
    lambda state: state["branch_2_result"],
    {
        "Product question": "retriever_3",
        "Order inquiry": "tool_4",
        "Live support": "human_5",
    },
)
builder.add_edge("retriever_3", "llm_6")
builder.add_edge("tool_4", "llm_6")
builder.add_edge("human_5", "llm_6")
builder.add_edge("llm_6", END)
# End · Send the final reply to the user

# 5. Compile and run
app = builder.compile(checkpointer=InMemorySaver())
config = {"configurable": {"thread_id": "demo-1"}}
result = app.invoke({"user_input": "User input"}, config=config)
while result.get("__interrupt__"):
    reply = {item.id: wait_for_human(item.value) for item in result["__interrupt__"]}
    result = app.invoke(Command(resume=reply), config=config)
