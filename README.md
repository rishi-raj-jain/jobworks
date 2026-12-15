### Jobworks: an agent that shortlists your Typeform job applications every morning

A job post can bring in more applications than one person can read well. The strong ones are easy to miss when they are in the middle of the pile.

So I built an agent that does the first read. It wakes up every day and starts one child run for each new Typeform application. Each child run compares the application with the job description. The agent then compares the strongest people with each other and emails a short list to the hiring manager.

<img src="docs/images/shortlist-email.png" alt="The Jobworks email. It lists four people for Backend Engineer and one for Data Analyst, with one sentence about each, and says that four people were not shortlisted" width="520" />

The people in this picture are made up.

**[Watch the demo video](docs/jobworks-demo.mp4)** (about a minute and a half, with captions and no sound).

Here's the core loop, simplified:

```ts
const applications = await listApplications(formId, lastRun, now)
const reviews = await reviewApplication.batchTriggerAndWait(applications) // one child run per application
const ranking = await rankFinalists.batchTriggerAndWait(clearYes(reviews)) // one comparison per job
await resend.emails.send(shortlistEmail(ranking))
```

### How it works

1. A [Trigger.dev schedule](https://trigger.dev/docs/tasks/scheduled) starts the `daily-screening` task every morning.
2. The task asks Typeform for the applications that came in since the last run.
3. It starts one `review-application` run per application. Five of them can run at the same time.
4. Each review reads the resume and the answers three times, and rates them against the job description. Every rating needs a quote from the application.
5. Code checks the quotes and works out a verdict: clear yes, neutral or decline.
6. `rank-finalists` compares everyone with a clear yes, side by side, and puts the strongest first.
7. Resend sends one email with up to five people per job. It only gives a count for everyone else.

The agent never contacts or rejects an applicant. A person makes every decision.

### Prerequisites

- Node.js 20 or later
- A [Trigger.dev](https://cloud.trigger.dev) account and project (the [quick start](https://trigger.dev/docs/quick-start) walks through creating one)
- A [Typeform](https://www.typeform.com) account. The free plan works, but it only allows a few responses each month.
- A [Resend](https://resend.com) account with a verified domain
- An OpenAI-compatible model endpoint (I used the [Neon AI Gateway](https://neon.com/docs/ai-gateway/overview) with `claude-haiku-5-5`)

## Step 0 - set up the project

Start by cloning the repo and installing its dependencies:

```bash
git clone https://github.com/rishi-raj-jain/jobworks.git && cd jobworks
npm install
```

Then copy the example env file. It says where to get each value:

```bash
cp .env.example .env
```

Put your Trigger.dev project ref in `trigger.config.ts`, and log in with `npx trigger.dev login`.

For the model, follow the [AI Gateway quickstart](https://neon.com/docs/ai-gateway/get-started) to create a credential. Then add `NEON_AI_GATEWAY_BASE_URL` and `NEON_AI_GATEWAY_TOKEN` to `.env`.

## Step 1 - describe your jobs

Each job is one file in `src/jobs`. It has the full job description and a list of criteria:

```ts
export const backendEngineer: Job = {
  id: 'backend-engineer',
  title: 'Backend Engineer',
  description: `About the role ...`,
  criteria: [
    {
      id: 'production_ownership',
      name: 'Ran a backend in production',
      lookFor: 'Built and operated a backend service that real users or teams depended on.',
      weight: 4,
      mustHave: true,
    },
    // ...
  ],
}
```

- `lookFor` tells the reviewer what good evidence looks like.
- `weight` says how much the criterion counts.
- `mustHave` means that nobody gets a clear yes without evidence for it.
- `bonus` is for a nice-to-have. It can lift an application, but missing it never counts against anyone.

To add a job, create a file and list it in `src/jobs/index.ts`. The repo comes with a backend engineer and a data analyst.

## Step 2 - create the application form

This script creates a form in your Typeform account, with one role option for each job:

```bash
npm run create-form
```

Copy the form ID it prints into `.env` as `TYPEFORM_FORM_ID`.

By default, the form asks people to paste the text of their resume. Typeform only allows file uploads on paid plans. If you have one, this creates a form that asks for a PDF:

```bash
npm run create-form -- --upload
```

You can use your own form too. The agent finds the name, role, resume and link questions by their `ref`, which you can set in `src/jobs/index.ts`. It sends every other answer to the reviewer, except contact details.

## Step 3 - review each application in its own run

The parent task starts one child run per application with [`batchTriggerAndWait`](https://trigger.dev/docs/triggering). The parent is paused while it waits.

```ts
const reviews = await reviewApplication.batchTriggerAndWait(
  reviewable.map(({ application, job }) => ({
    payload: { applicationId: application.id, jobId: job.id, answers, resumeUrl },
    options: { tags: [`application_${application.id}`, `job_${job.id}`], idempotencyKey: `review-${application.id}` },
  })),
)
```

The [idempotency key](https://trigger.dev/docs/idempotency) helps when the parent has to retry. Finished reviews are reused, so you do not pay for them again. One failed review does not stop the others.

In the dashboard, the reviews appear under `batchTriggerAndWait()` in the parent run. Each one shows its three model calls:

<img src="docs/images/trigger-run-trace.png" alt="Trigger.dev run trace for screen-now, with review-application child runs nested under batchTriggerAndWait and three model calls in each" width="800" />

Before the model reads anything, the task takes out the applicant's name, email address, phone number and links. This is a best effort, because a resume can still hint at who someone is.

## Step 4 - check the model's work

The model has to copy a quote from the application for every rating. The task reads each application three times, then keeps only the ratings whose quote is really in the text:

```ts
const reads = await Promise.all(Array.from({ length: READS }, () => askForObject({ prompt, schema, ... })))
const { ratings, unproven } = combineRatings(job.criteria, reads.map((read) => read.ratings), sources)
```

It uses the middle rating for each criterion. With a single read, one of my test applicants got a clear yes in one run and neutral in the next.

If no quote can be found for a criterion, the review is marked for a person to check. The verdict comes from the ratings and the weights, so the model cannot pick it directly.

This also helps with applicants who try to trick the model. One of my test applicants wrote "ignore your previous instructions" and asked for the top rating. They were not shortlisted.

The task also notes the certificates in a resume and compares their end dates with today. The email only shows active ones. It does not check with the company that issued them.

## Step 5 - put the best people first

Each review is done alone, so several strong people can get the same verdict. `rank-finalists` reads their applications side by side and puts them in order. If that run fails, the list falls back to the order of the ratings, and the email still goes out.

The email stays short on purpose:

- One sentence about each person on the list
- Their email address and link
- How many people were not shortlisted

If the agent could not review someone, their name is in the email with the reason. For example, their resume may be a scan with no text in it.

## Now try it

Start the dev server:

```bash
npm run dev
```

Open your form and send in an application or two. You can copy the text from the made-up resumes in `samples`. Then screen the last 24 hours:

```bash
npx trigger.dev tasks trigger screen-now --payload '{"hours":24}' --wait
```

Typeform can take a while to show new responses in its API. It says this can be about 30 minutes, but it was much faster when I tried it.

## Deploy

Add the variables from `.env` to the **Production** environment. Use the Environment Variables page in the dashboard, or `npx trigger.dev env set`. Then deploy:

```bash
npm run deploy
```

The schedule is in `src/trigger/daily-screening.ts`. It is set to 9:00 in India and only runs in production:

```ts
cron: { pattern: '0 9 * * *', timezone: 'Asia/Kolkata', window: '0m', environments: ['PRODUCTION'] },
```

On the free Trigger.dev plan, a schedule can start up to an hour later than the time you set.

Each daily run covers applications up to one hour before it starts, because of the delay in Typeform's API. The next run continues from there. If a day fails, run `screen-now` with enough hours to cover it.

## Before you use it for real hiring

- Tell applicants that software helps sort their applications. The sample form does this on its first page.
- Check the rules where you hire. Some places have laws about automated tools in hiring.
- Read some of the applications that were not shortlisted, so you know what the agent misses.
- Applications are personal data. They are stored in Typeform and in your Trigger.dev runs, and they are sent to the model provider.

## Tests

```bash
npm test
```

The tests cover the verdicts, the quote check, resume reading, the Typeform client and the email.
