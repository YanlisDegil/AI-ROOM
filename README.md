# AI ROOM

AI ROOM is a multi-provider, multi-agent workspace built with Next.js App Router.

## Current architecture

A single server-side Orchestrator controls the workflow. Agents do not spawn other agents.

1. **Planner** analyses the request, dependencies, risks, and acceptance criteria.
2. **Coder** prepares the solution or code proposal using the Planner output.
3. **Reviewer** checks contradictions, security, correctness, and scope.
4. **Tester** prepares test cases and explicitly labels tests that have not actually run.
5. **Final synthesizer** combines the specialist outputs into one consistent user response. If synthesis providers fail, a deterministic fallback combines the available results.

All agents in a request receive the same persisted room conversation history and the relevant outputs from earlier steps. The UI exposes a provider/agent status panel and a user-triggered room introduction/connection test.

## Provider routing and failover

Provider credentials are read only on the server from Vercel Environment Variables. Current aliases supported from the existing Vercel project are:

- Gemini: `Gemini` or `GEMINI_API_KEY`
- OpenRouter: `OPENROUTER`, `OpenRouter2`, or `OPENROUTER_API_KEY`
- Groq: `groq` or `GROQ_API_KEY`
- DeepSeek: `DeepSeek` or `DEEPSEEK_API_KEY`
- OpenAI API: `CHATGPT` or `OPENAI_API_KEY`
- Ollama Cloud: `ollama` or `OLLAMA_API_KEY`

Model defaults can be overridden with `GEMINI_MODEL`, `OPENROUTER_MODEL`, `GROQ_MODEL`, `DEEPSEEK_MODEL`, `OPENAI_MODEL`, and `OLLAMA_MODEL`.

Fallback is bounded: each agent tries at most two configured, allowed provider candidates; each provider request has a timeout. HTTP quota/auth/provider failures and timeouts move the agent to its next candidate. This avoids infinite loops and stuck requests.

**Cost guard:** Gemini, Groq, and the OpenRouter free-model route are treated as free-tier candidates, but still have limits and their own terms. DeepSeek, OpenAI API, and Ollama Cloud are treated as potentially billable and are disabled unless `AI_ROOM_ALLOW_PAID_PROVIDERS=true` is explicitly set. A key being present does not prove it is valid or free.

Important: `CHATGPT` must contain an OpenAI Platform API key to call the OpenAI API. A ChatGPT app sign-in, subscription, or session cookie is not an API key.

## Shared memory

The app uses Supabase Postgres via the server-side REST API.

1. Open the Supabase SQL Editor for the AI ROOM project.
2. Run the SQL in [supabase/schema.sql](supabase/schema.sql).
3. Add `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to the Vercel project as encrypted/sensitive Production variables.
4. Redeploy the application.

Only the server uses the service-role key. It must never be prefixed with `NEXT_PUBLIC_`, returned to the browser, added to a prompt, or committed to GitHub.

Each browser gets its own random room UUID, persisted locally. To continue the same room on another device, copy the room link from the Chat Room page and open that link on the other device. **Anyone who has that link can access that room's conversation**, so share it only with trusted devices/people. A future authenticated account system is needed for private multi-device sync without a bearer room link.

The SQL schema enables RLS, denies direct anonymous/authenticated table access, and grants server-side access to the service role. It also creates an atomic rate-limit RPC (3 incoming chat/bootstrap requests per minute per client IP).

## Initial room handshake

Open the **Agents** section and choose **Odayı tanıt ve bağlantıları test et**. The same room charter and role boundaries are sent to each enabled provider. A provider is shown as online only if that live test succeeds; "key configured" alone is not considered online.

## GitHub and Vercel tool access

The model agents must never receive raw GitHub or Vercel tokens. A server-side tool gateway must hold project-scoped credentials, enforce a strict repository/project allowlist, log every action, and require user approval before writes, pull-request creation, production deployment, or destructive operations.

Environment placeholders are documented for `GITHUB_TOKEN` and `VERCEL_TOKEN`, but adding those keys alone does not implement the tool gateway. The app must not claim that it changed source files or deployed anything unless a corresponding tool call succeeds. Do not enable write actions on a public, unauthenticated endpoint.

Recommended credential scope:
- GitHub: fine-grained token limited to `YanlisDegil/AI-ROOM`, minimum repository permissions only.
- Vercel: token restricted to the intended team/project. Preview deployments first; production promotion requires explicit confirmation.

## Security and operational notes

- The chat endpoint is server-side, same-origin checked, and rate limited, but the project still needs user authentication/abuse protection before broad public use.
- A client-generated room UUID is a room identifier, not user authentication.
- Never commit real API keys or provider tokens.
- Do not automatically promote AI-generated code to `main` or production. Use a feature branch, preview build, automated tests, review, and user approval.
- An orchestration request makes multiple model calls and may consume provider quota faster than a single-model chat.

## Development

Requires Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Project boundary

All project work must stay inside this repository. Do not edit unrelated repositories or files.
