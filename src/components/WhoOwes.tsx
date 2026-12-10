import { useState } from 'react'
import type { SplitResult } from '../lib/split'
import { money } from '../lib/format'
import AnimatedMoney from './AnimatedMoney'

export default function WhoOwes({ split, myId }: { split: SplitResult; myId?: string }) {
  const [open, setOpen] = useState<string | null>(null)
  const { people, unclaimed, grandTotal } = split
  const claimedTotal = grandTotal - unclaimed.total

  return (
    <section className="mt-6">
      <div className="flex items-baseline justify-between">
        <h2 className="text-lg font-bold">Who owes what</h2>
        <span className="text-xs text-stone-500"><AnimatedMoney value={claimedTotal} /> of {money(grandTotal)} claimed</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-stone-200">
        <div className="h-full bg-emerald-500 transition-all"
          style={{ width: `${grandTotal > 0 ? Math.min(100, (claimedTotal / grandTotal) * 100) : 0}%` }} />
      </div>

      <ul className="mt-3 space-y-2">
        {people.length === 0 && (
          <li className="rounded-2xl bg-white px-4 py-3 text-sm text-stone-500 ring-1 ring-stone-200">
            Nobody has claimed anything yet.
          </li>
        )}
        {people.map((p) => {
          const me = p.userId === myId
          return (
            <li key={p.userId} className={`rounded-2xl px-4 py-3 ring-1 ${me ? 'bg-emerald-50 ring-emerald-300' : 'bg-white ring-stone-200'}`}>
              <button className="flex w-full items-center justify-between" onClick={() => setOpen(open === p.userId ? null : p.userId)}>
                <span className="font-semibold">{me ? `${p.name} (you)` : p.name}</span>
                <AnimatedMoney value={p.total} className="font-mono text-lg font-bold" />
              </button>
              {open === p.userId && (
                <div className="mt-2 space-y-0.5 border-t border-stone-200 pt-2 text-sm text-stone-600">
                  {p.items.map((it, i) => (
                    <div key={i} className="flex justify-between"><span>{it.name}</span><span className="font-mono">{money(it.share)}</span></div>
                  ))}
                  <div className="flex justify-between"><span>Tax</span><span className="font-mono">{money(p.tax)}</span></div>
                  <div className="flex justify-between"><span>Tip</span><span className="font-mono">{money(p.tip)}</span></div>
                </div>
              )}
            </li>
          )
        })}
        {unclaimed.items.length > 0 && (
          <li className="rounded-2xl bg-amber-50 px-4 py-3 ring-1 ring-amber-300">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-amber-900">Unclaimed ({unclaimed.items.length})</span>
              <AnimatedMoney value={unclaimed.total} className="font-mono text-lg font-bold text-amber-900" />
            </div>
            <p className="mt-1 text-sm text-amber-800">{unclaimed.items.map((i) => i.name).join(', ')}</p>
          </li>
        )}
      </ul>
    </section>
  )
}
