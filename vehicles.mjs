// Brand -> Model -> Year -> Generation options, built only from db.vehicles.

const unique = list => [...new Set(list)]

export function brands(db) {
  return unique(db.vehicles.map(vehicle => vehicle.make))
}

export function models(db, brand) {
  return unique(db.vehicles.filter(vehicle => vehicle.make === brand).map(vehicle => vehicle.model))
}

export function years(db, brand, model) {
  const list = new Set()
  for (const vehicle of db.vehicles) {
    if (vehicle.make !== brand || vehicle.model !== model) continue
    for (let year = vehicle.year_start; year <= vehicle.year_end; year++) list.add(year)
  }
  return [...list].sort((a, b) => b - a)
}

export function generations(db, brand, model, year) {
  return db.vehicles
    .filter(vehicle => vehicle.make === brand && vehicle.model === model && vehicle.year_start <= year && year <= vehicle.year_end)
    .flatMap(vehicle => vehicle.common_names.map(name => ({ name, vehicleId: vehicle.vehicle_id })))
}

export function vehicleIdFor(db, { brand, model, year, generation }) {
  if (!brand || !model || !year || !generation) return null
  return generations(db, brand, model, Number(year)).find(option => option.name === generation)?.vehicleId ?? null
}

const normalise = text => String(text ?? '').toLowerCase().replace(/\s+/g, ' ')

// Pre-select dropdown values from the OCR-read vehicle text. Returns {} when nothing matches.
export function matchVehicleText(db, text) {
  const haystack = normalise(text)
  const year = Number(haystack.match(/\b(19|20)\d{2}\b/)?.[0])
  const make = brands(db).find(brand => haystack.includes(brand.toLowerCase()))
  const model = (make ? models(db, make) : unique(db.vehicles.map(vehicle => vehicle.model)))
    .find(name => haystack.includes(name.toLowerCase()))
  if (!make || !model || !year || !years(db, make, model).includes(year)) return {}

  const selection = { brand: make, model, year: String(year), generation: '' }
  const options = generations(db, make, model, year)
  const named = options
    .filter(option => haystack.includes(option.name.toLowerCase()))
    .sort((a, b) => b.name.length - a.name.length)[0]
  if (named) return { ...selection, generation: named.name }

  const engine = haystack.match(/\b(\d\.\d)\b/)?.[1]
  const vehicleIds = unique(options.map(option => option.vehicleId))
  let candidates = vehicleIds
  if (engine && vehicleIds.length > 1) {
    const byEngine = vehicleIds.filter(id => db.vehicles.find(vehicle => vehicle.vehicle_id === id).engine_variants.some(variant => variant.startsWith(`${engine}L`)))
    if (byEngine.length) candidates = byEngine
  }
  if (candidates.length === 1) {
    return { ...selection, generation: options.find(option => option.vehicleId === candidates[0]).name }
  }
  return selection
}
