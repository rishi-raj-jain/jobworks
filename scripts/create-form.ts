/**
 * Create the application form in your Typeform account:
 *
 *   npm run create-form               asks people to paste their resume as text
 *   npm run create-form -- --upload   asks for a PDF, which needs a paid Typeform plan
 *
 * Only this script needs a token with the forms:write scope. The agent itself
 * only reads. Put the form ID it prints in .env as TYPEFORM_FORM_ID.
 */
import { jobs, refs } from '../src/jobs'
import { requireEnv } from '../src/lib/env'

const required = { validations: { required: true } }

const resumeQuestion = process.argv.includes('--upload')
  ? { ref: refs.resume, type: 'file_upload', title: 'Please upload your resume.', properties: { description: 'It needs to be a PDF file.' }, ...required }
  : { ref: 'resume_text', type: 'long_text', title: 'Please paste the text of your resume.', properties: { description: 'Plain text is fine. The layout does not count.' }, ...required }

const form = {
  title: 'Job application',
  settings: { language: 'en', is_public: true, show_progress_bar: true, progress_bar: 'proportion' },
  welcome_screens: [
    {
      ref: 'welcome',
      title: `Work at ${jobs[0]!.company}`,
      properties: { description: 'Software helps sort the applications. A person decides who to interview.', show_button: true, button_text: 'Apply' },
    },
  ],
  fields: [
    { ref: refs.name, type: 'short_text', title: 'What is your name?', ...required },
    { ref: 'email', type: 'email', title: 'Where can we email you?', ...required },
    { ref: refs.role, type: 'multiple_choice', title: 'Which role are you applying for?', properties: { choices: jobs.map((job) => ({ ref: job.id, label: job.title })) }, ...required },
    resumeQuestion,
    { ref: 'proud_work', type: 'long_text', title: 'Tell us about work you have done that fits this role.', properties: { description: 'What did you do yourself, and who used it?' }, ...required },
    { ref: 'tools', type: 'long_text', title: 'How have you used the main tools in the job description?', ...required },
    { ref: 'problem', type: 'long_text', title: 'Describe a problem at work that you fixed.', properties: { description: 'How did you find the cause?' }, ...required },
    { ref: refs.link, type: 'website', title: 'Is there a link you would like us to see?', properties: { description: 'GitHub, a blog or a portfolio. This is optional.' }, validations: { required: false } },
  ],
  thankyou_screens: [{ ref: 'thanks', title: 'Thank you. We have your application.', properties: { show_button: false, share_icons: false } }],
}

const response = await fetch('https://api.typeform.com/forms', {
  method: 'POST',
  headers: { Authorization: `Bearer ${requireEnv('TYPEFORM_TOKEN')}`, 'Content-Type': 'application/json' },
  body: JSON.stringify(form),
})
if (!response.ok) throw new Error(`Typeform returned ${response.status}: ${await response.text()}`)

const created = (await response.json()) as { id: string; _links: { display: string } }
console.log(`Created the form: ${created._links.display}`)
console.log(`Add this to .env:\nTYPEFORM_FORM_ID=${created.id}`)
