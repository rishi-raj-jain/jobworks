import assert from 'node:assert/strict'
import { test } from 'node:test'
import { shortlistEmail, type ShortlistedPerson } from './shortlist-email'

const person = (name: string, link?: string): ShortlistedPerson => ({ name, email: 'a@example.com', link, headline: 'Built a billing service', certificates: [] })
const base = { responsesUrl: 'https://example.com/all', readByHand: [] }

test('lists only the shortlist and counts everyone else', () => {
  const { subject, text } = shortlistEmail({ ...base, total: 9, jobs: [{ title: 'Engineer', applications: 9, shortlisted: [person('Ada'), person('Bo')] }] })
  assert.equal(subject, '2 people to interview from 9 new applications')
  assert.ok(text.indexOf('1. Ada') < text.indexOf('2. Bo'))
  assert.ok(text.includes('Not shortlisted: 7.'))
})

test('says so when nobody is shortlisted, and skips jobs with no applications', () => {
  const { subject, text } = shortlistEmail({
    ...base,
    total: 1,
    jobs: [
      { title: 'Engineer', applications: 1, shortlisted: [] },
      { title: 'Analyst', applications: 0, shortlisted: [] },
    ],
  })
  assert.equal(subject, 'Nobody to shortlist from 1 new application')
  assert.ok(!text.includes('ANALYST'))
})

test('people who need a closer look are named, not counted as out', () => {
  const { text } = shortlistEmail({ ...base, total: 2, readByHand: [{ name: 'Cy', reason: 'The resume is not a PDF.' }], jobs: [{ title: 'Engineer', applications: 2, shortlisted: [person('Ada')] }] })
  assert.ok(text.includes('- Cy: The resume is not a PDF.'))
  assert.ok(text.includes('Not shortlisted: 0.'))
})

test('text from applicants is escaped, and only web links are kept', () => {
  const { html } = shortlistEmail({ ...base, total: 1, jobs: [{ title: 'Engineer', applications: 1, shortlisted: [person('<img src=x onerror=alert(1)>', 'javascript:alert(1)')] }] })
  assert.ok(!html.includes('<img'))
  assert.ok(html.includes('&lt;img'))
  assert.ok(!html.includes('javascript:'))
})
