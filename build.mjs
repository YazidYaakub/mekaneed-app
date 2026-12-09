import { copyFile, mkdir, rm } from 'node:fs/promises'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { assets } from './assets.mjs'

const output = new URL('./dist/', import.meta.url)

await rm(output, { recursive: true, force: true })
await mkdir(output)
for (const asset of assets) {
  const target = fileURLToPath(new URL(asset.file, output))
  await mkdir(dirname(target), { recursive: true })
  try {
    await copyFile(new URL(asset.from ?? asset.file, import.meta.url), target)
  } catch (error) {
    console.error(`Could not copy ${asset.from ?? asset.file}. Run "npm ci" first. ${error.message}`)
    process.exit(1)
  }
}
