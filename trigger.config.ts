import { defineConfig } from '@trigger.dev/sdk'

export default defineConfig({
  project: 'proj_egpouyqhvhiiaquksrgv',
  dirs: ['./src/trigger'],
  maxDuration: 300, // seconds
  retries: {
    enabledInDev: true,
    default: {
      maxAttempts: 3,
      minTimeoutInMs: 2000,
      maxTimeoutInMs: 30000,
      factor: 2,
      randomize: true,
    },
  },
})
