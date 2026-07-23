# Podstack

Podstack is a binge-first podcast player: choose a starting point, listen oldest to newest, catch
up, and intentionally let a show accumulate before the next binge.

This repository has completed the local feed reader, playback, and core binge engine milestones,
and now includes Podcast Index discovery. It provides a responsive
SvelteKit application shell, local IndexedDB schema, installable PWA assets, defensive RSS
ingestion, starting-point selection, persisted subscriptions, chronological show browsing, and
duplicate-safe refresh. The original sample library remains clearly marked preview content while
real subscriptions appear in their own on-device section.

Show Detail also supports title search, played/unplayed filtering, chronological sorting, reversible
bulk played state, moving the binge start boundary, and per-show mode, playback speed, completion,
trailer, and bonus preferences.

Subscriptions can be removed with or without their listening history, OPML import/export keeps the
library portable, malformed imports continue past individual feed failures, and Settings exposes
privacy-preserving local counts and storage diagnostics. Connectivity notices make offline behavior
explicit while the cached library remains available.

## Run locally

```sh
npm install
npm run dev
```

Then open the URL printed by Vite. Useful verification commands:

```sh
npm run check
npm test
npm run lint
npm run build
```

Node 22 or newer is required.

## Architecture

- `src/lib/domain` contains pure business rules.
- `src/lib/db` defines the versioned local-first Dexie schema.
- `src/lib/services/feed.service.ts` tries publisher feeds directly, then uses the same-origin feed
  endpoint when browser CORS rules prevent access.
- `src/lib/components` contains reusable presentation and shell components.
- `src/routes` contains route-level UI.
- `src/service-worker.ts` caches the application shell and same-origin metadata. It deliberately
  avoids cross-origin and audio requests.

The persistent player is mounted in the root layout and connected to a single `HTMLAudioElement`
managed by an audio service, so route navigation does not replace it. Playback restores and
persists progress, respects per-show speed and completion rules, advances to the next eligible
episode, exposes Media Session actions, and remembers the loaded episode across reloads. The mini
cassette player expands into the full control deck with seeking, episode navigation, speed, and
sleep timer controls. Per-show intro/outro skips are applied by the audio engine, and failed media
requests expose an explicit retry action.

Library's continue-listening deck is calculated from real subscriptions and episode state: it
prefers an unfinished episode, otherwise selects the oldest eligible episode, and reports remaining
binge count and estimated time.

The global queue is persisted in IndexedDB and refilled atomically. Binge subscriptions add oldest
eligible episodes, current subscriptions use a separate newest-first lane, duplicate episodes are
prevented, manual items remain locked, and every row exposes its source rule. Queue removal,
within-lane reordering, completed-item cleanup, and playback handoff all operate on the same stored
positions shown in the UI.

The `/api/feed` fallback accepts public HTTP(S) feeds, rejects common local/private network
destinations (including after redirects), enforces a timeout and 10 MB response limit, and never
receives podcast credentials. Private authenticated feeds are not supported yet.

The `/api/podcast-search` endpoint signs Podcast Index requests on the server, normalizes results,
rate-limits callers, and briefly caches searches. API credentials never enter browser code.

## Dependencies

Dependencies are intentionally small:

- **SvelteKit, Svelte, Vite, and the Netlify adapter** provide the application framework, compiler,
  development server, and Netlify Functions build. The explicit adapter keeps the feed fallback
  endpoint available in production.
- **Dexie** provides a typed, migration-friendly IndexedDB API. Raw IndexedDB is asynchronous and
  error-prone enough to obscure the local-first domain model.
- **Supabase JS** provides optional magic-link authentication and authenticated access to the sync
  schema. It is loaded only when public Supabase configuration is present; local use remains the
  default.
- **TypeScript and svelte-check** enforce type safety across components and domain code.
- **Vitest and jsdom** provide fast unit tests in the same Vite module environment.
- **fake-indexeddb** supplies a standards-compatible in-memory IndexedDB implementation for
  migration and persistence tests outside a browser.
- **Prettier and prettier-plugin-svelte** provide deterministic formatting for TypeScript, JSON,
  CSS, and Svelte files.

No runtime font, analytics, authentication, media proxy, or hosted-media dependency is used.

## Netlify deployment

The project uses the official SvelteKit Netlify adapter in standard Node-function mode. Netlify
configuration lives in `netlify.toml`:

- Build command: `npm run build`
- Publish directory: `build`
- Node version: 22

The `/api/feed` CORS fallback and `/api/podcast-search` discovery proxy are emitted as part of the
adapter's Netlify server function. Create free Podcast Index credentials, then configure these
variables both in `.env` for local development and in Netlify’s environment settings:

```sh
PODCAST_INDEX_API_KEY=your_api_key
PODCAST_INDEX_API_SECRET=your_api_secret
```

Copy `.env.example` to `.env` as a starting point. `.env` files are ignored and must never be
committed. A deployment without these values continues to support direct RSS entry and returns a
clear configuration message for search.

## Optional Supabase account sync

The Milestone 4 schema and controlled metadata-ingestion function live in `supabase/migrations`.
Apply every migration in filename order to a Supabase project, then configure:

```sh
PUBLIC_SUPABASE_URL=your_project_url
PUBLIC_SUPABASE_PUBLISHABLE_KEY=your_publishable_key
```

The migrations create canonical metadata tables plus user-owned subscriptions, episode state,
queue, devices, and tombstone-capable sync events. Every user-owned table has RLS enabled and
policies scoped with `auth.uid()`. Canonical metadata is read-only to authenticated browser
clients; authenticated ingestion goes through one constrained database function. Account sign-in
is optional and uses email magic links; signing out never removes local data. The Settings screen
provides manual push/pull sync, device registration, merged counts, and last-sync status.

## Product source of truth

See [`reference/Podstack_Project_Specification.md`](reference/Podstack_Project_Specification.md).
