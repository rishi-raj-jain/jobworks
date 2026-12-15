import { findJob, refs } from '../jobs'
import type { ReviewInput } from '../trigger/review-application'
import { answersForReview } from './scoring'
import type { Application } from './typeform'

export function answerTo(application: Application, match: { ref?: string; type?: string }) {
  return application.answers.find((answer) => answer.ref === match.ref || answer.type === match.type)?.answer.trim() || undefined
}

export function nameOf(application: Application) {
  return answerTo(application, { ref: refs.name }) ?? 'Name not given'
}

/** What the reviewer gets for an application, or undefined when the role is not in the job list. */
export function reviewFor(application: Application): ReviewInput | undefined {
  const job = findJob(answerTo(application, { ref: refs.role }))
  if (!job) return undefined
  return {
    applicationId: application.id,
    jobId: job.id,
    name: answerTo(application, { ref: refs.name }),
    answers: answersForReview(application.answers, [refs.name, refs.role]),
    resumeUrl: answerTo(application, { ref: refs.resume })?.split(', ')[0],
  }
}
