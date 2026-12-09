import assert from 'node:assert/strict'
import test from 'node:test'
import { formatRM, parseRM } from './money.mjs'

test('parseRM reads RM amounts into sen', () => {
  assert.equal(parseRM('RM 950.00'), 95000)
  assert.equal(parseRM('1,240.5'), 124050)
  assert.equal(parseRM('240'), 24000)
  assert.equal(parseRM(' rm1,000 '), 100000)
})

test('parseRM rejects anything that is not a valid RM value', () => {
  for (const bad of ['', 'abc', '-5', '12.345', '1,23', 'RM', null, undefined]) assert.equal(parseRM(bad), null)
})

test('formatRM adds separators', () => {
  assert.equal(formatRM(95000), 'RM950.00')
  assert.equal(formatRM(124050), 'RM1,240.50')
  assert.equal(formatRM(null), '')
})
