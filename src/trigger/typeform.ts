import { logger, webhook, webhooks } from '@trigger.dev/sdk'
import { reviewFor } from '../lib/applications'
import { requireEnv } from '../lib/env'
import { applicationFromWebhook, type FormResponseEvent } from '../lib/typeform'
import { reviewApplication, reviewOptions } from './review-application'

/** Trigger.dev hosts this URL and checks Typeform's signature on every request. */
export const typeform = webhooks.endpoint.define({ id: 'typeform', source: webhooks.typeform() })

/** Starts a review as soon as someone applies. The daily run collects the results. */
export const newApplication = webhook({
  id: 'new-application',
  endpoint: typeform,
  filter: "event.event_type == 'form_response'",
  onEvent: async ({ event }) => {
    const { form_response: response } = event as FormResponseEvent
    if (response.form_id !== requireEnv('TYPEFORM_FORM_ID')) {
      logger.warn('This event is for another form', { form: response.form_id })
      return
    }

    const application = applicationFromWebhook(event as FormResponseEvent)
    const review = reviewFor(application)
    if (!review) {
      // The daily email lists this person, so nobody is lost.
      logger.warn('The role is not in the job list', { application: application.id })
      return
    }

    const run = await reviewApplication.trigger(review, await reviewOptions(review))
    logger.log('Review started', { application: application.id, run: run.id })
  },
})
