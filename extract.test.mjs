import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { extractFields, linesFromText } from './extract.mjs'

const scenario = name => extractFields(linesFromText(readFileSync(new URL(`./scripts/quotation/${name}.txt`, import.meta.url), 'utf8')))

test('scenario 2 is read exactly, including the warranty line', () => {
  const quote = scenario('scenario-2-within-market-reference')
  assert.equal(quote.workshopName, 'Maju Jaya Auto Servis')
  assert.equal(quote.vehicleText, '2010 Perodua Myvi 1.3 Auto')
  assert.deepEqual(quote.lineItems, [{ description: 'Rear absorber APM (New, 1 pair) + installation', amountSen: 24000 }])
  assert.equal(quote.quotedTotalSen, 24000)
  assert.equal(quote.warranty, '6 bulan alat ganti & upah / 6 months parts & workmanship.')
  assert.equal(quote.unclear.size, 0)
})

test('scenario 1 is read exactly and has no warranty', () => {
  const quote = scenario('scenario-1-high-price-outlier')
  assert.equal(quote.vehicleText, '2014 Perodua Myvi Lagi Best 1.3 Auto')
  assert.deepEqual(quote.lineItems, [{ description: 'Tukar engine mounting 1 set + upah', amountSen: 95000 }])
  assert.equal(quote.quotedTotalSen, 95000)
  assert.equal(quote.warranty, '')
  assert.equal(quote.unclear.size, 0)
})

test('scenario 3 is read exactly', () => {
  const quote = scenario('scenario-3-cannot-benchmark')
  assert.equal(quote.vehicleText, '2015 Perodua Myvi Icon 1.5 SE')
  assert.deepEqual(quote.lineItems, [{ description: 'Repair bawah depan bunyi + barang + upah', amountSen: 85000 }])
  assert.equal(quote.quotedTotalSen, 85000)
})

test('a low-confidence amount is left blank and marked unclear', () => {
  const lines = linesFromText('Workshop / Bengkel: Maju\nVehicle / Kenderaan: 2014 Myvi\nDescription / Butiran Amount\n1. Tukar alternator RM 480.00\nTotal / Jumlah: RM 480.00')
  lines[3].confidence = 30
  const quote = extractFields(lines)
  assert.equal(quote.lineItems[0].amountSen, null)
  assert.ok(quote.unclear.has('lineItems.0.amount'))
  assert.equal(quote.quotedTotalSen, 48000)
})

test('missing labels are marked unclear instead of guessed', () => {
  const quote = extractFields(linesFromText('1. Tukar alternator RM 480.00'))
  assert.equal(quote.workshopName, '')
  assert.ok(quote.unclear.has('workshopName') && quote.unclear.has('vehicle') && quote.unclear.has('total'))
  assert.equal(quote.lineItems[0].amountSen, 48000)
})

test('a wrapped description keeps its own amount', () => {
  const quote = extractFields(linesFromText('1. Tukar engine mounting\n   1 set + upah RM 950.00\n2. Alignment RM 60.00'))
  assert.deepEqual(quote.lineItems.map(item => [item.description, item.amountSen]), [
    ['Tukar engine mounting 1 set + upah', 95000],
    ['Alignment', 6000],
  ])
})
