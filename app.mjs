import { assessQuote, loadDatabase, STATUS } from './benchmark.mjs'
import { extractFields } from './extract.mjs'
import { formatRM, parseRM, senToInput } from './money.mjs'
import { imageKind, recogniseQuotation } from './ocr.mjs'
import { buildReview, calculatedSum, deleteSavedReview, emptyQuote, formatCopyList, gapFlags, listSavedReviews, redFlagList, saveReview } from './review.mjs'
import { samples } from './samples.mjs'
import { brands, generations, matchVehicleText, models, vehicleIdFor, years } from './vehicles.mjs'

const MAX_PHOTO_BYTES = 10 * 1024 * 1024
const STEP_FOR = { scan: 'scan', scanning: 'scan', verify: 'verify', confirm: 'confirm', review: 'review' }

const state = {
  db: null,
  file: null,
  previewUrl: null,
  source: 'scan',
  quote: emptyQuote(),
  unclear: new Set(),
  scanRun: 0,
  review: null,
  savedEntry: null,
}
state.dbReady = loadDatabase().then(db => { state.db = db })

const $ = (selector, root = document) => root.querySelector(selector)

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag)
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue
    if (key === 'class') node.className = value
    else if (key === 'text') node.textContent = value
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value)
    else if (key in node) node[key] = value
    else node.setAttribute(key, value === true ? '' : value)
  }
  node.append(...children.flat().filter(child => child != null && child !== false))
  return node
}

function storage() {
  try { return window.localStorage } catch { return null }
}

// ---------- screens ----------

function showScreen(name) {
  for (const section of document.querySelectorAll('[data-screen]')) section.hidden = section.dataset.screen !== name
  const order = ['scan', 'verify', 'confirm', 'review']
  const current = order.indexOf(STEP_FOR[name])
  document.querySelectorAll('#steps li').forEach((item, index) => {
    if (index === current) item.setAttribute('aria-current', 'step')
    else item.removeAttribute('aria-current')
    item.classList.toggle('complete', index < current)
  })
  $(`[data-screen="${name}"] h1`)?.focus()
  window.scrollTo(0, 0)
}

// ---------- 1. scan ----------

function setPhotoError(message) {
  const box = $('#photo-error')
  box.textContent = message
  box.hidden = !message
}

function resetPhoto() {
  if (state.previewUrl) URL.revokeObjectURL(state.previewUrl)
  state.file = null
  state.previewUrl = null
  $('#photo-preview').hidden = true
  $('#photo-image').removeAttribute('src')
  for (const input of document.querySelectorAll('input[type="file"]')) input.value = ''
}

async function choosePhoto(file) {
  setPhotoError('')
  if (!file) return
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  if (!imageKind(bytes)) {
    setPhotoError('Only JPEG and PNG photos are supported.')
    return
  }
  if (file.size > MAX_PHOTO_BYTES) {
    setPhotoError('That photo is larger than 10 MB. Try a smaller one.')
    return
  }
  state.scanRun++
  resetPhoto()
  state.file = file
  state.previewUrl = URL.createObjectURL(file)
  // a new photo discards everything read from the old one
  state.source = 'scan'
  state.quote = emptyQuote()
  state.unclear = new Set()
  $('#photo-image').src = state.previewUrl
  $('#photo-preview').hidden = false
}

function renderSamples() {
  $('#sample-list').replaceChildren(...samples.map(sample => el('button', {
    class: 'sample-button', type: 'button', onclick: () => loadSample(sample),
  }, el('strong', { text: sample.title }), el('span', { text: sample.summary }))))
}

async function loadSample(sample) {
  await state.dbReady
  state.scanRun++
  resetPhoto()
  state.source = 'sample'
  loadFields(sample.fields)
  showVerify()
}

function loadFields(fields, unclear = new Set()) {
  state.unclear = new Set([...unclear].filter(key => !key.startsWith('lineItems.')))
  state.quote = {
    ...emptyQuote(),
    workshopName: fields.workshopName,
    vehicleText: fields.vehicleText,
    quotedTotalSen: fields.quotedTotalSen,
    warranty: fields.warranty,
    vehicle: { brand: '', model: '', year: '', generation: '', ...(state.db ? matchVehicleText(state.db, fields.vehicleText) : {}) },
    lineItems: fields.lineItems.map((item, index) => ({
      description: item.description,
      amountSen: item.amountSen,
      unclear: { description: unclear.has(`lineItems.${index}.description`), amount: unclear.has(`lineItems.${index}.amount`) },
    })),
  }
}

function showScanError(message) {
  $('#scanning-card').hidden = true
  $('#scan-error-card').hidden = false
  $('#scan-error').textContent = message
}

async function readPhoto() {
  if (!state.file) {
    showScreen('scan')
    return
  }
  const run = ++state.scanRun
  $('#scanning-card').hidden = false
  $('#scan-error-card').hidden = true
  $('#scan-progress').value = 0
  $('#scan-status').textContent = 'Starting…'
  showScreen('scanning')
  try {
    await state.dbReady
    const lines = await recogniseQuotation(state.file, message => {
      if (run !== state.scanRun) return
      if (typeof message.progress === 'number') $('#scan-progress').value = Math.round(message.progress * 100)
      $('#scan-status').textContent = `${String(message.status ?? 'Working').replace(/^./, letter => letter.toUpperCase())}…`
    })
    if (run !== state.scanRun) return
    if (!lines.length) {
      showScanError('We could not find any readable text in that photo. Try again, or retake it in good light with the whole page in view.')
      return
    }
    const extracted = extractFields(lines)
    state.source = 'scan'
    loadFields(extracted, extracted.unclear)
    showVerify()
  } catch {
    if (run === state.scanRun) showScanError('We could not read that photo. Try again, or retake or replace it.')
  }
}

function renderPast() {
  const entries = listSavedReviews(storage())
  $('#past-empty').hidden = entries.length > 0
  $('#past-list').replaceChildren(...entries.map(entry => {
    const { quote } = entry.review
    const title = quote.workshopName || quote.lineItems[0]?.description || 'Quotation'
    const meta = [formatDate(entry.savedAt), Number.isInteger(quote.quotedTotalSen) ? formatRM(quote.quotedTotalSen) : ''].filter(Boolean).join(' · ')
    return el('li', {},
      el('button', { class: 'past-open', type: 'button', onclick: () => openSaved(entry) }, el('strong', { text: title }), el('span', { text: meta })),
      el('button', { class: 'link-button', type: 'button', 'aria-label': `Delete saved review ${title}`, onclick: () => { deleteSavedReview(storage(), entry.id); renderPast() } }, 'Delete'))
  }))
}

const formatDate = iso => new Date(iso).toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' })

function openSaved(entry) {
  state.review = entry.review
  state.savedEntry = entry
  showReview()
}

// ---------- 2. verify ----------

function showVerify() {
  renderVerify()
  showScreen('verify')
}

function unclearCount() {
  return state.unclear.size + state.quote.lineItems.reduce((sum, item) => sum + Number(Boolean(item.unclear?.description)) + Number(Boolean(item.unclear?.amount)), 0)
}

function renderVerify() {
  const source = $('#verify-source')
  if (state.source === 'sample') {
    source.replaceChildren(el('h2', { text: 'Sample quotation, not scanned' }), el('p', { class: 'hint', text: 'These values come from a demo printout. You can edit any of them.' }))
  } else {
    source.replaceChildren(el('img', { src: state.previewUrl, alt: 'Your quotation photo' }),
      el('button', { class: 'secondary', type: 'button', 'data-action': 'retake' }, 'Retake or replace photo'))
  }
  const notice = $('#unclear-notice')
  const count = unclearCount()
  notice.hidden = count === 0
  notice.textContent = count ? 'Some details could not be read reliably. They are blank and marked below. Check them against the quotation, or retake the photo.' : ''

  const q = state.quote
  const fields = $('#verify-fields')
  fields.replaceChildren(
    textField({ id: 'f-workshop', label: 'Workshop name', value: q.workshopName, unclearKey: 'workshopName', unstatedKey: 'workshopName', set: value => { q.workshopName = value } }),
    textField({ id: 'f-vehicle', label: 'Vehicle as written on the quotation', value: q.vehicleText, unclearKey: 'vehicle', unstatedKey: 'vehicle', set: value => { q.vehicleText = value } }),
    vehicleSelects(),
    el('div', { class: 'items-block' }, el('h2', { text: 'Items and charges' }), el('div', { id: 'items' }),
      el('button', { class: 'secondary small', type: 'button', onclick: () => { q.lineItems.push({ description: '', amountSen: null, unclear: {} }); renderItems() } }, '+ Add an item')),
    amountField({ id: 'f-total', label: 'Quoted total (RM)', sen: q.quotedTotalSen, unclear: state.unclear.has('total'), unstatedKey: 'total', set: sen => { q.quotedTotalSen = sen; state.unclear.delete('total') }, clear: () => state.unclear.delete('total') }),
    el('details', { class: 'optional', open: Boolean(q.labour || q.warranty) },
      el('summary', { text: 'Optional details' }),
      textField({ id: 'f-labour', label: 'Labour (if shown separately)', value: q.labour, unstatedKey: 'labour', set: value => { q.labour = value } }),
      textField({ id: 'f-warranty', label: 'Warranty', value: q.warranty, unstatedKey: 'warranty', set: value => { q.warranty = value } })))
  renderItems()
  setVerifyError('')
}

function setVerifyError(message) {
  const box = $('#verify-error')
  box.textContent = message
  box.hidden = !message
}

function unstatedToggle(key, input) {
  const q = state.quote
  return el('label', { class: 'check-inline' },
    el('input', {
      type: 'checkbox', checked: Boolean(q.unstated[key]),
      onchange: event => {
        q.unstated[key] = event.target.checked
        input.disabled = event.target.checked
        if (event.target.checked) {
          input.value = ''
          input.dispatchEvent(new Event('input'))
          input.closest('.field')?.classList.remove('unclear')
          state.unclear.delete(key === 'vehicle' ? 'vehicle' : key)
        }
      },
    }), ' Not stated on the quotation')
}

function textField({ id, label, value, unclearKey, unstatedKey, set }) {
  const q = state.quote
  const unclear = unclearKey && state.unclear.has(unclearKey)
  const input = el('input', {
    id, type: 'text', value: value ?? '', disabled: Boolean(unstatedKey && q.unstated[unstatedKey]),
    oninput: event => {
      set(event.target.value)
      if (event.target.value.trim() && unclearKey) {
        state.unclear.delete(unclearKey)
        wrap.classList.remove('unclear')
      }
    },
  })
  const wrap = el('div', { class: `field${unclear ? ' unclear' : ''}` },
    el('label', { htmlFor: id, text: label }), input,
    unclearKey && el('p', { class: 'field-hint', text: 'Could not be read. Check it against the quotation.' }),
    unstatedKey && unstatedToggle(unstatedKey, input))
  return wrap
}

function amountField({ id, label, sen, unclear, unstatedKey, set, clear }) {
  let valid = sen
  const message = el('p', { class: 'field-error', role: 'alert', hidden: true })
  const input = el('input', {
    id, type: 'text', inputMode: 'decimal', value: senToInput(sen),
    disabled: Boolean(unstatedKey && state.quote.unstated[unstatedKey]),
    onchange: event => {
      const text = event.target.value.trim()
      if (!text) {
        valid = null
        set(null)
        message.hidden = true
        return
      }
      const parsed = parseRM(text)
      if (parsed === null) {
        message.textContent = 'Enter an amount in RM, like 240 or 1,250.50.'
        message.hidden = false
        event.target.value = senToInput(valid)
        return
      }
      valid = parsed
      set(parsed)
      clear?.()
      wrap.classList.remove('unclear')
      message.hidden = true
      event.target.value = senToInput(parsed)
    },
  })
  const wrap = el('div', { class: `field${unclear ? ' unclear' : ''}` },
    el('label', { htmlFor: id, text: label }), input,
    unclear && el('p', { class: 'field-hint', text: 'Could not be read. Check it against the quotation.' }), message,
    unstatedKey && unstatedToggle(unstatedKey, input))
  return wrap
}

function renderItems() {
  const q = state.quote
  $('#items').replaceChildren(...q.lineItems.map((item, index) => {
    item.unclear ??= {}
    const description = el('input', {
      id: `item-${index}-description`, type: 'text', value: item.description,
      oninput: event => {
        item.description = event.target.value
        if (event.target.value.trim()) { item.unclear.description = false; descriptionWrap.classList.remove('unclear') }
      },
    })
    const descriptionWrap = el('div', { class: `field${item.unclear.description ? ' unclear' : ''}` },
      el('label', { htmlFor: description.id, text: 'Description' }), description,
      item.unclear.description && el('p', { class: 'field-hint', text: 'Could not be read. Check it against the quotation.' }))
    const amount = amountField({
      id: `item-${index}-amount`, label: 'Amount (RM)', sen: item.amountSen, unclear: item.unclear.amount,
      set: sen => { item.amountSen = sen; if (sen !== null) item.unclear.amount = false },
    })
    return el('fieldset', { class: 'item' },
      el('legend', { text: `Item ${index + 1}` }), descriptionWrap, amount,
      el('button', { class: 'link-button', type: 'button', 'aria-label': `Remove item ${index + 1}`, onclick: () => { q.lineItems.splice(index, 1); renderItems() } }, 'Remove'))
  }))
}

function vehicleSelects() {
  const q = state.quote
  const defs = [['brand', 'Brand'], ['model', 'Model'], ['year', 'Year'], ['generation', 'Generation']]
  const selects = {}
  const optionsFor = key => {
    const db = state.db
    const v = q.vehicle
    if (!db) return []
    if (key === 'brand') return brands(db)
    if (key === 'model') return v.brand ? models(db, v.brand) : []
    if (key === 'year') return v.model ? years(db, v.brand, v.model).map(String) : []
    return v.year ? generations(db, v.brand, v.model, Number(v.year)).map(option => option.name) : []
  }
  const refresh = () => {
    defs.forEach(([key, label], index) => {
      const options = optionsFor(key)
      const select = selects[key]
      select.replaceChildren(el('option', { value: '', text: `Select ${label.toLowerCase()}` }), ...options.map(option => el('option', { value: option, text: option })))
      select.value = options.includes(q.vehicle[key]) ? q.vehicle[key] : ''
      select.disabled = !options.length || (index > 0 && !q.vehicle[defs[index - 1][0]])
    })
  }
  const wrap = el('fieldset', { class: 'vehicle-selects' }, el('legend', { text: 'Vehicle for the price check' }))
  defs.forEach(([key, label], index) => {
    selects[key] = el('select', {
      id: `f-${key}`,
      onchange: event => {
        q.vehicle[key] = event.target.value
        for (const [later] of defs.slice(index + 1)) q.vehicle[later] = ''
        refresh()
      },
    })
    wrap.append(el('div', { class: 'field' }, el('label', { htmlFor: `f-${key}`, text: label }), selects[key]))
  })
  if (!state.db) wrap.append(el('p', { class: 'field-hint', text: 'The reference vehicle list could not be loaded, so prices cannot be checked yet.' }))
  refresh()
  return wrap
}

function cleanQuote() {
  const q = state.quote
  return {
    ...q,
    workshopName: q.workshopName.trim(),
    vehicleText: q.vehicleText.trim(),
    labour: q.labour.trim(),
    warranty: q.warranty.trim(),
    vehicle: { ...q.vehicle },
    unstated: { ...q.unstated },
    lineItems: q.lineItems
      .map(item => ({ description: item.description.trim(), amountSen: item.amountSen }))
      .filter(item => item.description || item.amountSen !== null),
  }
}

// ---------- 3. confirm ----------

function submitVerify(event) {
  event.preventDefault()
  if (!cleanQuote().lineItems.length) {
    setVerifyError('Add at least one item from the quotation to continue.')
    return
  }
  renderConfirm()
  showScreen('confirm')
}

function describe(value, unstated) {
  return value || (unstated ? 'Not stated on the quotation' : 'Blank')
}

function renderConfirm() {
  const quote = cleanQuote()
  const vehicleId = state.db ? vehicleIdFor(state.db, quote.vehicle) : null
  const sum = calculatedSum(quote)
  const vehicle = vehicleId ? `${quote.vehicle.year} ${quote.vehicle.brand} ${quote.vehicle.generation}` : 'Not selected'
  const row = (term, value) => [el('dt', { text: term }), el('dd', { text: value })]
  const flags = gapFlags(quote, vehicleId)
  $('#confirm-summary').replaceChildren(
    el('dl', { class: 'summary' },
      ...row('Workshop', describe(quote.workshopName, quote.unstated.workshopName)),
      ...row('Vehicle on quotation', describe(quote.vehicleText, quote.unstated.vehicle)),
      ...row('Vehicle for price check', vehicle),
      ...row('Items', ''),
      ...quote.lineItems.flatMap((item, index) => row(`${index + 1}. ${item.description || 'No description'}`, Number.isInteger(item.amountSen) ? formatRM(item.amountSen) : 'No amount')),
      ...row('Quoted total', Number.isInteger(quote.quotedTotalSen) ? formatRM(quote.quotedTotalSen) : describe('', quote.unstated.total)),
      ...(sum !== null ? row('Items add up to', formatRM(sum)) : []),
      ...row('Warranty', describe(quote.warranty, quote.unstated.warranty)),
      ...(quote.labour ? row('Labour', quote.labour) : [])),
    flags.length && el('div', { class: 'notice' }, el('strong', { text: 'These will be flagged in the review:' }), el('ul', {}, ...flags.map(flag => el('li', { text: flag.text })))))
}

function confirmQuote() {
  const quote = cleanQuote()
  const vehicleId = state.db ? vehicleIdFor(state.db, quote.vehicle) : null
  state.review = buildReview(quote, assessQuote(quote.lineItems, vehicleId, state.db), vehicleId)
  state.savedEntry = null
  showReview()
}

// ---------- 4. review ----------

function showReview() {
  const { review } = state
  const { quote } = review
  const saved = state.savedEntry
  $('#review-subtitle').textContent = [saved ? `Saved ${formatDate(saved.savedAt)}` : '', quote.workshopName, quote.vehicle?.generation ? `${quote.vehicle.year} ${quote.vehicle.generation}` : quote.vehicleText].filter(Boolean).join(' · ')
  $('#save-button').hidden = Boolean(saved)
  $('#review-status').textContent = ''

  const items = review.verdicts.map((verdict, index) => {
    const item = quote.lineItems[index]
    const status = STATUS[verdict.status]
    return el('article', { class: `card verdict ${status.tone}` },
      el('div', { class: 'verdict-top' },
        el('h2', { text: item.description || `Item ${index + 1}` }),
        el('strong', { class: 'amount', text: Number.isInteger(item.amountSen) ? formatRM(item.amountSen) : 'No amount' })),
      el('p', { class: `chip ${status.tone}` }, `${status.en} · ${status.bm}`),
      verdict.status === 'cannot'
        ? el('p', { class: 'detail', text: verdict.reasonText })
        : el('p', { class: 'detail', text: `Typical range for this vehicle and repair: ${formatRM(verdict.lowSen)}–${formatRM(verdict.highSen)}` }))
  })
  const flags = redFlagList(review)
  const total = Number.isInteger(quote.quotedTotalSen) ? formatRM(quote.quotedTotalSen) : 'Not stated'
  $('#review-body').replaceChildren(
    ...items,
    el('section', { class: 'card' }, el('h2', { text: 'Quoted total' }),
      el('p', { class: 'total', text: total }),
      review.calculatedSumSen !== null && review.calculatedSumSen !== quote.quotedTotalSen && el('p', { class: 'detail', text: `Items add up to ${formatRM(review.calculatedSumSen)}.` })),
    el('section', { class: 'card' }, el('h2', { text: 'Red flags' }),
      flags.length ? el('ul', { class: 'flags' }, ...flags.map(line => el('li', { text: line }))) : el('p', { text: 'No red flags found against the reference prices.' })),
    el('section', { class: 'card' }, el('h2', { text: 'Questions to ask the workshop' }),
      el('ol', { class: 'questions' }, ...review.questions.map(question => el('li', {}, el('p', { text: question.en }), el('p', { class: 'bm', lang: 'ms', text: question.bm }))))),
    el('section', { class: 'notes' }, ...review.notes.map(note => el('p', { text: note }))))
  showScreen('review')
}

async function copyReview() {
  const text = formatCopyList(state.review)
  const status = $('#review-status')
  try {
    await navigator.clipboard.writeText(text)
    status.textContent = 'Copied. You can paste it into a message to the workshop.'
  } catch {
    const area = el('textarea', { value: text, 'aria-hidden': 'true', style: 'position:fixed;opacity:0' })
    document.body.append(area)
    area.select()
    const done = document.execCommand?.('copy')
    area.remove()
    status.textContent = done ? 'Copied. You can paste it into a message to the workshop.' : 'Could not copy automatically. Select the red flags and questions above and copy them.'
  }
}

function saveCurrent() {
  const result = saveReview(storage(), state.review)
  $('#review-status').textContent = result.ok ? 'Saved on this device only.' : 'The review could not be saved here. You can still copy it.'
  if (result.ok) renderPast()
}

function restart() {
  state.scanRun++
  resetPhoto()
  setPhotoError('')
  state.source = 'scan'
  state.quote = emptyQuote()
  state.unclear = new Set()
  state.review = null
  state.savedEntry = null
  renderPast()
  showScreen('scan')
}

// ---------- wiring ----------

const actions = {
  'read-photo': readPhoto,
  retake: () => showScreen('scan'),
  restart,
  edit: () => showScreen('verify'),
  confirm: confirmQuote,
  copy: copyReview,
  save: saveCurrent,
}

document.addEventListener('click', event => {
  const target = event.target.closest('[data-action]')
  if (target) actions[target.dataset.action]?.()
})
for (const input of document.querySelectorAll('input[type="file"]')) input.addEventListener('change', () => choosePhoto(input.files[0]))
$('#verify-form').addEventListener('submit', submitVerify)

renderSamples()
renderPast()
showScreen('scan')
