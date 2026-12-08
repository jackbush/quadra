/**
 * A typed colour as '#rrggbb', or null while it isn't one yet. Takes three or six hex
 * digits, with or without the '#'.
 * @param {string} text
 * @returns {string | null}
 */
export function parseHex(text) {
  const digits = text.trim().replace(/^#/, '').toLowerCase()
  if (/^[0-9a-f]{6}$/.test(digits)) return '#' + digits
  if (/^[0-9a-f]{3}$/.test(digits)) return '#' + digits.replace(/./g, '$&$&')
  return null
}
