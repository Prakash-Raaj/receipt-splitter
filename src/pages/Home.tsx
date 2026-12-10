import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { compressImage } from '../lib/image'
import { readReceipt } from '../lib/receipt'

export default function Home() {
  const navigate = useNavigate()
  const cameraRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onFile(file: File | undefined) {
    if (!file) return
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
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="mt-6">
      <h1 className="text-3xl font-bold leading-tight">Split the bill in seconds.</h1>
      <p className="mt-2 text-stone-500">Snap the receipt, share a link, everyone taps what they had.</p>

      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden
        onChange={(e) => onFile(e.target.files?.[0])} />
      <input ref={fileRef} type="file" accept="image/*" hidden
        onChange={(e) => onFile(e.target.files?.[0])} />

      <button
        disabled={busy}
        onClick={() => cameraRef.current?.click()}
        className="mt-8 w-full rounded-2xl bg-emerald-600 py-5 text-xl font-semibold text-white shadow-lg active:scale-[0.98] disabled:opacity-50"
      >
        {busy ? 'Uploading…' : '📸 New bill'}
      </button>
      <button
        disabled={busy}
        onClick={() => fileRef.current?.click()}
        className="mt-3 w-full rounded-2xl border border-stone-300 bg-white py-4 text-lg font-medium disabled:opacity-50"
      >
        Choose a photo
      </button>
      {error && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    </div>
  )
}
