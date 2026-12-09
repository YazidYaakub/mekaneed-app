// Browser-only OCR. The worker, core and language data are all served from this site (/vendor/tesseract).
const MAX_SIDE = 2000
const BASE = new URL('./vendor/tesseract/', import.meta.url).href.replace(/\/$/, '')

export function imageKind(bytes) {
  const head = Array.from(bytes.slice(0, 8))
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'jpeg'
  if (head.join(',') === '137,80,78,71,13,10,26,10') return 'png'
  return null
}

async function toCanvasBlob(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const context = canvas.getContext('2d')
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close?.()
  return new Promise((resolve, reject) => canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('Could not prepare the image'))), 'image/png'))
}

let workerPromise = null

async function getWorker(onProgress) {
  if (!workerPromise) {
    workerPromise = import('./vendor/tesseract/tesseract.esm.min.js').then(({ default: Tesseract }) =>
      Tesseract.createWorker(['eng', 'msa'], 1, {
        workerPath: `${BASE}/worker.min.js`,
        corePath: BASE,
        langPath: BASE,
        workerBlobURL: false,
        logger: message => onProgress?.(message),
      }))
    workerPromise.catch(() => { workerPromise = null })
  }
  return workerPromise
}

// Returns [{text, confidence}] in reading order. Throws if OCR cannot run.
export async function recogniseQuotation(file, onProgress) {
  const worker = await getWorker(onProgress)
  const image = await toCanvasBlob(file)
  const { data } = await worker.recognize(image, {}, { blocks: true })
  const lines = (data.blocks ?? []).flatMap(block => block.paragraphs.flatMap(paragraph => paragraph.lines))
    .map(line => ({ text: line.text.replace(/\s+/g, ' ').trim(), confidence: line.confidence }))
    .filter(line => line.text)
  if (!lines.length && data.text) return data.text.split(/\r?\n/).map(text => ({ text, confidence: data.confidence })).filter(line => line.text.trim())
  return lines
}
