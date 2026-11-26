# AGENTS.md

## Project

Nuxt 4 (Vue 3 + TypeScript) job-search agent for the Chilean IT market. SSR app in `app/`, Nitro routes in `server/`, code shared by both in `shared/` (alias `#shared/*`). Prompts, tool descriptions and UI copy are in Spanish — keep it that way. Requires Node 22+.

## Commands

- `pnpm dev` — dev server on `http://localhost:3000`
- `pnpm build` → `pnpm start` runs the built server (`node --env-file=.env .output/server/index.mjs`; needs Node ≥ 22 for `--env-file`)
- `pnpm generate` / `pnpm preview` — static build / preview
- `pnpm lint` — oxlint (currently clean, keep it clean)
- `pnpm fmt` / `pnpm fmt:check` — oxfmt, single quotes (`.oxfmtrc.json`). **oxfmt also formats Markdown**, so `pnpm fmt` rewrites `README.md` / `AGENTS.md`.
- `pnpm test:e2e` — deterministic e2e (excludes `live`); the only test suite (no unit tests, no typecheck — vue-tsc is not installed). The runner starts the app itself; see Testing.
- `pnpm test:e2e:smoke` / `pnpm test:e2e:live` — tags `smoke` / `live` only. `live` needs an OpenAI-compatible model endpoint (default local; see Testing) and, for chat, `NUXT_APIFY_API_KEY`.
- `pnpm db:push` / `db:generate` / `db:migrate` / `db:studio` — drizzle-kit (see Database)
- `pnpm install` → runs `node scripts/copy-pdf-fonts.mjs` + `nuxt prepare` (postinstall); re-run it after adding deps or modules.
- New native deps must be allowlisted in `allowBuilds` in `pnpm-workspace.yaml`, otherwise pnpm blocks their install scripts.

## Testing (e2e)

- `pnpm exec e2e run tests/<file>.e2e.ts:<line>` runs one test; CI: `pnpm exec e2e-web install chromium --with-deps` then `pnpm exec e2e run --tag smoke --reporter list,junit`. Keep new deterministic tests tagged `smoke`.
- `e2e.config.ts` starts Nuxt with `E2E_TEST=1` (disables the DevTools overlay) and `DB_FILE_NAME=.e2e/test.db`; `workers: 1` because app and tests share one SQLite file. `.e2e/` is generated output (logs, traces, cache) — read it, don't edit it.
- `tests/utils/test-db.ts` keeps a hand-written copy of the SQL schema; mirror any `shared/drizzle/schema.ts` change there (and generate a migration) or e2e breaks. The `db` fixture resets tables per test and exposes `seedOffers` / `seedCv` / `seedTailoredCv`.
- `app.open()` resolves before Vue hydration: call `waitForHydration(browser)` from `tests/utils/hydration.ts` before touching forms/chat (it waits for `window.__APP_READY__`, set by `app/plugins/e2e-ready.client.ts`).
- `live` defaults: `E2E_MODEL_BASE_URL=http://localhost:9931/v1`, `E2E_MODEL_NAME=tester`, `E2E_MODEL_API_KEY=local`. `/api/cv` additionally needs a provider with structured output. The runner env does not pass Apify credentials, so live chat needs `NUXT_APIFY_API_KEY` from `.env`/process env.
- Repo-local e2e guide: `.agents/skills/e2e/SKILL.md` (also `.claude/skills/e2e/`); `.mcp.json` registers `npx e2e mcp`.

## Env

- `.env` is gitignored and holds secrets — don't read it into the transcript and never commit it. `.env.example` is the template.
- `DB_FILE_NAME` — SQLite path required by `useDb()`; drizzle-kit falls back to `./agent-job.db` when unset. `*.db*` is gitignored.
- `NUXT_APIFY_API_KEY` — Apify MCP bearer token; `POST /api/chat` returns 500 when missing.
- `NUXT_OPENAI_API_KEY` / `NUXT_ANTHROPIC_API_KEY` — native providers, listed only when set.
- `NUXT_BASE_URL` — OpenAI-compatible endpoint; must serve `/models` (Bearer `NUXT_MODEL_API_KEY`, any non-empty string for local servers).
- `NUXT_DEFAULT_MODEL` — preselected model id, e.g. `openai:gpt-5-mini`.
- Models are **not** configured in `.env`: the catalog comes from adapter lists (`OPENAI_CHAT_MODELS` filtered to chat models, `ANTHROPIC_MODELS`) plus `GET {NUXT_BASE_URL}/models`; compatible models cache 10 min on success / 60 s on failure, and a failed endpoint hides that provider. Only `openai | anthropic | compatible` are supported — `@tanstack/ai-gemini` is installed but not wired in.
- Model ids are namespaced `provider:model`. `server/ai/utils/providers.ts` reads `useRuntimeConfig()` per call, so restart the dev server after changing credentials; the UI fetches `/api/models` and stores the id in the `ai-model` cookie.
- Nuxt CLI and drizzle-kit load `.env`; `pnpm start` passes `--env-file`. The built server otherwise only sees the real process env.
- README's Setup mentions a Tavily key; stale — there is no `NUXT_TAVILY_API_KEY` in the code or `.env.example`.

## Database (SQLite + drizzle)

- `shared/drizzle/db.ts` — `useDb()` lazy singleton over `better-sqlite3` (WAL, foreign keys on). `mkdirSync(dirname(process.env.DB_FILE_NAME!))` throws if `DB_FILE_NAME` is unset, despite drizzle-kit's fallback.
- `server/ai/utils/tools.ts` calls `useDb()` at **module scope** → importing that module opens the DB, so a bad `DB_FILE_NAME` breaks `/api/chat` at import time, not only when a tool touches the DB.
- drizzle-orm is `1.0.0-rc.4` → use the 1.0 API (`drizzle({ client })`, `int().primaryKey()`, `text({ length })`, `sqliteTable(name, cols, (t) => [primaryKey(...), index(...)])`); v0 snippets from docs/blogs won't compile.
- **Migrations are committed**: edit `shared/drizzle/schema.ts`, then `pnpm db:generate` → `pnpm db:migrate`. Output is `drizzle/<timestamp>_<name>/` (`migration.sql` + `snapshot.json`; 1.0 layout, no `meta/_journal.json`). The local `agent-job.db` tracks `__drizzle_migrations`; `db:push` only syncs without history.
- `shared/drizzle/repository.ts` — `saveCvProfile()` writes `cv_profiles` plus lowercased/deduped `cv_skills` in one transaction and **deletes `tailored_cvs`** (adapted CVs are derived from the profile); `getCvProfile()` returns the latest row by `createdAt`. `saveTailoredCv()` upserts one `tailored_cvs` row per `offer_id` (`onConflictDoUpdate`, stable `id`); `getTailoredCv(id)`, `getOfferById(id)`, `searchOffers(query, limit)`; `GET /api/offers` left-joins `tailored_cvs` to expose `tailoredCvId`.

## Architecture

- `app/` is the Nuxt 4 `srcDir`; components are auto-imported. `app/app.vue` wraps every route in the `dashboard` layout (sidebar: Panel / Chat / Subir CV / Todas tus ofertas). Tailwind v4 + daisyUI live in `app/assets/css/main.css` (`garden` plus a custom `claro` theme; the layout hardcodes `data-theme="garden"`).
- Pages: `index.vue` (stats + top offers, SSR `useFetch`), `chat.vue` → `ChatPanel.vue`, `subir-cv.vue` (PDF upload + `ModelSelect`), `ofertas.vue` (full table + `Pagination`).
- `app/composables/useOffersTable.ts` owns the TanStack Table **v9** setup (`useTable` + `tableFeatures`, not v8's `useVueTable`); pages just wire `OffersTable` + `Pagination`. No default sort — clicking a header toggles it.
- `POST /api/chat` requires an AG-UI `RunAgentInput` (`threadId`, `runId`, `messages`, `tools`, `context`); a bare `{ messages }` body is rejected. The per-request model arrives in `forwardedProps.model` (the client does `sendMessage(content, { body: { model } })`) and is whitelisted by `resolveAdapter()`; unknown ids are 400. SSE via `toServerSentEventsResponse`; agent loop capped at 20 iterations.
- Search uses the Apify MCP over HTTP; `server/api/chat.post.ts` enables only `search-actors,fetch-actor-details,call-actor` (Bearer `NUXT_APIFY_API_KEY`). `server/ai/utils/system.ts` still tells the agent to use `apify--web-search` / `apify--web-fetch` / `get-actor-run` / `get-dataset-items` — don't assume those are wired; verify the MCP URL before changing the search flow. Local tools passed to `chat()`: `get_cv_data` (latest CV), `save_job_tool` (unique `url`, `onConflictDoNothing`, `match` 0–100), `find_offers` (search saved offers by title/company, returns ids) and `generate_tailored_cv` (see "CV adaptado").
- Chat history uses `withPersistence(memoryPersistence())` → in-process memory only, wiped on restart; `GET /api/chat` reconstructs the thread for the client. `ChatPanel.vue` hardcodes `threadId: 'chat-id'` + `persistence: true`, so every browser shares one thread per process.
- `server/ai/utils/providers.ts` — `getDefaultModelId()` honors `NUXT_DEFAULT_MODEL`, then prefers `gpt-5-mini` (OpenAI) / `claude-sonnet-4-5` (Anthropic), then the first available. `resolveAdapter()` is async and whitelists ids.
- `server/api/models.get.ts` — `/api/models` → `{ models, default }`, never keys; labels in `shared/models.ts`, rendering in `app/components/ModelSelect.vue`, cookie in `app/composables/useModelSelection.ts`.
- `server/ai/utils/tools.ts` — the zod schemas are the tool contract. `save_profile` is defined but **not** passed to `chat()` → dead code unless wired (CV extraction lives in `/api/cv`, not the chat agent).
- `server/ai/utils/system.ts` — the Spanish system prompt; it is the spec for tool use (search → extract → score → save, only `match >= 60`). Update it whenever tool behaviour changes.
- `server/api/cv.post.ts` — `POST /api/cv`: multipart field **`file`** (plus optional `model`), PDF only (415), ≤ 5 MB (413), text extracted with `unpdf`, structured output validated by `CvSchema` → `saveCvProfile`; unreadable/encrypted PDF → 422. Needs a provider with structured output.
- `server/api/offers.get.ts` — `GET /api/offers?limit=N` → `{ offers }` ordered by id desc; `limit` capped at 100, invalid values ignored; each offer includes `tailoredCvId`.
- `shared/cvSchema.ts` — zod `CvSchema` + `CvProfile` type, shared by CV extraction and the `cv_profiles.data` JSON column; `TailoredCvDraftSchema` + `TailoredCvDraft` for adapted-CV generation. `shared/types.ts` holds `Offer`, `ProviderId`, `ModelOption`, `ModelsResponse`, `TailoredCvResult`; `shared/models.ts` holds `PROVIDER_LABELS` / `toModelId`.

## CV adaptado (por oferta)

- Only on request (chat `generate_tailored_cv`, or the **Generar CV** / **Regenerar** button in the **CV** column of `/ofertas`); never automatic. One adapted CV per offer, always in Spanish, **overwritten on regeneration** (no version history, no `/mis-cvs`).
- Table `tailored_cvs` (`shared/drizzle/schema.ts`): `id` text PK, `offer_id` integer NOT NULL **UNIQUE** → `offers.id` ON DELETE CASCADE, `profile_id` text NOT NULL → `cv_profiles.id` ON DELETE CASCADE, `model`, `data` JSON `CvProfile`, `changes`/`gaps` JSON `string[]`, `created_at`/`updated_at`. `saveCvProfile()` wipes it when a new CV is uploaded. `POST /api/tailored-cvs` body `{ offerId, model? }` → 400 invalid id, 409 no CV, 404 no offer, 422 model failure; `GET /api/tailored-cvs/:id/pdf` → `application/pdf`, `Content-Disposition: attachment`, 404.
- `server/ai/utils/tailor.ts` — `tailorCv({ offerId, adapter, modelId })`: LLM with `outputSchema: TailoredCvDraftSchema` (no `.optional()`, only `.nullable()`; `experience[].index` refers to the CV experience index) returns a **narrative-only** draft; `mergeTailoredCv()` deterministically keeps facts from the DB (name, contact, company, title, dates, education, languages, certifications) and drops unsupported rewrites: new skills are filtered out against existing `skills`, rewritten text with **new numbers** falls back to the original, invented seniority in `headline` falls back to the original, invalid experience indexes are ignored. Chat tool `createGenerateTailoredCvTool(adapter, modelId)`.
- `server/ai/utils/pdf.ts` — `renderCvPdf(cv): Promise<Buffer>`. **pdfmake 0.3** (pure JS, no `allowBuilds` entry); ATS one-column A4 template, 48pt margins, 10pt **Roboto**; `setUrlAccessPolicy(() => false)` + `setLocalAccessPolicy(() => false)`. Fonts: `server/assets/fonts/roboto/*.ttf` copied from `pdfmake/fonts/Roboto` by `scripts/copy-pdf-fonts.mjs` (postinstall, `.ttf` gitignored, Apache-2.0; see the folder's README), loaded via `useStorage('assets:server').getItemRaw(...)` as `Buffer`, with a `node:fs` fallback to `node_modules/pdfmake/fonts/Roboto`. In production they ship inside `.output/server`; `pnpm build && pnpm start` verifies. Ambient types in `server/types/pdfmake.d.ts`. A minimal Spanish CV always renders (unreadable input is neutralized; no external resources are fetched).
- UI: `app/components/TailorCvButton.vue` (CV column in `app/composables/useOffersTable.ts`, sends the `ai-model` cookie, local `tailoredCvId`, download link `/api/tailored-cvs/:id/pdf`) and `app/components/TailoredCvCard.vue` (chat `tool-call` part `generate_tailored_cv`: offer, `changes`, `gaps`, PDF download). `ChatPanel.vue` renders tool parts and keeps assistant messages that only carry a `generate_tailored_cv` call; Spanish copy.
