// Talking to Meta's WhatsApp Cloud API.
import { createHmac, timingSafeEqual } from 'node:crypto'

const GRAPH = 'https://graph.facebook.com/v21.0'

/** Checks Meta's X-Hub-Signature-256 header against the raw request body. */
export function validSignature(rawBody: string, header: string | null, appSecret: string): boolean {
  if (!header?.startsWith('sha256=')) return false
  const expected = createHmac('sha256', appSecret).update(rawBody, 'utf8').digest()
  const given = Buffer.from(header.slice(7), 'hex')
  return given.length === expected.length && timingSafeEqual(given, expected)
}

export type IncomingMessage = { id: string; from: string; type: string; text: string | null }

/** Pulls the user messages out of a webhook payload (ignores delivery/read receipts). */
export function extractMessages(payload: unknown): IncomingMessage[] {
  const out: IncomingMessage[] = []
  const entries = (payload as { entry?: unknown[] })?.entry ?? []
  for (const entry of entries as { changes?: { value?: { messages?: unknown[] } }[] }[]) {
    for (const change of entry.changes ?? []) {
      for (const m of (change.value?.messages ?? []) as Record<string, any>[]) {
        let text: string | null = null
        if (m.type === 'text') text = m.text?.body ?? null
        else if (m.type === 'button') text = m.button?.text ?? null
        else if (m.type === 'interactive') text = m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? null
        out.push({ id: String(m.id), from: String(m.from), type: String(m.type), text })
      }
    }
  }
  return out
}

export async function sendText(to: string, body: string, replyTo?: string) {
  const token = process.env.WHATSAPP_TOKEN
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID
  if (!token || !phoneId) throw new Error('WHATSAPP_TOKEN / WHATSAPP_PHONE_NUMBER_ID are not set')
  const res = await fetch(`${GRAPH}/${phoneId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'text',
      text: { body, preview_url: false },
      ...(replyTo ? { context: { message_id: replyTo } } : {}),
    }),
  })
  if (!res.ok) throw new Error(`WhatsApp send failed: ${res.status} ${await res.text()}`)
}
