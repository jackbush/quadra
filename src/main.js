import './style.css'
import { createColourPicker } from './lib/colour-picker.js'
import { parseHex } from './lib/hex.js'
import { encode } from './lib/qr.js'
import { render } from './lib/renderer.js'
import { checkContrast } from './lib/contrast.js'
import { downloadSvg, downloadPng } from './lib/export.js'

const textInput = document.getElementById('text-input')
const qrPreview = document.getElementById('qr-preview')
const transparentBg = document.getElementById('transparent-bg')
const ecLevel = document.getElementById('ec-level')
const contrastWarning = document.getElementById('contrast-warning')
const exportPanel = document.getElementById('export-panel')
const downloadSvgBtn = document.getElementById('download-svg-btn')
const downloadPngBtn = document.getElementById('download-png-btn')
const resolutionSelect = document.getElementById('resolution-select')
const quietZone = document.getElementById('quiet-zone')
const resetBtn = document.getElementById('reset-btn')

const picker = createColourPicker()

let currentSvg = ''

// A hex field and the swatch beside it, which opens the picker. The code is drawn in the last
// valid colour, so a half-typed hex leaves it alone; leaving the field puts that colour back.
function colourField(input) {
  const swatch = input.nextElementSibling
  let hex = input.value
  const show = () => {
    swatch.style.background = hex
  }
  const use = (next) => {
    hex = next
    show()
    update()
  }
  show()

  input.addEventListener('input', () => {
    const next = parseHex(input.value)
    if (!next || next === hex) return
    if (picker.anchor === swatch) picker.follow(next)
    use(next)
  })
  input.addEventListener('blur', () => {
    input.value = hex
  })
  swatch.addEventListener('click', () => {
    if (picker.anchor === swatch) return picker.close()
    picker.open(swatch, hex, (next) => {
      input.value = next
      use(next)
    })
  })

  return {
    get value() {
      return hex
    },
    set value(next) {
      hex = input.value = next
      show()
      if (picker.anchor === swatch) picker.follow(next)
    },
    set disabled(off) {
      input.disabled = swatch.disabled = off
      if (off && picker.anchor === swatch) picker.close()
    },
  }
}

const fgColour = colourField(document.getElementById('fg-colour'))
const bgColour = colourField(document.getElementById('bg-colour'))

const DEFAULTS = { fg: '#000000', bg: '#ffffff', transparent: false, ecLevel: 'M', quietZone: '4' }

function syncResetVisibility() {
  resetBtn.hidden = (
    fgColour.value === DEFAULTS.fg &&
    bgColour.value === DEFAULTS.bg &&
    transparentBg.checked === DEFAULTS.transparent &&
    ecLevel.value === DEFAULTS.ecLevel &&
    quietZone.value === DEFAULTS.quietZone
  )
}

function getOptions() {
  return {
    fg: fgColour.value,
    bg: bgColour.value,
    transparent: transparentBg.checked,
    margin: Number(quietZone.value),
  }
}

function update() {
  const text = textInput.value.trim()
  if (!text) {
    qrPreview.innerHTML = ''
    currentSvg = ''
    exportPanel.hidden = true
    syncResetVisibility()
    return
  }
  const options = getOptions()
  const matrix = encode(text, ecLevel.value)
  currentSvg = render(matrix, options)
  qrPreview.innerHTML = currentSvg
  exportPanel.hidden = false

  const { pass } = checkContrast(options.fg, options.bg, options.transparent)
  contrastWarning.hidden = pass
  syncResetVisibility()
}

transparentBg.addEventListener('change', () => {
  bgColour.disabled = transparentBg.checked
  update()
})

textInput.addEventListener('input', update)
ecLevel.addEventListener('change', update)
quietZone.addEventListener('change', update)

resetBtn.addEventListener('click', () => {
  fgColour.value = DEFAULTS.fg
  bgColour.value = DEFAULTS.bg
  transparentBg.checked = DEFAULTS.transparent
  bgColour.disabled = false
  ecLevel.value = DEFAULTS.ecLevel
  quietZone.value = DEFAULTS.quietZone
  update()
})

downloadSvgBtn.addEventListener('click', () => {
  downloadSvg(currentSvg)
})

downloadPngBtn.addEventListener('click', async () => {
  try {
    await downloadPng(currentSvg, Number(resolutionSelect.value))
  } catch {
    alert("Couldn't make the PNG. Try another browser, or export the SVG.")
  }
})

update()
