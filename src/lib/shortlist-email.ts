export type ShortlistedPerson = { name: string; email?: string; link?: string; headline: string; certificates: string[] }

export type JobShortlist = {
  title: string
  applications: number
  /** Strongest first. */
  shortlisted: ShortlistedPerson[]
  /** People who were also a clear yes, but did not fit on the list. */
  alsoClearYes: number
}

export type ShortlistEmail = {
  /** Every new application, including any that could not be matched to a job. */
  total: number
  jobs: JobShortlist[]
  /** People the agent could not judge fairly, so someone has to read their application. */
  readByHand: { name: string; reason: string }[]
  responsesUrl: string
}

/** Applicants write some of this text, so it must never be treated as HTML. */
function escape(text: string) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

/** Only link to normal web pages. */
function webLink(link: string | undefined) {
  if (!link) return undefined
  try {
    const url = new URL(link)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : undefined
  } catch {
    return undefined
  }
}

function count(number: number, noun: string) {
  return `${number} ${noun}${number === 1 ? '' : 's'}`
}

const MUTED = '#57534e'
const LINK = 'color:#1c1917'

function personHtml(person: ShortlistedPerson) {
  const link = webLink(person.link)
  const contact = [person.email && `<a href="mailto:${escape(encodeURI(person.email))}" style="${LINK}">${escape(person.email)}</a>`, link && `<a href="${escape(link)}" style="${LINK}">Portfolio</a>`]
    .filter(Boolean)
    .join(' &middot; ')
  return `<li style="margin:0 0 14px;padding-left:4px"><strong>${escape(person.name)}</strong><br>${escape(person.headline)}${person.certificates.length ? `<br><span style="color:${MUTED}">Active certificates: ${escape(person.certificates.join(', '))}</span>` : ''}${contact ? `<br>${contact}` : ''}</li>`
}

function personText(person: ShortlistedPerson, index: number) {
  return [`${index + 1}. ${person.name}`, person.headline, person.certificates.length ? `Active certificates: ${person.certificates.join(', ')}` : '', [person.email, webLink(person.link)].filter(Boolean).join(', ')]
    .filter(Boolean)
    .join('\n   ')
}

/** Strong people must not look like they were turned down, so say how many did not fit. */
function moreText(job: JobShortlist) {
  if (!job.alsoClearYes) return ''
  return job.alsoClearYes === 1 ? '1 more person was also a clear yes.' : `${job.alsoClearYes} more people were also a clear yes.`
}

/** A short digest: who to speak to first, and how many people did not make the list. */
export function shortlistEmail({ total, jobs, readByHand, responsesUrl }: ShortlistEmail) {
  const shortlisted = jobs.reduce((sum, job) => sum + job.shortlisted.length, 0)
  const alsoClearYes = jobs.reduce((sum, job) => sum + job.alsoClearYes, 0)
  const notShortlisted = total - shortlisted - alsoClearYes - readByHand.length

  const subject = shortlisted ? `${count(shortlisted, 'person').replace('persons', 'people')} to interview from ${count(total, 'new application')}` : `Nobody to shortlist from ${count(total, 'new application')}`
  const closing = `Not shortlisted: ${notShortlisted}`
  const nobody = 'Nobody made the shortlist this time.'
  const withApplications = jobs.filter((job) => job.applications > 0)

  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escape(subject)}</title></head>
<body style="margin:0;background:#ffffff;color:#1c1917;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;font-size:15px;line-height:22px">
<div style="max-width:560px;margin:0 auto;padding:24px 16px">
${withApplications.map((job) => `<h2 style="margin:0 0 10px;font-size:18px;line-height:24px">${escape(job.title)}</h2>${job.shortlisted.length ? `<ol style="margin:0 0 ${job.alsoClearYes ? 10 : 24}px;padding-left:20px">${job.shortlisted.map(personHtml).join('')}</ol>${job.alsoClearYes ? `<p style="margin:0 0 24px">${moreText(job)}</p>` : ''}` : `<p style="margin:0 0 24px">${nobody}</p>`}`).join('\n')}
${readByHand.length ? `<p style="margin:0 0 4px"><strong>Please read these yourself</strong></p><ul style="margin:0 0 24px;padding-left:20px">${readByHand.map((person) => `<li>${escape(person.name)}: ${escape(person.reason)}</li>`).join('')}</ul>` : ''}
<p style="margin:0;padding-top:16px;border-top:1px solid #e7e5e4;color:${MUTED}">${closing}. <a href="${escape(responsesUrl)}" style="color:${MUTED}">See every application</a></p>
</div></body></html>`

  const text = [
    ...withApplications.map((job) => `${job.title.toUpperCase()}\n\n${job.shortlisted.length ? [...job.shortlisted.map(personText), moreText(job)].filter(Boolean).join('\n\n') : nobody}`),
    readByHand.length ? `PLEASE READ THESE YOURSELF\n\n${readByHand.map((person) => `- ${person.name}: ${person.reason}`).join('\n')}` : '',
    `${closing}. See every application: ${responsesUrl}`,
  ]
    .filter(Boolean)
    .join('\n\n')

  return { subject, html, text }
}
