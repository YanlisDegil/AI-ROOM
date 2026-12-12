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
