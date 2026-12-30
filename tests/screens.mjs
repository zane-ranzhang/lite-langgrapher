import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
  page.on('pageerror', console.log)
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') console.log(m.text().slice(0, 500))
  })
  await page.goto(process.argv[2] ?? pathToFileURL('dist/index.html').href)
  await page.waitForSelector('.block', { timeout: 4000 })
  for (const [width, height] of [
    [1440, 900],
    [1280, 760],
    [1024, 768],
    [393, 852],
  ]) {
    await page.setViewportSize({ width, height })
    await page.reload()
    await page.waitForTimeout(450)
    console.log(
      width,
      await page
        .locator('.library-list')
        .evaluateAll((el) => el.map((e) => [e.scrollHeight, e.clientHeight])),
    )
    await page.screenshot({ path: '/tmp/lg-' + width + '.png' })
  }
} finally {
  await browser.close()
}
