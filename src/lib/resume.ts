import { extractText, getDocumentProxy } from 'unpdf'
import { downloadFile } from './typeform'

export type Resume = { status: 'read'; text: string } | { status: 'none' } | { status: 'unreadable'; reason: string }

/** Enough for a long resume, and it keeps the cost of one review small. */
const MAX_CHARACTERS = 20_000

/** A scanned resume is a picture, so it has almost no text. */
const MIN_CHARACTERS = 100

export async function pdfText(bytes: Uint8Array) {
  const pdf = await getDocumentProxy(bytes, { verbosity: 0 })
  const { text } = await extractText(pdf, { mergePages: true })
  return text.replace(/\u0000/g, '').trim()
}

/** Download the resume and read its text. A resume that cannot be read is reported, never ignored. */
export async function readResume(url: string | undefined): Promise<Resume> {
  if (!url) return { status: 'none' }
  const bytes = await downloadFile(url)
  if (new TextDecoder().decode(bytes.slice(0, 1024)).indexOf('%PDF-') === -1) return { status: 'unreadable', reason: 'The resume is not a PDF.' }
  try {
    const text = await pdfText(bytes)
    if (text.length < MIN_CHARACTERS) return { status: 'unreadable', reason: 'The resume has no text in it. It may be a scan.' }
    return { status: 'read', text: text.slice(0, MAX_CHARACTERS) }
  } catch {
    return { status: 'unreadable', reason: 'The resume file could not be opened.' }
  }
}

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Take out the applicant's name, email addresses, phone numbers and links, so
 * the review is about the work. This is a best effort. A resume can still hint at who someone is.
 */
export function hideIdentity(text: string, name: string | undefined) {
  const names = (name ?? '').split(/\s+/).filter((part) => part.length > 2)
  let hidden = text
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[email]')
    .replace(/(?:https?:\/\/|www\.)\S+/gi, '[link]')
    .replace(/\b(?:linkedin|github|gitlab)\.com\/\S+/gi, '[link]')
    .replace(/(?:\+\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/g, '[phone]')
    .replace(/\+\d[\d\s().-]{7,}\d/g, '[phone]')
  for (const part of names) {
    for (const variant of new Set([part, part.toUpperCase()])) hidden = hidden.replace(new RegExp(`(?<![\\p{L}])${escapeRegExp(variant)}(?![\\p{L}])`, 'gu'), '[name]')
  }
  return hidden.replace(/\[name\](?:\s+(?:\p{Lu}\.\s+)?\[name\])+/gu, '[name]')
}
