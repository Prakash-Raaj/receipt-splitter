import { forwardRef, useEffect, useRef, useState } from 'react'
import type { Message } from '../lib/types'

type Props = {
  messages: Message[]
  myId?: string
  typers: string[]
  onSend: (body: string) => Promise<boolean>
  onTyping: () => void
}

const time = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })

const Chat = forwardRef<HTMLElement, Props>(function Chat({ messages, myId, typers, onSend, onTyping }, ref) {
  const [text, setText] = useState('')
  const listRef = useRef<HTMLDivElement>(null)

  // Keep the newest message in view
  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages.length, typers.length])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const body = text.trim()
    if (!body) return
    setText('')
    const ok = await onSend(body)
    if (!ok) setText(body) // give it back so they can retry
  }

  const typingLabel =
    typers.length === 0 ? null
    : typers.length === 1 ? `${typers[0]} is typing…`
    : typers.length === 2 ? `${typers[0]} and ${typers[1]} are typing…`
    : 'Several people are typing…'

  return (
    <section ref={ref} className="mt-8">
      <h2 className="text-lg font-bold">Chat</h2>
      <div className="mt-2 overflow-hidden rounded-3xl bg-white ring-1 ring-stone-200">
        <div ref={listRef} className="max-h-80 min-h-32 space-y-2 overflow-y-auto px-3 py-3">
          {messages.length === 0 && (
            <p className="py-6 text-center text-sm text-stone-400">
              No messages yet. Say “I had half the fries” 🍟
            </p>
          )}
          {messages.map((m, i) => {
            const mine = m.user_id === myId
            const showName = !mine && messages[i - 1]?.user_id !== m.user_id
            const pending = m.id.startsWith('temp-')
            return (
              <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                {showName && <span className="mb-0.5 ml-2 text-xs font-medium text-stone-500">{m.display_name || 'Someone'}</span>}
                <div
                  className={`max-w-[80%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-[15px] ${
                    mine ? 'rounded-br-md bg-emerald-600 text-white' : 'rounded-bl-md bg-stone-100 text-stone-900'
                  } ${pending ? 'opacity-60' : ''}`}
                  title={time(m.created_at)}
                >
                  {m.body}
                </div>
              </div>
            )
          })}
          {typingLabel && <p className="ml-2 text-xs italic text-stone-400">{typingLabel}</p>}
        </div>
        <form onSubmit={submit} className="flex gap-2 border-t border-stone-200 p-2">
          <input
            value={text}
            onChange={(e) => { setText(e.target.value); onTyping() }}
            maxLength={500}
            placeholder="Message everyone on this bill"
            enterKeyHint="send"
            className="min-w-0 flex-1 rounded-xl bg-stone-100 px-3 py-2.5 outline-none focus:ring-2 focus:ring-emerald-300"
          />
          <button
            type="submit"
            disabled={!text.trim()}
            className="rounded-xl bg-emerald-600 px-4 font-semibold text-white disabled:opacity-40"
          >
            Send
          </button>
        </form>
      </div>
    </section>
  )
})

export default Chat
