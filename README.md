# AI ROOM

AI ROOM is a multi-agent workspace for coordinating different AI model providers in one interface.

## Current status

This repository contains the first UI prototype. It is intentionally in **demo mode**:
- The dashboard, navigation, agent cards, and chat interface are implemented.
- Chat messages are held only in the browser's current page state.
- Gemini, OpenRouter, Supabase, and GitHub automation are not connected yet.
- No API keys or secrets are required to preview the current interface.

## Planned architecture

- **Frontend:** Next.js App Router, React, TypeScript, Tailwind CSS
- **AI orchestration:** server-side Next.js route handlers
- **Model providers:** Google Gemini API and OpenRouter
- **Persistence and authentication:** Supabase with Row Level Security
- **Code workspace:** GitHub repositories and reviewable changes
- **Deployment:** Vercel

## Specialist agents

1. **Planner** — decomposes requests into tasks.
2. **Coder** — proposes code changes.
3. **Reviewer** — reviews quality and security.
4. **Tester** — prepares and evaluates tests.

## Local development

Requires Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000 in your browser.

## Environment variables

Do not commit real API keys. A future server-side integration will use environment variables such as:

```env
GEMINI_API_KEY=
OPENROUTER_API_KEY=
```

Keep real values in a local `.env.local` file or a hosting provider's encrypted environment-variable settings. Never expose provider keys in client-side code.

## Development rule

All work in this project must stay inside this repository. Do not edit unrelated repositories or files.


## Secure AI provider setup

In Vercel, open the **ai-room** project, then **Settings → Environment Variables**.
Add these variables to the **Production** environment:

- `AI_ROOM_ACCESS_CODE`: a random private access phrase of at least 24 characters (32+ recommended). This is the app's shared access code, not an AI API key.
- `GEMINI_API_KEY`: optional Google Gemini API key.
- `OPENROUTER_API_KEY`: optional OpenRouter API key.
- `GEMINI_MODEL`: optional; defaults to `gemini-3.5-flash-lite`.
- `OPENROUTER_MODEL`: optional; defaults to `openrouter/free`.

Add only the provider key you have. Keep all secrets out of GitHub and never use a `NEXT_PUBLIC_` prefix for them. Save the variables and redeploy for the changes to take effect.

The chat route checks the shared access code on the server before making a provider request. This is a basic private-use gate, not a substitute for individual accounts; Supabase Auth and persistent rate limiting should be added before wider public use.
