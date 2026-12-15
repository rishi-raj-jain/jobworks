/**
 * Point your form's webhook at Trigger.dev:
 *
 *   npm run connect-webhook
 *
 * It needs TYPEFORM_WEBHOOK_URL and TYPEFORM_WEBHOOK_SECRET (see the README), and
 * a Typeform token with the webhooks:write scope. Running it again updates the webhook.
 */
import { requireEnv } from '../src/lib/env'

const response = await fetch(`https://api.typeform.com/forms/${requireEnv('TYPEFORM_FORM_ID')}/webhooks/jobworks`, {
  method: 'PUT',
  headers: { Authorization: `Bearer ${requireEnv('TYPEFORM_TOKEN')}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ url: requireEnv('TYPEFORM_WEBHOOK_URL'), secret: requireEnv('TYPEFORM_WEBHOOK_SECRET'), enabled: true, verify_ssl: true, event_types: { form_response: true } }),
})
if (!response.ok) throw new Error(`Typeform returned ${response.status}: ${await response.text()}`)

const webhook = (await response.json()) as { enabled: boolean }
console.log(`The webhook is ${webhook.enabled ? 'on' : 'off'}.`)
