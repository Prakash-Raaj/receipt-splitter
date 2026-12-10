export default function Spinner({ label }: { label?: string }) {
  return (
    <div className="mt-20 flex flex-col items-center gap-3 text-stone-500">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-emerald-200 border-t-emerald-600" />
      {label && <p className="text-sm">{label}</p>}
    </div>
  )
}
