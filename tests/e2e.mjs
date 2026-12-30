import { parallelExample } from '../src/research.ts'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { readFile, mkdir } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { templates, parseProject } from '../src/model.ts'
import { mermaid } from '../src/generate.ts'

const out = '/tmp/lg-builder-e2e/'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const errors = []
const page = await browser.newPage({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
  acceptDownloads: true,
})
page.setDefaultTimeout(3500)
page.on('pageerror', (err) => errors.push(err.message))
page.on('console', (msg) => {
  if (['warning', 'error'].includes(msg.type())) console.log(msg.text().slice(0, 300))
})
const by = (name) => page.getByRole('button', { name, exact: true })
const btn = async (name) => by(name).click()
const loc = (selector) => page.locator(selector)
const click = (selector) => loc(selector).click()
const take = async (name) => page.screenshot({ path: out + name + '.png' })
const wait = async () => page.waitForTimeout(360)
const download = async (selector, file) => {
  const [dl] = await Promise.all([page.waitForEvent('download'), click(selector)])
  await dl.saveAs(out + file)
  assert.ok(dl.suggestedFilename().endsWith('.' + file.split('.').pop()))
  return await readFile(out + file)
}
const drag = async (from, to) => {
  const source = await loc(from).boundingBox()
  const dest = await loc(to).boundingBox()
  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2)
  await page.mouse.down()
  await page.mouse.move(dest.x + dest.width / 2, dest.y + dest.height / 2, { steps: 24 })
  await page.mouse.up()
}
try {
  await page.addInitScript(() => localStorage.setItem('langgraph-builder:locale', 'zh-CN'))
  await page.goto(process.argv[2] ?? pathToFileURL('dist/index.html').href)
  await page.waitForSelector('.block')
  await wait()
  assert.equal(await loc('.block').count(), 8)
  assert.equal(await loc('.react-flow__edge').count(), 9)
  await take('start')
  await btn('检查流程')
  assert.match(await loc('dialog').innerText(), /通过/)
  await btn('返回画布')
  await btn('导出')
  await click('.export-menu button:first-child')
  const py = await download('dialog .primary', 'flow.py')
  assert.match(py.toString(), /add_conditional_edges/)
  execFileSync('python3', ['-c', 'import ast,sys; ast.parse(sys.stdin.read())'], { input: py })
  await take('export-python')
  await btn('图片 PNG')
  await take('export-png')
  const png = await download('dialog .primary', 'flow.png')
  console.log('PNG size', png.readUInt32BE(16), png.readUInt32BE(20))
  assert.equal(png.readUInt32BE(16), 2336)
  assert.equal(png.readUInt32BE(20), 1712)
  await btn('Mermaid')
  const mmd = (await download('dialog .primary', 'flow.mmd')).toString()
  assert.match(mmd, /订单查询/)
  if (process.env.MERMAID_PATH) {
    const test = await browser.newPage()
    await test.addScriptTag({ path: process.env.MERMAID_PATH })
    const tricky = structuredClone(templates[0].graph)
    tricky.nodes[2].data.name = '符号 " # <> []|& () `\\'
    tricky.edges[2].data.caption = tricky.nodes[2].data.name
    const demo = parseProject(await readFile('examples/multi-agent.json', 'utf8'))
    const fanout = parallelExample()
    Object.assign(fanout.nodes.find((n) => n.id === 'tool').data.failure, {
      action: 'redirect',
      target: 'end',
    })
    const counts = await test.evaluate(
      async (inputs) => {
        window.mermaid.initialize({ startOnLoad: false })
        const count = []
        for (const [i, m] of inputs.entries()) {
          const { svg } = await window.mermaid.render('render' + i, m)
          document.body.innerHTML = svg
          if (m.includes('subgraph agent_1')) {
            count.push(
              document.querySelectorAll('g.cluster').length,
              document.querySelectorAll('path.flowchart-link').length,
            )
          }
          count.push(document.querySelectorAll('.node').length)
        }
        return count
      },
      [
        mmd,
        ...templates.slice(1).map((t) => mermaid(t.graph)),
        mermaid(tricky),
        mermaid(demo),
        mermaid(fanout),
      ],
    )
    assert.deepEqual(counts, [8, 5, 5, 8, 2, 10, 10, 7])
    console.log('Mermaid rendered', counts)
    await test.close()
  }
  await btn('关闭')
  console.log('Exports passed')
  await click('.edge-caption:has-text("订单查询")')
  await loc('.inspector .caption-field').fill('物流查询')
  await btn('完成')
  assert.equal(await loc('.edge-caption:has-text("物流查询")').count(), 1)
  await click('[data-id=route] .block')
  await take('branch')
  await loc('.connections .caption-field').last().fill('物流查询')
  await btn('完成')
  await btn('检查流程')
  assert.match(await loc('dialog').innerText(), /重复/)
  await click('.issues button:first-child')
  await loc('.inspector .caption-field').fill('人工服务')
  await btn('完成')
  await click('[data-id=support] .block')
  await wait()
  await take('inspector')
  await page.getByRole('textbox', { name: '人工处理要求' }).fill('测试人工处理')
  await btn('完成')
  await page.waitForTimeout(240)
  await page.reload()
  await click('[data-id=support] .block')
  assert.equal(await page.getByRole('textbox', { name: '人工处理要求' }).inputValue(), '测试人工处理')
  await btn('完成')
  await click('.project-name')
  await download('.project-menu button:last-child', 'graph.json')
  await click('.project-name')
  await btn('新建流程')
  await loc('dialog input').fill('测试方案')
  await btn('确定')
  await wait()
  assert.equal(await loc('.block').count(), 0)
  console.log('Inspector, check, save passed')
  const place = async (title, x, y) => {
    await loc('.tool-item')
      .filter({ hasText: title })
      .first()
      .dragTo(loc('.board'), { targetPosition: { x, y } })
    await page.waitForTimeout(120)
  }
  await place('开始', 550, 140)
  await place('模型调用', 550, 320)
  await place('结束', 550, 540)
  await take('drag')
  assert.equal(await loc('.block').count(), 3)
  const node = (name) => '.react-flow__node:has-text("' + name + '")'
  await drag(node('开始') + ' .react-flow__handle-bottom', node('模型调用') + ' .react-flow__handle-top')
  await drag(node('模型调用') + ' .react-flow__handle-bottom', node('结束') + ' .react-flow__handle-top')
  await take('connected')
  assert.equal(await loc('.react-flow__edge').count(), 2)
  await btn('检查流程')
  assert.match(await loc('dialog').innerText(), /通过/)
  await btn('返回画布')
  await place('工具调用', 550, 220)
  await wait()
  assert.equal(await loc('.block').count(), 4)
  assert.equal(await loc('.react-flow__edge').count(), 3)
  await click('button[aria-label^="撤销"]')
  await wait()
  await click(node('模型调用'))
  await btn('删除节点')
  assert.equal(await loc('.block').count(), 2)
  assert.equal(await loc('.react-flow__edge').count(), 0)
  await click('button[aria-label^="撤销"]')
  assert.equal(await loc('.block').count(), 3)
  await loc('.react-flow__edge').nth(1).waitFor({ state: 'attached' })
  assert.equal(await loc('.react-flow__edge').count(), 2)
  await click('button[aria-label^="重做"]')
  assert.equal(await loc('.block').count(), 2)
  await click('button[aria-label^="撤销"]')
  const prev = await loc(node('模型调用')).boundingBox()
  await page.mouse.move(prev.x + 40, prev.y + 30)
  await page.mouse.down()
  await page.mouse.move(prev.x + 236, prev.y + 45, { steps: 12 })
  await page.mouse.up()
  assert.ok((await loc(node('模型调用')).boundingBox()).x > prev.x + 100)
  await click('button[aria-label^="撤销"]')
  assert.ok(Math.abs((await loc(node('模型调用')).boundingBox()).x - prev.x) < 2)
  await btn('自动布局')
  await wait()
  console.log('Palette, connect, delete, undo/redo and layout passed')
  await click('.project-name')
  await btn('新建流程')
  await btn('确定')
  await wait()
  for (const item of ['开始', '模型调用', '知识检索', '结束']) {
    await loc('.tool-item').filter({ hasText: item }).first().click()
  }
  await wait()
  assert.equal(await loc('.react-flow__edge').count(), 3)
  await btn('检查流程')
  assert.match(await loc('dialog').innerText(), /通过/)
  await btn('返回画布')
  console.log('Click-to-build and edge insertion passed')
  await loc('input[type=file]').setInputFiles(out + 'graph.json')
  await wait()
  assert.equal(await loc('.block').count(), 8)
  await btn('模板库')
  await click('.template-list button:nth-child(3)')
  await wait()
  await take('loop')
  await btn('检查流程')
  assert.match(await loc('dialog').innerText(), /通过/)
  await btn('返回画布')
  await page.setViewportSize({ width: 393, height: 852 })
  await page.reload()
  await wait()
  await btn('打开组件库')
  await loc('.tool-item').filter({ hasText: '工具调用' }).first().click()
  assert.equal(await loc('.block').count(), 6)
  console.log('JSON, templates, mobile tap passed')
  assert.deepEqual(errors, [])
} catch (err) {
  await take('failure')
  console.log(errors)
  throw err
} finally {
  await browser.close()
}
