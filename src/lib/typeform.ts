import { requireEnv } from './env'

type Field = { id: string; ref?: string; title: string; type: string; properties?: { fields?: Field[] } }

type Answer = { field: { id: string; ref?: string; type: string }; type: string } & Record<string, unknown>

type ResponseItem = { token: string; response_id?: string; submitted_at: string; answers?: Answer[] | null }

export type AnsweredQuestion = { ref: string; type: string; question: string; answer: string }

export type Application = { id: string; submittedAt: string; answers: AnsweredQuestion[] }

/** The most responses Typeform returns in one page. */
const PAGE_SIZE = 1000

/** Typeform allows two requests a second for each account, so wait and try again when it says to slow down. */
async function request(url: string, attempt = 1): Promise<Response> {
  const response = await fetch(url, { headers: { Authorization: `Bearer ${requireEnv('TYPEFORM_TOKEN')}` } })
  if (response.status === 429 && attempt < 6) {
    await new Promise((resolve) => setTimeout(resolve, attempt * 1000 + Math.random() * 1000))
    return request(url, attempt + 1)
  }
  if (!response.ok) throw new Error(`Typeform returned ${response.status} for ${new URL(url).pathname}: ${(await response.text()).slice(0, 300)}`)
  return response
}

async function typeform<T>(path: string): Promise<T> {
  return (await (await request(`https://api.typeform.com${path}`)).json()) as T
}

/** Download an uploaded file. The token is only ever sent to Typeform. */
export async function downloadFile(url: string) {
  const { protocol, hostname } = new URL(url)
  if (protocol !== 'https:' || !hostname.endsWith('.typeform.com')) throw new Error(`Not a Typeform file: ${hostname}`)
  return new Uint8Array(await (await request(url)).arrayBuffer())
}

/** Questions inside a group are nested, so bring them all to one list. */
function flatten(fields: Field[]): Field[] {
  return fields.flatMap((field) => [field, ...flatten(field.properties?.fields ?? [])])
}

/** Every Typeform answer type as plain text. */
export function answerText(answer: Answer): string {
  const value = answer[answer.type]
  if (value === undefined || value === null) return ''
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (typeof value !== 'object') return String(value)
  if (Array.isArray(value)) return value.map((item) => (typeof item === 'object' && item ? String((item as { label?: string }).label ?? '') : String(item))).join(', ')
  const choice = value as { label?: string; labels?: string[]; other?: string; transcript?: string; text?: string }
  return [...(choice.labels ?? []), choice.label, choice.other, choice.transcript, choice.text].filter(Boolean).join(', ')
}

/** Answers only carry question IDs, so add the question text to each one. */
function toApplication(item: ResponseItem, questions: Map<string, Field>): Application {
  return {
    id: item.token,
    submittedAt: item.submitted_at,
    answers: (item.answers ?? []).map((answer) => {
      const question = questions.get(answer.field.id)
      return { ref: question?.ref ?? answer.field.ref ?? answer.field.id, type: answer.field.type, question: question?.title ?? 'Deleted question', answer: answerText(answer) }
    }),
  }
}

/** The parts of Typeform's `form_response` webhook that the agent uses. */
export type FormResponseEvent = { event_type: string; form_response: ResponseItem & { form_id: string; definition: { fields: Field[] } } }

/**
 * The application in a webhook. The event includes the form's questions, so there
 * is nothing to look up. The ID is the same one that the Responses API uses.
 */
export function applicationFromWebhook({ form_response: response }: FormResponseEvent): Application {
  return toApplication(response, new Map(flatten(response.definition.fields).map((field) => [field.id, field])))
}

/** The form's title and questions. Responses only carry question IDs. */
export async function getForm(formId: string) {
  const form = await typeform<{ title: string; fields: Field[] }>(`/forms/${formId}`)
  return { title: form.title, questions: new Map(flatten(form.fields).map((field) => [field.id, field])) }
}

/**
 * Completed applications submitted from `from` (included) up to `to` (not
 * included), oldest first.
 */
export async function listApplications(formId: string, from: Date, to: Date, pageSize = PAGE_SIZE): Promise<Application[]> {
  const { questions } = await getForm(formId)
  const seconds = (date: Date) => `${date.toISOString().slice(0, 19)}`
  const found = new Map<string, ResponseItem>()

  let query = new URLSearchParams({ page_size: String(pageSize), since: seconds(from), until: seconds(to) })
  while (true) {
    const page = await typeform<{ items: ResponseItem[] }>(`/forms/${formId}/responses?${query}`)
    for (const item of page.items) found.set(item.token, item)
    const oldest = page.items.at(-1)
    if (!oldest || page.items.length < pageSize || new Date(oldest.submitted_at) < from) break
    // Pages are newest first, so carry on from the oldest one we have.
    query = new URLSearchParams({ page_size: String(pageSize), before: oldest.token })
  }

  return [...found.values()]
    .filter((item) => {
      const submittedAt = new Date(item.submitted_at)
      return submittedAt >= from && submittedAt < to
    })
    .sort((a, b) => a.submitted_at.localeCompare(b.submitted_at))
    .map((item) => toApplication(item, questions))
}

/** Where to read every response in Typeform. */
export function responsesUrl(formId: string) {
  return `https://admin.typeform.com/form/${formId}/results#responses`
}
