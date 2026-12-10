// read-receipt: download a bill's receipt image, extract items with Gemini
// (Groq vision fallback), write items + totals, set bill status.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { encodeBase64 } from 'jsr:@std/encoding@1/base64'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const PROMPT = `You are reading a photo of a restaurant/store receipt.
Return ONLY JSON with exactly this shape:
{"items":[{"name":string,"price":number,"qty":number}],"subtotal":number,"tax":number,"tip":number}
Rules:
- One entry per purchased line item. "price" is the LINE TOTAL for that row (qty x unit price), not the unit price.
- "qty" defaults to 1 if not shown.
- Do NOT include subtotal, tax, tip, service charge, total, payment, or change lines as items.
- Discounts on a specific item: subtract from that item's price.
- "tax" = total tax (0 if none). "tip" = tip/gratuity/service charge already on the receipt (0 if none).
- "subtotal" = pre-tax, pre-tip subtotal as printed; if not printed, the sum of item prices.
- Numbers only, no currency symbols. Use clean, short item names.`

type Parsed = { items: { name: string; price: number; qty: number }[]; subtotal: number; tax: number; tip: number }

const num = (v: unknown) => {
  const n = typeof v === 'string' ? parseFloat(v.replace(/[^0-9.-]/g, '')) : Number(v)
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0
}

function normalize(raw: unknown): Parsed {
  const r = (raw ?? {}) as Record<string, unknown>
  const items = (Array.isArray(r.items) ? r.items : [])
    .map((it: Record<string, unknown>) => ({
      name: String(it?.name ?? '').trim().slice(0, 80) || 'Item',
      price: num(it?.price),
      qty: Math.max(1, Math.round(num(it?.qty) || 1)),
    }))
    .filter((it) => it.price !== 0)
  if (items.length === 0) throw new Error('No items found on the receipt')
  const sum = Math.round(items.reduce((s, it) => s + it.price, 0) * 100) / 100
  return { items, subtotal: num(r.subtotal) || sum, tax: num(r.tax), tip: num(r.tip) }
}

function parseJsonText(text: string) {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '')
  return JSON.parse(cleaned)
}

async function withGemini(b64: string, mime: string): Promise<Parsed> {
  const key = Deno.env.get('GEMINI_API_KEY')
  const model = Deno.env.get('GEMINI_MODEL')
  if (!key || !model) throw new Error('GEMINI_API_KEY / GEMINI_MODEL not set')
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      contents: [{ parts: [{ text: PROMPT }, { inline_data: { mime_type: mime, data: b64 } }] }],
      generationConfig: {
        temperature: 0,
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            items: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: { name: { type: 'STRING' }, price: { type: 'NUMBER' }, qty: { type: 'INTEGER' } },
                required: ['name', 'price', 'qty'],
              },
            },
            subtotal: { type: 'NUMBER' },
            tax: { type: 'NUMBER' },
            tip: { type: 'NUMBER' },
          },
          required: ['items', 'subtotal', 'tax', 'tip'],
        },
      },
    }),
  })
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`)
  const data = await res.json()
  const text = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? ''
  if (!text) throw new Error('Gemini returned no content')
  return normalize(parseJsonText(text))
}

async function withGroq(b64: string, mime: string): Promise<Parsed> {
  const key = Deno.env.get('GROQ_API_KEY')
  const model = Deno.env.get('GROQ_MODEL')
  if (!key || !model) throw new Error('GROQ_API_KEY / GROQ_MODEL not set')
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      temperature: 0,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: PROMPT },
            { type: 'image_url', image_url: { url: `data:${mime};base64,${b64}` } },
          ],
        },
      ],
    }),
  })
  if (!res.ok) throw new Error(`Groq ${res.status}: ${(await res.text()).slice(0, 300)}`)
  const data = await res.json()
  const text = data?.choices?.[0]?.message?.content ?? ''
  if (!text) throw new Error('Groq returned no content')
  return normalize(parseJsonText(text))
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405)

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

  let billId: string | undefined
  try {
    billId = (await req.json())?.bill_id
  } catch { /* fallthrough */ }
  if (!billId) return json({ error: 'bill_id required' }, 400)

  // Only the bill owner may trigger processing
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  const { data: userData } = await admin.auth.getUser(jwt)
  const { data: bill, error: billErr } = await admin.from('bills').select('*').eq('id', billId).single()
  if (billErr || !bill) return json({ error: 'Bill not found' }, 404)
  if (!userData?.user || userData.user.id !== bill.owner) return json({ error: 'Not your bill' }, 403)
  if (!bill.image_path) return json({ error: 'Bill has no image' }, 400)

  const fail = async (msg: string, status = 500) => {
    console.error('read-receipt failed', billId, msg)
    await admin.from('bills').update({ status: 'failed', error: msg.slice(0, 500) }).eq('id', billId)
    return json({ error: msg }, status)
  }

  try {
    await admin.from('bills').update({ status: 'processing', error: null }).eq('id', billId)

    const { data: file, error: dlErr } = await admin.storage.from('receipts').download(bill.image_path)
    if (dlErr || !file) return await fail(`Could not download image: ${dlErr?.message ?? 'missing'}`)
    const mime = file.type && file.type.startsWith('image/') ? file.type : 'image/jpeg'
    const b64 = encodeBase64(new Uint8Array(await file.arrayBuffer()))

    let parsed: Parsed
    let provider = 'gemini'
    try {
      parsed = await withGemini(b64, mime)
    } catch (gErr) {
      console.warn('Gemini failed, falling back to Groq:', (gErr as Error).message)
      provider = 'groq'
      try {
        parsed = await withGroq(b64, mime)
      } catch (qErr) {
        return await fail(`Couldn't read the receipt. Gemini: ${(gErr as Error).message} | Groq: ${(qErr as Error).message}`)
      }
    }

    // Idempotent: replace any items from a previous attempt
    await admin.from('items').delete().eq('bill_id', billId)
    const { error: insErr } = await admin
      .from('items')
      .insert(parsed.items.map((it) => ({ ...it, bill_id: billId })))
    if (insErr) return await fail(`Could not save items: ${insErr.message}`)

    await admin
      .from('bills')
      .update({ subtotal: parsed.subtotal, tax: parsed.tax, tip: parsed.tip, status: 'ready', error: null })
      .eq('id', billId)

    return json({ ok: true, provider, count: parsed.items.length })
  } catch (e) {
    return await fail((e as Error).message)
  }
})
