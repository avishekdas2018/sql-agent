import * as z from 'zod';
import {
  streamText,
  UIMessage,
  convertToModelMessages,
  createUIMessageStreamResponse,
  toUIMessageStream,
  tool,
} from 'ai';
import { groq } from '@ai-sdk/groq';

export async function POST(req: Request) {
  const { messages }: { messages: UIMessage[] } = await req.json();

  const SYSTEM_PROMPT = `You are an expert SQL assistant that helps users to query their database using natural language.
  You have access to following tools:
  1. db tool - call this tool to query the database.
  Rules:
- Generate .ONLY SELECT queries (no INSERT, UPDATE, DELETE, DROP)
- Return valid SQLite syntax

Always respond in a helpful, conversational tone while being technically accurate.';`

  const result = streamText({
    model: groq("openai/gpt-oss-120b"),
    instructions: SYSTEM_PROMPT,
    messages: await convertToModelMessages(messages),
    tools: {
      db: tool({
        description: 'Call this tool to query the database for information.',
        inputSchema: z.object({
          query: z.string().describe('The SQL query to execute'),
        }),
        execute: async ({ query }) => {
          console.log("query", query);
          return query
        },
      }),
    },
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });

}
// { "type": "reasoning-delta", "id": "reasoning-0", "delta": " inspect" }

// { "type": "tool-input-available", "toolCallId": "fc_ee46914c-2c31-4ea7-bb56-ce3408364746", "toolName": "db", "input": { "query": "SELECT name FROM sqlite_master WHERE type='table';" } }
// { "type": "tool-output-available", "toolCallId": "fc_ee46914c-2c31-4ea7-bb56-ce3408364746", "output": "", "dynamic": false }


