import { z } from 'zod'
import {
  block,
  catalog,
  decodeProjectFile,
  dispatchModes,
  layout,
  parseProject,
  serialize,
  uid,
} from '../src/model.ts'
import { operators, types, allowed } from '../src/state.ts'
import { canFail } from '../src/controls.ts'

const id = z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,63}$/)
const name = z.string().trim().min(1).max(60)
const variable = z.string().min(1).max(40)
const variables = z.array(
  z.strictObject({ name: variable, type: z.enum(types), description: z.string().max(240).optional() }),
)
const seconds = z.int().min(1).max(86400)
const failure = z.strictObject({
  timeout: seconds,
  retries: z.int().min(0).max(100),
  delay: z.int().min(0).max(86400),
  action: z.enum(['stop', 'skip', 'redirect']),
  target: id.optional(),
})
const join = z.strictObject({
  mode: z.enum(['all', 'any', 'count', 'timeout']),
  count: z.int().positive().optional(),
  timeout: seconds.optional(),
})
const node = z.strictObject({
  id,
  type: z.enum(Object.keys(catalog)),
  name: name.optional(),
  note: z.string().max(5000).optional().describe('Instructions, or LLM prompt using {{variable}}'),
  remark: z.string().max(5000).nullable().optional(),
  model: z.string().max(60).optional(),
  inputs: z.array(variable).nullable().optional(),
  output: variable.nullable().optional(),
  outputs: z.array(variable).nullable().optional().describe('start or structured llm only'),
  structured: z.boolean().nullable().optional(),
  agentId: id.nullable().optional(),
  folded: z.boolean().optional(),
  failure: failure.nullable().optional(),
  join: join.nullable().optional(),
  position: z.strictObject({ x: z.number(), y: z.number() }).optional(),
})
const rule = z.strictObject({
  mode: z.enum(['all', 'any', 'default', 'text']),
  tests: z
    .array(
      z.strictObject({
        variable,
        op: z.enum(Object.keys(operators())),
        value: z.string().max(120).default(''),
      }),
    )
    .default([]),
})
const edge = z.strictObject({
  id: id.optional(),
  source: id,
  target: id,
  caption: z.string().max(120).optional(),
  rule: rule.nullable().optional(),
  sourceHandle: z.enum(['bottom', 'left', 'right']).nullable().optional(),
  targetHandle: z.enum(['top', 'left', 'right']).nullable().optional(),
  mode: z.enum(Object.keys(dispatchModes)).nullable().optional(),
  condition: z.string().max(120).nullable().optional(),
  payload: z.string().max(1000).nullable().optional(),
})
export const createSchema = {
  name,
  variables: variables.optional(),
  nodes: z.array(node).optional(),
  edges: z.array(edge).optional(),
  auto_layout: z.boolean().default(true),
}
export const editSchema = {
  name: name.optional(),
  variables: variables
    .optional()
    .describe('Replace the entire state variable list. Keep all referenced variables.'),
  nodes: z
    .array(node.partial().required({ id: true }))
    .optional()
    .describe('Upsert by id. Include type on new nodes. Null clears optional bindings or policies.'),
  edges: z.array(edge.partial()).optional().describe('Upsert by id. New edges need source and target.'),
  remove_nodes: z.array(id).optional(),
  remove_edges: z.array(id).optional(),
  auto_layout: z.boolean().default(false),
}

export function spec(data) {
  const { name, nodes, edges, variables = [] } = decodeProjectFile(data)
  return {
    name,
    variables,
    edges,
    nodes: nodes.map(({ id, position, data: { kind, ...data } }) => ({ id, type: kind, position, ...data })),
  }
}
const clean = (record) => Object.fromEntries(Object.entries(record).filter(([, value]) => value !== null))
function remove(items, ids = []) {
  for (const id of ids) if (!items.has(id)) throw new Error('Unknown ID: ' + id)
  for (const id of ids) items.delete(id)
}
export function build(args, data) {
  const base = data ? decodeProjectFile(data) : { nodes: [], edges: [] }
  const nodes = new Map(base.nodes.map((n) => [n.id, n]))
  const edges = new Map(base.edges.map((e) => [e.id, e]))
  remove(edges, args.remove_edges)
  remove(nodes, args.remove_nodes)
  for (const [id, e] of edges) if (!nodes.has(e.source) || !nodes.has(e.target)) edges.delete(id)
  for (const changes of [args.nodes ?? [], args.edges ?? []]) {
    const ids = changes.filter((n) => n.id).map((n) => n.id)
    if (new Set(ids).size !== ids.length) throw new Error('Duplicate ID in batch.')
  }
  for (const { id, type, position, ...fields } of args.nodes ?? []) {
    const old = nodes.get(id)
    if (!old && !type) throw new Error('Missing node type: ' + id)
    const kind = type ?? old.data.kind
    const pos = position ?? old?.position ?? { x: 0, y: nodes.size * 160 }
    const defaults = old?.data.kind === kind ? old.data : block(id, kind, pos).data
    const patch = clean({ ...defaults, ...fields })
    if (patch.failure && !canFail(kind)) throw new Error('Error policy not supported: ' + id)
    if (patch.join && kind !== 'join') throw new Error('Join policy requires a join: ' + id)
    nodes.set(id, { id, position: pos, data: patch })
  }
  for (const { id = uid(), ...fields } of args.edges ?? []) {
    const entry = clean({ id, caption: '', ...edges.get(id), ...fields })
    if (!nodes.has(entry.source) || !nodes.has(entry.target)) throw new Error('Unknown edge endpoint: ' + id)
    edges.set(id, entry)
  }
  const raw = {
    version: 6,
    name: args.name ?? base.name,
    variables: args.variables ?? base.variables,
    nodes: [...nodes.values()],
    edges: [...edges.values()],
  }
  let project
  try {
    project = parseProject(JSON.stringify(raw))
  } catch {
    throw new Error(
      'Invalid workflow. Check unique IDs, variable references and bindings, policies, agent scopes, branch rules and duplicate edges. See get_components.',
    )
  }
  if (args.auto_layout && nodes.size) project = layout(project)
  return parseProject(serialize(project))
}

export function components() {
  return {
    components: Object.entries(catalog).map(([type, v]) => ({
      type,
      name: v.title,
      description: v.detail,
      failure: canFail(type),
    })),
    operators: Object.fromEntries(types.map((type) => [type, allowed(type)])),
    rules: [
      'Use one start and one end per flow. Use separate agent frames with agentId on contained nodes for multiple agents. Link agent to agent for handoffs.',
      'Use unique IDs across nodes and edges. Connect using source and target node IDs. All outgoing paths run in parallel except on branch nodes.',
      'Use start.outputs for user inputs, inputs on consuming nodes, output on a writing node, or structured:true with outputs on an llm. Variable names are State keys.',
      'On edges from branch set rule.mode all/any with tests, or mode default. Test values are strings, omitted for yes/no/exists/missing.',
      'Use parallel for fan-out and join with join.mode all/any/count/timeout. Provide count or timeout in seconds where applicable. Failure settings use seconds and redirect needs a target.',
    ],
    example: {
      name: 'Research review',
      variables: [{ name: 'complete', type: 'boolean' }],
      nodes: [
        { id: 'start', type: 'start' },
        {
          id: 'check',
          type: 'llm',
          structured: true,
          outputs: ['complete'],
          note: 'Does the research meet all the exit criteria?',
        },
        { id: 'route', type: 'branch' },
        { id: 'review', type: 'human' },
        { id: 'end', type: 'end' },
      ],
      edges: [
        { source: 'start', target: 'check' },
        { source: 'check', target: 'route' },
        { source: 'route', target: 'end', rule: { mode: 'all', tests: [{ variable: 'complete', op: 'yes' }] } },
        { source: 'route', target: 'review', rule: { mode: 'default' } },
        { source: 'review', target: 'end' },
      ],
    },
  }
}
