import type { Job } from './types'

export const dataAnalyst: Job = {
  id: 'data-analyst',
  title: 'Data Analyst',
  company: 'Tidewater Fulfillment',
  description: `About the role
You will help our warehouse and finance teams make better decisions with data. You will be the first analyst on the team, so you will choose what to measure and build the first dashboards.

What you will do
- Answer questions from warehouse managers with SQL
- Build and look after dashboards that people use every week
- Check the data for mistakes and fix them at the source
- Explain what the numbers mean to people who do not work with data

What you need
- Strong SQL, including joins, window functions and checking your own results
- Experience building dashboards in a tool such as Looker, Tableau, Power BI or Metabase
- Examples of analysis that changed a decision

Nice to have
- Python for analysis
- Experience in logistics, retail or operations`,
  criteria: [
    {
      id: 'sql',
      name: 'Strong SQL',
      lookFor: 'Real analysis work in SQL, with detail such as window functions, large tables, data models or how they checked the results. SQL in a list of skills with no work to back it up is a 1.',
      weight: 4,
      mustHave: true,
    },
    {
      id: 'decisions',
      name: 'Analysis that changed a decision',
      lookFor: 'A question they answered with data, what they found, and what the business did because of it.',
      weight: 4,
      mustHave: true,
    },
    { id: 'dashboards', name: 'Dashboards people use', lookFor: 'Built and maintained dashboards in a named tool, and says who used them.', weight: 2 },
    { id: 'data_quality', name: 'Checks the data', lookFor: 'Found or prevented mistakes in data, and fixed the cause.', weight: 1 },
    { id: 'python', name: 'Python for analysis', lookFor: 'Used Python for real analysis or automation.', weight: 1, bonus: true },
  ],
}
