import { useEffect, useRef, useState } from 'react'
import { money } from '../lib/format'

// Tweens between values and flashes when the amount changes.
export default function AnimatedMoney({ value, className = '' }: { value: number; className?: string }) {
  const [display, setDisplay] = useState(value)
  const [flash, setFlash] = useState<'up' | 'down' | null>(null)
  const prev = useRef(value)

  useEffect(() => {
    const from = prev.current
    prev.current = value
    if (from === value) return
    setFlash(value > from ? 'up' : 'down')
    const start = performance.now()
    let raf = 0
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / 450)
      const eased = 1 - Math.pow(1 - k, 3)
      setDisplay(from + (value - from) * eased)
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    const done = setTimeout(() => setFlash(null), 700)
    return () => { cancelAnimationFrame(raf); clearTimeout(done) }
  }, [value])

  return (
    <span
      className={`inline-block rounded-md px-1 transition-colors duration-500 ${
        flash === 'up' ? 'bg-emerald-200 scale-105' : flash === 'down' ? 'bg-amber-200' : 'bg-transparent'
      } ${className}`}
      style={{ transition: 'background-color 500ms, transform 200ms' }}
    >
      {money(display)}
    </span>
  )
}
