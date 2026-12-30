"""Offline execution checks. Only accepts the fixtures generated in system.test.mjs."""
import json
import os
import sys

os.environ["LANGSMITH_TRACING"] = "false"
os.environ["LANGCHAIN_TRACING_V2"] = "false"
programs = json.load(sys.stdin)


def run(name, matches=()):
    events = []

    def process(state, task):
        events.append((task, sorted(state["handoff"])))
        return task

    def call_llm(*, model, prompt, state):
        if prompt.startswith("Verify the answer"):
            assert state["handoff"] == {"agent_1": {"draft": "答复", "sources": ["来源"]}}
            events.append("review")
            return "verified"
        if prompt.startswith("Draft an answer"):
            events.append("draft")
            return "答复"
        events.append("rewrite")
        return "query"

    def select_payload(result, fields):
        if fields == "答复":
            return result["custom_1_result"]
        assert fields == "Question, draft answer, sources"
        return {"draft": result["llm_3_result"], "sources": result["retriever_2_result"]}

    def wait_for_human(request):
        assert request["context"]["llm_1_result"] == "verified"
        events.append("approved")
        return "Approved"

    def choose_path(state, **kwargs):
        return state["human_2_result"]

    env = dict(
        process=process, call_llm=call_llm, select_payload=select_payload,
        wait_for_human=wait_for_human, choose_path=choose_path,
        retrieve=lambda **kw: ["来源"],
        matches_condition=lambda result, rule: rule in matches,
    )
    exec(compile(programs[name], name + ".py", "exec"), env)
    assert not env["result"].get("__interrupt__")
    return events


assert run("demo") == ["rewrite", "draft", "review", "approved"]
assert run("route") == [("任务1", [])]
assert run("route", ["进入复核", "退回"]) == [("任务1", []), ("任务2", ["agent_1"])]
assert run("route", ["退回"]) == [("任务1", []), ("任务3", ["agent_1"])]
assert sorted(run("optional", ["进入复核", "退回"])) == [
    ("任务1", []), ("任务2", ["agent_1"]), ("任务3", ["agent_1"])
]
parallel = run("parallel")
assert len(parallel) == 5
assert parallel[-1] == ("任务5", ["agent_2", "agent_4"])

for active, incoming in [
    (["短路径", "长路径"], ["agent_2", "agent_4"]),
    (["长路径"], ["agent_4"]),
    (["短路径"], ["agent_2"]),
]:
    events = run("guardedJoin", active)
    assert [inputs for task, inputs in events if task == "任务5"] == [incoming]
    assert events[-1] == ("任务6", ["agent_5"])
assert run("guardedJoin") == [("任务1", [])]
