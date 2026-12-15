import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Criterion } from '../jobs'
import { answersForReview, certificateStatus, combineRatings, findQuote, hasRealEvidence, matchLevel, verdictFor, type Rating } from './scoring'
import type { AnsweredQuestion } from './typeform'

const criteria: Criterion[] = [
  { id: 'a', name: 'A', lookFor: '', weight: 3, mustHave: true },
  { id: 'b', name: 'B', lookFor: '', weight: 1 },
]
const rate = (criterionId: string, rating: number, evidence = 'x'): Rating => ({ criterionId, rating, evidence, reason: '' })
const answer = (ref: string, type: string, text: string): AnsweredQuestion => ({ ref, type, question: ref, answer: text })

test('weights are applied', () => {
  assert.equal(matchLevel(criteria, [rate('a', 4), rate('b', 4)]), 1)
  assert.equal(matchLevel(criteria, [rate('a', 4), rate('b', 0)]), 0.75)
  assert.equal(matchLevel(criteria, [rate('a', 0), rate('b', 4)]), 0.25)
})

test('a clear yes needs every must-have', () => {
  const heavyExtra: Criterion[] = [criteria[0]!, { ...criteria[1]!, weight: 20 }]
  assert.equal(verdictFor(criteria, [rate('a', 4), rate('b', 4)]), 'clear_yes')
  assert.equal(verdictFor(heavyExtra, [rate('a', 1), rate('b', 4)]), 'neutral')
  assert.equal(verdictFor(criteria, [rate('a', 2), rate('b', 2)]), 'neutral')
  assert.equal(verdictFor(criteria, [rate('a', 1), rate('b', 1)]), 'decline')
})

test('a quote has to be in one source, ignoring case, spacing, bullets and quote marks', () => {
  const sources = [
    { label: 'Resume', text: '• Ran the   billing\nservice' },
    { label: 'Question', text: 'It didn’t go down. Cut errors by 40%.' },
  ]
  assert.equal(findQuote('"ran the billing service"', sources)?.label, 'Resume')
  assert.equal(findQuote("It didn't go down", sources)?.label, 'Question')
  assert.equal(findQuote('I led a team of ten', sources), undefined)
  assert.equal(findQuote('an the bill', sources), undefined)
  assert.equal(findQuote('errors by 90%', sources), undefined)
  assert.equal(hasRealEvidence(rate('a', 3, ''), sources), false)
  assert.equal(hasRealEvidence(rate('a', 0, ''), sources), true)
})

test('the reviewer never sees contact details, files or hidden questions', () => {
  const answers = [
    answer('full_name', 'short_text', 'Ada'),
    answer('mail', 'email', 'ada@example.com'),
    answer('resume', 'file_upload', 'https://api.typeform.com/ada.pdf'),
    answer('work', 'long_text', 'Built it'),
    answer('empty', 'long_text', ' '),
  ]
  assert.deepEqual(
    answersForReview(answers, ['full_name']).map((item) => item.ref),
    ['work'],
  )
})

test('a certificate is active until the end of its last month', () => {
  const today = new Date('2026-12-15T00:00:00Z')
  assert.equal(certificateStatus('2026-12', today), 'active')
  assert.equal(certificateStatus('2026-11', today), 'expired')
  assert.equal(certificateStatus(null, today), 'no_date')
  assert.equal(certificateStatus('soon', today), 'no_date')
})

test('a missing nice-to-have never counts against anyone', () => {
  const withBonus: Criterion[] = [...criteria, { id: 'c', name: 'C', lookFor: '', weight: 2, bonus: true }]
  const ratings = [rate('a', 3), rate('b', 3)]
  assert.equal(matchLevel(withBonus, [...ratings, rate('c', 0)]), matchLevel(criteria, ratings))
  assert.ok(matchLevel(withBonus, [...ratings, rate('c', 4)]) > matchLevel(criteria, ratings))
})

test('uses the middle rating, and only ratings with a real quote', () => {
  const sources = [{ label: 'Resume', text: 'Ran the billing service' }]
  const real = 'ran the billing service'
  const { ratings, unproven } = combineRatings(criteria, [[rate('a', 4, real), rate('b', 4, 'made up')], [rate('a', 2, real), rate('b', 3, 'made up')], [rate('a', 3, real)]], sources)
  assert.equal(ratings[0]!.rating, 3)
  assert.equal(ratings[1]!.rating, 0)
  assert.deepEqual(unproven, ['B'])
})
