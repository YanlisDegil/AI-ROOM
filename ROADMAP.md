# AI ROOM — Development Roadmap

## Product goal
A mobile-friendly workspace that combines a shared AI chat room with a control panel and a multi-agent workflow.

## Technology
- Next.js App Router + TypeScript
- Tailwind CSS
- Supabase (authentication, database, Row Level Security)
- OpenRouter and Google Gemini APIs
- GitHub integration
- Vercel deployment

## Development phases

### 1. Repository and development environment
- [x] GitHub repository
- [ ] Codespaces setup

### 2. Interface and navigation
- [x] Dashboard
- [x] Chat room interface
- [x] Main navigation
- [ ] Mobile interaction review

### 3. Agent and orchestrator infrastructure
- [x] Planner role definition
- [x] Coder role definition
- [x] Reviewer role definition
- [x] Tester role definition
- [ ] Agent execution and orchestration

### 4. Model providers
- [x] Server-side Gemini connection
- [x] Server-side OpenRouter connection
- [ ] Model selection and provider fallback
- [ ] Provider health checks

### 5. Supabase backend
- [ ] Authentication
- [ ] Database schema
- [ ] Row Level Security policies
- [ ] Persistent chat history

### 6. GitHub integration
- [ ] Repository connection
- [ ] Proposed code changes
- [ ] User approval before applying changes

### 7. Testing and deployment
- [ ] Production build verification
- [ ] API route tests
- [ ] Mobile browser tests
- [ ] Production deployment verification

## Security requirements
- Keep provider API keys only in server-side environment variables.
- Never expose secrets through `NEXT_PUBLIC_*` variables.
- Never commit real `.env` files or API keys.
- Add authentication and durable rate limiting before exposing provider-backed endpoints broadly.
- Require explicit user approval before applying AI-generated repository changes.

## Working rules
- Make changes only in this repository.
- Preserve existing working features.
- Prefer small, independently verifiable changes.
- Keep the interface usable on mobile devices.
- Prefer free tiers and avoid unexpected paid usage.
