import type { Job } from './types'

export const backendEngineer: Job = {
  id: 'backend-engineer',
  title: 'Backend Engineer',
  company: 'Tidewater Fulfillment',
  description: `About the role
You will own the order and shipping services that our warehouses use every day. The team is small, so each engineer builds features, runs them in production and fixes them when they break.

What you will do
- Design and build backend services in TypeScript on Node.js
- Look after our Postgres databases, including schema changes and slow queries
- Deploy to AWS, set up alerts and share the on-call rota
- Find the real cause when something breaks, and make sure it does not happen again

What you need
- Experience building a backend service and running it in production
- Hands-on work with TypeScript and Postgres
- Clear writing, because most of our decisions are made in documents

Nice to have
- Experience with queues or event-driven systems
- AWS or Kubernetes experience. A certificate is welcome but not required.`,
  criteria: [
    {
      id: 'production_ownership',
      name: 'Ran a backend in production',
      lookFor: 'Built and operated a backend service that real users or teams depended on. It is clear what they did themselves, and how big or busy it was.',
      weight: 4,
      mustHave: true,
    },
    {
      id: 'typescript_postgres',
      name: 'TypeScript and Postgres',
      lookFor: 'Hands-on work with both TypeScript and Postgres, with detail such as schema changes, slow queries, transactions or types. Only one of the two is a 2 at most.',
      weight: 3,
      mustHave: true,
    },
    {
      id: 'debugging',
      name: 'Finds the real cause of problems',
      lookFor: 'A specific production problem, the steps they took to find the cause, and what they changed so it would not happen again.',
      weight: 3,
    },
    {
      id: 'cloud_and_queues',
      name: 'Cloud, queues and events',
      lookFor: 'Real work with AWS, Kubernetes, queues or event-driven systems. A certificate with no work to back it up is a 1.',
      weight: 1,
      bonus: true,
    },
    {
      id: 'clear_writing',
      name: 'Explains things clearly',
      lookFor: 'Easy to follow and specific. Do not mark down grammar or spelling mistakes.',
      weight: 1,
    },
  ],
}
