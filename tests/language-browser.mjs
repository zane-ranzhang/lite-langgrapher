import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 850 }, acceptDownloads: true })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(4000)
const loc = (s) => page.locator(s)
const button = (name) => page.getByRole('button', { name, exact: true })
const click = async (name) => button(name).click()
const setLanguage = async (name) => {
  await loc('.language-switch').click()
  await click(name)
}
const screenshot = async (name) => {
  if (process.env.SCREEN_DIR) {
    await page.waitForTimeout(280)
    await page.screenshot({ path: process.env.SCREEN_DIR + '/' + name + '.png' })
  }
}
const preview = () => loc('dialog code').textContent()
const openMermaid = async () => {
  await click('Export')
  await loc('.export-menu button').filter({ hasText: 'Mermaid' }).click()
}
try {
  await page.goto(process.argv[2] ?? pathToFileURL('dist/index.html').href)
  await loc('.block').first().waitFor()
  const modelTitle = loc('.tool-desc strong').filter({ hasText: /模型调用|LLM/ })
  assert.equal(await loc('html').getAttribute('lang'), 'en')
  assert.equal(await page.title(), 'Lite LangGrapher · Agent workflow designer')
  assert.equal(await loc('.project-name').textContent(), 'Customer support')
  assert.doesNotMatch(await loc('body').innerText(), /\p{Script=Han}/u)
  await setLanguage('简体中文')
  await page.reload()
  await button('检查流程').waitFor()
  assert.equal(await loc('html').getAttribute('lang'), 'zh-CN')
  assert.equal(await loc('.project-name').textContent(), '智能客服助手')
  assert.equal(await modelTitle.textContent(), '模型调用')
  await setLanguage('English')
  assert.equal(await loc('html').getAttribute('lang'), 'en')
  await button('Templates').waitFor()
  assert.equal(await modelTitle.textContent(), 'LLM')
  assert.equal(await loc('.block[title="Identify intent"] .block-text span').textContent(), 'LLM · GPT-4o')
  assert.equal(await loc('.project-name').textContent(), 'Customer support')
  assert.doesNotMatch(await loc('body').innerText(), /\p{Script=Han}/u)
  assert.deepEqual(
    await loc('.tool-desc small').evaluateAll((items) =>
      items.filter((item) => item.scrollWidth > item.clientWidth + 1).map((item) => item.textContent),
    ),
    [],
  )
  await screenshot('english')
  await page.reload()
  await button('Check flow').waitFor()
  await click('Templates')
  assert.match(await loc('dialog').innerText(), /Knowledge base Q&A/)
  await click('Close')
  await openMermaid()
  assert.match(await preview(), /^flowchart TD/)
  assert.ok(await button('Mixed layout').isDisabled())
  await click('Left to right')
  assert.match(await preview(), /^flowchart LR/)
  await screenshot('directions')
  const [download] = await Promise.all([page.waitForEvent('download'), click('Download file')])
  assert.equal(await readFile(await download.path(), 'utf8'), (await preview()) + '\n')
  await click('Pseudocode')
  assert.doesNotMatch(await preview(), /\p{Script=Han}/u)
  await click('Image PNG')
  await page.getByText('Show node notes').waitFor()
  await click('Close')
  await loc('.block[title="Identify intent"]').click()
  await page.getByLabel('Node name', { exact: true }).fill('用户意图 / custom')
  await page.getByLabel('Node notes', { exact: true }).fill('勿改 / keep')
  await setLanguage('简体中文')
  assert.equal(await page.getByLabel('节点名称', { exact: true }).inputValue(), '用户意图 / custom')
  await screenshot('editor')
  assert.equal(await loc('.remark-field').inputValue(), '勿改 / keep')
  assert.equal(
    await loc('.block[title="用户意图 / custom"] .block-text span').textContent(),
    '模型调用 · GPT-4o',
  )
  await setLanguage('English')
  await click('Close settings')
  await page.reload()
  await loc('.block[title="用户意图 / custom"]').waitFor()
  await loc('input[type=file]').setInputFiles('examples/multi-agent.json')
  await loc('.agent-box').first().waitFor()
  await openMermaid()
  await click('Mixed layout')
  const mixed = await preview()
  assert.match(mixed, /^flowchart LR/)
  assert.equal((mixed.match(/direction TB/g) || []).length, 2)
  await screenshot('mixed')
  await click('Top to bottom')
  assert.match(await preview(), /^flowchart TD/)
  await click('Left to right')
  assert.equal(((await preview()).match(/direction LR/g) || []).length, 2)
  await click('Mixed layout')
  await loc('dialog select').selectOption({ index: 1 })
  assert.ok(await button('Mixed layout').isDisabled())
  assert.doesNotMatch(await preview(), /subgraph agent_/)
  await loc('dialog select').selectOption({ index: 0 })
  for (const width of [1024, 680, 390, 320]) {
    await page.setViewportSize({ width, height: 800 })
    assert.ok(
      await loc('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      'Dialog overflows at ' + width,
    )
    if (width === 390) await screenshot('narrow')
  }
  await click('Close')
  await page.setViewportSize({ width: 390, height: 800 })
  await loc('.language-switch').click()
  await screenshot('small-menu')
  await click('简体中文')
  assert.equal(await loc('html').getAttribute('lang'), 'zh-CN')
  await click('导出')
  await loc('.export-menu button').filter({ hasText: 'Mermaid' }).click()
  await click('多 Agent 混合布局')
  assert.match(await preview(), /^flowchart LR/)
  assert.match(await preview(), /direction TB/)
  await click('关闭')
  await page.setViewportSize({ width: 1129, height: 978 })
  await click('撤销 (⌘ / Ctrl Z)')
  await loc('.block[title="用户意图 / custom"]').waitFor()
  assert.equal(await loc('html').getAttribute('lang'), 'zh-CN')
  await click('重做 (⌘ / Ctrl ⇧ Z)')
  await loc('.agent-box').first().waitFor()
  await screenshot('zh-header')
  assert.deepEqual(errors, [])
  console.log('Language switching, persistence, authored text, layout selection and Mermaid download passed')
} finally {
  await browser.close()
}
