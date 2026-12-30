# Research review loop · LangGraph Python pseudocode
# Connect model, retrieval, tool and business functions to real services.
# read_input supplies initial values. Structured calls must return a dictionary matching output_schema.

from typing import Any, TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.types import interrupt, Command
from langgraph.checkpoint.memory import InMemorySaver

# 1. Shared state, with a separate field for each step
Variables = TypedDict("Variables", {
    "Exit criteria": str,  # For example, include prices, features and sources for five competitors.
    "Research notes": str,
    "Round": float,
    "Complete": bool,
    "Gaps": list[Any],
}, total=False)

class State(Variables, total=False):
    user_input: str  # Start · Provide the topic and exit criteria.
    tool_1_result: Any  # Research topic
    custom_2_result: Any  # Count rounds
    llm_3_result: Any  # Evaluate research
    branch_4_result: str  # Check completion
    llm_5_result: Any  # Write report
    tool_6_result: Any  # Fill research gaps
    human_7_result: Any  # Manual review

# 2. Node logic
# Research topic · Tool call
def tool_1(state: State):
    result = call_tool(name="Research topic", instruction="Search for information on the user’s topic and keep the sources.", state=state)
    return {"tool_1_result": result, "Research notes": result}

# Count rounds · Custom node
def custom_2(state: State):
    result = process(state, task="Increment the round number by one each time, starting at zero.")
    return {"custom_2_result": result, "Round": result}

# Evaluate research · LLM
def llm_3(state: State):
    Output = TypedDict("Output", {
        "Complete": bool,
        "Gaps": list[Any],
    })
    result = call_llm(model="GPT-4o", prompt="Check each criterion. Mark complete only if all are met. List missing information.\n" + str(state["Exit criteria"]) + "\n" + str(state["Research notes"]), state={key: state[key] for key in ["Exit criteria","Research notes"]}, output_schema=Output)
    return {"llm_3_result": result, "Complete": result["Complete"], "Gaps": result["Gaps"]}

# Check completion · Branch
def branch_4(state: State):
    if state.get("Complete") is True:
        result = "Complete Is true"
    elif state.get("Complete") is False and (state.get("Round") is not None and state.get("Round") < 5):
        result = "Complete Is false AND Round < 5"
    else:
        result = "Fallback"
    return {"branch_4_result": result}

# Write report · LLM
def llm_5(state: State):
    result = call_llm(model="GPT-4o", prompt="Summarize the findings and cite sources.\n" + str(state["Research notes"]), state={key: state[key] for key in ["Research notes"]})
    return {"llm_5_result": result}

# Fill research gaps · Tool call
def tool_6(state: State):
    result = call_tool(name="Fill research gaps", instruction="Research the gaps, merge with earlier findings and retain sources.", state={key: state[key] for key in ["Research notes","Gaps"]})
    return {"tool_6_result": result, "Research notes": result}

# Manual review · Human review
def human_7(state: State):
    result = interrupt({"request": "Round limit reached. Review the unresolved questions.", "context": {key: state[key] for key in ["Research notes","Gaps"]}})
    return {"human_7_result": result}

# 3. Register nodes
builder = StateGraph(State)
builder.add_node("tool_1", tool_1)
builder.add_node("custom_2", custom_2)
builder.add_node("llm_3", llm_3)
builder.add_node("branch_4", branch_4)
builder.add_node("llm_5", llm_5)
builder.add_node("tool_6", tool_6)
builder.add_node("human_7", human_7)

# 4. Connect nodes. Multiple paths from a regular node run in parallel.
builder.add_edge(START, "tool_1")
builder.add_edge("tool_1", "custom_2")
builder.add_edge("custom_2", "llm_3")
builder.add_edge("llm_3", "branch_4")
builder.add_conditional_edges(
    "branch_4",
    lambda state: state["branch_4_result"],
    {
        "Complete Is true": "llm_5",
        "Complete Is false AND Round < 5": "tool_6",
        "Fallback": "human_7",
    },
)
builder.add_edge("llm_5", END)
builder.add_edge("tool_6", "custom_2")
builder.add_edge("human_7", END)
# End · Return the report or review outcome.

# 5. Compile and run
app = builder.compile(checkpointer=InMemorySaver())
config = {"configurable": {"thread_id": "demo-1"}}
result = app.invoke({"user_input": "User input", "Exit criteria": read_input("Exit criteria", str)}, config=config)
while result.get("__interrupt__"):
    reply = {item.id: wait_for_human(item.value) for item in result["__interrupt__"]}
    result = app.invoke(Command(resume=reply), config=config)
