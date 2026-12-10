// Verifies schema, RLS, storage and realtime against the real project.
// Run: node --env-file=.env.local scripts/verify-db.mjs
import { createClient } from '@supabase/supabase-js'

const url = process.env.VITE_SUPABASE_URL
const key = process.env.VITE_SUPABASE_ANON_KEY
const mk = () => createClient(url, key, { auth: { persistSession: false } })

let failed = 0
const check = (label, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? '  — ' + extra : ''}`)
  if (!ok) failed++
}

const A = mk(), B = mk()
const { data: a } = await A.auth.signInAnonymously()
const { data: b } = await B.auth.signInAnonymously()
check('two anonymous users signed in', !!a.user && !!b.user)

const { data: bill, error: billErr } = await A.from('bills').insert({ title: 'verify-test' }).select().single()
check('A creates bill (owner defaults to auth.uid)', !billErr && bill?.owner === a.user.id, billErr?.message)
check('bill defaults: status/tax/tip', bill?.status === 'processing' && Number(bill?.tax) === 0 && Number(bill?.tip) === 0)

const { data: item, error: itemErr } = await A.from('items').insert({ bill_id: bill.id, name: 'Burger', price: 12.5 }).select().single()
check('A inserts item on own bill', !itemErr && item?.qty === 1, itemErr?.message)

const { error: bItemErr } = await B.from('items').insert({ bill_id: bill.id, name: 'Hack', price: 1 })
check('B cannot insert item on A\'s bill', !!bItemErr)

const { data: bUpd } = await B.from('bills').update({ tip: 999 }).eq('id', bill.id).select()
check('B cannot update A\'s bill', (bUpd ?? []).length === 0)

const { data: bRead } = await B.from('bills').select('*').eq('id', bill.id)
check('B can read A\'s bill', bRead?.length === 1)

// Realtime: A listens, B claims
let rtEvent = null
const chan = A.channel('verify').on('postgres_changes',
  { event: '*', schema: 'public', table: 'claims', filter: `bill_id=eq.${bill.id}` },
  (p) => { rtEvent = p })
await new Promise((res) => chan.subscribe((s) => s === 'SUBSCRIBED' && res()))
await new Promise((r) => setTimeout(r, 2500)) // server-side postgres_changes needs a moment to go live

const { data: claim, error: claimErr } = await B.from('claims').insert({ item_id: item.id, bill_id: bill.id, display_name: 'Bob' }).select().single()
check('B claims item', !claimErr && claim?.user_id === b.user.id, claimErr?.message)

const { error: dupErr } = await B.from('claims').insert({ item_id: item.id, bill_id: bill.id })
check('duplicate claim rejected (unique)', !!dupErr)

const { error: forgeErr } = await A.from('claims').insert({ item_id: item.id, bill_id: bill.id, user_id: b.user.id })
check('A cannot claim as B', !!forgeErr)

for (let i = 0; i < 60 && !rtEvent; i++) await new Promise((r) => setTimeout(r, 100))
check('A receives realtime INSERT on claims', rtEvent?.eventType === 'INSERT')

const { data: aDel } = await A.from('claims').delete().eq('id', claim.id).select()
check('A cannot delete B\'s claim', (aDel ?? []).length === 0)
const { data: bDel } = await B.from('claims').delete().eq('id', claim.id).select()
check('B deletes own claim', bDel?.length === 1)

// Storage
const path = `${bill.id}.jpg`
const { error: upErr } = await A.storage.from('receipts').upload(path, new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' }))
check('A uploads to receipts', !upErr, upErr?.message)
const { data: dl, error: dlErr } = await B.storage.from('receipts').download(path)
check('B can read receipt', !dlErr && dl?.size === 3, dlErr?.message)
const anon = mk()
const { error: anonDl } = await anon.storage.from('receipts').download(path)
check('signed-out client cannot read receipt (private bucket)', !!anonDl)

// Cleanup
await A.removeChannel(chan)
await A.storage.from('receipts').remove([path])
const { data: gone } = await A.from('bills').delete().eq('id', bill.id).select()
check('cleanup: A deletes bill (cascade)', gone?.length === 1)

console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed')
process.exit(failed ? 1 : 0)
