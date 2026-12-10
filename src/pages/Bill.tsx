import { useParams } from 'react-router-dom'

export default function Bill() {
  const { id } = useParams()
  return (
    <div className="mt-6">
      <h1 className="text-2xl font-bold">Bill</h1>
      <p className="mt-1 break-all font-mono text-xs text-stone-500">{id}</p>
    </div>
  )
}
