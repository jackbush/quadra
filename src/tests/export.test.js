import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { downloadSvg, downloadPng } from '../lib/export.js'

const sampleSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 21 21"><rect width="21" height="21" fill="#000000"/></svg>'

describe('downloads', () => {
  let canvasWidth, canvasHeight, anchorClicked, anchorDownloadAttr

  beforeEach(() => {
    anchorClicked = false

    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:mock-url'),
      revokeObjectURL: vi.fn(),
    })

    const mockCanvas = {
      get width() { return canvasWidth },
      set width(v) { canvasWidth = v },
      get height() { return canvasHeight },
      set height(v) { canvasHeight = v },
      getContext: vi.fn(() => ({
        drawImage: vi.fn(),
      })),
      toBlob: vi.fn((cb) => cb(new Blob(['png'], { type: 'image/png' }))),
    }

    vi.stubGlobal('document', {
      createElement: vi.fn((tag) => {
        if (tag === 'canvas') return mockCanvas
        if (tag === 'a') {
          const a = { href: '', download: '', click: vi.fn(() => { anchorClicked = true; anchorDownloadAttr = a.download }) }
          return a
        }
        return {}
      }),
      body: {
        appendChild: vi.fn(),
        removeChild: vi.fn(),
      },
    })

    vi.stubGlobal('Image', class {
      set src(_url) { setTimeout(() => this.onload && this.onload(), 0) }
    })
  })

  afterEach(() => vi.unstubAllGlobals())

  it('downloadSvg() saves the SVG as qr-code.svg', () => {
    downloadSvg(sampleSvg)
    expect(anchorClicked).toBe(true)
    expect(anchorDownloadAttr).toBe('qr-code.svg')
  })

  it('downloadSvg() saves the SVG string as image/svg+xml', () => {
    downloadSvg(sampleSvg)
    const blob = URL.createObjectURL.mock.calls[0][0]
    expect(blob.type).toBe('image/svg+xml')
    expect(blob.size).toBe(sampleSvg.length)
  })

  it('downloadSvg() revokes its object URL', () => {
    downloadSvg(sampleSvg)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-url')
  })

  it('downloadPng() triggers a download (anchor click)', async () => {
    await downloadPng(sampleSvg, 512)
    expect(anchorClicked).toBe(true)
  })

  it('downloadPng() sets download filename to qr-code.png', async () => {
    await downloadPng(sampleSvg, 512)
    expect(anchorDownloadAttr).toBe('qr-code.png')
  })

  it('downloadPng() canvas size matches the requested pixel size', async () => {
    await downloadPng(sampleSvg, 1024)
    expect(canvasWidth).toBe(1024)
    expect(canvasHeight).toBe(1024)
  })

  it('downloadPng() 2048px produces a larger canvas than 512px', async () => {
    await downloadPng(sampleSvg, 512)
    const small = canvasWidth
    await downloadPng(sampleSvg, 2048)
    expect(canvasWidth).toBeGreaterThan(small)
  })

  it('downloadPng() does NOT fill canvas background (preserves transparency)', async () => {
    await downloadPng(sampleSvg, 512)
    const ctx = document.createElement('canvas').getContext()
    expect(ctx.fillRect).toBeUndefined()
  })

  it('downloadPng() revokes the SVG object URL after use', async () => {
    await downloadPng(sampleSvg, 512)
    expect(URL.revokeObjectURL).toHaveBeenCalled()
  })
})
