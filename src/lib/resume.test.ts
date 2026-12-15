import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { afterEach, test } from 'node:test'
import { hideIdentity, readResume } from './resume'
import { downloadFile } from './typeform'

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})

const URL_ON_TYPEFORM = 'https://api.typeform.com/forms/f/responses/r/fields/q/files/resume.pdf'

test('reads an uploaded PDF, and waits when Typeform says to slow down', async () => {
  process.env.TYPEFORM_TOKEN = 'test'
  const pdf = await readFile('samples/backend-engineer.pdf')
  let calls = 0
  globalThis.fetch = (async () => (++calls === 1 ? new Response('', { status: 429 }) : new Response(pdf))) as typeof fetch
  const resume = await readResume(URL_ON_TYPEFORM)
  assert.equal(resume.status, 'read')
  assert.ok(resume.status === 'read' && resume.text.includes('Moved 1.1 TB of shipment data in Postgres'))
  assert.equal(calls, 2)
})

test('says why a resume cannot be read', async () => {
  process.env.TYPEFORM_TOKEN = 'test'
  globalThis.fetch = (async () => new Response('PK word file')) as typeof fetch
  assert.deepEqual(await readResume(URL_ON_TYPEFORM), { status: 'unreadable', reason: 'The resume is not a PDF.' })
  globalThis.fetch = (async () => new Response('%PDF-1.7 broken')) as typeof fetch
  assert.deepEqual(await readResume(URL_ON_TYPEFORM), { status: 'unreadable', reason: 'The resume file could not be opened.' })
  assert.deepEqual(await readResume(undefined), { status: 'none' })
})

test('names and contact details are taken out', () => {
  const text = 'ADA LOVELACE\nAda M. Lovelace | ada.l@example.co.uk | (408) 555-9999 | +44 20 7946 0958 | https://ada.dev/cv | linkedin.com/in/ada\nLovelace built Adaptive pricing in 2019 - 2023 for 1,200 stores'
  const hidden = hideIdentity(text, 'Ada Lovelace')
  assert.ok(!/lovelace|ada\.|555|7946|linkedin/i.test(hidden), hidden)
  assert.ok(hidden.includes('built Adaptive pricing in 2019 - 2023 for 1,200 stores'))
})

test('the Typeform token is only sent to Typeform', async () => {
  await assert.rejects(downloadFile('https://example.com/resume.pdf'), /Not a Typeform file/)
  await assert.rejects(downloadFile('https://api.typeform.com.example.com/resume.pdf'), /Not a Typeform file/)
  await assert.rejects(downloadFile('http://api.typeform.com/resume.pdf'), /Not a Typeform file/)
})
