# AI ROOM

AI ROOM is a multi-provider AI workspace built with Next.js.

## Current status

- Dashboard, navigation, agent cards, and chat interface are implemented.
- Chat requests are sent through a server-side Next.js route.
- Gemini and OpenRouter are supported.
- Provider API keys are read only on the server from Vercel Environment Variables.
- Chat history is currently held in the browser page state; persistent history and Supabase integration are not implemented yet.
- The four specialist agent cards (Planner, Coder, Reviewer, Tester) are currently role definitions; independent agent orchestration is a future step.

## Stack

- Next.js App Router, React, TypeScript, Tailwind CSS
- Gemini API and OpenRouter
- Vercel deployment
- Supabase persistence/authentication planned

## Local development

Requires Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Environment variables

Set provider keys in Vercel Project Settings → Environment Variables. Do not commit real keys and never expose them through `NEXT_PUBLIC_` variables.

The server accepts these existing variable names:

- Gemini: `Gemini` (also accepts `GEMINI_API_KEY`)
- OpenRouter: `OPENROUTER` or `OpenRouter2` (also accepts `OPENROUTER_API_KEY`)

Optional model overrides:

- `GEMINI_MODEL` (default: `gemini-3.8-flash`)
- `OPENROUTER_MODEL` (default: `openrouter/free`)

No application access code is required by the current chat flow. Since the endpoint is publicly callable, add durable rate limiting and user authentication before using paid API quotas or exposing it broadly.

## Development rule

All project work must stay inside this repository. Do not edit unrelated repositories or files.
