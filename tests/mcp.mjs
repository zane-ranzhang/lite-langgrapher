import assert from 'node:assert/strict'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { chromium } from 'playwright-core'
const path = await mkdtemp(join(tmpdir(), 'lite-workspace-'))
async function start() {
  const client = new Client({ name: 'local-test', version: '1' })
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ['--experimental-strip-types', resolve('server/index.mjs'), '--workspace', path],
    }),
  )
  return client
}
let mcp = await start()
let browser
let page
const errors = []
async function call(name, args = {}, fail = false) {
  const result = await mcp.callTool({ name, arguments: args })
  if (fail) {
    assert.ok(result.isError, name)
    return
  }
  assert.ok(!result.isError, name + ' ' + result.content[0].text.slice(0, 300))
  if (args.format === 'png') assert.equal(result.content[1].data.slice(0, 6), 'iVBORw')
  return result.structuredContent
}
try {
  const tools = (await mcp.listTools()).tools
  assert.equal(tools.length, 10)
  const catalog = await call('get_components')
  assert.ok(!catalog.components.some(({ type }) => type === 'subgraph'))
  await call('create_workflow', { name: 'Removed type', nodes: [{ id: 'old', type: 'subgraph' }] }, true)
  assert.doesNotMatch(JSON.stringify(catalog), /\p{Script=Han}/u)
  const guide = await readFile(new URL('../MCP.md', import.meta.url), 'utf8')
  const sample = guide.split('## Example request')[1].split('```json')[1].split('```')[0]
  const request = JSON.parse(sample)
  assert.deepEqual(request, catalog.example)
  const create = await call('create_workflow', request)
  assert.equal(create.valid, true)
  const ref = { workflow_id: create.workflow_id }
  const base = { ...ref, base_version: 1 }
  await call('edit_workflow', { ...base, nodes: [{ id: 'old', type: 'subgraph' }] }, true)
  const local = new URL((await call('open_workflow', ref)).url)
  assert.equal(local.hostname, '127.0.0.1')
  const api = local.origin + '/api/workflows/' + ref.workflow_id
  const headers = { Authorization: 'Bearer ' + local.hash.slice(1), 'Content-Type': 'application/json' }
  assert.equal((await fetch(api)).status, 403)
  assert.equal((await fetch(api, { headers: { ...headers, Origin: 'http://example.org' } })).status, 403)
  assert.equal((await fetch(api, { headers })).status, 200)
  const draft = await call('edit_workflow', {
    ...base,
    name: '调研确认流程',
    nodes: [
      {
        id: 'check',
        name: '评估准出标准',
        remark: '校验来源',
        failure: { retries: 1, timeout: 30, delay: 1, action: 'stop' },
      },
    ],
  })
  assert.ok(draft.needs_review && draft.summary.length)
  await call('edit_workflow', { ...base, name: '过期修改' }, true)
  const arranged = await call('auto_layout', { ...base, draft_id: draft.draft_id })
  assert.ok(arranged.draft_id)
  assert.equal((await call('get_workflow', { ...ref, committed: true })).workflow.name, catalog.example.name)
  assert.equal((await call('validate_workflow', ref)).valid, true)
  assert.equal((await call('list_workflows')).workflows.length, 1)
  const stale = await fetch(api, {
    method: 'POST',
    headers,
    body: JSON.stringify({ version: 1, draft_id: draft.draft_id, action: 'accept' }),
  })
  assert.equal(stale.status, 409)
  for (const format of ['json', 'mermaid', 'pseudocode']) {
    const result = await call('export_workflow', { ...ref, format })
    assert.ok(result.text.includes('评估准出标准'))
  }
  console.log('MCP ten tools, State, branches, optimistic concurrency, URL access, three text formats OK')
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  page.setDefaultTimeout(7000)
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  page.on('console', (e) => {
    if (e.type() === 'error') console.warn(e.text().slice(0, 130))
  })
  await page.goto(local.href)
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  await page.getByText('Preview AI changes', { exact: true }).waitFor()
  await page.locator('.review-list summary').first().click()
  await page.getByText(/1s delay/).waitFor()
  await wait(230)
  await page.screenshot({ path: '/tmp/lite-review.png' })
  await click('Compare original')
  await click('Accept changes')
  await page.locator('.project-name').filter({ hasText: '调研确认流程' }).waitFor()
  let saved = await call('get_workflow', ref)
  assert.equal(saved.version, 2)
  assert.equal(saved.needs_review, false)
  await page.locator('.block[title="评估准出标准"]').click()
  await page.getByRole('textbox', { name: 'Node name' }).fill('人工更新后的标题')
  for (let attempt = 0; attempt < 30; attempt++) {
    await wait(120)
    saved = await call('get_workflow', ref)
    if (saved.version === 3) break
  }
  assert.equal(saved.version, 3)
  assert.ok(saved.workflow.nodes.some((n) => n.name === '人工更新后的标题'))
  await call('restore_version', { ...ref, base_version: 3, version: 1 })
  await click('Discard changes')
  await page.locator('.workspace-banner').waitFor({ state: 'detached' })
  saved = await call('get_workflow', ref)
  assert.equal(saved.version, 3)
  assert.equal(saved.needs_review, false)
  await call('export_workflow', { ...ref, format: 'png', show_io: true, show_remarks: true })
  await call('restore_version', { ...ref, base_version: 3, version: 1 })
  await click('Accept changes')
  await page.locator('.project-name').filter({ hasText: catalog.example.name }).waitFor()
  await browser.close()
  await mcp.close()
  mcp = await start()
  saved = await call('get_workflow', ref)
  assert.equal(saved.version, 4)
  assert.equal(saved.workflow.name, catalog.example.name)
  assert.deepEqual(errors, [])
  console.log('Local Chrome live preview, accept/discard, autosave, PNG, restore and restart OK')
} catch (e) {
  if (page && !page.isClosed())
    await page.screenshot({ path: '/tmp/lite-workspace-error.png' }).catch(() => {})
  throw e
} finally {
  await browser?.close()
  await mcp.close()
}
