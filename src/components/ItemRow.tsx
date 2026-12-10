import type { Claim, Item } from '../lib/types'
import { money } from '../lib/format'

type Props = {
  item: Item
  claims: Claim[]
  myId: string | undefined
  onToggle: () => void
}

export default function ItemRow({ item, claims, myId, onToggle }: Props) {
  const mine = claims.some((c) => c.user_id === myId)
  const unclaimed = claims.length === 0
  return (
    <li>
      <button
        onClick={onToggle}
        className={`flex w-full items-start justify-between gap-3 rounded-2xl px-4 py-3 text-left transition active:scale-[0.99] ${
          mine ? 'bg-emerald-50 ring-2 ring-emerald-500'
            : unclaimed && item.price > 0 ? 'bg-amber-50 ring-1 ring-amber-300'
            : 'bg-white ring-1 ring-stone-200'
        }`}
      >
        <div className="min-w-0 flex-1">
          <div className="font-medium">
            {item.qty > 1 && <span className="mr-1 text-stone-400">{item.qty}×</span>}
            {item.name}
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {unclaimed && item.price < 0 ? (
              <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-800">Split across everyone</span>
            ) : unclaimed ? (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">Unclaimed</span>
            ) : (
              claims.map((c) => (
                <span
                  key={c.id}
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                    c.user_id === myId ? 'bg-emerald-600 text-white' : 'bg-stone-200 text-stone-700'
                  }`}
                >
                  {c.user_id === myId ? 'You' : c.display_name || 'Someone'}
                </span>
              ))
            )}
          </div>
        </div>
        <div className="text-right">
          <div className="font-mono font-semibold">{money(item.price)}</div>
          {claims.length > 1 && (
            <div className="text-xs text-stone-500">{money(item.price / claims.length)} each</div>
          )}
        </div>
      </button>
    </li>
  )
}
