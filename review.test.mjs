import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { assessQuote } from './benchmark.mjs'
import { extractFields, linesFromText } from './extract.mjs'
import { buildReview, deleteSavedReview, emptyQuote, formatCopyList, listSavedReviews, MAX_SAVED, redFlagList, saveReview } from './review.mjs'
import { samples } from './samples.mjs'
import { matchVehicleText, vehicleIdFor } from './vehicles.mjs'

const db = JSON.parse(readFileSync(new URL('./data/mvpDB.json', import.meta.url), 'utf8'))

function reviewSample(index) {
  const { fields } = samples[index]
  const vehicle = matchVehicleText(db, fields.vehicleText)
  const quote = { ...emptyQuote(), ...fields, vehicle: { brand: '', model: '', year: '', generation: '', ...vehicle }, unstated: {} }
  const vehicleId = vehicleIdFor(db, quote.vehicle)
  return buildReview(quote, assessQuote(quote.lineItems, vehicleId, db), vehicleId)
}

function memoryStorage() {
  const data = new Map()
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }
}

test('samples match the printouts', () => {
  const files = ['scenario-2-within-market-reference', 'scenario-1-high-price-outlier', 'scenario-3-cannot-benchmark']
  files.forEach((file, index) => {
    const read = extractFields(linesFromText(readFileSync(new URL(`./scripts/quotation/${file}.txt`, import.meta.url), 'utf8')))
    const { fields } = samples[index]
    assert.deepEqual(read.lineItems, fields.lineItems)
    assert.equal(read.quotedTotalSen, fields.quotedTotalSen)
    assert.equal(read.vehicleText, fields.vehicleText)
  })
})

test('fair quote: within range, no price flag, fallback question', () => {
  const review = reviewSample(0)
  assert.equal(review.verdicts[0].status, 'within')
  assert.deepEqual(review.flags.map(flag => flag.key), [])
  assert.equal(review.questions.length, 1)
  assert.equal(review.questions[0].kind, 'total')
})

test('high price: above range, then the breakdown question first, warranty second', () => {
  const review = reviewSample(1)
  assert.equal(review.verdicts[0].status, 'above')
  assert.deepEqual(review.questions.map(question => question.kind), ['price', 'warranty'])
  assert.deepEqual(review.flags.map(flag => flag.text), ['Part condition not stated', 'Warranty not stated'])
})

test('known gap: the repair-not-identified question comes first', () => {
  const review = reviewSample(2)
  assert.equal(review.verdicts[0].status, 'cannot')
  assert.deepEqual(review.questions.map(question => question.kind), ['repair', 'warranty'])
})

test('there are never more than two questions and never fewer than one', () => {
  const quote = { ...emptyQuote(), lineItems: [{ description: 'Tukar sesuatu', amountSen: 1000 }] }
  const review = buildReview(quote, assessQuote(quote.lineItems, null, db), null)
  assert.ok(review.questions.length >= 1 && review.questions.length <= 2)
})

test('a sum that differs from the quoted total is flagged and both values are shown', () => {
  const quote = { ...emptyQuote(), workshopName: 'A', lineItems: [{ description: 'Alternator baru + upah', amountSen: 10000 }, { description: 'Alignment', amountSen: 5000 }], quotedTotalSen: 20000 }
  const flag = buildReview(quote, assessQuote(quote.lineItems, null, db), null).flags.find(item => item.key === 'sum')
  assert.match(flag.text, /RM150\.00/)
  assert.match(flag.text, /RM200\.00/)
})

test('a missing vehicle makes every line unbenchmarkable and is flagged', () => {
  const quote = { ...emptyQuote(), lineItems: [{ description: 'Tukar engine mounting 1 set + upah', amountSen: 95000 }], quotedTotalSen: 95000 }
  const review = buildReview(quote, assessQuote(quote.lineItems, null, db), null)
  assert.equal(review.verdicts[0].reason, 'vehicle-missing')
  assert.ok(review.flags.some(flag => flag.key === 'vehicle'))
})

test('the copy list holds the red flags and questions and avoids accusing words', () => {
  for (const index of [0, 1, 2]) {
    const text = formatCopyList(reviewSample(index))
    assert.doesNotMatch(text, /scam|fraud/i)
    assert.match(text, /Questions to ask the workshop/)
  }
  const text = formatCopyList(reviewSample(1))
  assert.match(text, /RM950\.00 is above the usual range of RM580\.00–RM680\.00/)
  assert.ok(redFlagList(reviewSample(1)).length >= 3)
})

test('saved reviews: newest first, capped at 20, deletable', () => {
  const storage = memoryStorage()
  const review = reviewSample(1)
  for (let index = 0; index < MAX_SAVED + 1; index++) assert.ok(saveReview(storage, { ...review, n: index }, new Date(2026, 0, 1, 0, 0, index)).ok)
  const list = listSavedReviews(storage)
  assert.equal(list.length, MAX_SAVED)
  assert.equal(list[0].review.n, MAX_SAVED)
  assert.equal(list.at(-1).review.n, 1)
  assert.ok(deleteSavedReview(storage, list[0].id))
  assert.equal(listSavedReviews(storage).length, MAX_SAVED - 1)
})

test('saving reports failure when storage is unavailable', () => {
  const broken = { getItem: () => null, setItem: () => { throw new Error('full') } }
  assert.equal(saveReview(broken, reviewSample(0)).ok, false)
  assert.deepEqual(listSavedReviews({ getItem: () => '{oops' }), [])
})
