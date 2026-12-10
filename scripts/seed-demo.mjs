// Seeds a demo bill for judges. Owned by a throwaway anonymous user, so
// visitors can claim items but nobody can edit/delete the bill itself.
// Run: node --env-file=.env.local scripts/seed-demo.mjs
import { createClient } from '@supabase/supabase-js'
const mk = () => createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false } })

const owner = mk()
await owner.auth.signInAnonymously()
const { data: bill, error } = await owner.from('bills').insert({
  title: '🍕 Demo · Friday dinner', subtotal: 112, tax: 9.24, tip: 20, status: 'ready',
}).select().single()
if (error) throw error

const menu = [
  ['Margherita Pizza', 18], ['Truffle Fries', 12], ['Caesar Salad', 14], ['Spicy Rigatoni', 22],
  ['Burrata', 16], ['Tiramisu', 10], ['2× Lemonade', 8], ['Pitcher of Sangria', 12],
]
const { data: items, error: iErr } = await owner.from('items')
  .insert(menu.map(([name, price]) => ({ bill_id: bill.id, name, price }))).select()
if (iErr) throw iErr
const byName = Object.fromEntries(items.map((i) => [i.name, i.id]))

// A few friends already tapped in
const friends = { Maya: ['Margherita Pizza', 'Truffle Fries', 'Pitcher of Sangria'], Leo: ['Spicy Rigatoni', 'Truffle Fries', 'Pitcher of Sangria'], Priya: ['Caesar Salad'] }
for (const [name, picks] of Object.entries(friends)) {
  const c = mk()
  await c.auth.signInAnonymously()
  const { error: cErr } = await c.from('claims').insert(picks.map((p) => ({ bill_id: bill.id, item_id: byName[p], display_name: name })))
  if (cErr) throw cErr
}
console.log(bill.id)
process.exit(0)
