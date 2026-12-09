import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const db = JSON.parse(readFileSync(new URL('./data/mvpDB.json', import.meta.url), 'utf8'))
const observations = new Map(db.price_observations.map(observation => [observation.obs_id, observation]))
const vehicleIds = new Set(db.vehicles.map(vehicle => vehicle.vehicle_id))
const repairIds = new Set(db.repair_catalog.map(repair => repair.repair_id))

test('every benchmark resolves its vehicles, repair and observations', () => {
  for (const benchmark of db.price_benchmarks) {
    assert.ok(benchmark.vehicle_ids.every(id => vehicleIds.has(id)), `${benchmark.benchmark_id} vehicle`)
    assert.ok(repairIds.has(benchmark.repair_id), `${benchmark.benchmark_id} repair`)
    assert.ok(benchmark.observation_ids.every(id => observations.has(id)), `${benchmark.benchmark_id} observations`)
  }
})

test('every benchmark has at least three observations and a range that matches them', () => {
  for (const benchmark of db.price_benchmarks) {
    assert.ok(benchmark.observation_ids.length >= 3, `${benchmark.benchmark_id} has ${benchmark.observation_ids.length}`)
    const prices = benchmark.observation_ids.map(id => observations.get(id).price_myr)
    assert.ok(Math.abs(Math.min(...prices) - benchmark.ref_low_myr) < 0.01, `${benchmark.benchmark_id} low`)
    assert.ok(Math.abs(Math.max(...prices) - benchmark.ref_high_myr) < 0.01, `${benchmark.benchmark_id} high`)
    assert.ok(benchmark.ref_high_myr > benchmark.ref_low_myr, `${benchmark.benchmark_id} non-zero range`)
  }
})

test('common names are unique so each generation option maps to one vehicle', () => {
  const names = db.vehicles.flatMap(vehicle => vehicle.common_names)
  assert.equal(new Set(names).size, names.length)
})

test('the verdict thresholds are present', () => {
  assert.equal(db.verdict_engine.thresholds.within_upper_multiplier, 1.15)
})
