import type { Bill, Claim, Item } from './types'

export type PersonTotal = {
  userId: string
  name: string
  items: { name: string; share: number }[]
  subtotal: number // their items after discounts
  tax: number
  tip: number
  total: number
}

export type SplitResult = {
  people: PersonTotal[]
  unclaimed: { items: Item[]; subtotal: number; tax: number; tip: number; total: number }
  netSubtotal: number
  grandTotal: number
}

const r2 = (n: number) => Math.round(n * 100) / 100

/**
 * - Each claimed item's price is split equally among its claimers.
 * - Unclaimed negative lines (bill-wide discounts/comps) are spread across
 *   everyone in proportion to their claimed amount.
 * - Each person's tax/tip = their share / net subtotal × bill tax/tip.
 */
export function computeSplit(bill: Bill, items: Item[], claims: Claim[]): SplitResult {
  const byItem = new Map<string, Claim[]>()
  for (const c of claims) byItem.set(c.item_id, [...(byItem.get(c.item_id) ?? []), c])

  const people = new Map<string, PersonTotal>()
  const person = (c: Claim) => {
    let p = people.get(c.user_id)
    if (!p) {
      p = { userId: c.user_id, name: c.display_name || 'Someone', items: [], subtotal: 0, tax: 0, tip: 0, total: 0 }
      people.set(c.user_id, p)
    }
    return p
  }

  const unclaimedItems: Item[] = []
  let unclaimedPositive = 0
  let floatingDiscount = 0

  for (const it of items) {
    const price = Number(it.price)
    const cs = byItem.get(it.id) ?? []
    if (cs.length === 0) {
      if (price < 0) floatingDiscount += price
      else {
        unclaimedItems.push(it)
        unclaimedPositive += price
      }
      continue
    }
    const share = price / cs.length
    for (const c of cs) {
      const p = person(c)
      p.items.push({ name: it.name, share })
      p.subtotal += share
    }
  }

  // Spread bill-wide discounts proportionally over everything (claimed + unclaimed)
  const claimedBase = [...people.values()].reduce((s, p) => s + Math.max(0, p.subtotal), 0)
  const base = claimedBase + unclaimedPositive
  if (floatingDiscount !== 0 && base > 0) {
    for (const p of people.values()) {
      const d = (Math.max(0, p.subtotal) / base) * floatingDiscount
      if (Math.abs(d) >= 0.005) p.items.push({ name: 'Discount share', share: d })
      p.subtotal += d
    }
    unclaimedPositive += (unclaimedPositive / base) * floatingDiscount
  }

  const netSubtotal = items.reduce((s, it) => s + Number(it.price), 0)
  const tax = Number(bill.tax) || 0
  const tip = Number(bill.tip) || 0
  const frac = (x: number) => (netSubtotal > 0 ? x / netSubtotal : 0)

  const list = [...people.values()].map((p) => {
    const t = frac(p.subtotal) * tax
    const g = frac(p.subtotal) * tip
    return { ...p, subtotal: r2(p.subtotal), tax: r2(t), tip: r2(g), total: r2(p.subtotal + t + g) }
  })
  list.sort((a, b) => b.total - a.total)

  const ut = frac(unclaimedPositive) * tax
  const ug = frac(unclaimedPositive) * tip
  const unclaimedTotal = r2(unclaimedPositive + ut + ug)
  const grandTotal = r2(netSubtotal + tax + tip)

  // Rounding pennies go to the biggest share so everything adds up exactly
  if (list.length) {
    const diff = r2(grandTotal - unclaimedTotal - list.reduce((s, p) => s + p.total, 0))
    if (diff !== 0 && Math.abs(diff) < 0.05) list[0].total = r2(list[0].total + diff)
  }

  return {
    people: list,
    unclaimed: {
      items: unclaimedItems,
      subtotal: r2(unclaimedPositive),
      tax: r2(ut),
      tip: r2(ug),
      total: unclaimedTotal,
    },
    netSubtotal: r2(netSubtotal),
    grandTotal,
  }
}
