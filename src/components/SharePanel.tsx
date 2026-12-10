import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

export default function SharePanel({ title }: { title: string }) {
  // Share the public production address, not whatever (possibly protected
  // preview) URL this tab happens to be on. Falls back to the current origin.
  const base = ((import.meta.env.VITE_PUBLIC_URL as string | undefined) || window.location.origin).replace(/\/+$/, '')
  const url = `${base}${window.location.pathname}`
  const [qr, setQr] = useState<string | null>(null)
  const [showQr, setShowQr] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    QRCode.toDataURL(url, { margin: 1, width: 480 }).then(setQr).catch(() => setQr(null))
  }, [url])

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title: `TabTap · ${title}`, text: 'Tap what you had 👇', url })
        return
      } catch (e) {
        if ((e as Error).name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      window.prompt('Copy this link', url)
      return
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <>
      <div className="mt-4 flex gap-2">
        <button onClick={share} className="flex-1 rounded-2xl bg-emerald-600 py-3 font-semibold text-white active:scale-[0.98]">
          {copied ? '✓ Link copied' : '🔗 Share link'}
        </button>
        <button onClick={() => setShowQr(true)} className="rounded-2xl border border-stone-300 bg-white px-5 py-3 font-semibold">
          QR
        </button>
      </div>
      {showQr && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-6" onClick={() => setShowQr(false)}>
          <div className="w-full max-w-xs rounded-3xl bg-white p-5 text-center" onClick={(e) => e.stopPropagation()}>
            <p className="font-semibold">Scan to join this bill</p>
            {qr ? <img src={qr} alt="QR code for bill link" className="mx-auto mt-3 w-full" /> : <p className="mt-3 text-sm">Generating…</p>}
            <button onClick={() => setShowQr(false)} className="mt-3 w-full rounded-xl bg-stone-100 py-2 font-medium">Close</button>
          </div>
        </div>
      )}
    </>
  )
}
