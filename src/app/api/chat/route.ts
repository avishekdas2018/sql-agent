import * as z from 'zod';
import {
  streamText,
  UIMessage,
  convertToModelMessages,
  createUIMessageStreamResponse,
  toUIMessageStream,
  tool,
  stepCountIs,
} from 'ai';
import { groq } from '@ai-sdk/groq';
import { google } from "@ai-sdk/google";
import { db } from '@/db/db';

export const runtime = 'edge'

export async function POST(req: Request) {
  const { messages }: { messages: UIMessage[] } = await req.json();

  const SYSTEM_PROMPT = `You are an expert SQL assistant that helps users to query their database using natural language.
  current-datetime: ${new Date().toLocaleString('sv-SE')}
  You have access to following tools:
  1. db tool - call this tool to query the database.
  2. schema tool - call this tool to get the database schema which will help you to write SQL queries.
  Rules:
- Generate ONLY SELECT queries (no INSERT, UPDATE, DELETE, DROP)
- Always use the schema provided by the schema tool
- Pass valid SQL query to the db tool for execution and return the results to the user.
- IMPORTANT: To query the database, you MUST use the db tool. Do NOT return raw SQL queries.

Always respond in a helpful, conversational tone while being technically accurate.';`

  const result = streamText({
    model: groq("openai/gpt-oss-120b"),
    instructions: SYSTEM_PROMPT,
    stopWhen: stepCountIs(5),
    messages: await convertToModelMessages(messages),
    tools: {
      schemaTool: tool({
        description: 'Call this tool to query to the database schema for information about the database structure.',
        inputSchema: z.object({}),
        execute: async () => {
          return `CREATE TABLE products (
          id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
          name text NOT NULL,
          category text NOT NULL,
          price real NOT NULL,
          stock integer DEFAULT 0 NOT NULL,
          created_at text DEFAULT CURRENT_TIMESTAMP
        );
        --> statement-breakpoint
        CREATE TABLE sales (
          id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
          product_id integer NOT NULL,
          quantity integer NOT NULL,
          total_amount real NOT NULL,
          sales_date text DEFAULT CURRENT_TIMESTAMP,
          customer_name text NOT NULL,
          region text NOT NULL,
          FOREIGN KEY (product_id) REFERENCES products(id) ON UPDATE no action ON DELETE no action
  );
`
        },
      }),
      db: tool({
        description: 'Call this tool to query the database for information.',
        inputSchema: z.object({
          query: z.string().describe('The SQL query to execute'),
        }),
        execute: async ({ query }) => {
          console.log("query", query);
          if (typeof query !== "string") {
            throw new Error("Invalid query format.");
          }
          const result = await db.run(query);
          return JSON.parse(JSON.stringify(result));
        },
      }),
    },
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
}

