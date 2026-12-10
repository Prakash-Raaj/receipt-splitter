export default function Home() {
  return (
    <div className="mt-6">
      <h1 className="text-3xl font-bold leading-tight">Split the bill in seconds.</h1>
      <p className="mt-2 text-stone-500">Snap the receipt, share a link, everyone taps what they had.</p>
      <button
        disabled
        className="mt-8 w-full rounded-2xl bg-emerald-600 py-5 text-xl font-semibold text-white shadow-lg disabled:opacity-50"
      >
        📸 New bill
      </button>
      <p className="mt-2 text-center text-xs text-stone-400">Upload coming in Feature 3</p>
    </div>
  )
}
