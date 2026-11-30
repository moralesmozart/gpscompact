import { zipSync } from 'fflate'
import { PDFDocument } from 'pdf-lib'
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc = workerUrl

export type PackedFile = {
  id: string
  name: string
  before: number
  file: File
}

export type ShrinkStatus = 'kept' | 'shrunk' | 'over' | 'skipped'

export type ShrinkResult = {
  id: string
  name: string
  before: number
  after: number
  status: ShrinkStatus
  blob: Blob
}

const ATTEMPTS = [
  { scale: 1.8, quality: 0.72 },
  { scale: 1.35, quality: 0.58 },
  { scale: 1.05, quality: 0.48 },
  { scale: 0.8, quality: 0.4 },
  { scale: 0.58, quality: 0.34 },
]

const IMAGE = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])

export async function zipResults(results: ShrinkResult[]): Promise<Uint8Array> {
  const used = new Set<string>()
  const files: Record<string, Uint8Array> = {}
  for (const result of results) {
    files[uniqueName(result.name, used)] = new Uint8Array(await result.blob.arrayBuffer())
  }
  return zipSync(files)
}

export async function shrinkFile(file: File, target: number): Promise<Omit<ShrinkResult, 'id'>> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (isPdf(file, bytes)) return shrinkPdf(file, bytes, target)
  if (IMAGE.has(file.type) || /\.(jpe?g|png|webp|gif)$/i.test(file.name)) return shrinkImage(file, bytes, target)
  return { name: file.name, before: file.size, after: file.size, status: file.size <= target ? 'kept' : 'skipped', blob: file }
}

async function shrinkPdf(file: File, bytes: Uint8Array, target: number): Promise<Omit<ShrinkResult, 'id'>> {
  if (file.size <= target) return { name: file.name, before: file.size, after: file.size, status: 'kept', blob: file }
  let best: Blob | null = null
  for (const attempt of ATTEMPTS) {
    const blob = await rebuildPdf(bytes, attempt.scale, attempt.quality)
    if (!best || blob.size < best.size) best = blob
    if (blob.size <= target) return { name: replaceExt(file.name, '.pdf'), before: file.size, after: blob.size, status: 'shrunk', blob }
  }
  if (best && best.size < file.size) {
    return { name: replaceExt(file.name, '.pdf'), before: file.size, after: best.size, status: best.size <= target ? 'shrunk' : 'over', blob: best }
  }
  return { name: file.name, before: file.size, after: file.size, status: 'over', blob: file }
}

async function rebuildPdf(bytes: Uint8Array, scale: number, quality: number) {
  const src = await getDocument({ data: bytes.slice() }).promise
  const out = await PDFDocument.create()
  for (let number = 1; number <= src.numPages; number++) {
    const page = await src.getPage(number)
    const raw = page.getViewport({ scale })
    const edge = Math.max(raw.width, raw.height)
    const limit = edge > 2000 ? 2000 / edge : 1
    const view = limit < 1 ? page.getViewport({ scale: scale * limit }) : raw
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.floor(view.width))
    canvas.height = Math.max(1, Math.floor(view.height))
    await page.render({ canvas, viewport: view }).promise
    const jpeg = new Uint8Array(await (await canvasToBlob(canvas, quality)).arrayBuffer())
    const image = await out.embedJpg(jpeg)
    const actual = scale * limit
    const sheet = out.addPage([view.width / actual, view.height / actual])
    sheet.drawImage(image, { x: 0, y: 0, width: sheet.getWidth(), height: sheet.getHeight() })
  }
  const saved = await out.save()
  return new Blob([saved.buffer.slice(saved.byteOffset, saved.byteOffset + saved.byteLength) as ArrayBuffer], { type: 'application/pdf' })
}

async function shrinkImage(file: File, bytes: Uint8Array, target: number): Promise<Omit<ShrinkResult, 'id'>> {
  if (file.size <= target) return { name: file.name, before: file.size, after: file.size, status: 'kept', blob: file }
  const bitmap = await createImageBitmap(new Blob([bytes.slice()], { type: file.type || 'image/jpeg' }))
  let scale = 1
  let quality = 0.82
  let best: Blob | null = null
  for (let attempt = 0; attempt < 8; attempt++) {
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) break
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(bitmap, 0, 0, width, height)
    const blob = await canvasToBlob(canvas, quality)
    if (!best || blob.size < best.size) best = blob
    if (blob.size <= target) {
      bitmap.close()
      return { name: replaceExt(file.name, '.jpg'), before: file.size, after: blob.size, status: 'shrunk', blob }
    }
    if (quality > 0.4) quality -= 0.1
    else scale *= 0.8
    if (scale < 0.15) break
  }
  bitmap.close()
  if (best && best.size < file.size) {
    return { name: replaceExt(file.name, '.jpg'), before: file.size, after: best.size, status: best.size <= target ? 'shrunk' : 'over', blob: best }
  }
  return { name: file.name, before: file.size, after: file.size, status: 'over', blob: file }
}

function isPdf(file: File, bytes: Uint8Array) {
  const head = String.fromCharCode(...bytes.slice(0, 5))
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf') || head === '%PDF-'
}

function replaceExt(name: string, ext: string) {
  const slash = Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\'))
  const base = slash >= 0 ? name.slice(slash + 1) : name
  const dot = base.lastIndexOf('.')
  return `${dot > 0 ? base.slice(0, dot) : base}${ext}`
}

function uniqueName(name: string, used: Set<string>) {
  const clean = name.replace(/[\\/]/g, '-')
  if (!used.has(clean)) {
    used.add(clean)
    return clean
  }
  const dot = clean.lastIndexOf('.')
  const base = dot > 0 ? clean.slice(0, dot) : clean
  const ext = dot > 0 ? clean.slice(dot) : ''
  let index = 2
  while (used.has(`${base}-${index}${ext}`)) index += 1
  const next = `${base}-${index}${ext}`
  used.add(next)
  return next
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('blob'))), 'image/jpeg', quality)
  })
}

export function formatBytes(size: number) {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`
  const mb = size / (1024 * 1024)
  return `${mb >= 10 ? mb.toFixed(1) : mb.toFixed(2)} MB`
}
