import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { compressImage } from '../lib/image'
import { readReceipt } from '../lib/receipt'
import { DEMO_BILL_ID, getRecent } from '../lib/recent'

const steps = [
  ['📸', 'Snap the receipt', 'AI reads every line, tax and tip.'],
  ['🔗', 'Share the link', 'Text it or show the QR at the table.'],
  ['👆', 'Everyone taps', 'Totals update live on every phone.'],
]

export default function Home() {
  const navigate = useNavigate()
  const cameraRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const recent = getRecent()

  async function onFile(file: File | undefined) {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError('That file isn’t an image. Try a photo of the receipt.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const billId = crypto.randomUUID()
      const path = `${billId}.jpg`
      const blob = await compressImage(file)
      const up = await supabase.storage.from('receipts').upload(path, blob, { contentType: 'image/jpeg' })
      if (up.error) throw up.error
      const ins = await supabase.from('bills').insert({
        id: billId,
        image_path: path,
        title: `Bill · ${new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`,
      })
      if (ins.error) throw ins.error
      void readReceipt(billId) // runs in background; bill page watches status
      navigate(`/bill/${billId}`)
    } catch (e) {
      setError(`Upload failed: ${(e as Error).message}. Check your connection and try again.`)
      setBusy(false)
    } finally {
      if (cameraRef.current) cameraRef.current.value = ''
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <div className="mt-4">
      <h1 className="text-4xl font-black leading-[1.05] tracking-tight">
        Snap. Share.<br /><span className="text-emerald-600">Tap what you had.</span>
      </h1>
      <p className="mt-3 text-lg text-stone-600">
        TabTap reads your receipt with AI and splits it live, tax and tip included.
      </p>

      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden
        onChange={(e) => onFile(e.target.files?.[0])} />
      <input ref={fileRef} type="file" accept="image/*" hidden
        onChange={(e) => onFile(e.target.files?.[0])} />

      <button
        disabled={busy}
        onClick={() => cameraRef.current?.click()}
        className="mt-8 flex w-full items-center justify-center gap-3 rounded-2xl bg-emerald-600 py-5 text-xl font-semibold text-white shadow-lg shadow-emerald-600/20 active:scale-[0.98] disabled:opacity-60"
      >
        {busy ? (
          <><span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" /> Uploading…</>
        ) : '📸 New bill'}
      </button>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <button
          disabled={busy}
          onClick={() => fileRef.current?.click()}
          className="rounded-2xl border border-stone-300 bg-white py-3.5 font-medium disabled:opacity-50"
        >
          Choose photo
        </button>
        <Link
          to={`/bill/${DEMO_BILL_ID}`}
          className="rounded-2xl border border-stone-300 bg-white py-3.5 text-center font-medium"
        >
          Try the demo ✨
        </Link>
      </div>
      {error && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <ol className="mt-10 space-y-3">
        {steps.map(([icon, title, body], i) => (
          <li key={title} className="flex gap-4 rounded-2xl bg-white p-4 ring-1 ring-stone-200">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-2xl">{icon}</div>
            <div>
              <p className="font-semibold"><span className="text-stone-400">{i + 1}.</span> {title}</p>
              <p className="text-sm text-stone-500">{body}</p>
            </div>
          </li>
        ))}
      </ol>

      {recent.length > 0 && (
        <section className="mt-10">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-500">Your recent bills</h2>
          <ul className="mt-2 divide-y divide-stone-200 rounded-2xl bg-white ring-1 ring-stone-200">
            {recent.map((b) => (
              <li key={b.id}>
                <Link to={`/bill/${b.id}`} className="flex justify-between px-4 py-3">
                  <span>{b.title}</span>
                  <span className="text-sm text-stone-400">{new Date(b.at).toLocaleDateString()}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="mt-12 text-center text-xs text-stone-400">No sign-up. Built with Supabase.</p>
    </div>
  )
}
