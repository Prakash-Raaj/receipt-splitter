import { useState } from 'react'
import { useAuth } from '../lib/auth'

export default function NamePrompt() {
  const { setName } = useAuth()
  const [value, setValue] = useState('')
  const [saving, setSaving] = useState(false)

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-4">
      <form
        className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!value.trim()) return
          setSaving(true)
          await setName(value)
          setSaving(false)
        }}
      >
        <h2 className="text-xl font-bold">What should friends call you?</h2>
        <p className="mt-1 text-sm text-stone-500">Shown next to the items you claim.</p>
        <input
          autoFocus
          className="mt-4 w-full rounded-xl border border-stone-300 px-4 py-3 text-lg outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200"
          placeholder="Your name"
          maxLength={30}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <button
          type="submit"
          disabled={!value.trim() || saving}
          className="mt-4 w-full rounded-xl bg-emerald-600 py-3 text-lg font-semibold text-white disabled:opacity-40"
        >
          {saving ? 'Saving…' : 'Continue'}
        </button>
      </form>
    </div>
  )
}
