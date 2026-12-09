// Amounts are handled as whole sen so totals never pick up float error.

export function parseRM(text) {
  if (typeof text === 'number') return Number.isInteger(text) && text >= 0 ? text : null
  const match = String(text ?? '').trim().match(/^(?:RM\s*)?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/i)
  if (!match) return null
  const whole = Number(match[1].replaceAll(',', ''))
  const sen = whole * 100 + Number((match[2] ?? '').padEnd(2, '0') || 0)
  return Number.isSafeInteger(sen) && sen <= 99_999_999_99 ? sen : null
}

export function formatRM(sen) {
  if (!Number.isInteger(sen)) return ''
  const [whole, cents] = (sen / 100).toFixed(2).split('.')
  return `RM${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${cents}`
}

export function senToInput(sen) {
  return Number.isInteger(sen) ? (sen / 100).toFixed(2) : ''
}
