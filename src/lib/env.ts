/** Where to get each variable, shown when it is missing. */
const HINTS = {
  TYPEFORM_TOKEN: 'a Typeform personal access token with the forms:read and responses:read scopes',
  TYPEFORM_FORM_ID: 'the ID of your application form, which is the last part of its URL',
  TYPEFORM_WEBHOOK_URL: 'the webhook URL of the typeform endpoint, from the Webhooks page of the Trigger.dev dashboard',
  TYPEFORM_WEBHOOK_SECRET: 'the signing secret of that endpoint: npx trigger.dev webhooks generate-secret typeform --env prod --to-env TYPEFORM_WEBHOOK_SECRET',
  NEON_AI_GATEWAY_BASE_URL: 'the OpenAI-compatible base URL of your Neon AI Gateway, without /v1',
  NEON_AI_GATEWAY_TOKEN: 'an API token for your Neon AI Gateway',
  RESEND_API_KEY: 'a Resend API key that can send email',
  SHORTLIST_FROM: 'the sender, on a domain you verified in Resend, such as "Hiring <hiring@example.com>"',
  SHORTLIST_TO: 'the email address of the hiring manager. Separate several addresses with commas',
} as const

export type RequiredEnv = keyof typeof HINTS

/**
 * Read a required environment variable, or throw an error that says which one
 * is missing and where to get it. Call it when the value is used, not at module
 * load, so deploys that import task files without these values still work.
 */
export function requireEnv(name: RequiredEnv): string {
  const value = process.env[name]?.trim()
  if (!value) {
    throw new Error(
      `Missing environment variable ${name}. Set it to ${HINTS[name]}. ` + 'Locally, add it to .env (see .env.example). In production, add it on the Environment Variables page of the Trigger.dev dashboard.',
    )
  }
  return value
}
