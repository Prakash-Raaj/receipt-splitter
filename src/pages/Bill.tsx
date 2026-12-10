import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { readReceipt } from '../lib/receipt'
import type { Bill as BillT, Item } from '../lib/types'

const money = (n: number | null | undefined) => `$${Number(n ?? 0).toFixed(2)}`

export default function Bill() {
  const { id } = useParams<{ id: string }>()
  const { user } = useAuth()
  const [bill, setBill] = useState<BillT | null>(null)
  const [items, setItems] = useState<Item[]>([])
  const [imgUrl, setImgUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)

  const load = useCallback(async () => {
    if (!id) return
    const [b, i] = await Promise.all([
      supabase.from('bills').select('*').eq('id', id).maybeSingle(),
      supabase.from('items').select('*').eq('bill_id', id).order('created_at'),
    ])
    if (!b.data) setNotFound(true)
    setBill(b.data as BillT | null)
    setItems((i.data ?? []) as Item[])
    setLoading(false)
  }, [id])

  useEffect(() => {
    if (!id) return
    load()
    const ch = supabase
      .channel(`bill-${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bills', filter: `id=eq.${id}` }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'items', filter: `bill_id=eq.${id}` }, () => load())
      .subscribe((s) => s === 'SUBSCRIBED' && setTimeout(load, 2000)) // catch changes made while subscribing
    return () => { supabase.removeChannel(ch) }
  }, [id, load])

  // Fallback poll while the AI is working, in case a realtime event is missed
  useEffect(() => {
    if (bill?.status !== 'processing') return
    const t = setInterval(load, 4000)
    return () => clearInterval(t)
  }, [bill?.status, load])

  useEffect(() => {
    if (!bill?.image_path) return
    supabase.storage.from('receipts').createSignedUrl(bill.image_path, 3600)
      .then(({ data }) => setImgUrl(data?.signedUrl ?? null))
  }, [bill?.image_path])

  if (loading) return <p className="mt-20 text-center text-stone-500">Loading bill…</p>
  if (notFound || !bill) return <p className="mt-20 text-center text-stone-500">Bill not found.</p>

  const isOwner = user?.id === bill.owner

  return (
    <div className="mt-2">
      <h1 className="text-2xl font-bold">{bill.title ?? 'Bill'}</h1>

      {bill.status === 'processing' && (
        <div className="mt-6 flex flex-col items-center rounded-3xl bg-white p-8 shadow-sm">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-200 border-t-emerald-600" />
          <p className="mt-4 font-semibold">Reading receipt…</p>
          <p className="text-sm text-stone-500">Usually takes 5–15 seconds</p>
        </div>
      )}

      {bill.status === 'failed' && (
        <div className="mt-6 rounded-3xl bg-red-50 p-5 text-red-800">
          <p className="font-semibold">Couldn't read this receipt</p>
          <p className="mt-1 break-words text-sm">{bill.error}</p>
          {isOwner && (
            <button
              onClick={async () => {
                await supabase.from('bills').update({ status: 'processing', error: null }).eq('id', bill.id)
                setBill({ ...bill, status: 'processing', error: null })
                readReceipt(bill.id)
              }}
              className="mt-3 rounded-xl bg-red-600 px-4 py-2 font-semibold text-white"
            >
              Try again
            </button>
          )}
        </div>
      )}

      {bill.status === 'ready' && (
        <div className="mt-4 rounded-3xl bg-white p-2 shadow-sm">
          <ul className="divide-y divide-stone-100">
            {items.map((it) => (
              <li key={it.id} className="flex items-center justify-between px-3 py-3">
                <span>
                  {it.qty > 1 && <span className="mr-1 text-stone-400">{it.qty}×</span>}
                  {it.name}
                </span>
                <span className="font-mono">{money(it.price)}</span>
              </li>
            ))}
          </ul>
          <div className="space-y-1 border-t border-stone-200 px-3 py-3 text-sm">
            <div className="flex justify-between"><span>Subtotal</span><span className="font-mono">{money(bill.subtotal)}</span></div>
            <div className="flex justify-between"><span>Tax</span><span className="font-mono">{money(bill.tax)}</span></div>
            <div className="flex justify-between"><span>Tip</span><span className="font-mono">{money(bill.tip)}</span></div>
            <div className="flex justify-between pt-1 text-base font-bold">
              <span>Total</span>
              <span className="font-mono">{money(Number(bill.subtotal ?? 0) + Number(bill.tax) + Number(bill.tip))}</span>
            </div>
          </div>
        </div>
      )}

      {imgUrl && (
        <details className="mt-4">
          <summary className="cursor-pointer text-sm text-stone-500">View receipt photo</summary>
          <img src={imgUrl} alt="Receipt" className="mt-2 w-full rounded-2xl" />
        </details>
      )}
    </div>
  )
}
