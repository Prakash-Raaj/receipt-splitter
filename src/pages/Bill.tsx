import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { readReceipt } from '../lib/receipt'
import { money } from '../lib/format'
import type { Bill as BillT, Claim, Item } from '../lib/types'
import ItemRow from '../components/ItemRow'
import OwnerEditor from '../components/OwnerEditor'
import WhoOwes from '../components/WhoOwes'
import SharePanel from '../components/SharePanel'
import { computeSplit } from '../lib/split'
import { DEMO_BILL_ID, rememberBill } from '../lib/recent'
import Spinner from '../components/Spinner'
import NotFound from './NotFound'
import PresenceBar from '../components/PresenceBar'
import type { Viewer } from '../components/PresenceBar'
import Toasts from '../components/Toasts'
import type { Toast } from '../components/Toasts'

export default function Bill() {
  const { id } = useParams<{ id: string }>()
  const { user, name } = useAuth()
  const [bill, setBill] = useState<BillT | null>(null)
  const [items, setItems] = useState<Item[]>([])
  const [claims, setClaims] = useState<Claim[]>([])
  const [imgUrl, setImgUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [editing, setEditing] = useState(false)
  const [live, setLive] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [viewers, setViewers] = useState<Viewer[]>([])
  const [toasts, setToasts] = useState<Toast[]>([])
  const channelRef = useRef<RealtimeChannel | null>(null)
  const prevStatus = useRef<string | null>(null)

  const toast = useCallback((text: string, tone: Toast['tone'] = 'info') => {
    const t = { id: Date.now() + Math.random(), text, tone }
    setToasts((ts) => [...ts.slice(-2), t])
    setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== t.id)), 3000)
  }, [])

  const load = useCallback(async () => {
    if (!id) return
    const [b, i, c] = await Promise.all([
      supabase.from('bills').select('*').eq('id', id).maybeSingle(),
      supabase.from('items').select('*').eq('bill_id', id).order('created_at').order('id'),
      supabase.from('claims').select('*').eq('bill_id', id).order('created_at'),
    ])
    const err = b.error ?? i.error ?? c.error
    if (err) {
      setLoadError(err.message)
      setLoading(false)
      return
    }
    setLoadError(null)
    if (!b.data) setNotFound(true)
    else rememberBill(b.data.id, b.data.title ?? 'Bill')
    setBill(b.data as BillT | null)
    setItems((i.data ?? []) as Item[])
    setClaims((c.data ?? []) as Claim[])
    setLoading(false)
  }, [id])

  // One channel per bill: DB changes + presence (who's here) + broadcast (claim toasts)
  const userId = user?.id
  useEffect(() => {
    if (!id || !userId) return
    load()
    const ch = supabase
      .channel(`bill:${id}`, { config: { presence: { key: userId }, broadcast: { self: false } } })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bills', filter: `id=eq.${id}` }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'items', filter: `bill_id=eq.${id}` }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'claims', filter: `bill_id=eq.${id}` }, () => load())
      .on('presence', { event: 'sync' }, () => {
        const state = ch.presenceState<{ name: string }>()
        setViewers(
          Object.entries(state)
            .map(([key, metas]) => ({ userId: key, name: metas[metas.length - 1]?.name || 'Someone' }))
            .sort((a, b) => (a.userId === userId ? -1 : b.userId === userId ? 1 : a.name.localeCompare(b.name))),
        )
      })
      .on('broadcast', { event: 'claim' }, ({ payload }) => {
        const p = payload as { name: string; item: string; action: 'claimed' | 'unclaimed' }
        toast(`${p.name} ${p.action} ${p.item}`)
      })
      .subscribe((s) => {
        setLive(s === 'SUBSCRIBED')
        if (s === 'SUBSCRIBED') setTimeout(load, 2000) // catch changes made while subscribing
      })
    channelRef.current = ch
    return () => {
      channelRef.current = null
      supabase.removeChannel(ch)
    }
  }, [id, userId, load, toast])

  // (Re)announce presence once connected, and whenever my name changes
  useEffect(() => {
    if (live && name) channelRef.current?.track({ name })
  }, [live, name])

  // Everyone on the page sees the AI finish
  useEffect(() => {
    if (!bill) return
    if (prevStatus.current === 'processing' && bill.status === 'ready') toast(`Receipt ready · ${items.length} items`, 'success')
    if (prevStatus.current === 'processing' && bill.status === 'failed') toast('Couldn’t read the receipt')
    prevStatus.current = bill.status
  }, [bill, items.length, toast])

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

  const claimsByItem = useMemo(() => {
    const m = new Map<string, Claim[]>()
    for (const c of claims) m.set(c.item_id, [...(m.get(c.item_id) ?? []), c])
    return m
  }, [claims])

  async function toggle(item: Item) {
    if (!user || !id) return
    const existing = claims.find((c) => c.item_id === item.id && c.user_id === user.id)
    if (existing) {
      setClaims((cs) => cs.filter((c) => c.id !== existing.id)) // optimistic
      const { error } = await supabase.from('claims').delete().eq('id', existing.id)
      if (error) load()
      else channelRef.current?.send({ type: 'broadcast', event: 'claim', payload: { name: name || 'Someone', item: item.name, action: 'unclaimed' } })
    } else {
      const temp: Claim = {
        id: `temp-${item.id}`, item_id: item.id, bill_id: id, user_id: user.id,
        display_name: name, created_at: new Date().toISOString(),
      }
      setClaims((cs) => [...cs, temp])
      const { error } = await supabase.from('claims').insert({ item_id: item.id, bill_id: id, display_name: name })
      if (error) load()
      else channelRef.current?.send({ type: 'broadcast', event: 'claim', payload: { name: name || 'Someone', item: item.name, action: 'claimed' } })
    }
  }

  const split = useMemo(() => (bill ? computeSplit(bill, items, claims) : null), [bill, items, claims])

  if (loading) return <Spinner label="Loading bill…" />
  if (loadError && !bill)
    return (
      <div className="mt-20 text-center">
        <p className="font-semibold">Couldn’t load this bill</p>
        <p className="mt-1 text-sm text-stone-500">{loadError}</p>
        <button onClick={() => { setLoading(true); load() }} className="mt-4 rounded-2xl bg-emerald-600 px-5 py-3 font-semibold text-white">
          Retry
        </button>
      </div>
    )
  if (notFound || !bill) return <NotFound message="We couldn’t find that bill." />

  const isOwner = user?.id === bill.owner
  const total = Number(bill.subtotal ?? 0) + Number(bill.tax) + Number(bill.tip)

  return (
    <div className="mt-2">
      <Toasts toasts={toasts} />
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{bill.title ?? 'Bill'}</h1>
          <p className="flex items-center gap-1.5 text-xs text-stone-500">
            <span className={`h-2 w-2 rounded-full ${live ? 'bg-emerald-500' : 'bg-stone-300'}`} />
            {live ? 'Live' : 'Connecting…'}
          </p>
        </div>
        {isOwner && bill.status === 'ready' && !editing && (
          <button onClick={() => setEditing(true)}
            className="rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium">
            ✏️ Edit
          </button>
        )}
      </div>
      <PresenceBar viewers={viewers} myId={user?.id} />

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

      {bill.status === 'ready' && editing && (
        <div className="mt-4">
          <OwnerEditor bill={bill} items={items} onChanged={load} onDone={() => { setEditing(false); load() }} />
        </div>
      )}

      {bill.id === DEMO_BILL_ID && (
        <div className="mt-3 rounded-2xl bg-sky-50 px-4 py-3 text-sm text-sky-900 ring-1 ring-sky-200">
          👋 <b>Demo bill.</b> Maya, Leo and Priya already tapped in. Tap a few items, then open this link on another phone to watch it sync.
        </div>
      )}

      {bill.status === 'ready' && !editing && (
        <>
          <SharePanel title={bill.title ?? 'Bill'} />
          {items.length === 0 && (
            <div className="mt-4 rounded-2xl bg-white p-6 text-center text-sm text-stone-500 ring-1 ring-stone-200">
              No items on this bill yet.{isOwner && ' Tap ✏️ Edit to add them.'}
            </div>
          )}
          <p className="mt-4 text-sm text-stone-500">Tap everything you had. Shared it? Others tap it too.</p>
          <ul className="mt-3 space-y-2">
            {items.map((it) => (
              <ItemRow key={it.id} item={it} claims={claimsByItem.get(it.id) ?? []}
                myId={user?.id} onToggle={() => toggle(it)} />
            ))}
          </ul>
          <div className="mt-4 space-y-1 rounded-3xl bg-white px-4 py-3 text-sm ring-1 ring-stone-200">
            <div className="flex justify-between"><span>Subtotal</span><span className="font-mono">{money(bill.subtotal)}</span></div>
            <div className="flex justify-between"><span>Tax</span><span className="font-mono">{money(bill.tax)}</span></div>
            <div className="flex justify-between"><span>Tip</span><span className="font-mono">{money(bill.tip)}</span></div>
            <div className="flex justify-between pt-1 text-base font-bold">
              <span>Total</span><span className="font-mono">{money(total)}</span>
            </div>
          </div>
          {split && <WhoOwes split={split} myId={user?.id} />}
        </>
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
