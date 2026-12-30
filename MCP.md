# Local MCP server for Lite LangGrapher

[Project home](README.md) · [Editor guide](GUIDE.md) · [Tool reference](#tool-reference) · [Example request](#example-request)

Connect an MCP client over stdio to create, edit, validate, and export workflows. Your agent interprets the request and calls the tools. Lite LangGrapher stores the project locally and returns a private browser link where you can review the result.

The server needs no model key. It checks workflow structure without executing the model calls, tools, or business logic shown in the diagram.

## Connect a client

Use the [source project](README.md#develop-locally) for MCP. The offline ZIP contains the browser editor only. The server has been tested with Node.js 22.20.

1. Run these commands from the project root. If the dependencies and build are up to date, run just the last command.

   ```sh
   npm ci
   npm run build
   npm run --silent mcp:config
   ```

2. Copy the generated `lite-langgrapher` entry into your client's `mcpServers` object. Preserve any existing servers. For clients with a graphical settings panel, choose a local stdio server, enter the command, and add each argument separately.
3. Reconnect the client. Look for the [10 tools](#tool-reference) below. The client starts the server and editor together, so you can leave the Vite development server off.

The generated configuration uses absolute paths to Node and the server. This example shows the structure. Substitute the paths printed on your machine.

```json
{
  "mcpServers": {
    "lite-langgrapher": {
      "command": "node",
      "args": ["--experimental-strip-types", "/absolute/path/server/index.mjs"]
    }
  }
}
```

Regenerate the configuration after moving the project or changing Node installations. If you run `npm run --silent mcp` directly, the process waits for MCP messages on standard input. It does not open a browser by itself. Node may print an experimental SQLite warning to standard error.

## Try a workflow

Send this request to your connected agent.

> Use Lite LangGrapher to design a competitor research workflow. Collect a topic and exit criteria at the start. Search the internal knowledge base and public sources in parallel. Give each public search attempt 30 seconds, then allow two retries with a three-second delay. Wait for both sources. Ask a model to return a Boolean called “complete” and a list of gaps. Write a report when complete and send unresolved cases to a human. Arrange the graph, check it, and return the full local editor link.

Open the returned link, then ask for a change.

> Increase the public search retries to three. Add a note to the report step asking the reviewer to check the dates of the sources. Leave everything else unchanged and show me a preview.

### Review and save changes

Creating a workflow saves version 1 immediately. AI edits to an existing workflow go into a draft. The browser detects it and displays **Preview AI changes**.

- Expand a change to inspect its details. Choose **Compare original** to compare the two diagrams.
- **Accept changes** saves a new version. **Discard changes** keeps the approved version.
- Closing the preview lets you inspect the original. Resolve the draft to resume manual editing. Manual edits save automatically. If the browser reports a version conflict, save your own JSON copy before reloading.

Only the browser user can approve a proposal. An agent can update a draft or propose restoring an older version.

### Local links and privacy

The local editor listens on a dynamic port on `127.0.0.1`. The link contains a credential specific to the workflow. Keep the complete link, including everything after `#`, on the same machine. Avoid sharing it in screenshots, issues, or public documents.

When the client closes the stdio connection, the link expires. Versions and drafts remain on disk. Reconnect, call `list_workflows`, then call `open_workflow` with the saved `workflow_id` to receive a fresh link.

Your client's model may receive workflow content that the agent reads. Keep credentials and sensitive information out of prompts, notes, and example data.

## Choose a workspace

The default workspace is `~/Lite LangGrapher`. The server creates `workflows.sqlite` there to store approved projects, version snapshots, and pending drafts. A serialized workflow can be up to 5 MiB.

To use another directory, append `"--workspace", "/absolute/path/to/workspace"` to the server arguments or generate the configuration with this command.

```sh
npm run --silent mcp:config -- --workspace "$HOME/Design/LangGraphs"
```

Each directory is independent. Switching paths opens the projects at the new location. To move a workspace, close the connected clients first and copy the entire workspace directory.

Offline files and development pages use browser storage. To move an offline design into a workspace, use **Save as JSON**, ask the agent to create a blank workflow, then open its link and choose **Open workflow** from the workflow name menu. Imports and templates replace the design at that link. Keep JSON backups of important projects.

## Tool reference

| Tool | What it does |
| --- | --- |
| `get_components` | Lists node types, State types, supported comparison operators, and an example `create_workflow` payload. |
| `list_workflows` | Lists local projects, approved version numbers, and pending draft IDs. |
| `create_workflow` | Creates a named project with optional variables, nodes, and edges. Applies automatic layout by default and returns a local link. |
| `get_workflow` | Returns the editable definition, current version, draft ID, and change summary. |
| `edit_workflow` | Proposes a batch of changes to the name, variables, nodes, edges, or routing conditions. |
| `auto_layout` | Proposes new positions for nodes and agent groups. |
| `validate_workflow` | Checks entry and exit points, reachability, branches, State, joins, error paths, and handoffs. |
| `export_workflow` | Returns Mermaid, Python pseudocode, JSON, or a PNG image. |
| `open_workflow` | Returns a local editor URL and review status. |
| `restore_version` | Replaces the current draft with a proposal based on an approved snapshot. Accepting it creates a new version. |

### Read and write safely

1. Call `get_components`, then send a complete graph to `create_workflow` when possible. Run `validate_workflow`, check the returned issues, and pass the full `url` to the user.
2. Before editing an existing workflow, call `get_workflow`. For each write, send `workflow_id` and set `base_version` to the latest approved `version`. Include the latest `draft_id` whenever a draft exists. Reuse the new identifiers from each response. On a conflict, read the workflow again and reassess the change.
3. In `edit_workflow`, update nodes and edges by ID. Omitted fields stay unchanged. New nodes need a `type` and new edges need a `source` and `target`. Use unique IDs across nodes and edges. Use `remove_nodes` or `remove_edges` to delete by ID. Removing a node also removes its incident edges.
4. Set optional fields such as `failure`, `output`, and `rule` to `null` to clear them. Sending `variables` replaces the whole State definition. Include all referenced fields and update dependent bindings in that same request.
5. Both `edit_workflow` and `auto_layout` build on the current draft. For `restore_version`, supply the target snapshot number as `version` in addition to the write identifiers. Approved versions start at 1. Reads, validation, and exports use the latest draft by default. Pass `committed: true` to use the approved version.

### Export options

| `format` | Options and output |
| --- | --- |
| `mermaid` | Set `direction` to `auto`, `TD`, `LR`, or `mixed`. Mixed layout is intended for multi-agent systems. |
| `pseudocode` | Python text outlining the graph, State, and business logic to implement. |
| `json` | An editable document for **Open workflow** in the browser. |
| `png` | Set `show_io` and `show_remarks` independently. Both default to `false`. Server rendering uses the local Google Chrome installation through `playwright-core`. |

The browser editor can export PNG directly without the MCP server.

## Example request

Use this JSON as the arguments to `create_workflow`. The LLM writes a Boolean State field. The branch reads that field, sending completed research to the end and all other cases to human review.

```json
{
  "name": "Research review",
  "variables": [{ "name": "complete", "type": "boolean" }],
  "nodes": [
    { "id": "start", "type": "start" },
    {
      "id": "check",
      "type": "llm",
      "structured": true,
      "outputs": ["complete"],
      "note": "Does the research meet all the exit criteria?"
    },
    { "id": "route", "type": "branch" },
    { "id": "review", "type": "human" },
    { "id": "end", "type": "end" }
  ],
  "edges": [
    { "source": "start", "target": "check" },
    { "source": "check", "target": "route" },
    {
      "source": "route",
      "target": "end",
      "rule": { "mode": "all", "tests": [{ "variable": "complete", "op": "yes" }] }
    },
    { "source": "route", "target": "review", "rule": { "mode": "default" } },
    { "source": "review", "target": "end" }
  ]
}
```
