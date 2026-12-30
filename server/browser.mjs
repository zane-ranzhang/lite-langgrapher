import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { decodeProjectFile, parseProject } from '../src/model.ts'
import { Conflict, maxBytes } from './store.mjs'

export async function serve(store) {
  const app = readFileSync(new URL('../dist/index.html', import.meta.url))
  const tokens = new Map()
  let origin
  function link(id) {
    if (!tokens.has(id)) tokens.set(id, randomBytes(32).toString('base64url'))
    return origin + '/workflow/' + id + '#' + tokens.get(id)
  }
  const server = createServer(async (req, res) => {
    const reply = (status, data, type = 'application/json') => {
      res.writeHead(status, {
        'Content-Type': type + '; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'no-referrer',
        'Content-Security-Policy':
          "default-src 'self'; img-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
      })
      res.end(type === 'application/json' ? JSON.stringify(data) : data)
    }
    try {
      if ('http://' + req.headers.host !== origin || (req.headers.origin && req.headers.origin !== origin))
        return reply(403, {})
      const path = req.url.split('?')[0]
      if (req.method === 'GET' && /^\/workflow\/[a-f0-9-]+$/.test(path)) return reply(200, app, 'text/html')
      if (req.method === 'GET' && ['/previous.html', '/workflow/previous.html'].includes(path))
        return reply(200, readFileSync(new URL('../dist/previous.html', import.meta.url)), 'text/html')
      const id = path.match(/^\/api\/workflows\/([a-f0-9-]+)$/)?.[1]
      if (!id) return reply(404, {})
      if (!tokens.has(id) || req.headers.authorization !== 'Bearer ' + tokens.get(id)) return reply(403, {})
      let row
      if (req.method === 'GET') {
        row = store.read(id)
        if (req.headers['if-none-match'] === '"' + row.version + '-' + (row.draft_id ?? '') + '"')
          return reply(304, {})
      } else if (req.method === 'PUT' || req.method === 'POST') {
        let length = 0
        const chunks = []
        for await (const chunk of req) {
          length += chunk.length
          if (length > maxBytes + 1024) return reply(413, {})
          chunks.push(chunk)
        }
        const { version, draft_id, action, graph } = JSON.parse(Buffer.concat(chunks).toString())
        if (!Number.isSafeInteger(version)) return reply(400, {})
        if (req.method === 'PUT')
          row = store.replace(id, version, null, 'save', parseProject(JSON.stringify(graph)))
        else if (['accept', 'discard'].includes(action) && typeof draft_id === 'string')
          row = store.replace(id, version, draft_id, action)
        else return reply(400, {})
      } else return reply(405, {})
      reply(200, {
        version: row.version,
        graph: decodeProjectFile(row.data),
        draft: row.draft ? { id: row.draft_id, graph: decodeProjectFile(row.draft) } : null,
      })
    } catch (error) {
      reply(error instanceof Conflict ? 409 : 400, { error: error.message })
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  origin = 'http://127.0.0.1:' + server.address().port
  return {
    link,
    close() {
      server.close()
      server.closeAllConnections()
    },
  }
}

// Render the exact requested revision with the editor's own SVG and PNG code.
export async function renderPNG(link, data, { show_io, show_remarks }) {
  const { chromium } = await import('playwright-core')
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    const page = await browser.newPage()
    const url = new URL(link)
    url.search = new URLSearchParams({
      render: 'png',
      io: String(+show_io),
      remarks: String(+show_remarks),
    }).toString()
    await page.route('**/api/workflows/*', (route) =>
      route.fulfill({ json: { version: 1, graph: JSON.parse(data), draft: null } }),
    )
    await page.goto(url.href)
    const image = await page.locator('img.rendered-png').getAttribute('src', { timeout: 15000 })
    return image.split(',')[1]
  } finally {
    await browser.close()
  }
}
