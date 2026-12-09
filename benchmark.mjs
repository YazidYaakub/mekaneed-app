// Compares one quotation line with the reference price database. It never estimates a price:
// any line it cannot match to exactly one benchmark is "cannot" with a reason.

export const STATUS = {
  above: { en: 'Above Normal Range', bm: 'Melebihi Julat Biasa', tone: 'red' },
  within: { en: 'Within Normal Range', bm: 'Dalam Julat Biasa', tone: 'green' },
  cannot: { en: 'Cannot Benchmark Yet', bm: 'Belum Dapat Dibandingkan', tone: 'grey' },
}

export const REASONS = {
  'db-unavailable': 'The reference price data could not be loaded.',
  'vehicle-missing': 'The vehicle is not selected.',
  'amount-missing': 'The amount is missing.',
  'description-missing': 'The description is missing.',
  'repair-unidentified': 'The repair is not identified.',
  'repair-ambiguous': 'More than one repair is named.',
  'repair-must-be-named': 'The repair must be named.',
  'service-not-covered': 'This service is not in the reference data yet.',
  'basis-unclear': 'The quantity or position is not clear.',
  'no-benchmark': 'There is no reference price for this vehicle, repair and charge type.',
  'not-unique': 'More than one reference price fits, so none is used.',
}

const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const phraseHits = (text, phrase) => new RegExp(String.raw`(?<![\p{L}\p{N}])${escape(phrase.toLowerCase())}(?![\p{L}\p{N}])`, 'u').test(text)
const has = (text, words) => words.some(word => phraseHits(text, word))

const PART_WORDS = ['tukar', 'ganti', 'replace', 'replacement', 'change', 'new', 'baru', 'part', 'parts', 'barang', 'alat ganti', 'spare part', 'sparepart', 'genuine', 'original', 'asli', 'aftermarket', 'used', 'terpakai', 'halfcut', 'recond', 'reconditioned', 'supply']
const LABOUR_LEAD = /^\s*(?:upah|labour|labor|workmanship|caj pasang|pasang|pemasangan|install|installation(?: fee| charge)?|service charge)\b/i
const PAIR = ['pair', 'sepasang', 'both', 'kiri kanan', 'kiri & kanan', 'left and right', '2 biji', '2 pcs', '2pcs']
const SINGLE = ['1 biji', '1 pc', '1 pcs', '1pc', 'satu biji', 'piece', 'each', 'sebelah', 'seunit', '1 unit']
const SET4 = ['4 biji', '4 pcs', '4pcs', 'full set', 'set penuh', 'semua', 'all 4']
const FRONT = ['front', 'depan', 'dpn', 'hadapan']
const REAR = ['rear', 'belakang', 'blkg', 'back']
const LEFT = ['lh', 'kiri', 'left']
const RIGHT = ['rh', 'kanan', 'right']

export function normaliseLine(description) {
  // "1 pasang" means one pair in Malay, so it must not count as the labour word "pasang".
  const pairMatch = /(?<![\p{L}\p{N}])(?:\d+|satu|sa)\s*pasang(?![\p{L}\p{N}])/iu.test(description)
  const text = description.toLowerCase().replace(/(?<![\p{L}\p{N}])(?:\d+|satu|sa)\s*pasang(?![\p{L}\p{N}])/giu, ' pair ')
  return { text, pairMatch }
}

function findRepair(text, db) {
  const hits = []
  for (const entry of db.glossary_bm_en) {
    const kind = entry.canonical_repair_id ? 'repair' : entry.ancillary_id ? 'ancillary' : 'labour'
    if (kind === 'labour') continue
    for (const phrase of entry.shorthand) {
      if (phraseHits(text, phrase)) hits.push({ kind, id: entry.canonical_repair_id ?? entry.ancillary_id, length: phrase.length })
    }
  }
  if (!hits.length) return { error: 'repair-unidentified' }
  const longest = Math.max(...hits.map(hit => hit.length))
  const top = hits.filter(hit => hit.length === longest)
  const ids = new Set(hits.filter(hit => hit.kind === 'repair' || top.includes(hit)).map(hit => hit.id))
  // an ancillary phrase such as "absorber mounting" outranks the shorter repair phrase "absorber"
  if (top[0].kind === 'ancillary') return { error: 'service-not-covered' }
  const repairs = new Set(hits.filter(hit => hit.kind === 'repair').map(hit => hit.id))
  if (repairs.size > 1) return { error: 'repair-ambiguous' }
  return { repairId: [...repairs][0] ?? [...ids][0] }
}

// A line that leads with a labour word ("Upah pasang absorber") is labour only. A line that names the
// part or a replacement and also mentions labour ("Alternator + upah") is a bundle. Labour wording with
// no part and no named repair stays labour only, so it needs a repair name before it can be checked.
export function classifyCharge(description, text, repairNamed = false) {
  if (!labourWording(text)) return 'parts_only'
  if (LABOUR_LEAD.test(description)) return 'labour_only'
  return repairNamed || has(text, PART_WORDS) ? 'parts_and_labour_bundled' : 'labour_only'
}

export function labourWording(text) {
  return has(text, ['upah', 'labour', 'labor', 'workmanship', 'caj pasang', 'pasang', 'installation', 'install', 'pemasangan'])
}

function priceBasis(repairId, text, pairMatch, charge) {
  const pair = pairMatch || has(text, PAIR)
  const single = has(text, SINGLE)
  const position = has(text, FRONT) ? 'front' : has(text, REAR) ? 'rear' : null
  let options = []
  if (repairId === 'rep_engine_mounting') {
    if (has(text, ['set', '3 biji', '3 pcs', '3pcs', 'lengkap', 'complete'])) options = ['per_set_3pcs']
    else if (single && has(text, RIGHT)) options = ['per_piece_rh']
    else if (single && has(text, LEFT)) options = ['per_piece_lh']
    else if (single && position === 'rear') options = ['per_piece_rear']
  } else if (repairId === 'rep_shock_absorber') {
    if (has(text, SET4)) options = ['per_set_4pcs']
    else if (pair && position) options = [`per_axle_pair_${position}`]
    else if (single && position === 'front') options = ['per_piece_front', 'per_side_front']
    else if (single && position === 'rear') options = ['per_side_rear']
  } else if (repairId === 'rep_front_lower_arm') {
    if (pair) options = ['per_axle_pair']
    else if (single || has(text, [...LEFT, ...RIGHT, 'side'])) options = ['per_side']
  } else if (repairId === 'rep_steering_rack' || repairId === 'rep_alternator') {
    if (!pair && !has(text, ['2 unit', '2 biji'])) options = ['per_unit']
  }
  return charge === 'parts_and_labour_bundled' ? options.map(option => `${option}_installed`) : options
}

function partGrade(text) {
  if (has(text, ['recond', 'reconditioned', 'rekondisi'])) return 'reconditioned'
  if (has(text, ['used', 'terpakai', 'halfcut', 'half cut', 'second hand'])) return 'used_halfcut_oem'
  if (has(text, ['genuine', 'original', 'asli', 'oem'])) return 'genuine_oem_new'
  if (has(text, ['aftermarket'])) return 'aftermarket_new'
  return null
}

const GRADE_FALLBACK = {
  parts_only: ['aftermarket_new'],
  parts_and_labour_bundled: ['genuine_oem_new', 'aftermarket_new', 'aftermarket_to_original_guide', 'oem_grade_or_oem_tier'],
}
const GRADE_EXPLICIT = {
  aftermarket_new: ['aftermarket_new', 'aftermarket_to_original_guide'],
  genuine_oem_new: ['genuine_oem_new'],
  reconditioned: ['reconditioned', 'used_or_reconditioned'],
  used_halfcut_oem: ['used_halfcut_oem', 'used_or_reconditioned'],
}

const cannot = (reason, extra = {}) => ({ status: 'cannot', reason, reasonText: REASONS[reason], ...extra })

export function assessLineItem(item, vehicleId, db) {
  const description = String(item?.description ?? '').trim()
  if (!db?.price_benchmarks) return cannot('db-unavailable')
  if (!vehicleId) return cannot('vehicle-missing')
  if (!description) return cannot('description-missing')
  if (!Number.isInteger(item.amountSen)) return cannot('amount-missing')

  const { text, pairMatch } = normaliseLine(description)
  const repair = findRepair(text, db)
  const charge = classifyCharge(description, text, !repair.error)
  if (repair.error) {
    return cannot(charge === 'labour_only' && repair.error === 'repair-unidentified' ? 'repair-must-be-named' : repair.error, { charge })
  }
  const bases = priceBasis(repair.repairId, text, pairMatch, charge)
  if (!bases.length) return cannot('basis-unclear', { repairId: repair.repairId, charge })

  const thresholds = db.verdict_engine.thresholds
  const usable = db.price_benchmarks.filter(benchmark =>
    benchmark.mvp_in_scope && !benchmark.stale_gt_24m && benchmark.source_layer !== 'unspecified_gen_fallback' &&
    benchmark.vehicle_ids.includes(vehicleId) && benchmark.repair_id === repair.repairId &&
    benchmark.charge_type === charge && bases.includes(benchmark.price_basis))

  let candidates = usable
  if (charge !== 'labour_only') {
    const explicit = partGrade(text)
    const order = explicit ? [GRADE_EXPLICIT[explicit]] : GRADE_FALLBACK[charge].map(grade => [grade])
    candidates = []
    for (const grades of order) {
      candidates = usable.filter(benchmark => grades.includes(benchmark.part_grade))
      if (candidates.length) break
    }
  }
  if (!candidates.length) return cannot('no-benchmark', { repairId: repair.repairId, charge })
  if (candidates.length > 1) return cannot('not-unique', { repairId: repair.repairId, charge })

  const benchmark = candidates[0]
  // whole-number comparison: amountSen > highSen * multiplier, without float error at the boundary
  const highSen = Math.round(benchmark.ref_high_myr * 100)
  const percent = Math.round(thresholds.within_upper_multiplier * 100)
  const status = item.amountSen * 100 > highSen * percent ? 'above' : 'within'
  return {
    status,
    repairId: repair.repairId,
    charge,
    benchmarkId: benchmark.benchmark_id,
    lowSen: Math.round(benchmark.ref_low_myr * 100),
    highSen: Math.round(benchmark.ref_high_myr * 100),
    amountSen: item.amountSen,
    confidence: benchmark.confidence_tier,
  }
}

export function assessQuote(lineItems, vehicleId, db) {
  return lineItems.map(item => assessLineItem(item, vehicleId, db))
}

export async function loadDatabase(fetchImpl = fetch, url = './data/mvpDB.json') {
  try {
    const response = await fetchImpl(url)
    if (!response.ok) return null
    const data = await response.json()
    return Array.isArray(data?.price_benchmarks) && Array.isArray(data?.vehicles) ? data : null
  } catch {
    return null
  }
}
