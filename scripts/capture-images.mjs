// Renders Quadra's images from the built app in headless Chrome, with the
// site's URL typed in and the colours set:
//   public/og-image.jpg   link-preview image, 1200x630 at 2x
//   quadra.jpg            cover for jackbush.github.io's projects list, a 3:2
//                         card header, saved in that repo (next to this one
//                         unless HOMEPAGE says where; skipped if it isn't there)
// Each is drawn at 3x and scaled down for crisp type, since both get shown small.
//
//   npm run images
//
// Needs ffmpeg and Chrome (set CHROME to use another binary).

import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join, normalize } from 'node:path'

const ROOT = new URL('..', import.meta.url).pathname
const SITE = join(ROOT, 'dist')
const BASE = '/quadra/'
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const HOMEPAGE = process.env.HOMEPAGE ?? join(ROOT, '../jackbush.github.io')
const TEXT = 'https://jackbush.github.io/quadra/'
const COLOURS = { 'fg-colour': '#f62e00', 'bg-colour': '#fce1c1' }
const SUPERSAMPLE = 3
const COVERS = join(HOMEPAGE, 'src/assets/covers')
// Sizes are the window's, in CSS pixels; `scale` sets the saved image's size.
const IMAGES = [
  { out: join(ROOT, 'public/og-image.jpg'), width: 1200, height: 630, scale: 2 },
  { out: join(COVERS, 'quadra.jpg'), width: 1080, height: 720, scale: 5 / 3 },
]

const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
}

function serve() {
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname))
      .replace(BASE, '').replace(/^\/+/, '') || 'index.html'
    try {
      const body = readFileSync(join(SITE, path))
      res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' })
      res.end(body)
    } catch {
      res.writeHead(404).end()
    }
  })
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)))
}

async function openChrome() {
  const profile = mkdtempSync(join(tmpdir(), 'quadra-cover-'))
  const chrome = spawn(CHROME, [
    '--headless=new', '--hide-scrollbars', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] })
  const port = await new Promise((resolve, reject) => {
    chrome.stderr.on('data', (d) => {
      const m = /DevTools listening on ws:\/\/[^:]+:(\d+)/.exec(d)
      if (m) resolve(m[1])
    })
    chrome.on('exit', () => reject(new Error(`Chrome exited; is it at ${CHROME}?`)))
  })
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
  const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl)
  await new Promise((r) => { ws.onopen = r })
  let id = 0
  const pending = new Map()
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data)
    if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id) }
  }
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    pending.set(++id, (d) => (d.error ? reject(new Error(`${method}: ${d.error.message}`)) : resolve(d.result)))
    ws.send(JSON.stringify({ id, method, params }))
  })
  const close = async () => {
    ws.close()
    const exited = once(chrome, 'exit')
    chrome.kill()
    await exited // Chrome writes to its profile until it exits
    rmSync(profile, { recursive: true, force: true })
  }
  return { send, close }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// Page.navigate answers before the new page is there, so this polls for it.
async function capture({ send }, url, { out, width, height, scale }) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: SUPERSAMPLE, mobile: false })
  await send('Page.navigate', { url })
  const ready = `document.readyState === 'complete' && !!document.getElementById('text-input')`
  while (!(await send('Runtime.evaluate', { expression: ready })).result.value) await sleep(50)
  const { exceptionDetails } = await send('Runtime.evaluate', {
    expression: `(async () => {
      const type = (id, value) => {
        const input = document.getElementById(id)
        input.value = value
        input.dispatchEvent(new Event('input'))
      }
      type('text-input', ${JSON.stringify(TEXT)})
      for (const [id, hex] of Object.entries(${JSON.stringify(COLOURS)})) type(id, hex)
      // Reset shows once the colours differ from the defaults; it's noise in a picture.
      document.getElementById('reset-btn').hidden = true
      await document.fonts.ready
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    })()`,
    awaitPromise: true,
  })
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description)
  const { data } = await send('Page.captureScreenshot', { format: 'png' })
  execFileSync('ffmpeg', [
    '-loglevel', 'error', '-y', '-f', 'png_pipe', '-i', '-',
    '-vf', `scale=${Math.round(width * scale)}:${Math.round(height * scale)}:flags=lanczos`, '-pix_fmt', 'yuvj444p', '-q:v', '2', out,
  ], { input: Buffer.from(data, 'base64') })
  console.log(`Saved ${out}`)
}

execFileSync('npm', ['run', 'build'], { cwd: ROOT, stdio: 'inherit' })
const server = await serve()
const chrome = await openChrome()
try {
  for (const image of IMAGES) {
    if (!existsSync(join(image.out, '..'))) { console.log(`Skipped ${image.out}: no such folder`); continue }
    await capture(chrome, `http://127.0.0.1:${server.address().port}${BASE}`, image)
  }
} finally {
  await chrome.close()
  server.close()
}
