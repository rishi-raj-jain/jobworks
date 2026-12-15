import { createOpenAICompatible } from '@ai-sdk/openai-compatible'
import { generateText, tool } from 'ai'
import type { z } from 'zod'
import { requireEnv } from './env'

const DEFAULT_MODEL = 'claude-haiku-5-5'

/**
 * Every model call goes through the Neon AI Gateway's OpenAI-compatible API.
 * Set AGENT_MODEL to try another model the gateway serves.
 */
export function agentModel() {
  const gateway = createOpenAICompatible({
    name: 'neon-ai-gateway',
    baseURL: `${requireEnv('NEON_AI_GATEWAY_BASE_URL').replace(/\/+$/, '')}/v1`,
    apiKey: requireEnv('NEON_AI_GATEWAY_TOKEN'),
  })
  return gateway.chatModel(process.env.AGENT_MODEL?.trim() || DEFAULT_MODEL)
}

/**
 * Ask the model for an answer that matches a schema. The answer comes back as a
 * tool call, because the gateway does not support JSON output for Claude models.
 */
export async function askForObject<T>(options: { system: string; prompt: string; schema: z.ZodType<T>; functionId: string }): Promise<T> {
  const result = await generateText({
    model: agentModel(),
    system: options.system,
    prompt: options.prompt,
    tools: { submit: tool({ description: 'Submit your answer', inputSchema: options.schema }) },
    toolChoice: { type: 'tool', toolName: 'submit' },
    maxOutputTokens: 4000,
    experimental_telemetry: { isEnabled: true, functionId: options.functionId, recordInputs: false, recordOutputs: false },
  })
  const call = result.toolCalls.find((toolCall) => toolCall.toolName === 'submit')
  if (!call) throw new Error(`The model did not submit an answer (finish reason: ${result.finishReason})`)
  return options.schema.parse(call.input)
}
