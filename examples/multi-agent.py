# Knowledge base Q&A with human review · LangGraph Python pseudocode
# Connect model, retrieval, tool and business functions to real services.

from typing import Any, TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.types import interrupt, Command
from langgraph.checkpoint.memory import InMemorySaver

# Main graph · Each agent stores its own results and outgoing data.
# select_payload(result, fields) extracts requested fields. matches_condition(result, rule) evaluates routing rules.
# Always share the original input. Pass data only to matching agents.
class SystemState(TypedDict, total=False):
    user_input: str
    agent_1_result: dict[str, Any]  # Research agent
    agent_1_outbox: dict[str, Any]
    agent_2_result: dict[str, Any]  # Review agent

# Subgraph · Research agent
# Notes · Retrieve documents and draft an answer with citations.
def build_agent_1():
    # 1. Shared state, with a separate field for each step
    class State(TypedDict, total=False):
        user_input: str  # Start · The user’s question
        handoff: dict[str, Any]  # Handoff data keyed by upstream agent ID
        llm_1_result: Any  # Rewrite query
        retriever_2_result: Any  # Find documents
        llm_3_result: Any  # Draft answer with citations

    # 2. Node logic
    # Rewrite query · LLM
    def llm_1(state: State):
        result = call_llm(model="GPT-4o", prompt="Turn the question into a concise standalone search query using the conversation context.", state=state)
        return {"llm_1_result": result}

    # Find documents · Retrieval
    def retriever_2(state: State):
        result = retrieve(instruction="Retrieve the five best matches from the internal knowledge base and keep their sources.", state=state)
        return {"retriever_2_result": result}

    # Draft answer with citations · LLM
    def llm_3(state: State):
        result = call_llm(model="GPT-4o", prompt="Draft an answer with citations from the retrieved documents. Flag any questions the sources cannot answer.", state=state)
        return {"llm_3_result": result}

    # 3. Register nodes
    builder = StateGraph(State)
    builder.add_node("llm_1", llm_1)
    builder.add_node("retriever_2", retriever_2)
    builder.add_node("llm_3", llm_3)

    # 4. Connect nodes. Multiple paths from a regular node run in parallel.
    builder.add_edge(START, "llm_1")
    builder.add_edge("llm_1", "retriever_2")
    builder.add_edge("retriever_2", "llm_3")
    builder.add_edge("llm_3", END)
    # End · Send the draft, sources, and original question to the review agent.
    return builder.compile()

agent_1_graph = build_agent_1()

def run_agent_1(state: SystemState):
    handoff = {}
    result = agent_1_graph.invoke({"user_input": state["user_input"], "handoff": handoff})
    # Sequential
    outbox = {}
    # Draft answer
    outbox["agent_2"] = select_payload(result, fields="Question, draft answer, sources")
    return {"agent_1_result": result, "agent_1_outbox": outbox}

# Subgraph · Review agent
# Notes · Check the facts and request human approval.
def build_agent_2():
    # 1. Shared state, with a separate field for each step
    class State(TypedDict, total=False):
        user_input: str  # Start · Receive the question, draft answer, and sources.
        handoff: dict[str, Any]  # Handoff data keyed by upstream agent ID
        llm_1_result: Any  # Verify and revise
        human_2_result: Any  # Review draft
        branch_3_result: str  # Check approval

    # 2. Node logic
    # Verify and revise · LLM
    def llm_1(state: State):
        result = call_llm(model="GPT-4o", prompt="Verify the answer against its sources. Revise it using any reviewer feedback.", state=state)
        return {"llm_1_result": result}

    # Review draft · Human review
    def human_2(state: State):
        result = interrupt({"request": "Review the content and return a decision and feedback.", "context": state})
        return {"human_2_result": result}

    # Check approval · Branch
    def branch_3(state: State):
        result = choose_path(state, rule="Choose a path based on the reviewer’s decision.", options=["Revise","Approved"])
        return {"branch_3_result": result}

    # 3. Register nodes
    builder = StateGraph(State)
    builder.add_node("llm_1", llm_1)
    builder.add_node("human_2", human_2)
    builder.add_node("branch_3", branch_3)

    # 4. Connect nodes. Multiple paths from a regular node run in parallel.
    builder.add_edge(START, "llm_1")
    builder.add_edge("llm_1", "human_2")
    builder.add_edge("human_2", "branch_3")
    builder.add_conditional_edges(
        "branch_3",
        lambda state: state["branch_3_result"],
        {
            "Revise": "llm_1",
            "Approved": END,
        },
    )
    # End · Approved draft
    return builder.compile()

agent_2_graph = build_agent_2()

def run_agent_2(state: SystemState):
    handoff = {}
    if "agent_2" in state.get("agent_1_outbox", {}):
        handoff["agent_1"] = state["agent_1_outbox"]["agent_2"]
    result = agent_2_graph.invoke({"user_input": state["user_input"], "handoff": handoff})
    return {"agent_2_result": result}

# Routing · Start all agents without incoming connections together.
builder = StateGraph(SystemState)
builder.add_node("agent_1", run_agent_1)
builder.add_node("agent_2", run_agent_2)
builder.add_edge(START, "agent_1")
builder.add_edge("agent_1", "agent_2")
builder.add_edge("agent_2", END)

# 5. Compile and run
app = builder.compile(checkpointer=InMemorySaver())
config = {"configurable": {"thread_id": "demo-1"}}
result = app.invoke({"user_input": "User input"}, config=config)
while result.get("__interrupt__"):
    reply = {item.id: wait_for_human(item.value) for item in result["__interrupt__"]}
    result = app.invoke(Command(resume=reply), config=config)
