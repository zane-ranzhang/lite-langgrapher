# Parallel research · LangGraph Python pseudocode
# Connect model, retrieval, tool and business functions to real services.
# read_input supplies initial values. Structured calls must return a dictionary matching output_schema.

from typing import Any, TypedDict
from langgraph.graph import StateGraph, START, END
# Implement run_with_retry with per-attempt timeouts and delays. Raise after the last failure.

# 1. Shared state, with a separate field for each step
Variables = TypedDict("Variables", {
    "Topic": str,
    "Internal sources": str,
    "Public sources": str,
    "Research report": str,
}, total=False)

class State(Variables, total=False):
    user_input: str  # Start · User input
    parallel_1_result: Any  # Parallel split
    retriever_2_result: Any  # Search internal knowledge
    tool_3_result: Any  # Search public sources
    join_4_result: Any  # Join
    llm_5_result: Any  # Write report

# 2. Node logic
# Parallel split · Parallel split
def parallel_1(state: State):
    return {}

# Search internal knowledge · Retrieval
def retriever_2(state: State):
    result = retrieve(instruction="Search internal knowledge", state={key: state[key] for key in ["Topic"]})
    return {"retriever_2_result": result, "Internal sources": result}

# Search public sources · Tool call
def tool_3(state: State):
    result = run_with_retry(lambda: call_tool(name="Search public sources", instruction="Search public sources", state={key: state[key] for key in ["Topic"]}), timeout_seconds=30, retries=2, delay_seconds=3)
    return {"tool_3_result": result, "Public sources": result}

# Join · Join
def join_4(state: State):
    return {}

# Write report · LLM
def llm_5(state: State):
    result = call_llm(model="GPT-4o", prompt="Compare both sources. Summarize conclusions and flag disagreements.", state={key: state[key] for key in ["Internal sources","Public sources"]})
    return {"llm_5_result": result, "Research report": result}

# 3. Register nodes
builder = StateGraph(State)
builder.add_node("parallel_1", parallel_1)
builder.add_node("retriever_2", retriever_2)
builder.add_node("tool_3", tool_3)
builder.add_node("join_4", join_4)
builder.add_node("llm_5", llm_5)

# 4. Connect nodes. Multiple paths from a regular node run in parallel.
builder.add_edge(["retriever_2", "tool_3"], "join_4")
builder.add_edge(START, "parallel_1")
builder.add_edge("parallel_1", "retriever_2")
builder.add_edge("parallel_1", "tool_3")
builder.add_edge("join_4", "llm_5")
builder.add_edge("llm_5", END)
# End · Return the final result from the workflow state

# 5. Compile and run
app = builder.compile()
result = app.invoke({"user_input": "User input", "Topic": read_input("Topic", str)})
result = {key: result[key] for key in ["Research report"]}
