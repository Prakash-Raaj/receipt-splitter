import { useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Bill, Item } from '../lib/types'

type Props = { bill: Bill; items: Item[]; onDone: () => void; onChanged: () => void }

const toNum = (s: string) => {
  const n = parseFloat(s)
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0
}

function ItemEditRow({ item, onChanged }: { item: Item; onChanged: () => void }) {
  const [name, setName] = useState(item.name)
  const [price, setPrice] = useState(String(item.price))

  async function save() {
    const patch = { name: name.trim() || 'Item', price: toNum(price) }
    if (patch.name === item.name && patch.price === Number(item.price)) return
    await supabase.from('items').update(patch).eq('id', item.id)
    onChanged()
  }

  return (
    <li className="flex items-center gap-2">
      <input
        className="min-w-0 flex-1 rounded-xl border border-stone-300 px-3 py-2"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={save}
      />
      <input
        className="w-24 rounded-xl border border-stone-300 px-3 py-2 text-right font-mono"
        inputMode="decimal"
        value={price}
        onChange={(e) => setPrice(e.target.value)}
        onBlur={save}
      />
      <button
        aria-label="Delete item"
        className="rounded-xl px-2 py-2 text-stone-400 hover:text-red-600"
        onClick={async () => {
          await supabase.from('items').delete().eq('id', item.id)
          onChanged()
        }}
      >
        ✕
      </button>
    </li>
  )
}

export default function OwnerEditor({ bill, items, onDone, onChanged }: Props) {
  const [tax, setTax] = useState(String(bill.tax))
  const [tip, setTip] = useState(String(bill.tip))

  async function saveTotals() {
    const { data: fresh } = await supabase.from('items').select('price').eq('bill_id', bill.id)
    const subtotal = Math.round((fresh ?? []).reduce((s, i) => s + Number(i.price), 0) * 100) / 100
    await supabase.from('bills').update({ tax: toNum(tax), tip: toNum(tip), subtotal }).eq('id', bill.id)
    onChanged()
  }

  return (
    <div className="space-y-4 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-stone-200">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Edit items</h2>
        <button
          onClick={async () => { await saveTotals(); onDone() }}
          className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
        >
          Done
        </button>
      </div>
      <ul className="space-y-2">
        {items.map((it) => <ItemEditRow key={it.id} item={it} onChanged={onChanged} />)}
      </ul>
      <button
        className="w-full rounded-xl border border-dashed border-stone-300 py-2 text-sm text-stone-600"
        onClick={async () => {
          await supabase.from('items').insert({ bill_id: bill.id, name: 'New item', price: 0 })
          onChanged()
        }}
      >
        + Add item
      </button>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">
          Tax
          <input className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-right font-mono"
            inputMode="decimal" value={tax} onChange={(e) => setTax(e.target.value)} onBlur={saveTotals} />
        </label>
        <label className="text-sm">
          Tip
          <input className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-right font-mono"
            inputMode="decimal" value={tip} onChange={(e) => setTip(e.target.value)} onBlur={saveTotals} />
        </label>
      </div>
      <p className="text-xs text-stone-500">Subtotal is recalculated from item prices when you tap Done.</p>
    </div>
  )
}
