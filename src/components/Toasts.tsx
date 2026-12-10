export type Toast = { id: number; text: string; tone?: 'info' | 'success' }

export default function Toasts({ toasts }: { toasts: Toast[] }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-50 flex flex-col items-center gap-2 px-4">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`toast-in max-w-sm rounded-full px-4 py-2 text-sm font-medium shadow-lg ${
            t.tone === 'success' ? 'bg-emerald-600 text-white' : 'bg-stone-900 text-white'
          }`}
        >
          {t.text}
        </div>
      ))}
    </div>
  )
}
