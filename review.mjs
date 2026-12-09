import { labourWording, normaliseLine } from './benchmark.mjs'
import { formatRM } from './money.mjs'

export const INDICATIVE_NOTE = 'Reference prices are indicative and made for a prototype.'
export const INSPECTION_NOTE = 'This price check is indicative and does not replace a vehicle inspection.'
export const MAX_SAVED = 20
const STORAGE_KEY = 'mekaneed.saved-reviews.v2'

const CONDITION_WORDS = ['new', 'baru', 'baharu', 'used', 'terpakai', 'recond', 'reconditioned', 'genuine', 'original', 'aftermarket', 'halfcut']
const wordHit = (text, word) => new RegExp(String.raw`(?<![\p{L}\p{N}])${word}(?![\p{L}\p{N}])`, 'iu').test(text)

export function emptyQuote() {
  return {
    workshopName: '',
    vehicleText: '',
    vehicle: { brand: '', model: '', year: '', generation: '' },
    lineItems: [],
    quotedTotalSen: null,
    labour: '',
    warranty: '',
    unstated: {},
  }
}

export function calculatedSum(quote) {
  const amounts = quote.lineItems.map(item => item.amountSen)
  return amounts.length && amounts.every(Number.isInteger) ? amounts.reduce((sum, amount) => sum + amount, 0) : null
}

function labourIdentifiable(quote) {
  return Boolean(quote.labour?.trim()) || quote.lineItems.some(item => {
    const { text } = normaliseLine(item.description ?? '')
    return labourWording(text)
  })
}

const label = (value, unstated, noun) => (value ? null : unstated ? `${noun} not stated on the quotation` : `${noun} missing or unclear`)

export function gapFlags(quote, vehicleId) {
  const flags = []
  const add = (key, text) => text && flags.push({ key, text })
  add('workshop', label(quote.workshopName?.trim(), quote.unstated?.workshopName, 'Workshop name'))
  if (!vehicleId) add('vehicle', quote.unstated?.vehicle ? 'Vehicle not stated on the quotation' : 'Vehicle not selected')
  add('total', label(Number.isInteger(quote.quotedTotalSen), quote.unstated?.total, 'Quoted total'))
  quote.lineItems.forEach((item, index) => {
    if (!item.description?.trim()) add(`item-${index}-description`, `Item ${index + 1}: description missing`)
    if (!Number.isInteger(item.amountSen)) add(`item-${index}-amount`, `Item ${index + 1}: amount missing`)
  })
  if (!labourIdentifiable(quote)) add('labour', quote.unstated?.labour ? 'Labour not stated on the quotation' : 'Labour not itemised')
  if (!quote.lineItems.some(item => CONDITION_WORDS.some(word => wordHit(item.description ?? '', word)))) add('condition', 'Part condition not stated')
  if (!quote.warranty?.trim() || quote.unstated?.warranty) add('warranty', 'Warranty not stated')
  const sum = calculatedSum(quote)
  if (sum !== null && Number.isInteger(quote.quotedTotalSen) && sum !== quote.quotedTotalSen) {
    add('sum', `Items add up to ${formatRM(sum)} but the quoted total is ${formatRM(quote.quotedTotalSen)}`)
  }
  return flags
}

const quoteItem = (quote, index) => `“${quote.lineItems[index].description.trim()}”`

export function workshopQuestions(quote, verdicts, flags) {
  const keys = new Set(flags.map(flag => flag.key))
  const candidates = []
  const above = verdicts.findIndex(verdict => verdict.status === 'above')
  if (above >= 0) {
    candidates.push({
      kind: 'price', itemIndex: above,
      en: `For ${quoteItem(quote, above)} (${formatRM(quote.lineItems[above].amountSen)}): what is the part brand and condition, and can you give a separate parts and labour breakdown?`,
      bm: `Untuk ${quoteItem(quote, above)} (${formatRM(quote.lineItems[above].amountSen)}): apakah jenama dan keadaan alat ganti, dan boleh beri pecahan harga alat ganti dan upah secara berasingan?`,
    })
  }
  const unnamed = verdicts.findIndex((verdict, index) => ['repair-unidentified', 'repair-ambiguous'].includes(verdict.reason) && quote.lineItems[index].description?.trim())
  if (unnamed >= 0) {
    candidates.push({
      kind: 'repair', itemIndex: unnamed,
      en: `For ${quoteItem(quote, unnamed)}: please state the exact part and the work to be done.`,
      bm: `Untuk ${quoteItem(quote, unnamed)}: sila nyatakan alat ganti yang tepat dan kerja yang akan dilakukan.`,
    })
  }
  if (keys.has('labour')) {
    candidates.push({
      kind: 'labour', itemIndex: null,
      en: 'Can you give a breakdown of the labour charge?',
      bm: 'Boleh berikan pecahan caj upah?',
    })
  }
  if (keys.has('warranty')) {
    candidates.push({
      kind: 'warranty', itemIndex: null,
      en: 'What does the warranty cover for parts and workmanship, and for how long?',
      bm: 'Apakah yang dilindungi waranti untuk alat ganti dan upah, dan berapa lama tempohnya?',
    })
  }
  if (keys.has('condition') && quote.lineItems.length) {
    candidates.push({
      kind: 'condition', itemIndex: 0,
      en: 'Please state the condition of each part (new, used or reconditioned).',
      bm: 'Sila nyatakan keadaan setiap alat ganti (baharu, terpakai atau reconditioned).',
    })
  }
  if (!candidates.length) {
    candidates.push({
      kind: 'total', itemIndex: null,
      en: 'Does this total include 8% Service Tax (SST) or any extra diagnostic or alignment fees?',
      bm: 'Adakah jumlah ini sudah termasuk cukai perkhidmatan (SST 8%) atau ada caj tambahan lain?',
    })
  }
  return candidates.slice(0, 2)
}

export function buildReview(quote, verdicts, vehicleId) {
  const flags = gapFlags(quote, vehicleId)
  return {
    quote,
    verdicts,
    flags,
    questions: workshopQuestions(quote, verdicts, flags),
    calculatedSumSen: calculatedSum(quote),
    notes: [INDICATIVE_NOTE, INSPECTION_NOTE],
  }
}

export function redFlagList(review) {
  const { quote, verdicts } = review
  const lines = []
  verdicts.forEach((verdict, index) => {
    const name = quote.lineItems[index].description?.trim() || `Item ${index + 1}`
    if (verdict.status === 'above') {
      lines.push(`${name}: ${formatRM(verdict.amountSen)} is above the usual range of ${formatRM(verdict.lowSen)}–${formatRM(verdict.highSen)} for this vehicle and repair.`)
    } else if (verdict.status === 'cannot') {
      lines.push(`${name}: cannot be checked against reference prices yet. ${verdict.reasonText}`)
    }
  })
  for (const flag of review.flags) lines.push(flag.text)
  return lines
}

export function formatCopyList(review) {
  const { quote } = review
  const flags = redFlagList(review)
  const out = [`Mekaneed quotation review`]
  if (quote.workshopName) out.push(`Workshop: ${quote.workshopName}`)
  const vehicle = quote.vehicle?.generation ? `${quote.vehicle.year} ${quote.vehicle.brand} ${quote.vehicle.generation}` : quote.vehicleText
  if (vehicle) out.push(`Vehicle: ${vehicle}`)
  if (Number.isInteger(quote.quotedTotalSen)) out.push(`Quoted total: ${formatRM(quote.quotedTotalSen)}`)
  out.push('', 'Points to check')
  out.push(...(flags.length ? flags.map(line => `- ${line}`) : ['- No red flags found against the reference prices.']))
  out.push('', 'Questions to ask the workshop')
  review.questions.forEach((question, index) => out.push(`${index + 1}. ${question.en}`, `   ${question.bm}`))
  out.push('', ...review.notes)
  return out.join('\n')
}

// Saved reviews: browser storage only, newest first, never the photo.
export function listSavedReviews(storage) {
  try {
    const parsed = JSON.parse(storage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter(entry => entry && entry.id && entry.review) : []
  } catch {
    return []
  }
}

export function saveReview(storage, review, now = new Date()) {
  try {
    const entry = { id: `${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`, savedAt: now.toISOString(), review }
    const list = [entry, ...listSavedReviews(storage)].slice(0, MAX_SAVED)
    storage.setItem(STORAGE_KEY, JSON.stringify(list))
    return { ok: true, entry }
  } catch {
    return { ok: false }
  }
}

export function deleteSavedReview(storage, id) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(listSavedReviews(storage).filter(entry => entry.id !== id)))
    return true
  } catch {
    return false
  }
}
