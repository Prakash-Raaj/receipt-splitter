import { Link, Outlet } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import NamePrompt from './NamePrompt'
import Spinner from './Spinner'

export default function Layout() {
  const { loading, error, name, user } = useAuth()

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col pb-[env(safe-area-inset-bottom)]">
      <header className="flex items-center justify-between px-5 py-4">
        <Link to="/" className="text-2xl font-black tracking-tight">
          Tab<span className="text-emerald-600">Tap</span>
        </Link>
        {name && <span className="rounded-full bg-stone-200 px-3 py-1 text-sm">{name}</span>}
      </header>
      <main className="flex-1 px-5 pb-10">
        {loading ? (
          <Spinner label="Signing you in…" />
        ) : error ? (
          <div className="mt-10 rounded-2xl bg-red-50 p-4 text-red-700">{error}</div>
        ) : (
          <Outlet />
        )}
      </main>
      {!loading && !error && user && !name && <NamePrompt />}
    </div>
  )
}
