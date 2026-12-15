import { backendEngineer } from './backend-engineer'
import { dataAnalyst } from './data-analyst'
import type { Job } from './types'

/** Every open role. Add a file for each new role, then list it here. */
export const jobs: Job[] = [backendEngineer, dataAnalyst]

/**
 * The `ref` of each question the agent needs to recognise. Refs are set when the
 * form is created, and stay the same when you reword a question.
 */
export const refs = { name: 'full_name', role: 'role', resume: 'resume', link: 'portfolio' }

/** The job an applicant picked. If the form does not ask for a role, it is the first job. */
export function findJob(role: string | undefined): Job | undefined {
  if (!role) return jobs[0]
  return jobs.find((job) => job.title.toLowerCase() === role.trim().toLowerCase())
}

export type { Criterion, Job } from './types'
