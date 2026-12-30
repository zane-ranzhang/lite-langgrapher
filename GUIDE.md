# Lite LangGrapher user guide

[Project home](README.md) · [Download the offline edition](https://github.com/zane-ranzhang/lite-langgrapher/raw/refs/heads/main/Lite-LangGrapher-offline.zip) · [MCP setup](MCP.md)

## Open the editor

Unzip the download and open `index.html` in a desktop browser. The editor includes its dependencies and works offline. Keep `previous.html` beside it if you want access to the earlier version.

On a fresh installation, the editor opens in English with an editable **Customer support** workflow. Use **Templates** to try **Knowledge base Q&A**, **Content review**, **Research review loop**, **Parallel research**, or an empty canvas.

The language menu in the top bar switches between English and Simplified Chinese. The browser remembers the selection when local storage is available. The interface, validation messages, and generated comments follow that choice. The editor can translate untouched built-in examples. Your own titles, prompts, branch labels, and notes stay as written.

## Draw a workflow

1. **Add steps.** Drag a component from the library or click to add it. If the selected node has no outgoing connection, the next component connects to it automatically. Drop a component onto a connection to insert it between the two steps.
2. **Connect nodes.** Drag from a bottom or side handle to a top or side handle on the next node. You can also select a node and use **Next nodes** in its settings.
3. **Describe the work.** Click a node to edit its name, model prompt, retrieval instructions, or review criteria. Click a connection to add a label or define a branch condition. Long conditions wrap automatically.
4. **Arrange the canvas.** Pink guides appear as edges or centers line up with nearby nodes in the same flow. Keep dragging to release the snap. Choose **Auto layout** to arrange the graph in one step.
5. **Check your design.** Select **Check flow** and click an issue to locate the affected node or connection. The editor checks structure and data references without calling models or executing business rules.
6. **Save a copy.** Open the workflow name menu and choose **Save as JSON**. Use the same menu to rename, start, or open a workflow. **Export** offers additional formats.

### Choose the right connection

- **One of several paths.** Use a **Branch** with at least two outgoing connections. Give each a distinct condition. For example, route a product question to retrieval and an order inquiry to a tool call.
- **Several paths at once.** Multiple outgoing connections on an ordinary step represent parallel work. A connection label describes the path without deciding whether it runs. Use **Parallel split** to make the fan-out explicit.
- **A revision loop.** In **Content review**, a reviewer can approve the draft or send it back. Add an exit rule or limit so a real implementation can stop the loop.

## Define State when data matters

For an early sketch, node instructions and plain-language conditions are enough. **Inputs & outputs** starts collapsed. Expand it when a later step needs a specific value.

Open **Templates → Research review loop** or download the [project JSON](examples/research-review.json) and choose **Open workflow**. [Preview the diagram](examples/research-review.png).

1. In **Start**, expand **Inputs & outputs**. The initial variable `Exit criteria` describes what the research must cover.
2. Select **Evaluate research**. Use **Insert variable** or type `{{` in the prompt to reference `Exit criteria` and `Research notes`. References automatically count as inputs.
3. Choose **Structured output** to define the Boolean `Complete` and the list `Gaps`. Each field becomes a State variable that later steps can read. The editor also supports text, numbers, and objects.
4. Select a connection from **Check completion**. Use **Variable rule** to combine conditions with **All (AND)** or **Any (OR)**. The first matching connection wins in creation order. A single **Fallback** runs last. You can return to **Description** to edit the original text.
5. Open **Variables** to see which nodes read and write each field. Renaming a field updates its references. Disconnect its references before deleting it. Switching output or condition modes preserves the inactive configuration.

| Condition in the example | Next step | Purpose |
| --- | --- | --- |
| `Complete` is true | Write report | Summarize the findings with sources. |
| `Complete` is false and `Round < 5` | Fill research gaps | Research the missing items, count the round, and evaluate again. |
| Fallback | Manual review | Escalate unresolved questions once the limit is reached. |

**Check flow** flags missing references, incomplete conditions, and variables with no possible upstream writer. A possible writer does not guarantee that every path assigns a value. Plan for missing values after skipped steps, timeouts, or recovery paths.

The [Python pseudocode](examples/research-review.py) shows typed State, prompt references, structured results, and comparisons. Implement the initial inputs, model calls, round counter, and any natural-language conditions in your application. The [Mermaid export](examples/research-review.mmd) presents conditions as connection labels.

### Trace inputs and outputs

Turn on **I/O** next to **Variables** to show data beneath each step. Branches include fields used in their rules. Model inputs include prompt references. Steps without bindings show their default behavior.

The editor temporarily arranges the diagram to make room. Turn **I/O** off to restore the original positions and resume dragging. PNG export has an independent **Show inputs and outputs** option.

## Design parallel work and error handling

Open **Templates → Parallel research**. Compare the [JSON](examples/parallel-research.json), [PNG](examples/parallel-research.png), [Mermaid](examples/parallel-research.mmd), and [Python pseudocode](examples/parallel-research.py).

### Split and join

Connect **Parallel split** to at least two paths. The sample searches an internal knowledge base and public sources using the same topic. Each path writes its own State field. Connect the last node of each path to one **Join**.

| Join policy | Continue when |
| --- | --- |
| Wait for all | All incoming paths finish. This is the default. |
| First to finish | Any one path finishes. |
| Wait for a count | The specified number of paths finish. |
| Use available results at timeout | The wait limit expires and the available results can be used. |

Check that every required path can reach a join, especially after a conditional branch. **Check flow** flags too few inputs and impossible counts.

### Handle a failed step

On an LLM, tool, retrieval, or custom node, expand **Error handling** and enable **Custom error handling**. Set the timeout per attempt, retry count, and delay in seconds. After the final failure, stop the workflow, skip the step, or redirect to a recovery step in the same workflow. A dashed connection marks the recovery path.

Before retrying a write or payment, decide how to prevent duplicate effects. Define what the next step should do if a value is absent. The pseudocode uses a multi-source edge to wait for all paths. Implement `add_join` for other policies and `run_with_retry` for timeouts and retries. Account for late results and ensure each join releases downstream work only once per round.

## Group steps into agents

1. With the selection tool, drag a box around a complete flow with one start and one end. Every selected step must be reachable from the start and able to reach the end.
2. Choose **Group as agent** or press `G`. Enter a name and optional notes. If the canvas contains a single complete flow, you can use **Group** directly.
3. To add another agent, choose **Group** and select a new flow or template under **Workflow source**. You can also draw a second flow and group it.
4. Click the group header to edit the agent. Drag the header to move the group or use its arrow to collapse it. Drop a new component with its center inside an expanded group to add it to the agent.
5. Connect the handles on two group borders or choose **Connect to agent**. **Ungroup** keeps the internal steps and connections and removes the frame and cross-agent links. Undo restores them.

### Configure handoffs

Open the [two-agent example](examples/multi-agent.json) and click the connection from **Research agent** to **Review agent**. **Data to pass** specifies the question, draft answer, and sources. Add a **Handoff condition** to limit when the transfer happens. The **Connection label** is for display only.

| Routing | Behavior |
| --- | --- |
| Sequential | The default for one outgoing connection. If it has a condition, the handoff occurs only on a match. |
| Conditional | Try distinct conditions in creation order. Select the first matching agent. If nothing matches, the path ends. |
| Parallel | The default for multiple outgoing connections. Start every agent whose condition matches or is empty. |

All outgoing connections from an agent share a routing mode. Each connection has its own condition, payload, and label. Agents share State definitions but maintain their own values. The original input is shared. Leaving **Data to pass** empty passes the upstream business result.

The main graph starts all agents with no incoming connection. In an acyclic parallel system, a downstream agent waits for its incoming paths to finish or be skipped and runs if at least one reached it. A cycle needs an external entry and an exit condition. Define retry limits, synchronization, and reuse of prior results in your implementation.

## Add notes and export

Use **Node notes** for design context and open questions. A blue speech bubble appears when a note has content. Hover to preview it, click or tap to pin it, and click again or press Escape to close it. Clearing the note removes the bubble. Agent notes also have a preview.

Node notes survive autosave, duplication, and JSON export. They stay separate from prompts, Mermaid labels, and Python pseudocode. When opening older designs, the editor can adjust horizontal spacing for wider node titles.

Choose the whole system or a single agent under **Export scope**. Single-agent exports omit cross-agent connections. In a multi-agent system, group any loose draft nodes you want to participate in orchestration.

| Format | What you get | Example |
| --- | --- | --- |
| JSON | Editable nodes, variables, groups, handoffs, and layout. A single agent retains its frame and notes. | [Project file](examples/multi-agent.json) |
| PNG | A diagram without editor controls. Export uses the full canvas bounds, normally at double resolution, with a pixel limit for large diagrams. | [Two agents](examples/multi-agent.png) |
| Mermaid | A flowchart with a subgraph for each agent, routing labels, and comments for agent notes and handoff data. | [Mermaid source](examples/multi-agent.mmd) |
| Python pseudocode | State, node functions, conditional edges, and a parent graph that calls agent subgraphs. | [Python outline](examples/multi-agent.py) |

### PNG options

**Show node notes** and **Show inputs and outputs** start off each time you open the export window. Enable either or both to place details under the corresponding nodes. The image adjusts node spacing, group bounds, and connections while preserving the editable canvas. Use **Zoom in** to check long notes. Downloads always include the full image.

Collapsed groups show their summaries. Expand a group or export that agent separately to include its internal notes. Compare the customer support diagram [without notes](examples/customer-support.png) and [with notes](examples/customer-support-remarks.png).

### Mermaid direction

Choose a direction before copying or downloading the code. The setting affects only this export. It leaves the canvas layout, execution order, and branch logic intact.

| Direction | Result |
| --- | --- |
| Auto | Infers the main direction and each agent’s internal direction from node positions and handles. Supports reverse flows. |
| Top to bottom | Arranges the system and internal steps vertically. |
| Left to right | Arranges the system and internal steps horizontally. |
| Mixed layout | For a whole system with two or more agents, places agents left to right with steps flowing down inside each agent. |

Mermaid lays out its own nodes and connections. For the original positions, export PNG with the detail options off or reopen the JSON. See the [Mermaid flowchart reference](https://mermaid.js.org/syntax/flowchart.html).

### Implement the Python outline

Use [customer support](examples/customer-support.py) for a single graph or [two agents](examples/multi-agent.py) for a parent graph with handoffs. Supply the model, tool, retrieval, and routing functions. Define how concurrent updates merge and how state persists.

For agent handoffs, implement `matches_condition` to interpret text conditions and `select_payload` to extract fields. A downstream agent reads `state["handoff"]` by upstream agent ID. The parent graph coordinates human pause and resume. See the [LangGraph Graph API](https://docs.langchain.com/oss/python/langgraph/graph-api) and [interrupts](https://docs.langchain.com/oss/python/langgraph/interrupts).

## Save and restore

Offline files and development pages autosave in the current browser. Changing browsers, moving the HTML file, switching between file and web URLs, or clearing browser data may require reimporting a JSON backup. Keep separate JSON copies for important versions. Leave API keys out of model names, tool descriptions, and prompts.

Projects opened through an MCP link are stored separately in `~/Lite LangGrapher` by default. See [workspace settings and migration](MCP.md#choose-a-workspace) to change the location or move designs between storage modes.

### Open an earlier version

Open the workflow name menu and select **Open previous version**. On first use, the new editor tries to read the old canvas at the same browser location. After that, each version saves separately.

Save the full JSON first. Choose **Compatible copy** to take a design back to the earlier editor. The copy removes State bindings, converts rules into text, and shortens long conditions to 120 characters. Keep the original JSON for features the earlier editor cannot represent.

When you import older workflows, retired subgraph nodes become custom nodes. Names, instructions, notes, variable bindings, failure policies, and connections are preserved. Agent groups and multi-agent export remain available.

## Keyboard shortcuts

| Action | Shortcut |
| --- | --- |
| Create agent group | `G` |
| Search components | `/` |
| Open help | `?` |
| Select or pan | `V` or `H` |
| Pan temporarily | Hold Space and drag |
| Fit to view | `F` |
| Undo or redo | `Cmd/Ctrl + Z` or `Cmd/Ctrl + Shift + Z` |
| Save JSON | `Cmd/Ctrl + S` |
| Delete selection | Delete or Backspace |

## Development and tests

See [Develop locally](README.md#develop-locally) for installation and build commands. Vite listens on the loopback interface. Browser tests load the built HTML and use Google Chrome and Python 3. Set `MERMAID_PATH` to a local `mermaid.min.js` to test actual rendering. Downloads and test screenshots go to the system temporary directory.

If you have LangGraph installed, run `LANGGRAPH_PYTHON=python3 npm test` with the appropriate interpreter. This optional test uses stubbed business functions to check sequential and conditional handoffs, parallel paths of unequal lengths, skipped paths, and human review.
