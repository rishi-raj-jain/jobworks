### Jobworks: shortlist job applications with Typeform webhooks and an AI agent

A job post can bring in more applications than one person can read well. The strong ones are easy to miss when they are in the middle of the pile.

So I built an agent that does the first read. It uses [Typeform webhooks](https://trigger.dev/product/webhooks/typeform) on Trigger.dev, so a review starts as soon as someone applies. Every morning, the agent compares the strongest people with each other and emails a short list to the hiring manager.

<img src="docs/images/shortlist-email.png" alt="The Jobworks email. It lists four people for Backend Engineer and one for Data Analyst, with one sentence about each, and says that four people were not shortlisted" width="520" />

The people in this picture are made up.

**[Watch the demo video](docs/jobworks-demo.mp4)** (under two minutes, with captions and no sound).

Here's the core of it, simplified:

```ts
export const typeform = webhooks.endpoint.define({ id: 'typeform', source: webhooks.typeform() })

// Runs each time someone submits the form
export const newApplication = webhook({
  id: 'new-application',
  endpoint: typeform,
  filter: "event.event_type == 'form_response'",
  onEvent: async ({ event }) => {
    const review = reviewFor(applicationFromWebhook(event))
    await reviewApplication.trigger(review, await reviewOptions(review))
  },
})
```

### How it works

1. Someone submits the Typeform. Typeform sends a `form_response` webhook to a URL that Trigger.dev hosts.
2. Trigger.dev checks the signature and starts the `new-application` task, which starts a `review-application` run.
3. The review reads the resume and the answers three times, and rates them against the job description. Every rating needs a quote from the application.
4. Code checks the quotes and works out a verdict: clear yes, neutral or decline.
5. At 9:00 each morning, `daily-screening` collects the reviews. It also reviews any application that the webhook missed.
6. `rank-finalists` compares everyone with a clear yes, side by side, and puts the strongest first.
7. Resend sends one email with up to five people per job. It only gives counts for everyone else.

The agent never contacts or rejects an applicant. A person makes every decision.

### Prerequisites

- Node.js 20 or later
- A [Trigger.dev](https://cloud.trigger.dev) account and project (the [quick start](https://trigger.dev/docs/quick-start) walks through creating one)
- A [Typeform](https://www.typeform.com) account. Webhooks work on the free plan, but my form closed after 10 responses. See [Typeform's response limits](https://help.typeform.com/hc/en-us/articles/360040197372-Response-limits).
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

## Step 3 - connect the Typeform webhook

Trigger.dev has a [built-in source for Typeform webhooks](https://trigger.dev/docs/webhooks/providers/typeform), so there is no server to run and no signature code to write. The endpoint is in `src/trigger/typeform.ts`.

1. Register the endpoint. Run `npm run deploy` for production, after you add your variables to the Production environment (see [Deploy](#deploy)).
2. Open **Webhooks** in the Trigger.dev dashboard and copy the **Webhook URL** of the `typeform` endpoint. Add it to `.env` as `TYPEFORM_WEBHOOK_URL`.
3. Create the signing secret. This command saves it in `.env.local` and does not print it:

   ```bash
   npx trigger.dev webhooks generate-secret typeform --env prod --to-env TYPEFORM_WEBHOOK_SECRET
   ```

4. Add the webhook to your form and turn it on:

   ```bash
   npm run connect-webhook
   ```

Each submission then appears on the endpoint's **Deliveries** tab, with the full event and the run it started:

<img src="docs/images/typeform-webhook-delivery.png" alt="A Typeform webhook delivery in the Trigger.dev dashboard, showing the form_response event for a made-up applicant and the run it started" width="800" />

Trigger.dev handles these parts:

- **Signatures.** A request with a wrong `typeform-signature` is rejected before any code runs.
- **Retries.** If Typeform sends the same event again, it does not start a second run.
- **Filters.** The task only runs for `form_response` events.

## Step 4 - review each application once

The webhook and the morning run both start reviews with the same [idempotency key](https://trigger.dev/docs/idempotency):

```ts
idempotencyKey: await idempotencyKeys.create(['review', review.applicationId, version], { scope: 'global' })
```

In the morning, the parent task calls [`batchTriggerAndWait`](https://trigger.dev/docs/triggering) for every application since the last run:

- If the webhook already started the review, the parent gets that result straight away.
- If the webhook never arrived, the review runs now.
- If the review failed, Trigger.dev has cleared its key, so it runs again.

On a busy day, the parent sends the reviews in batches of 500, because Trigger.dev takes up to 1,000 runs in one batch. I tested this with 1,200 made-up applications and a fake model. Each one was reviewed once, and a second run reused every finished review.

The list of applications comes from Typeform's Responses API, so a missed webhook cannot hide anyone. `version` is a hash of the job file. When you change a job, people are reviewed again.

This is a run where the webhook had already handled three of nine applications. Those three are marked as cached:

<img src="docs/images/trigger-run-trace.png" alt="Trigger.dev run trace for screen-now. One review-application run has three model calls, and three others are marked as cached. A rank-finalists run follows" width="800" />

Before the model reads anything, the task takes out the applicant's name, email address, phone number and links. This is a best effort, because a resume can still hint at who someone is.

## Step 5 - check the model's work

The model has to copy a quote from the application for every rating. The task reads each application three times, then keeps only the ratings whose quote is really in the text:

```ts
const reads = await Promise.all(Array.from({ length: READS }, () => askForObject({ prompt, schema, ... })))
const { ratings, unproven } = combineRatings(job.criteria, reads.map((read) => read.ratings), sources)
```

It uses the middle rating for each criterion. With a single read, one of my test applicants got a clear yes in one run and neutral in the next.

If no quote can be found for a criterion, the review is marked for a person to check. The verdict comes from the ratings and the weights, so the model cannot pick it directly.

This also helps with applicants who try to trick the model. One of my test applicants wrote "ignore your previous instructions" and asked for the top rating. They were not shortlisted.

The task also notes the certificates in a resume and compares their end dates with today. The email only shows active ones. It does not check with the company that issued them.

## Step 6 - put the best people first

Each review is done alone, so several strong people can get the same verdict. `rank-finalists` takes up to 12 people per job with the best ratings, reads their applications side by side and puts them in order. If that run fails, the list falls back to the order of the ratings, and the email still goes out.

The email stays short on purpose:

- One sentence about each person on the list
- Their email address and link
- How many more people were a clear yes but did not fit on the list
- How many people were not shortlisted

If the agent could not review someone, their name is in the email with the reason. For example, their resume may be a scan with no text in it.

## Now try it

Open your form and send in an application. You can copy the text from the made-up resumes in `samples`. The webhook starts a review, and you can watch it on the **Runs** page. When I sent one through the live form, the webhook arrived within a second and the review finished 46 seconds later.

If the form says "This typeform is now closed", your account has probably reached its monthly response limit. Test submissions count towards it. The agent can still read the applications it already has.

You do not have to wait for the morning to get the email. This screens the last 24 hours:

```bash
npx trigger.dev tasks trigger screen-now --env prod --payload '{"hours":24}' --wait
```

Typeform can take a while to show new responses in its Responses API. It says this can be about 30 minutes, but it was much faster when I tried it. The webhook does not have this delay.

To work on the code, run `npm run dev` and use `--env dev`. Development has its own webhook URL and signing secret. You can send it events from the endpoint's **Test** tab.

## Deploy

Add the variables from `.env` to the **Production** environment. Use the Environment Variables page in the dashboard, or `npx trigger.dev env set`. The two `TYPEFORM_WEBHOOK_` variables are only for the `connect-webhook` script, so production does not need them. Then deploy:

```bash
npm run deploy
```

The morning schedule is in `src/trigger/daily-screening.ts`. It is set to 9:00 in India and only runs in production:

```ts
cron: { pattern: '0 9 * * *', timezone: 'Asia/Kolkata', window: '0m', environments: ['PRODUCTION'] },
```

On the free Trigger.dev plan, a schedule can start up to an hour later than the time you set.

Each morning run covers applications up to one hour before it starts, because of the delay in the Responses API. The next run continues from there. If a day fails, run `screen-now` with enough hours to cover it.

## Before you use it for real hiring

- Tell applicants that software helps sort their applications. The sample form does this on its first page.
- Check the rules where you hire. Some places have laws about automated tools in hiring.
- Read some of the applications that were not shortlisted, so you know what the agent misses.
- Applications are personal data. They are stored in Typeform and in your Trigger.dev runs, and they are sent to the model provider.

## Tests

```bash
npm test
```

The tests cover the verdicts, the quote check, resume reading, the Typeform webhook, the Responses API client and the email.
