import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { assets } from './assets.mjs'

const port = Number(process.argv[2] ?? 4173)
const files = new Map(assets.flatMap(asset => [[`/${asset.file}`, asset], ...(asset.route ? [[asset.route, asset]] : [])]))
const headers = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; img-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
}

const server = createServer(async (request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end()
    return
  }
  const asset = files.get((request.url ?? '').split('?')[0])
  if (!asset) {
    response.writeHead(404).end('Not found')
    return
  }
  try {
    const contents = await readFile(new URL(asset.from ?? asset.file, import.meta.url))
    const type = asset.type.startsWith('text/') || asset.type === 'application/json' ? `${asset.type}; charset=utf-8` : asset.type
    response.writeHead(200, { ...headers, 'Content-Type': type })
    response.end(request.method === 'HEAD' ? undefined : contents)
  } catch {
    response.writeHead(500).end('Could not load the demo file')
  }
})

server.on('error', error => {
  console.error(`Could not start Mekaneed on port ${port}: ${error.message}`)
  process.exitCode = 1
})
server.listen(port, '127.0.0.1', () => {
  console.log(`Mekaneed demo · http://127.0.0.1:${server.address().port}`)
})
