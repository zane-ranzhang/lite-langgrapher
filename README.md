<p align="center">
  <img src="src/lite-langgrapher.svg" alt="" width="72" height="72">
</p>

<h1 align="center">Lite LangGrapher</h1>

<p align="center"><strong>A lightweight, open-source visual designer for LangGraph workflows</strong></p>

<p align="center">
  <a href="https://github.com/zane-ranzhang/lite-langgrapher/raw/refs/heads/main/Lite-LangGrapher-offline.zip"><strong>Download offline edition</strong></a> ·
  <a href="GUIDE.md">User guide</a> ·
  <a href="examples/">Examples</a> ·
  <a href="MCP.md">MCP setup</a> ·
  <a href="README.cn.md">Simplified Chinese</a>
</p>

Sketch a path through your workflow, then refine it into a full LangGraph design on the same canvas. You decide when to introduce typed State, conditional routing, parallel branches, error handling, and handoffs between agents.

**Unzip the download and open `index.html` in a desktop browser.** The editor opens in English by default. The language menu in the top bar lets you switch to Simplified Chinese and remembers your choice. You can work offline without an account, server, or model key.

![Lite LangGrapher showing a customer support workflow with three routes](docs/editor-en.png)

## Add detail when it helps

- **Draw a path.** Click components to chain steps together, or drag a node onto a connection to insert it. Align nodes with snap guides or use automatic layout.
- **Define the data.** Expand a node’s inputs and outputs, declare State variables, and reference them with `{{` in prompts. Switch on the I/O view to trace reads and writes across your graph. Switch it off to restore your layout.
- **Make decisions explicit.** Start with a label such as “look for more sources”. When the rule is clear, turn the label into a condition on a model’s structured output. Add a fallback route or a human review step.
- **Design for failure.** Specify how many parallel branches to wait for. Expand error handling on individual nodes to set timeouts, retries, and failure paths.
- **Connect agents.** Select a complete flow including its start and end and press `G` to group it into an agent. Collapse groups to review the system, then expand one to inspect its logic.

## Try a workflow

Open **Templates → Research review loop**. This example separates the model’s judgment from the decision about what happens next.

1. **Define success.** Supply exit criteria such as “Include pricing, key features, and a source link for each of five competitors.”
2. **Ask the model to evaluate the evidence.** **Evaluate research** reads `{{Exit criteria}}` and `{{Research notes}}`. It writes a Boolean named `Complete` and a list named `Gaps`.
3. **Route on the result.** If the research is complete, write the report. Otherwise, fill in the gaps until the fifth round, then send any unresolved questions to a reviewer.

To limit the workflow to three rounds, edit the condition on the connection to **Fill research gaps**. The evaluation prompt can stay the same.

## Examples and exports

| Editable example | Preview | Exported design |
| --- | --- | --- |
| [Customer support](examples/customer-support.json) | [PNG](examples/customer-support.png) · [With notes](examples/customer-support-remarks.png) | [Mermaid](examples/customer-support.mmd) · [Python pseudocode](examples/customer-support.py) |
| [Research review loop](examples/research-review.json) | [PNG](examples/research-review.png) | [Mermaid](examples/research-review.mmd) · [Python pseudocode](examples/research-review.py) |
| [Parallel research](examples/parallel-research.json) | [PNG](examples/parallel-research.png) | [Mermaid](examples/parallel-research.mmd) · [Python pseudocode](examples/parallel-research.py) |
| [Two agents with a handoff](examples/multi-agent.json) | [PNG](examples/multi-agent.png) | [Mermaid](examples/multi-agent.mmd) · [Python pseudocode](examples/multi-agent.py) |

Download an example JSON file, open the workflow name menu, and choose **Open workflow**. Save your current design as JSON first because importing replaces the canvas.

Validate the graph to locate missing connections, incomplete conditions, and missing upstream writes. Export the full system or one agent. PNGs can include notes and I/O, and Mermaid supports vertical, horizontal, and mixed layouts. The editor checks structure without running the graph. Python pseudocode outlines the implementation. You supply the business logic, model and tool calls, and custom synchronization policies.

## Develop locally

Tested with Node.js 22.20.

```sh
git clone https://github.com/zane-ranzhang/lite-langgrapher.git
cd lite-langgrapher
npm ci
npm run dev
```

Open the local URL printed by Vite. Run `npm run build` to generate `dist/index.html`. Keep `previous.html` alongside it to access the previous version. Run `npm test` for unit tests. After building, run `npm run test:browser` and `npm run test:mcp` for integration tests with Google Chrome and Python 3.

## Optional local MCP server

After building, run `npm run --silent mcp:config` and merge the generated server entry into your client's `mcpServers`. Reconnect the client to use the 10 stdio tools.

> Design a workflow that searches internal documents and public sources in parallel. Join the results and draft a summary. Retry the public search twice on timeout, then ask for human review. Lay out the graph, validate it, and give me the local editor link.

New workflows open in your browser. Changes to existing workflows appear as drafts you can compare, accept, or discard. Keep local links private. Use `open_workflow` to get a fresh link after restarting the service.

The offline editor autosaves in your browser. MCP projects live in a separate SQLite workspace under `~/Lite LangGrapher`, configurable with `--workspace`. Use JSON to transfer designs. Your agent's model may receive workflow content, so keep secrets out of diagrams. See the [MCP setup guide and tool reference](MCP.md).

## Contribute

[Issues](https://github.com/zane-ranzhang/lite-langgrapher/issues) and pull requests are welcome. A small, sanitized JSON example with the expected route makes a useful bug report.

See [third-party notices](THIRD-PARTY-NOTICES.txt) for the libraries bundled with the offline editor.
