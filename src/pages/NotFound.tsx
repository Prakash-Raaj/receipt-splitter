import { Link } from 'react-router-dom'

export default function NotFound({ message = 'This page doesn’t exist.' }: { message?: string }) {
  return (
    <div className="mt-20 text-center">
      <div className="text-5xl">🧾</div>
      <p className="mt-3 font-semibold">{message}</p>
      <Link to="/" className="mt-5 inline-block rounded-2xl bg-emerald-600 px-5 py-3 font-semibold text-white">
        Start a new bill
      </Link>
    </div>
  )
}
