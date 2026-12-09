// Every file the site serves. build.mjs copies these into dist/ and serve.mjs serves them.
const core = name => ({ file: `vendor/tesseract/${name}`, from: `node_modules/tesseract.js-core/${name}`, type: 'text/javascript' })

export const assets = [
  { file: 'index.html', type: 'text/html', route: '/' },
  { file: 'styles.css', type: 'text/css' },
  { file: 'favicon.svg', type: 'image/svg+xml' },
  { file: 'app.mjs', type: 'text/javascript' },
  { file: 'money.mjs', type: 'text/javascript' },
  { file: 'extract.mjs', type: 'text/javascript' },
  { file: 'ocr.mjs', type: 'text/javascript' },
  { file: 'vehicles.mjs', type: 'text/javascript' },
  { file: 'benchmark.mjs', type: 'text/javascript' },
  { file: 'review.mjs', type: 'text/javascript' },
  { file: 'samples.mjs', type: 'text/javascript' },
  { file: 'data/mvpDB.json', type: 'application/json' },
  { file: 'vendor/tesseract/tesseract.esm.min.js', from: 'node_modules/tesseract.js/dist/tesseract.esm.min.js', type: 'text/javascript' },
  { file: 'vendor/tesseract/worker.min.js', from: 'node_modules/tesseract.js/dist/worker.min.js', type: 'text/javascript' },
  core('tesseract-core-lstm.wasm.js'),
  core('tesseract-core-simd-lstm.wasm.js'),
  core('tesseract-core-relaxedsimd-lstm.wasm.js'),
  { file: 'vendor/tesseract/eng.traineddata.gz', from: 'node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', type: 'application/octet-stream' },
  { file: 'vendor/tesseract/msa.traineddata.gz', from: 'node_modules/@tesseract.js-data/msa/4.0.0_best_int/msa.traineddata.gz', type: 'application/octet-stream' },
]
