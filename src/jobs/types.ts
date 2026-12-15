export type Criterion = {
  id: string
  name: string
  /** What strong evidence looks like. Write it the way you would brief an interviewer. */
  lookFor: string
  /** How much this counts towards the score, compared with the other criteria. */
  weight: number
  /** Without evidence for a must-have, an application cannot reach the top group. */
  mustHave?: boolean
  /** A nice-to-have. It can lift an application, but missing it never counts against anyone. */
  bonus?: boolean
}

export type Job = {
  id: string
  /** Must match the role option in the Typeform, such as "Backend Engineer". */
  title: string
  company: string
  /** The full job description, as you would post it. The reviewer reads all of it. */
  description: string
  criteria: Criterion[]
}
