import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { mkdir, readFile } from 'node:fs/promises'
import {
  block,
  groups,
  serialize,
  wrapAgent,
  toggleFold,
  agentsOf,
  templates,
  parseProject,
} from '../src/model.ts'

const out = '/tmp/lg-remarks/'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, hasTouch: true })
page.setDefaultTimeout(4000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const loc = (s) => page.locator(s)
const btn = (name) => page.getByRole('button', { name, exact: true })
const title = '核对订单状态并生成答复稿'
const note = '核对预计送达时间。\n此前的订单记录仅供参考。'
const wait = () => page.waitForTimeout(350)
const take = async (name) => page.screenshot({ path: out + name + '.png' })
const load = async (graph) => {
  await loc('input[type=file]').setInputFiles({
    name: 'test.json',
    mimeType: 'application/json',
    buffer: Buffer.from(serialize(graph)),
  })
  await wait()
}
const checkTitles = async (selector) => {
  const widths = await loc(selector).evaluateAll((els) =>
    els.map((el) => [el.textContent, el.scrollWidth, el.clientWidth]),
  )
  assert.ok(widths.length)
  for (const [text, required, actual] of widths) {
    assert.equal(text, title)
    assert.ok(actual >= 192 && required <= actual, JSON.stringify(widths))
  }
}
try {
  await page.addInitScript(() => localStorage.setItem('langgraph-builder:locale', 'zh-CN'))
  await page.goto(process.argv[2] ?? pathToFileURL('dist/index.html').href)
  await page.waitForSelector('.block')
  await wait()
  assert.equal(title.length, 12)
  assert.equal(await loc('.remark-button').count(), 0)
  const field = loc('.inspector .remark-field')
  const box = loc('[data-id="start"] .block')
  const before = await box.boundingBox()
  await box.click()
  await loc('.inspector input').fill(title)
  await field.fill(note)
  await btn('完成').click()
  await wait()
  const after = await box.boundingBox()
  assert.ok(Math.abs(before.x + before.width / 2 - after.x - after.width / 2) < 1)
  await checkTitles('[data-id=start] .block-text strong')
  await loc('[data-id=intent] .block').click()
  const prompt = await page.getByRole('textbox', { name: '提示词' }).inputValue()
  await loc('.inspector input').first().fill(title)
  await field.fill(note)
  await wait()
  await take('editor')
  await btn('完成').click()
  await wait()
  const button = loc('[data-id=intent] .remark-button')
  const pop = page.getByRole('tooltip')
  await button.hover()
  await pop.waitFor()
  assert.equal(await loc('.remark-content').textContent(), note)
  await take('hover')
  await page.mouse.move(12, 12)
  await pop.waitFor({ state: 'hidden' })
  await button.focus()
  await pop.waitFor()
  await page.keyboard.press('Escape')
  await pop.waitFor({ state: 'hidden' })
  await button.tap()
  await pop.waitFor()
  assert.equal(await loc('.inspector').count(), 0)
  await button.tap()
  await pop.waitFor({ state: 'hidden' })
  await page.reload()
  await wait()
  assert.equal(await loc('.remark-button').count(), 2)
  await loc('[data-id=intent] .block').click()
  assert.equal(await page.getByRole('textbox', { name: '提示词' }).inputValue(), prompt)
  assert.equal(await field.inputValue(), note)
  await btn('复制节点').click()
  assert.equal(await loc('.remark-button').count(), 3)
  await page.keyboard.press('Control+z')
  assert.equal(await loc('.remark-button').count(), 2)
  await loc('[data-id=intent] .block').click()
  await field.fill('  ')
  await btn('完成').click()
  assert.equal(await button.count(), 0)
  const kinds = groups.flatMap((g) => g.kinds)
  const nodes = kinds.map((kind, i) => {
    const n = block('n' + i, kind, { x: (i % 3) * 374, y: Math.floor(i / 3) * 165 }, title)
    n.data.remark = note
    return n
  })
  await load({ name: '标题展示', nodes, edges: [] })
  assert.equal(await loc('.remark-button').count(), kinds.length)
  await checkTitles('.block-text strong')
  await take('titles')
  const long = '交付前再次核实材料来源。'.repeat(95)
  await loc('[data-id=n8] .block').click()
  await field.fill(long)
  await btn('完成').click()
  await wait()
  await loc('[data-id=n8] .remark-button').hover()
  await pop.waitFor()
  const remarkBody = loc('.remark-content')
  assert.equal(await remarkBody.textContent(), long)
  await remarkBody.hover()
  await page.mouse.wheel(0, 580)
  await wait()
  assert.ok(await remarkBody.evaluate((el) => el.scrollTop > 0))
  const tooltipBox = await pop.boundingBox()
  assert.ok(
    tooltipBox.y >= 0 && tooltipBox.y + tooltipBox.height <= 900 && tooltipBox.x + tooltipBox.width <= 1280,
  )
  await page.mouse.move(12, 12)
  await pop.waitFor({ state: 'hidden' })
  await btn('导出').click()
  await loc('.export-menu button').filter({ hasText: '图片' }).click()
  const labels = await loc('dialog svg.diagram-preview text[font-weight="600"]').allTextContents()
  assert.deepEqual(
    labels,
    kinds.map(() => title),
  )
  assert.doesNotMatch(await loc('dialog .preview').textContent(), /核对预计送达时间/)
  const toggle = page.getByRole('checkbox', { name: '显示节点备注' })
  const remarks = loc('.printed-remark')
  assert.equal(await toggle.isChecked(), false)
  const previewSize = () =>
    loc('.diagram-preview').evaluate((el) => [el.width.baseVal.value, el.height.baseVal.value])
  const originalSize = await previewSize()
  await toggle.check()
  assert.equal(await remarks.count(), kinds.length)
  assert.equal((await remarks.nth(8).locator('text').allTextContents()).join(''), long)
  assert.deepEqual(await remarks.first().locator('text').allTextContents(), note.split('\n'))
  assert.ok((await previewSize())[1] > originalSize[1])
  await toggle.uncheck()
  assert.equal(await remarks.count(), 0)
  assert.deepEqual(await previewSize(), originalSize)
  await btn('关闭').click()

  const demo = structuredClone(templates[0].graph)
  const descriptions = {
    intent: '一个问题涉及多项业务时，先确认用户最想解决的事项。',
    route: '订单异常优先转接人工客服。',
    search: '仅引用当前有效的帮助文档。',
    order: '需要用户本人授权。\n仅显示订单尾号和最新物流进度，隐藏收件地址、电话等个人信息。',
    answer: '如需用户补充信息，每次只问一个问题。',
    end: '保留本次会话的服务记录。',
  }
  for (const n of demo.nodes) n.data.remark = descriptions[n.id]
  await load(demo)
  const canvas = () => loc('.react-flow__node').evaluateAll((nodes) => nodes.map((el) => el.style.transform))
  const beforeImage = await canvas()
  const openPng = async () => {
    await btn('导出').click()
    await loc('.export-menu button').filter({ hasText: '图片' }).click()
    assert.equal(await toggle.isChecked(), false)
    assert.equal(await remarks.count(), 0)
    await toggle.check()
  }
  await openPng()
  await wait()
  assert.equal(await remarks.count(), Object.keys(descriptions).length)
  await take('export-notes')
  const [w, h] = await previewSize()
  await btn('放大预览').click()
  assert.ok(
    await loc('.preview.png').evaluate(
      (p) => p.scrollWidth > p.clientWidth && p.scrollHeight > p.clientHeight,
    ),
  )
  await take('export-zoom')
  const [dl] = await Promise.all([page.waitForEvent('download'), btn('下载图片').click()])
  await dl.saveAs(out + 'noted.png')
  const png = await readFile(out + 'noted.png')
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [w * 2, h * 2])
  await btn('适应窗口').click()
  assert.deepEqual(await previewSize(), [w, h])
  await btn('Mermaid').click()
  assert.equal(await toggle.count(), 0)
  assert.doesNotMatch(await loc('.preview').textContent(), /需要用户本人授权/)
  await btn('关闭').click()
  assert.deepEqual(await canvas(), beforeImage)
  const system = parseProject(await readFile('examples/multi-agent.json', 'utf8'))
  const [firstAgent, secondAgent] = agentsOf(system)
  for (const n of system.nodes) {
    if (n.data.agentId === firstAgent.id && n.data.kind === 'retriever')
      n.data.remark = '优先查阅已发布的资料。'
    if (n.data.agentId === secondAgent.id && n.data.kind === 'branch')
      n.data.remark = '退回修改时请说明依据。'
  }
  await load(system)
  await openPng()
  assert.equal(await remarks.count(), 2)
  await wait()
  await take('system-notes')
  await loc('dialog select').selectOption(firstAgent.id)
  assert.equal(await remarks.count(), 1)
  assert.match(await remarks.textContent(), /已发布/)
  await btn('关闭').click()
  await load(toggleFold(system, firstAgent.id))
  await openPng()
  assert.equal(await remarks.count(), 1)
  assert.doesNotMatch(await loc('.preview').textContent(), /已发布/)
  await btn('关闭').click()
  console.log(
    'Default-off PNG notes, wrapping, canvas isolation, PNG download, Agent scopes and folds passed',
  )
  const template = templates[2].graph
  const framed = wrapAgent(template, template.nodes, title, note)
  const folded = toggleFold(framed, agentsOf(framed)[0].id)
  await load(folded)
  await checkTitles('.agent-meta strong')
  await loc('.agent-bar .remark-button').hover()
  await pop.waitFor()
  await take('agent')
  await page.mouse.move(12, 12)
  await pop.waitFor({ state: 'hidden' })
  await page.setViewportSize({ width: 375, height: 812 })
  await wait()
  await loc('.agent-bar .remark-button').tap()
  await pop.waitFor()
  const card = await pop.boundingBox()
  assert.ok(card.x >= 0 && card.x + card.width <= 375 && card.y >= 0 && card.y + card.height <= 812)
  await take('touch')
  assert.deepEqual(errors, [])
  console.log(
    'All 12-character titles, PNG, independent remarks, hover, keyboard, touch, copy/undo, reload and clearing passed',
  )
} catch (e) {
  await take('failure')
  throw e
} finally {
  await browser.close()
}
