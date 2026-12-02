# AGENTS.md

## Project

Nuxt 4 (Vue 3 + TypeScript) job-search agent for the Chilean IT market. SSR app in `app/`, Nitro routes in `server/`, shared code in `shared/` via `#shared/*`. UI copy, prompts and tool descriptions are in Spanish — keep it that way.

**This checkout runs on Bun, not Node:** `shared/drizzle/db.ts` imports `bun:sqlite`, `nuxt.config.ts` sets Nitro `preset: 'bun'`, and the `package.json` scripts use `bun --bun`. `README.md` and `.github/workflows/e2e.yml` still show pnpm/Node 22 and are stale; trust `package.json` + `bun.lock`.

## Commands

- `bun install` — runs the postinstall (`scripts/copy-pdf-fonts.mjs` + `nuxt prepare`); re-run after adding deps/modules.
- `bun run dev` — dev server on `http://localhost:3000`.
- `bun run build` then `bun run start` — the built server is `bun .output/server/index.mjs`; there is no `node --env-file` step anymore.
- `bun run lint` — oxlint (keep it clean).
- `bun run fmt` / `bun run fmt:check` — oxfmt, single quotes. **It formats Markdown too**, so it rewrites `README.md` / this file.
- `bun run db:generate` → `bun run db:migrate`; also `db:push`, `db:studio`.
- No unit tests and no typecheck (`vue-tsc` is not installed); e2e is the only suite.
- E2E: `npx e2e run --tag smoke` / `--tag live`, or one test with `npx e2e run tests/<file>.e2e.ts:<line>`. The `test:e2e:smoke` / `test:e2e:live` package scripts wrap the same commands; there is no default `test:e2e` script. The e2e CLI/tests still run on Node + `better-sqlite3`.

## Testing (e2e)

- `e2e.config.ts` starts Nuxt with `E2E_TEST=1` (no DevTools), `DB_FILE_NAME=.e2e/test.db`, a compatible model at `localhost:9931`, and `workers: 1` because app and tests share one SQLite file.
- **Bun gotcha:** the config still launches Nuxt with `node node_modules/nuxt/bin/nuxt.mjs dev`, but the app imports `bun:sqlite`; change that target's executable to `bun` before expecting e2e to boot.
- `tests/utils/test-db.ts` has a hand-written copy of the SQL schema and creates it at config import. Mirror every `shared/drizzle/schema.ts` change there (and generate a migration) or e2e breaks; the `db` fixture resets tables per test and exposes `seedOffers` / `seedCv` / `seedTailoredCv`.
- `app.open()` resolves before hydration: call `waitForHydration(browser)` from `tests/utils/hydration.ts` before touching forms/chat.
- `live` defaults: `E2E_MODEL_BASE_URL=http://localhost:9931/v1`, `E2E_MODEL_NAME=tester`, `E2E_MODEL_API_KEY=local`. `/api/cv` needs a structured-output provider; live chat needs `NUXT_APIFY_API_KEY` in the process env because `e2e.config.ts` doesn't pass it.
- Vite re-optimizes and reloads mid-test when it discovers a client dep not listed in `vite.optimizeDeps.include` (`nuxt.config.ts`); add new ones there.
- `.e2e/` is generated output (logs, traces, cache): read it, don't edit it. Repo-local guide: `.agents/skills/e2e/SKILL.md` (also `.claude/skills/e2e/`); `.mcp.json` registers `npx e2e mcp`.
- CI (`.github/workflows/e2e.yml`) still uses pnpm + Node 22 and expects a pnpm lockfile — update it if you touch CI.

## Env

- `.env` is gitignored and holds secrets — don't read it into the transcript and never commit it; `.env.example` is the template.
- Bun auto-loads `.env` for dev and `bun run start`; the built server no longer needs `--env-file`.
- `DB_FILE_NAME` — SQLite path; `useDb()` and `drizzle.config.ts` fall back to `./agent-job.db` when it is unset/empty. `*.db*` is gitignored.
- `NUXT_APIFY_API_KEY` — Apify MCP bearer token; `POST /api/chat` returns 500 when missing.
- `NUXT_OPENAI_API_KEY` / `NUXT_ANTHROPIC_API_KEY` — native providers, listed only when set.
- `NUXT_BASE_URL` — OpenAI-compatible endpoint; it must serve `/models` (Bearer `NUXT_MODEL_API_KEY`; any non-empty value for local servers).
- `NUXT_DEFAULT_MODEL` — preselected model id, e.g. `openai:gpt-5-mini`.
- Models are not configured in `.env`: the catalog comes from adapter lists (`OPENAI_CHAT_MODELS` filtered to chat models, `ANTHROPIC_MODELS`) plus `GET {NUXT_BASE_URL}/models`. Compatible results cache 10 min on success / 60 s on failure; a failed endpoint hides that provider. Only `openai | anthropic | compatible` are supported; `@tanstack/ai-gemini` is installed but not wired in.
- Model ids are namespaced `provider:model`. `server/ai/utils/providers.ts` reads `useRuntimeConfig()` per call, so restart the dev server after changing credentials. The UI fetches `/api/models` and stores the id in the `ai-model` cookie.
- README's Setup still mentions a Tavily key; there is no `NUXT_TAVILY_API_KEY` in the code or `.env.example`.

## Database

- `shared/drizzle/db.ts` — `useDb()` lazy singleton over `drizzle-orm/bun-sqlite` + `bun:sqlite`; path is `DB_FILE_NAME || './agent-job.db'`. It sets **no** WAL or `foreign_keys` pragmas (the e2e test DB does), so don't rely on `ON DELETE CASCADE` in the app without enabling them.
- `server/ai/utils/tools.ts` calls `useDb()` at module scope, so importing it opens the DB; a bad path breaks `/api/chat` at import time.
- drizzle-orm is `1.0.0-rc.4` → use the 1.0 API (`drizzle({ client })`, `int().primaryKey()`, `text({ length })`, `sqliteTable(name, cols, (t) => [primaryKey(...), index(...)])`); v0 snippets from docs/blogs won't compile.
- Migrations are committed: edit `shared/drizzle/schema.ts`, then `bun run db:generate` → `bun run db:migrate`. Output is `drizzle/<timestamp>_<name>/` (`migration.sql` + `snapshot.json`; 1.0 layout, no `meta/_journal.json`). `db:push` syncs without history.
- `shared/drizzle/repository.ts` — `saveCvProfile()` writes `cv_profiles` plus lowercased/deduped `cv_skills` in one transaction and **deletes `tailored_cvs`**; `getCvProfile()` returns the latest row by `createdAt`. `saveTailoredCv()` upserts one `tailored_cvs` row per `offer_id` (`onConflictDoUpdate`, stable `id`); also `getTailoredCv(id)`, `getOfferById(id)`, `searchOffers(query, limit)`. `GET /api/offers` left-joins `tailored_cvs` to expose `tailoredCvId`.

## Architecture

- `app/` is the Nuxt 4 `srcDir`; components are auto-imported. `app/app.vue` wraps every route in the `dashboard` layout (Panel / Chat / Subir CV / Todas tus ofertas). Tailwind v4 + daisyUI live in `app/assets/css/main.css` (`garden` plus a custom `claro` theme, but the layout hardcodes `data-theme="garden"`).
- Pages: `index.vue` (stats + top offers, SSR `useFetch`), `chat.vue` → `ChatPanel.vue`, `subir-cv.vue` (PDF upload + `ModelSelect`), `ofertas.vue` (full table + `Pagination`).
- `app/composables/useOffersTable.ts` owns the TanStack Table **v9** setup (`useTable` + `tableFeatures`, not v8's `useVueTable`); pages just wire `OffersTable` + `Pagination`. No default sort — clicking a header toggles it. The CV column renders `TailorCvButton`.
- `POST /api/chat` validates an AG-UI `RunAgentInput` (`threadId`, `runId`, `messages`, `tools`, `context`) via `chatParamsFromRequestBody`; a bare `{ messages }` body is rejected. The per-request model arrives in `forwardedProps.model` (the client does `sendMessage(content, { body: { model } })`) and is whitelisted by `resolveAdapter()`; unknown ids are 400. SSE via `toServerSentEventsResponse`; the agent loop is capped at 20 iterations.
- Search uses the Apify MCP over HTTP; `server/api/chat.post.ts` enables only `search-actors`, `fetch-actor-details`, `call-actor` (Bearer `NUXT_APIFY_API_KEY`). `server/ai/utils/system.ts` is the Spanish spec for tool use (search → extract → score → save, only `match >= 60`); update it whenever tool behaviour changes. Local tools passed to `chat()`: `get_cv_data`, `save_job_tool` (unique `url`, `onConflictDoNothing`, `match` 0–100), `find_offers`, `generate_tailored_cv`. `save_profile` is defined but **not** passed → dead code unless wired.
- Chat history is `memoryPersistence()` in `server/ai/utils/persistence.ts` → in-process only, wiped on restart; `GET /api/chat` reconstructs it. `ChatPanel.vue` hardcodes `threadId: 'chat-id'` + `persistence: true`, so every browser shares one thread per process.
- `server/ai/utils/providers.ts` — `getDefaultModelId()` honours `NUXT_DEFAULT_MODEL`, then prefers `gpt-5-mini` / `claude-sonnet-4-5`, then the first available. `resolveAdapter()` is async and whitelists ids.
- `server/api/models.get.ts` → `/api/models` returns `{ models, default }`, never keys; labels in `shared/models.ts`, rendering in `app/components/ModelSelect.vue`, cookie in `app/composables/useModelSelection.ts`.
- `server/api/cv.post.ts` — `POST /api/cv`: multipart field **`file`** (plus optional `model`), PDF only (415), ≤ 5 MB (413), text extracted with `unpdf`, structured output validated by `CvSchema` → `saveCvProfile`; unreadable/empty PDF → 422. Needs a provider with structured output.
- `server/api/offers.get.ts` — `GET /api/offers?limit=N` → `{ offers }` ordered by id desc; `limit` is capped at 100, invalid values are ignored; each offer includes `tailoredCvId`.
- `shared/cvSchema.ts` — zod `CvSchema` + `CvProfile` type, shared by CV extraction and the `cv_profiles.data` JSON column; `TailoredCvDraftSchema` + `TailoredCvDraft` for adapted-CV generation. `shared/types.ts` holds `Offer`, `ProviderId`, `ModelOption`, `ModelsResponse`, `TailoredCvResult`; `shared/models.ts` holds `PROVIDER_LABELS` / `toModelId`.

## CV adaptado (por oferta)

- Only on request (chat `generate_tailored_cv`, or the **Generar CV** / **Regenerar** button in the **CV** column of `/ofertas`); never automatic. One adapted CV per offer, always in Spanish, **overwritten on regeneration** (no version history, no `/mis-cvs`). `saveCvProfile()` wipes them when a new CV is uploaded.
- Table `tailored_cvs`: `id` text PK, `offer_id` integer NOT NULL **UNIQUE** → `offers.id` ON DELETE CASCADE, `profile_id` text NOT NULL → `cv_profiles.id` ON DELETE CASCADE, `model`, `data` JSON `CvProfile`, `changes`/`gaps` JSON `string[]`, `created_at`/`updated_at`.
- `POST /api/tailored-cvs` body `{ offerId, model? }` → 400 invalid id, 409 no CV, 404 no offer, 422 model failure; `GET /api/tailored-cvs/:id/pdf` → `application/pdf`, `Content-Disposition: attachment`, 404.
- `server/ai/utils/tailor.ts` — `tailorCv({ offerId, adapter, modelId })` uses `outputSchema: TailoredCvDraftSchema` (no `.optional()`, only `.nullable()`; `experience[].index` refers to the CV experience index) and returns a **narrative-only** draft. `mergeTailoredCv()` keeps facts from the DB (name, contact, company, title, dates, education, languages, certifications) and drops unsupported rewrites: new skills are filtered out against existing `skills`, rewritten text with **new numbers** falls back to the original, invented seniority in `headline` falls back to the original, invalid experience indexes are ignored. Chat tool: `createGenerateTailoredCvTool(adapter, modelId)`.
- `server/ai/utils/pdf.ts` — `renderCvPdf(cv): Promise<Buffer>`. **pdfmake 0.3** (pure JS), ATS one-column A4, Roboto; `setUrlAccessPolicy(() => false)` + `setLocalAccessPolicy(() => false)`. Fonts: `server/assets/fonts/roboto/*.ttf` copied from `pdfmake/fonts/Roboto` by `scripts/copy-pdf-fonts.mjs` (postinstall, `.ttf` gitignored, Apache-2.0), loaded via `useStorage('assets:server')` as `Buffer` with a `node:fs` fallback to `node_modules/pdfmake/fonts/Roboto`. A minimal Spanish CV always renders (unreadable input is neutralized; no external resources are fetched). Ambient types in `server/types/pdfmake.d.ts`.
- UI: `app/components/TailorCvButton.vue` (CV column, sends the `ai-model` cookie, local `tailoredCvId`, PDF download link `/api/tailored-cvs/:id/pdf`) and `app/components/TailoredCvCard.vue` (chat `tool-call` part `generate_tailored_cv`: offer, `changes`, `gaps`, PDF download). `ChatPanel.vue` renders tool parts and keeps assistant messages that only carry a `generate_tailored_cv` call; Spanish copy.
