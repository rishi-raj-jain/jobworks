import type { Criterion } from '../jobs'
import type { AnsweredQuestion } from './typeform'

/** What the model returns for one criterion. */
export type Rating = { criterionId: string; rating: number; evidence: string; reason: string }

/** One piece of text the reviewer reads: an answer, or the resume. */
export type Source = { label: string; text: string }

/** Only a clear yes can be on the shortlist. */
export type Verdict = 'clear_yes' | 'neutral' | 'decline'

export const MAX_RATING = 4

export const RESUME_LABEL = 'Resume'

/** Contact details and files never reach the reviewer as answers. The resume is read separately. */
const HIDDEN_TYPES = new Set(['email', 'phone_number', 'contact_info', 'website', 'file_upload'])

/** The answers the reviewer is allowed to see. */
export function answersForReview(answers: AnsweredQuestion[], hiddenRefs: string[]) {
  return answers.filter((answer) => answer.answer.trim() && !HIDDEN_TYPES.has(answer.type) && !hiddenRefs.includes(answer.ref))
}

/** Compare words only. PDF text has odd spacing, bullets and quote marks. */
function words(text: string) {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}%]+/gu, ' ')
    .trim()
}

/** Where a quote comes from, or undefined when it is not in any source. */
export function findQuote(quote: string, sources: Source[]) {
  const wanted = words(quote)
  if (!wanted) return undefined
  return sources.find((source) => ` ${words(source.text)} `.includes(` ${wanted} `))
}

/** A rating of 0 means there is no evidence, so it needs no quote. */
export function hasRealEvidence(rating: Rating, sources: Source[]) {
  return rating.rating === 0 || findQuote(rating.evidence, sources) !== undefined
}

/** How well the ratings cover the criteria, from 0 to 1, with the weights applied. */
export function matchLevel(criteria: Criterion[], ratings: Rating[]) {
  const total = criteria.reduce((sum, criterion) => sum + criterion.weight, 0)
  const earned = criteria.reduce((sum, criterion) => {
    const rating = ratings.find((item) => item.criterionId === criterion.id)?.rating ?? 0
    return sum + (criterion.weight * rating) / MAX_RATING
  }, 0)
  return earned / total
}

/** Worked out in code from the ratings. A clear yes also needs real evidence for every must-have. */
export function verdictFor(criteria: Criterion[], ratings: Rating[]): Verdict {
  const match = matchLevel(criteria, ratings)
  const hasMustHaves = criteria.filter((criterion) => criterion.mustHave).every((criterion) => (ratings.find((item) => item.criterionId === criterion.id)?.rating ?? 0) >= 2)
  if (match >= 0.75 && hasMustHaves) return 'clear_yes'
  return match >= 0.45 ? 'neutral' : 'decline'
}

/** Whether a certificate is still valid, from the year and month printed on the resume. */
export function certificateStatus(expires: string | null, today: Date): 'active' | 'expired' | 'no_date' {
  const match = expires?.match(/^(\d{4})-(\d{2})$/)
  if (!match) return 'no_date'
  // Valid until the end of the month on the resume.
  return Date.UTC(Number(match[1]), Number(match[2]), 1) > today.getTime() ? 'active' : 'expired'
}
