import { logger, metadata, queue, schedules, schemaTask } from '@trigger.dev/sdk'
import { Resend } from 'resend'
import { z } from 'zod'
import { findJob, jobs, refs } from '../jobs'
import { requireEnv } from '../lib/env'
import { answersForReview } from '../lib/scoring'
import { shortlistEmail } from '../lib/shortlist-email'
import { listApplications, responsesUrl, type Application } from '../lib/typeform'
import { rankFinalists } from './rank-finalists'
import { reviewApplication, type Review } from './review-application'

const HOUR = 60 * 60 * 1000

/**
 * Typeform says a response can take about 30 minutes to show up in its API.
 * Each daily run stops one hour before it starts, and the next run carries on
 * from there. No application is missed and none is reviewed twice.
 */
const SETTLE_TIME = HOUR

/** The most people on the shortlist for one job. */
const MAX_SHORTLIST = 5

/** The most people compared side by side for one job. */
const MAX_FINALISTS = 12

/** One screening at a time, so a manual run and the daily run do not compete. */
const screeningQueue = queue({ name: 'screening', concurrencyLimit: 1 })

function answerTo(application: Application, match: { ref?: string; type?: string }) {
  return application.answers.find((answer) => answer.ref === match.ref || answer.type === match.type)?.answer.trim() || undefined
}

const nameOf = (application: Application) => answerTo(application, { ref: refs.name }) ?? 'Name not given'

async function screen(from: Date, to: Date, runId: string) {
  const formId = requireEnv('TYPEFORM_FORM_ID')
  metadata.set('step', 'Looking for new applications')
  const applications = await listApplications(formId, from, to)
  logger.log('New applications', { from, to, count: applications.length })
  metadata.set('applications', applications.length)
  if (applications.length === 0) {
    metadata.set('step', 'Done, no new applications')
    return { applications: 0, emailId: null, jobs: [] }
  }

  const matched = applications.map((application) => ({ application, job: findJob(answerTo(application, { ref: refs.role })) }))
  const readByHand = matched.filter((item) => !item.job).map(({ application }) => ({ name: nameOf(application), reason: 'The role they picked is not in the job list.' }))
  const reviewable = matched.flatMap(({ application, job }) => (job ? [{ application, job }] : []))

  // One child run per application. This run is paused while it waits. The keys
  // mean that a retry picks up the finished reviews and does not pay for them again.
  metadata.set('step', 'Reviewing applications')
  const reviews = reviewable.length
    ? await reviewApplication.batchTriggerAndWait(
        reviewable.map(({ application, job }) => ({
          payload: {
            applicationId: application.id,
            jobId: job.id,
            name: answerTo(application, { ref: refs.name }),
            answers: answersForReview(application.answers, [refs.name, refs.role]),
            resumeUrl: answerTo(application, { ref: refs.resume })?.split(', ')[0],
          },
          options: { tags: [`application_${application.id}`, `job_${job.id}`], idempotencyKey: `review-${application.id}` },
        })),
      )
    : { runs: [] }

  const byId = new Map(applications.map((application) => [application.id, application]))
  const finished: Review[] = []
  reviews.runs.forEach((run, index) => {
    const { application } = reviewable[index]!
    if (!run.ok) {
      logger.error('A review failed', { application: application.id, error: String(run.error) })
      readByHand.push({ name: nameOf(application), reason: 'The review failed.' })
    } else if (run.output.verdict !== 'clear_yes' && run.output.checks.length) {
      // Do not count someone out because of a file the agent could not read.
      readByHand.push({ name: nameOf(application), reason: run.output.checks.join(' ') })
    } else {
      finished.push(run.output)
    }
  })

  // Compare everyone who is a clear yes with each other, so the very best are first.
  metadata.set('step', 'Comparing the strongest applications')
  const finalists = new Map(
    jobs.map((job) => [
      job.id,
      finished
        .filter((review) => review.jobId === job.id && review.verdict === 'clear_yes')
        .sort((a, b) => b.match - a.match)
        .slice(0, MAX_FINALISTS),
    ]),
  )
  const toRank = jobs.filter((job) => finalists.get(job.id)!.length > 1)
  if (toRank.length) {
    const rankings = await rankFinalists.batchTriggerAndWait(
      toRank.map((job) => ({ payload: { jobId: job.id, finalists: finalists.get(job.id)! }, options: { tags: [`job_${job.id}`], idempotencyKey: `rank-${job.id}` } })),
    )
    rankings.runs.forEach((run, index) => {
      const job = toRank[index]!
      if (!run.ok) {
        logger.warn('Could not compare the finalists, so they stay in the order of their ratings', { job: job.id, error: String(run.error) })
        return
      }
      const place = new Map(run.output.map((item, position) => [item.applicationId, position]))
      finalists.get(job.id)!.sort((a, b) => place.get(a.applicationId)! - place.get(b.applicationId)!)
    })
  }

  metadata.set('step', 'Sending the shortlist')
  const shortlists = jobs.map((job) => ({ job, shortlist: finalists.get(job.id)!.slice(0, MAX_SHORTLIST), applications: reviewable.filter((item) => item.job.id === job.id).length }))
  const email = shortlistEmail({
    jobs: shortlists.map(({ job, shortlist, applications: total }) => ({
      title: job.title,
      applications: total,
      shortlisted: shortlist.map((review) => {
        const application = byId.get(review.applicationId)!
        return {
          name: nameOf(application),
          email: answerTo(application, { type: 'email' }),
          link: answerTo(application, { ref: refs.link }),
          headline: review.headline,
          certificates: review.certificates.filter((item) => item.status === 'active').map((item) => item.name),
        }
      }),
    })),
    total: applications.length,
    readByHand,
    responsesUrl: responsesUrl(formId),
  })
  const { data, error } = await new Resend(requireEnv('RESEND_API_KEY')).emails.send(
    {
      from: requireEnv('SHORTLIST_FROM'),
      to: requireEnv('SHORTLIST_TO')
        .split(',')
        .map((address) => address.trim()),
      ...email,
    },
    // A retry of this run cannot send the shortlist twice.
    { idempotencyKey: `shortlist-${runId}` },
  )
  if (error) throw new Error(`Resend could not send the shortlist: ${error.message}`)

  metadata.set('step', 'Done')
  return {
    applications: applications.length,
    emailId: data.id,
    jobs: shortlists.map(({ job, shortlist, applications: total }) => ({ job: job.id, applications: total, shortlist: shortlist.map((review) => review.applicationId) })),
    readByHand: readByHand.length,
    verdicts: finished.map((review) => ({ applicationId: review.applicationId, job: review.jobId, verdict: review.verdict })),
  }
}

/** Wakes up every morning and screens what came in since the last run. */
export const dailyScreening = schedules.task({
  id: 'daily-screening',
  // Production only, so you do not get a second email while `trigger dev` is running.
  cron: { pattern: '0 9 * * *', timezone: 'Asia/Kolkata', window: '0m', environments: ['PRODUCTION'] },
  queue: screeningQueue,
  run: async (payload, { ctx }) => {
    // Schedules send dates. A test run from the CLI sends text, so accept both.
    const scheduledFor = new Date(payload.timestamp).getTime()
    const lastRun = payload.lastTimestamp ? new Date(payload.lastTimestamp).getTime() : scheduledFor - 24 * HOUR
    return screen(new Date(lastRun - SETTLE_TIME), new Date(scheduledFor - SETTLE_TIME), ctx.run.id)
  },
})

/** Screen the last few hours on demand. Useful for a first try, or to repeat a day that failed. */
export const screenNow = schemaTask({
  id: 'screen-now',
  schema: z.object({
    hours: z
      .number()
      .positive()
      .max(24 * 90)
      .default(24),
  }),
  queue: screeningQueue,
  run: async ({ hours }, { ctx }) => {
    // Use the time the run was created, so that a retry covers the same applications.
    const to = ctx.run.createdAt
    return screen(new Date(to.getTime() - hours * HOUR), to, ctx.run.id)
  },
})
