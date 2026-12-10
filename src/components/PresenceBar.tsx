export type Viewer = { userId: string; name: string }

const COLORS = ['bg-rose-500', 'bg-amber-500', 'bg-sky-500', 'bg-violet-500', 'bg-teal-500', 'bg-fuchsia-500', 'bg-lime-600', 'bg-orange-500']
const colorFor = (id: string) => COLORS[[...id].reduce((s, c) => s + c.charCodeAt(0), 0) % COLORS.length]
const initials = (n: string) => n.trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?'

export default function PresenceBar({ viewers, myId }: { viewers: Viewer[]; myId?: string }) {
  if (viewers.length === 0) return null
  const shown = viewers.slice(0, 5)
  const extra = viewers.length - shown.length
  const label = viewers.length === 1 ? 'Just you here' : `${viewers.length} people here`
  return (
    <div className="mt-3 flex items-center gap-2">
      <div className="flex -space-x-2">
        {shown.map((v) => (
          <div
            key={v.userId}
            title={v.userId === myId ? `${v.name} (you)` : v.name}
            className={`presence-pop flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white ring-2 ring-stone-50 ${colorFor(v.userId)}`}
          >
            {initials(v.name)}
          </div>
        ))}
        {extra > 0 && (
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-300 text-xs font-bold ring-2 ring-stone-50">
            +{extra}
          </div>
        )}
      </div>
      <span className="text-sm text-stone-600">{label}</span>
    </div>
  )
}
