#!/usr/bin/env node
import { homedir } from 'node:os'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import { Workspace, Conflict } from './store.mjs'
import { serve, renderPNG } from './browser.mjs'
import { createSchema, editSchema, spec, build, components } from './spec.mjs'
import { checkGraph, layout, parseProject, serialize } from '../src/model.ts'
import { mermaid, pseudocode } from '../src/generate.ts'
import { changes } from '../src/changes.ts'

const { values } = parseArgs({ options: { workspace: { type: 'string' } } })
const store = new Workspace(resolve(values.workspace || resolve(homedir(), 'Lite LangGrapher')))
const ui = await serve(store)
const server = new McpServer(
  { name: 'lite-langgrapher', version: '1.0.0' },
  {
    instructions:
      'Turn business requirements into a workflow. Call get_components, then create_workflow with the complete graph when possible. For existing projects read get_workflow before using edit_workflow, auto_layout or restore_version. They propose changes and never approve them. Validate the result and return the local URL verbatim, including its fragment. Only the user may accept a preview in the browser.',
  },
)
const one = { workflow_id: z.string().uuid() }
const read = {
  ...one,
  committed: z.boolean().default(false).describe('Ignore pending preview and use the approved version.'),
}
const write = {
  ...one,
  base_version: z.int().positive(),
  draft_id: z
    .string()
    .uuid()
    .nullable()
    .optional()
    .describe('Pass the latest draft_id if there is a pending preview.'),
}
const get = ({ workflow_id }) => store.read(workflow_id)
const current = (row, committed = false) => (committed ? row.data : (row.draft ?? row.data))
function forEdit(args) {
  const row = get(args)
  if (row.version !== args.base_version || row.draft_id !== (args.draft_id ?? null)) throw new Conflict()
  return row
}
function status(row) {
  const graph = parseProject(current(row))
  const issues = checkGraph(graph)
  return {
    workflow_id: row.id,
    name: graph.name,
    version: row.version,
    draft_id: row.draft_id,
    needs_review: !!row.draft,
    summary: row.draft ? changes(parseProject(row.data), graph) : [],
    valid: !issues.length,
    issues,
    url: ui.link(row.id),
  }
}
function tool(name, description, inputSchema, run, readOnlyHint = true) {
  server.registerTool(
    name,
    {
      description,
      inputSchema: z.strictObject(inputSchema),
      annotations: { readOnlyHint, destructiveHint: false, openWorldHint: false },
    },
    async (args) => {
      try {
        const result = await run(args)
        const { png, ...structuredContent } = result
        const content = [{ type: 'text', text: JSON.stringify(structuredContent) }]
        if (png) content.push({ type: 'image', mimeType: 'image/png', data: png })
        return { content, structuredContent }
      } catch (error) {
        return { isError: true, content: [{ type: 'text', text: error.message }] }
      }
    },
  )
}
tool(
  'get_components',
  'List design components, State rules, supported operators and an example create_workflow payload.',
  {},
  components,
)
tool(
  'list_workflows',
  'Find saved local workflows and pending previews in the current workspace.',
  {},
  () => ({ workflows: store.list() }),
)
tool(
  'create_workflow',
  'Create a new workflow, saved immediately as v1. Supply nodes, edges and State variables in one call. Auto layout by default.',
  createSchema,
  (args) => status(store.create(build(args))),
  false,
)
tool(
  'get_workflow',
  'Read the editable workflow and current version. Returns pending changes unless committed=true.',
  read,
  (args) => {
    const row = get(args)
    const data = current(row, args.committed)
    return {
      ...status(args.committed ? { ...row, draft: null } : row),
      needs_review: !!row.draft,
      workflow: spec(data),
    }
  },
)
tool(
  'edit_workflow',
  'Propose an atomic batch edit. Omitted fields stay unchanged. Builds on the latest draft. User reviews the cumulative changes at the URL.',
  { ...write, ...editSchema },
  (args) => {
    const row = forEdit(args)
    return status(store.stage(row, build(args, current(row))))
  },
  false,
)
tool(
  'auto_layout',
  'Propose a tidy layout including Agent frames. Pass the latest version and any draft_id.',
  write,
  (args) => {
    const row = forEdit(args)
    const graph = parseProject(current(row))
    return status(store.stage(row, graph.nodes.length ? layout(graph) : graph))
  },
  false,
)
tool(
  'validate_workflow',
  'Check reachability, state, branches, join policies and Agent handoffs.',
  read,
  (args) => {
    const row = get(args)
    const issues = checkGraph(parseProject(current(row, args.committed)))
    return { version: row.version, draft_id: row.draft_id, valid: !issues.length, issues }
  },
)
tool(
  'export_workflow',
  'Return Mermaid, Python pseudocode, native JSON or a PNG image. PNG requires installed Google Chrome.',
  {
    ...read,
    format: z.enum(['mermaid', 'pseudocode', 'json', 'png']),
    direction: z.enum(['auto', 'TD', 'LR', 'mixed']).default('auto'),
    show_io: z.boolean().default(false),
    show_remarks: z.boolean().default(false),
  },
  async (args) => {
    const row = get(args)
    const data = current(row, args.committed)
    const graph = parseProject(data)
    const format = args.format
    if (format === 'png' && !graph.nodes.length) throw new Error('Add nodes before rendering a PNG.')
    const result = { format, version: row.version, preview: !!row.draft && !args.committed }
    if (format === 'png') return { ...result, png: await renderPNG(ui.link(row.id), data, args) }
    return {
      ...result,
      text:
        format === 'json'
          ? serialize(graph)
          : format === 'mermaid'
            ? mermaid(graph, args.direction)
            : pseudocode(graph),
    }
  },
)
tool(
  'open_workflow',
  'Get the full local editor URL. Share the exact link, including the fragment. It works while the stdio session is running.',
  one,
  (args) => status(get(args)),
)
tool(
  'restore_version',
  'Propose restoring an approved snapshot, numbered 1 through the current version. Any pending preview is replaced.',
  { ...write, version: z.int().positive() },
  (args) => {
    const row = forEdit(args)
    return status(store.stage(row, store.history(row, args.version)))
  },
  false,
)
server.server.onclose = () => {
  ui.close()
  store.db.close()
}
await server.connect(new StdioServerTransport())
