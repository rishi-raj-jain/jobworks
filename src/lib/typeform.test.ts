import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { reviewFor } from './applications'
import { answerText, applicationFromWebhook, listApplications } from './typeform'

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})

test('every answer type becomes text', () => {
  const field = { id: '1', type: 'x' }
  assert.equal(answerText({ field, type: 'text', text: 'hi' }), 'hi')
  assert.equal(answerText({ field, type: 'boolean', boolean: false }), 'No')
  assert.equal(answerText({ field, type: 'number', number: 0 }), '0')
  assert.equal(answerText({ field, type: 'choice', choice: { label: 'Tokyo' } }), 'Tokyo')
  assert.equal(answerText({ field, type: 'choices', choices: { labels: ['A', 'B'], other: 'C' } }), 'A, B, C')
  assert.equal(answerText({ field, type: 'choices', choices: [{ label: 'Agreed' }] }), 'Agreed')
  assert.equal(answerText({ field, type: 'file_urls', file_urls: ['u1', 'u2'] }), 'u1, u2')
})

test('reads every page, keeps only the time window, and sorts oldest first', async () => {
  process.env.TYPEFORM_TOKEN = 'test'
  const item = (token: string, time: string) => ({ token, submitted_at: `2026-01-01T${time}:00Z`, answers: [{ field: { id: 'g1', type: 'short_text' }, type: 'text', text: token }] })
  const newestFirst = [item('e', '10:00'), item('d', '09:00'), item('c', '08:00'), item('b', '07:00'), item('a', '06:00')]
  globalThis.fetch = (async (input: string) => {
    const url = new URL(input)
    if (!url.pathname.endsWith('/responses'))
      return Response.json({ title: 'Form', fields: [{ id: 'g', title: 'Group', type: 'group', properties: { fields: [{ id: 'g1', ref: 'name', title: 'Name', type: 'short_text' }] } }] })
    const before = url.searchParams.get('before')
    const start = before ? newestFirst.findIndex((entry) => entry.token === before) + 1 : 0
    return Response.json({ items: newestFirst.slice(start, start + 2) })
  }) as typeof fetch

  const found = await listApplications('form', new Date('2026-01-01T07:00:00Z'), new Date('2026-01-01T10:00:00Z'), 2)
  assert.deepEqual(
    found.map((application) => application.id),
    ['b', 'c', 'd'],
  )
  assert.deepEqual(found[0]!.answers, [{ ref: 'name', type: 'short_text', question: 'Name', answer: 'b' }])
})

test('a webhook gives the same application as the Responses API', () => {
  const application = applicationFromWebhook({
    event_type: 'form_response',
    form_response: {
      form_id: 'f',
      token: 'abc',
      submitted_at: '2026-01-01T00:00:00Z',
      definition: {
        fields: [
          { id: '1', ref: 'full_name', title: 'Name', type: 'short_text' },
          { id: '2', ref: 'role', title: 'Role', type: 'multiple_choice' },
          { id: '3', ref: 'tools', title: 'Tools', type: 'long_text' },
        ],
      },
      answers: [
        { type: 'text', text: 'Ada', field: { id: '1', type: 'short_text', ref: 'full_name' } },
        { type: 'choice', choice: { id: 'x', label: 'Data Analyst', ref: 'data-analyst' }, field: { id: '2', type: 'multiple_choice', ref: 'role' } },
        { type: 'text', text: 'SQL', field: { id: '3', type: 'long_text', ref: 'tools' } },
      ],
    },
  })
  assert.equal(application.id, 'abc')
  assert.deepEqual(reviewFor(application), { applicationId: 'abc', jobId: 'data-analyst', name: 'Ada', answers: [{ ref: 'tools', type: 'long_text', question: 'Tools', answer: 'SQL' }], resumeUrl: undefined })
})
