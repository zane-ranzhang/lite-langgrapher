import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
const out = '/tmp/lg-state-ui/'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, acceptDownloads: true })
page.setDefaultTimeout(4200)
const errors = []
page.on('pageerror', (e) => {
  errors.push(e.message)
  console.error(e.message)
})
const loc = (s) => page.locator(s)
const btn = (name) => page.getByRole('button', { name, exact: true })
const click = (name) => btn(name).click()
const box = (name) => page.getByRole('textbox', { name, exact: true })
const dropdown = (name) => page.getByRole('combobox', { name, exact: true })
const wait = () => page.waitForTimeout(320)
const take = async (name) => {
  await wait()
  await page.screenshot({ path: out + name + '.png' })
}
const download = async (name, file) => {
  const [dl] = await Promise.all([page.waitForEvent('download'), click(name)])
  await dl.saveAs(out + file)
  return JSON.parse(await readFile(out + file, 'utf8'))
}
const node = (name) => loc('.block[title="' + name + '"]').click()
const open = async () => {
  await loc('.project-name').click()
  await click('打开上一版')
}
try {
  const url = process.argv[2] ?? pathToFileURL('dist/index.html').href
  const original = JSON.stringify({
    version: 4,
    name: 'Earlier canvas',
    nodes: [
      { id: 'start', position: { x: 0, y: 0 }, data: { kind: 'start', name: 'Start', note: '', model: '' } },
    ],
    edges: [],
  })
  await page.addInitScript((copy) => {
    if (!localStorage.getItem('langgraph-builder:canvas:1'))
      localStorage.setItem('langgraph-builder:canvas:1', copy)
  }, original)
  await page.addInitScript(() => localStorage.setItem('langgraph-builder:locale', 'zh-CN'))
  await page.goto(url)
  await page.getByText('Earlier canvas', { exact: true }).waitFor()
  await click('模板库')
  await loc('.template-list button').filter({ hasText: '调研与准出判断' }).click()
  await take('template')
  await click('流程变量')
  await take('variables')
  await click('编辑变量 调研完成')
  await box('变量名称').fill('调研已达标')
  await click('保存修改')
  await click('删除变量 调研已达标')
  await page.getByText(/变量仍被引用/).waitFor()
  await click('取消')
  await click('新建变量')
  await box('变量名称').fill('新变量')
  await click('创建变量')
  await click('删除变量 新变量')
  await click('确认删除')
  await click('完成')
  await click('撤销 (⌘ / Ctrl Z)')
  await click('流程变量')
  await btn('删除变量 新变量').waitFor()
  await click('完成')
  await click('重做 (⌘ / Ctrl ⇧ Z)')
  await node('评估调研结果')
  await take('simple')
  await loc('.io-toggle').click()
  await loc('.io-body .bind-group').last().getByRole('button', { name: '新建变量' }).click()
  await box('变量名称').fill('调研评分')
  await dropdown('类型').selectOption('number')
  await click('创建并使用')
  await loc('.io-body').scrollIntoViewIfNeeded()
  await take('output')
  const prompt = box('提示词')
  await prompt.focus()
  await prompt.press('End')
  await prompt.press('ControlOrMeta+End')
  await click('插入变量')
  await loc('.suggestions button').first().click()
  assert.equal(((await prompt.inputValue()).match(/准出条件/g) ?? []).length, 2)
  await prompt.pressSequentially('{{')
  await loc('.suggestions').waitFor()
  await prompt.press('Enter')
  assert.equal(((await prompt.inputValue()).match(/准出条件/g) ?? []).length, 3)
  await click('完成')
  await loc('.edge-caption').filter({ hasText: '为假' }).click()
  await take('rule')
  await click('添加条件')
  await dropdown('条件变量').last().selectOption('调研评分')
  await dropdown('比较方式').last().selectOption('ge')
  await page.getByRole('spinbutton').last().fill('60')
  await click('任一满足（或）')
  await take('more')
  await click('完成')
  await loc('.project-name').click()
  const copy = await download('另存为 JSON', 'project.json')
  assert.equal(copy.version, 5)
  assert.equal(copy.variables.length, 6)
  assert.equal(copy.edges.find((e) => e.target === 'supplement').rule.mode, 'any')
  await page.reload()
  await loc('.edge-caption').filter({ hasText: '调研评分' }).waitFor()
  await click('导出')
  await loc('.export-menu button').first().click()
  const code = await loc('dialog code').textContent()
  assert.match(code, /output_schema=Output/)
  assert.match(code, /state.get\("调研评分"\) >= 60/)
  assert.doesNotMatch(code, /choose_path/)
  await click('Mermaid')
  assert.match(await loc('dialog code').textContent(), /调研已达标/)
  await click('关闭')
  assert.equal(await page.evaluate(() => localStorage.getItem('langgraph-builder:canvas:1')), original)
  await open()
  const old = await download('下载兼容副本', 'compat.json')
  assert.equal(old.version, 4)
  assert.ok(old.edges.some((e) => e.caption.includes('调研评分')))
  await take('rollback')
  const [prev] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: '打开上一版' }).click(),
  ])
  prev.setDefaultTimeout(4000)
  await prev.locator('.block').first().waitFor()
  if (url.startsWith('http')) await prev.getByText('Earlier canvas', { exact: true }).waitFor()
  await prev.locator('input[type=file]').setInputFiles(out + 'compat.json')
  await prev.locator('.edge-caption').filter({ hasText: '调研评分' }).waitFor()
  await prev.close()
  await loc('.language-switch').click()
  await click('English')
  await click('Variables')
  await page.setViewportSize({ width: 390, height: 810 })
  await take('mobile')
  assert.ok(await loc('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth + 2))
  await click('Done')
  await page.setViewportSize({ width: 1129, height: 880 })
  await click('Templates')
  await loc('.template-list button').filter({ hasText: 'Research review loop' }).click()
  await wait()
  await node('Evaluate research')
  await loc('.io-toggle').click()
  await loc('.io-body').scrollIntoViewIfNeeded()
  await take('en')
  assert.doesNotMatch(await loc('body').innerText(), /\p{Script=Han}/u)
  assert.deepEqual(errors, [])
  console.log(
    'Node I/O, prompt insert, rule editor, variable CRUD, export, reload, rollback and English passed',
  )
} catch (e) {
  await take('error')
  throw e
} finally {
  await browser.close()
}
