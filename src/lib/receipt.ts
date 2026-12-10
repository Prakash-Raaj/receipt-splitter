import { supabase } from './supabase'

// Kick off AI reading. If the call itself fails (e.g. function not deployed),
// mark the bill failed so the UI doesn't spin forever.
export async function readReceipt(billId: string) {
  const { error } = await supabase.functions.invoke('read-receipt', { body: { bill_id: billId } })
  if (error) {
    let msg = error.message
    try {
      const ctx = (error as { context?: Response }).context
      const body = ctx ? await ctx.json() : null
      if (body?.error) msg = body.error
    } catch { /* ignore */ }
    await supabase.from('bills').update({ status: 'failed', error: msg }).eq('id', billId).eq('status', 'processing')
  }
}
