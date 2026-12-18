// WhatsApp webhook: https://<app>/api/whatsapp
// GET  = Meta's one-time verification when you register the webhook.
// POST = incoming messages. Each one is matched to a family member by the sender's phone number.
import { handleMessage, textOnlyReply } from './_lib/bot.js'
import { SupabaseStore, supabaseAdmin } from './_lib/store.js'
import { extractMessages, sendText, validSignature } from './_lib/whatsapp.js'

export async function GET(request: Request) {
  const url = new URL(request.url)
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN?.trim()
  if (!verifyToken) {
    console.error('WHATSAPP_VERIFY_TOKEN is not set')
    return new Response('Verify token not configured', { status: 500 })
  }
  const given = url.searchParams.get('hub.verify_token')?.trim()
  if (url.searchParams.get('hub.mode') === 'subscribe' && given === verifyToken) {
    return new Response(url.searchParams.get('hub.challenge') ?? '', { status: 200 })
  }
  console.warn('webhook verification failed: token mismatch')
  return new Response('Forbidden', { status: 403 })
}

export async function POST(request: Request) {
  const appSecret = process.env.WHATSAPP_APP_SECRET
  const raw = await request.text()
  if (!appSecret) console.error('WHATSAPP_APP_SECRET is not set')
  if (!appSecret || !validSignature(raw, request.headers.get('x-hub-signature-256'), appSecret)) {
    console.warn('webhook POST rejected: bad signature (check WHATSAPP_APP_SECRET)')
    return new Response('Invalid signature', { status: 401 })
  }

  let payload: unknown
  try {
    payload = JSON.parse(raw)
  } catch {
    return new Response('Bad JSON', { status: 400 })
  }

  const messages = extractMessages(payload)
  console.log(`webhook POST: ${messages.length} message(s)`)
  logStatuses(payload)
  if (messages.length === 0) return new Response('OK') // delivery/read receipts

  const store = new SupabaseStore(supabaseAdmin())
  const appUrl = process.env.APP_URL ?? new URL(request.url).origin

  for (const msg of messages) {
    try {
      if (!(await store.claimMessage(msg.id))) continue // already handled
      const reply = msg.text
        ? await handleMessage(store, msg.from, msg.text, appUrl)
        : (await store.findMember(msg.from))
          ? textOnlyReply()
          : null
      if (reply) await sendText(msg.from, reply, msg.id)
      console.log('replied to', msg.from.slice(0, 5) + '…', reply ? 'ok' : '(no reply)')
    } catch (err) {
      console.error('whatsapp message failed', msg.id, err)
    }
  }
  // Always 200 so WhatsApp doesn't keep retrying a message we already recorded.
  return new Response('OK')
}

/** Logs delivery statuses from Meta (sent / delivered / read / failed + error reason). */
function logStatuses(payload: unknown) {
  const entries = (payload as { entry?: { changes?: { value?: { statuses?: unknown[] } }[] }[] })?.entry ?? []
  for (const e of entries)
    for (const c of e.changes ?? [])
      for (const st of (c.value?.statuses ?? []) as { status?: string; errors?: unknown }[]) {
        const line = `status: ${st.status}${st.errors ? ' ' + JSON.stringify(st.errors) : ''}`
        if (st.status === 'failed') console.error(line)
        else console.log(line)
      }
}
