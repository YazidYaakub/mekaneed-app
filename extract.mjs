import { parseRM } from './money.mjs'

export const MIN_CONFIDENCE = 60

const SEPARATOR = String.raw`\s*(?:\/\s*[A-Za-z ]+?)?\s*[:;：]\s*`
const labelled = words => new RegExp(String.raw`^\s*(?:${words})${SEPARATOR}(.*?)\s*$`, 'i')
const WORKSHOP = labelled('workshop|bengkel')
const VEHICLE = labelled('vehicle|kenderaan')
const WARRANTY = labelled('warranty|waranti')
const TOTAL = /^\s*(?:total|jumlah)\s*(?:\/\s*[A-Za-z ]+?)?\s*[:;：]?\s*(?:RM|R M)?\s*([\d.,]+)\s*$/i
const HEADER = /description|butiran/i
const NUMBERED = /^\s*(\d{1,2})\s*[.)]\s+(.*\S)\s*$/
const AMOUNT_AT_END = /^(.*?)\s*(?:RM|R M)\s*([\d,]+\.\d{2})\s*$/i
const IGNORE = /^[\s\-_=—–.|]*$|^(?:ref|date|tarikh|plate|no\.?\s*pendaftaran|tel|nota|note|quotation valid|sebut harga|no\.\s)/i

export function extractFields(lines) {
  const out = {
    workshopName: '',
    vehicleText: '',
    lineItems: [],
    quotedTotalSen: null,
    warranty: '',
    unclear: new Set(),
  }
  const found = new Set()
  let pending = null
  let inTable = false

  const confident = line => (line.confidence ?? 100) >= MIN_CONFIDENCE
  const flushPending = () => {
    if (pending) {
      out.lineItems.push({ description: pending.description, amountSen: null })
      out.unclear.add(`lineItems.${out.lineItems.length - 1}.amount`)
      pending = null
    }
  }
  const addItem = (description, amountText, line) => {
    const index = out.lineItems.length
    const readable = confident(line)
    out.lineItems.push({
      description: readable ? description.trim() : '',
      amountSen: readable ? parseRM(amountText) : null,
    })
    if (!readable || !description.trim()) out.unclear.add(`lineItems.${index}.description`)
    if (!readable || out.lineItems[index].amountSen === null) out.unclear.add(`lineItems.${index}.amount`)
  }

  for (const line of lines) {
    const text = String(line.text ?? '').replace(/\s+/g, ' ').trim()
    if (!text) continue

    const labels = [
      ['workshopName', WORKSHOP, 'workshopName'],
      ['vehicleText', VEHICLE, 'vehicle'],
      ['warranty', WARRANTY, 'warranty'],
    ]
    const hit = labels.find(([, pattern]) => pattern.test(text))
    if (hit) {
      flushPending()
      const [field, pattern, key] = hit
      const value = text.match(pattern)[1]
      if (value && confident(line)) {
        out[field] = value
        found.add(key)
      } else if (key !== 'warranty') {
        out.unclear.add(key)
        found.add(key)
      }
      continue
    }

    const total = text.match(TOTAL)
    if (total) {
      flushPending()
      const sen = parseRM(total[1])
      if (sen !== null && confident(line)) out.quotedTotalSen = sen
      else out.unclear.add('total')
      found.add('total')
      inTable = false
      continue
    }

    if (HEADER.test(text)) { inTable = true; continue }
    if (IGNORE.test(text)) continue

    const numbered = text.match(NUMBERED)
    const body = numbered ? numbered[2] : text
    const amount = body.match(AMOUNT_AT_END)
    if (amount && (numbered || inTable || pending)) {
      const description = [pending?.description, amount[1]].filter(Boolean).join(' ')
      pending = null
      addItem(description, amount[2], line)
    } else if (numbered && !amount) {
      flushPending()
      pending = { description: numbered[2] }
    } else if (pending) {
      pending.description += ` ${text}`
    }
  }
  flushPending()

  for (const key of ['workshopName', 'vehicle', 'total']) if (!found.has(key)) out.unclear.add(key)
  return out
}

export function linesFromText(text, confidence = 95) {
  return text.split(/\r?\n/).map(line => ({ text: line, confidence }))
}
