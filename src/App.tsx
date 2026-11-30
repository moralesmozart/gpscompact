import { useEffect, useRef, useState } from 'react'
import { Download, FolderOpen } from 'lucide-react'
import { formatBytes, shrinkFile, zipResults, type ShrinkResult } from './compact/engine'
import { LangSwitch } from './components/LangSwitch'
import { Logo } from './components/Logo'
import { fill, useI18n, type Copy } from './i18n'

const PRESETS = [2, 5, 10]

type Incoming = { id: string; name: string; size: number; file: File }

export default function App() {
  const { t } = useI18n()
  const [files, setFiles] = useState<Incoming[]>([])
  const [results, setResults] = useState<ShrinkResult[] | null>(null)
  const [target, setTarget] = useState(5)
  const [custom, setCustom] = useState(false)
  const [zip, setZip] = useState(true)
  const [over, setOver] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const folderRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    folderRef.current?.setAttribute('webkitdirectory', '')
    folderRef.current?.setAttribute('directory', '')
  }, [])

  const addFiles = (list: File[]) => {
    if (!list.length) return
    setResults(null)
    setError('')
    setFiles((current) => [
      ...current,
      ...list.map((file) => ({
        id: crypto.randomUUID(),
        name: file.webkitRelativePath || file.name,
        size: file.size,
        file,
      })),
    ])
  }

  const run = async () => {
    if (!files.length) return
    setBusy(true)
    setError('')
    const limit = Math.max(0.2, target) * 1024 * 1024
    const done: ShrinkResult[] = []
    for (const item of files) {
      try {
        const result = await shrinkFile(item.file, limit)
        done.push({ ...result, id: item.id })
      } catch {
        setError(fill(t.readError, { name: item.name }))
        done.push({ id: item.id, name: item.file.name, before: item.size, after: item.size, status: 'skipped', blob: item.file })
      }
    }
    setResults(done)
    setBusy(false)
  }

  const downloadAll = async () => {
    if (!results?.length) return
    const bytes = await zipResults(results)
    save(new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], { type: 'application/zip' }), t.zipName)
  }

  return (
    <div
      className="flex h-full flex-col overflow-hidden"
      onDragOver={(event) => {
        event.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault()
        setOver(false)
        if (event.dataTransfer.files?.length) addFiles([...event.dataTransfer.files])
      }}
    >
      <header className="flex items-center justify-between gap-3 px-5 py-4">
        <Logo />
        <div className="flex items-center gap-2">
          {files.length > 0 && (
            <button type="button" onClick={() => { setFiles([]); setResults(null) }} className="btn-ghost px-3 py-2 text-sm">
              {t.fresh}
            </button>
          )}
          <LangSwitch />
        </div>
      </header>

      {files.length === 0 ? (
        <div className="grid flex-1 place-items-center px-4 pb-8">
          <div className={`w-full max-w-xl rounded-4xl border-2 border-dashed px-8 py-16 text-center ${over ? 'border-mata-500 bg-mata-50' : 'border-areia-200 bg-areia-100'}`}>
            <h1 className="font-display text-4xl font-extrabold">{t.headline}</h1>
            <p className="mx-auto mt-2 max-w-md text-base text-ink-soft">{t.sub}</p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button type="button" className="btn-primary" onClick={() => fileRef.current?.click()}>{t.choose}</button>
              <button type="button" className="btn-ghost" onClick={() => folderRef.current?.click()}>
                <FolderOpen className="h-5 w-5" /> {t.folder}
              </button>
            </div>
            <p className="mt-4 text-sm font-bold text-ink-mute">{t.drop}</p>
          </div>
        </div>
      ) : (
        <div className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col gap-4 overflow-auto px-4 pb-6 lg:flex-row">
          <section className="min-w-0 rounded-4xl border-2 border-areia-200 bg-white p-4 shadow-card md:flex-1">
            <ul className="space-y-2">
              {(results ?? files.map((file) => ({ id: file.id, name: file.name, before: file.size, after: file.size, status: 'kept' as const, blob: file.file }))).map((item) => (
                <li key={item.id} className="flex items-center gap-3 rounded-2xl bg-areia-50 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-extrabold">{item.name}</p>
                    <p className="text-xs font-bold text-ink-mute">
                      {results ? `${formatBytes(item.before)} → ${formatBytes(item.after)}` : formatBytes(item.before)}
                    </p>
                  </div>
                  {results && <Status status={item.status} t={t} />}
                  {results && (
                    <button type="button" className="btn-ghost px-3 py-2 text-sm" onClick={() => save(item.blob, item.name)}>
                      <Download className="h-4 w-4" /> {t.download}
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {error && <p className="mt-3 text-sm font-extrabold text-coral-500">{error}</p>}
          </section>
          <aside className="w-full shrink-0 rounded-4xl border-2 border-areia-200 bg-white p-4 shadow-card lg:w-80">
            <p className="text-sm font-extrabold text-ink-soft">{t.target}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {PRESETS.map((mb) => (
                <button
                  key={mb}
                  type="button"
                  onClick={() => { setCustom(false); setTarget(mb) }}
                  className={`rounded-full px-4 py-1.5 text-sm font-extrabold ${!custom && target === mb ? 'bg-ink text-white' : 'bg-areia-100 text-ink-soft'}`}
                >
                  {mb} MB
                </button>
              ))}
              <button
                type="button"
                onClick={() => setCustom(true)}
                className={`rounded-full px-4 py-1.5 text-sm font-extrabold ${custom ? 'bg-ink text-white' : 'bg-areia-100 text-ink-soft'}`}
              >
                {t.custom}
              </button>
            </div>
            {custom && (
              <label className="mt-3 block text-sm font-extrabold text-ink-soft">
                MB
                <input
                  type="number"
                  min={0.2}
                  step={0.1}
                  value={target}
                  onChange={(event) => setTarget(Number(event.target.value))}
                  className="mt-1 w-full rounded-2xl border-2 border-areia-200 bg-areia-50 px-3 py-2 text-ink"
                />
              </label>
            )}
            <label className="mt-4 flex items-center gap-2 text-sm font-extrabold">
              <input type="checkbox" checked={zip} onChange={(event) => setZip(event.target.checked)} className="h-4 w-4 accent-mata-600" />
              {t.zip}
            </label>
            <p className="mt-3 text-xs font-bold leading-relaxed text-ink-mute">{t.note}</p>
            <button type="button" disabled={busy} onClick={() => void run()} className="btn-primary mt-4 w-full">
              {busy ? t.running : t.run}
            </button>
            {results && zip && (
              <button type="button" onClick={() => void downloadAll()} className="btn-ghost mt-3 w-full">
                <Download className="h-4 w-4" /> {t.downloadZip}
              </button>
            )}
            <div className="mt-3 flex gap-2">
              <button type="button" className="btn-ghost flex-1 px-3 py-2 text-sm" onClick={() => fileRef.current?.click()}>{t.choose}</button>
              <button type="button" className="btn-ghost flex-1 px-3 py-2 text-sm" onClick={() => folderRef.current?.click()}>{t.folder}</button>
            </div>
          </aside>
        </div>
      )}

      <input
        ref={fileRef}
        hidden
        type="file"
        multiple
        onChange={(event) => {
          addFiles([...(event.target.files ?? [])])
          event.target.value = ''
        }}
      />
      <input
        ref={folderRef}
        hidden
        type="file"
        multiple
        onChange={(event) => {
          addFiles([...(event.target.files ?? [])])
          event.target.value = ''
        }}
      />
    </div>
  )
}

function Status({ status, t }: { status: ShrinkResult['status']; t: Copy }) {
  const label = { kept: t.kept, shrunk: t.shrunk, over: t.over, skipped: t.skipped }[status]
  const tone = status === 'shrunk' ? 'bg-mata-50 text-mata-700' : status === 'over' || status === 'skipped' ? 'bg-coral-100 text-coral-500' : 'bg-areia-100 text-ink-soft'
  return <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-extrabold ${tone}`}>{label}</span>
}

function save(blob: Blob, name: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name.split(/[\\/]/).pop() || name
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1500)
}
