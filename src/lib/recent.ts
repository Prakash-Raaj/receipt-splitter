export const DEMO_BILL_ID = '52c247d8-1489-43f3-a3a1-af174a07527d'

const KEY = 'tabtap:recent'
export type RecentBill = { id: string; title: string; at: number }

export function getRecent(): RecentBill[] {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? '[]') as RecentBill[]).filter((b) => b.id !== DEMO_BILL_ID)
  } catch {
    return []
  }
}

export function rememberBill(id: string, title: string) {
  const list = [{ id, title, at: Date.now() }, ...getRecent().filter((b) => b.id !== id)].slice(0, 5)
  localStorage.setItem(KEY, JSON.stringify(list))
}
