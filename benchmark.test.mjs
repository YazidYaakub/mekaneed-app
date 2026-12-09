import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { assessLineItem } from './benchmark.mjs'
import { generations, matchVehicleText, vehicleIdFor } from './vehicles.mjs'

const db = JSON.parse(readFileSync(new URL('./data/mvpDB.json', import.meta.url), 'utf8'))
const assess = (description, amountSen, vehicleId = 'myvi_g2_13') => assessLineItem({ description, amountSen }, vehicleId, db)

test('scenario 1: RM950 engine mounting is above the normal range', () => {
  const verdict = assess('Tukar engine mounting 1 set + upah', 95000)
  assert.equal(verdict.status, 'above')
  assert.equal(verdict.benchmarkId, 'bm_em_g2_bundled_genuine')
  assert.equal(verdict.lowSen, 58000)
  assert.equal(verdict.highSen, 68000)
})

test('scenario 2: RM240 rear absorbers are within the normal range', () => {
  const verdict = assess('Rear absorber APM (New, 1 pair) + installation', 24000, 'myvi_g1_10_13')
  assert.equal(verdict.status, 'within')
  assert.equal(verdict.benchmarkId, 'bm_sa_g1_g2_rear_bundled')
})

test('scenario 3: an unnamed repair cannot be benchmarked', () => {
  const verdict = assess('Repair bawah depan bunyi + barang + upah', 85000, 'myvi_g2_15')
  assert.equal(verdict.status, 'cannot')
  assert.equal(verdict.reason, 'repair-unidentified')
})

test('a corrected amount changes the verdict', () => {
  assert.equal(assess('Tukar engine mounting 1 set + upah', 65000).status, 'within')
  assert.equal(assess('Tukar engine mounting 1 set + upah', 95000).status, 'above')
})

test('the upper limit uses the 1.15 multiplier', () => {
  assert.equal(assess('Tukar engine mounting 1 set + upah', 78200).status, 'within')
  assert.equal(assess('Tukar engine mounting 1 set + upah', 78300).status, 'above')
})

test('every failure path says why', () => {
  assert.equal(assess('Tukar engine mounting 1 set + upah', 95000, null).reason, 'vehicle-missing')
  assert.equal(assess('Tukar engine mounting 1 set + upah', null).reason, 'amount-missing')
  assert.equal(assess('  ', 5000).reason, 'description-missing')
  assert.equal(assess('Upah pasang', 8000).reason, 'repair-must-be-named')
  assert.equal(assess('Tukar absorber + upah', 24000).reason, 'basis-unclear')
  assert.equal(assess('Tukar alternator dan absorber 1 set + upah', 24000).reason, 'repair-ambiguous')
  assert.equal(assess('Absorber mounting 1 set + upah', 24000).reason, 'service-not-covered')
  assertNoDb()
})

function assertNoDb() {
  assert.equal(assessLineItem({ description: 'x', amountSen: 1 }, 'myvi_g2_13', null).reason, 'db-unavailable')
}

test('a labour-only line uses labour benchmarks and does not borrow a repair from another line', () => {
  const verdict = assess('Upah pasang absorber belakang sepasang', 8000)
  assert.equal(verdict.charge, 'labour_only')
  assert.equal(verdict.status, 'within')
  assert.equal(assess('Upah', 8000).reason, 'repair-must-be-named')
})

test('"1 pasang" is read as one pair, not as labour', () => {
  const verdict = assess('Absorber belakang baru 1 pasang', 20000)
  assert.equal(verdict.charge, 'parts_only')
  assert.equal(verdict.status, 'within')
})

test('parts-only lines are only compared with parts-only benchmarks', () => {
  const verdict = assess('Absorber belakang baru sepasang', 20000)
  assert.equal(verdict.charge, 'parts_only')
  assert.match(verdict.benchmarkId, /parts_pair/)
})

test('vehicle dropdowns come only from the database and pre-select from the OCR text', () => {
  assert.deepEqual(matchVehicleText(db, '2014 Perodua Myvi Lagi Best 1.3 Auto'), { brand: 'Perodua', model: 'Myvi', year: '2014', generation: 'Myvi Lagi Best 1.3' })
  assert.equal(vehicleIdFor(db, matchVehicleText(db, '2015 Perodua Myvi Icon 1.5 SE')), 'myvi_g2_15')
  assert.equal(vehicleIdFor(db, matchVehicleText(db, '2010 Perodua Myvi 1.3 Auto')), 'myvi_g1_10_13')
  assert.deepEqual(matchVehicleText(db, 'Toyota Vios 2014'), {})
  assert.deepEqual(matchVehicleText(db, ''), {})
  const names = generations(db, 'Perodua', 'Myvi', 2011).map(option => option.vehicleId)
  assert.ok(names.includes('myvi_g1_10_13') && names.includes('myvi_g2_13'))
  assert.equal(matchVehicleText(db, '2011 Perodua Myvi 1.3').generation, '')
})

test('a named part plus labour is a bundle, not a labour-only line', () => {
  const alternator = assess('Alternator + upah', 50000, 'myvi_g1_10_13')
  assert.equal(alternator.charge, 'parts_and_labour_bundled')
  assert.equal(alternator.benchmarkId, 'bm_alt_g1_g2_13_bundled')
  assert.equal(alternator.status, 'within')
  assert.equal(assess('Alternator + upah', 99000, 'myvi_g1_10_13').status, 'above')
  assert.equal(assess('Absorber belakang sepasang + upah', 24000).charge, 'parts_and_labour_bundled')
})

test('a line that leads with a labour word stays labour only', () => {
  assert.equal(assess('Upah tukar alternator', 12000, 'myvi_g1_10_13').charge, 'labour_only')
  assert.equal(assess('Pasang absorber belakang sepasang', 8000).charge, 'labour_only')
  assert.equal(assess('Upah', 8000).reason, 'repair-must-be-named')
})
