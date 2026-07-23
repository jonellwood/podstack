# Podstack
**Binge-first podcast player — project specification and agentic implementation guide**

_Version 0.1 — July 23, 2026_

## Executive Summary

- Podstack is a SvelteKit Progressive Web App for listeners who consume most podcasts as a backlog: start at a chosen point, play oldest-to-newest, catch up, then intentionally pause the show while new episodes accumulate. It is not a clone of Apple Podcasts. Its organizing metaphor is a stack of unfinished shows, not a reverse-chronological content feed.
- The first release should be local-first and useful without an account. Supabase is introduced only where it adds durable value: cross-device synchronization, authentication, server-side feed refresh, protected API credentials, and optional notifications. Audio should stream directly from publishers; Podstack should store metadata and listening state, not proxy or re-host media.
- Working title: Podstack. The name is intentionally provisional. Strong alternatives include Backlogged, Queue Zero, Longform, Earstack, Podpile, and Catch-Up. Naming should not delay implementation.

## Product Principles

- **Binge-first, not newest-first:** A subscription defaults to the oldest unplayed episode after the listener’s chosen starting point. “Latest” is a secondary view, not the product’s center of gravity.
- **The user owns the queue:** No silent reordering, auto-insertion, recommendation stuffing, or mystery behavior. Every automated queue rule must be visible and reversible.
- **Caught up is a state, not a failure:** When a listener reaches the newest available episode, the show enters a caught-up state. The user can keep following immediately or pause accumulation until a threshold is reached.
- **Local-first:** Playback must remain useful during spotty connectivity. Subscriptions, episode metadata, progress, queue state, and settings should be cached locally. Account sync is an enhancement, not a gate.
- **Feed fidelity with defensive parsing:** RSS is inconsistent in the wild. Preserve stable identifiers, sanitize descriptions, follow redirects, and tolerate missing or malformed optional fields.
- **No accidental media-hosting business:** Stream episode enclosure URLs directly. Downloaded media belongs on the user’s device. Do not copy podcast audio into Supabase Storage.

## Primary User Workflow

- **1. Find or add a show:** Search via Podcast Index or paste an RSS feed URL. Preview the show before subscribing.
- **2. Choose a starting point:** Start from the first available episode, a selected episode, a date, or the first unplayed episode imported from prior history.
- **3. Configure the binge:** Set playback speed, intro/outro skips, completion threshold, auto-queue behavior, and whether bonus/trailer episodes are included.
- **4. Listen oldest-to-newest:** Completing an episode advances to the next eligible episode in publication order. The queue clearly shows what will play and why.
- **5. Reach current:** The show is marked caught up. The listener can continue with new episodes immediately, pause the show, or let episodes accumulate until a count or age threshold is met.
- **6. Resume later:** Once the accumulation threshold is met—or the listener manually resumes—the next binge starts from the oldest unplayed accumulated episode.

## Core Domain Concepts

- **Subscription:** A user’s relationship to a podcast feed, including playback preferences, starting point, filters, and binge policy.
- **Binge:** A contiguous run through eligible episodes in ascending publication order.
- **Accumulation mode:** A paused subscription that continues refreshing metadata but does not inject new episodes into the active queue.
- **Caught-up state:** No eligible unplayed episode currently exists after the subscription’s start boundary.
- **Eligibility:** Whether an episode is allowed into the binge after applying type filters, manual exclusions, publication boundaries, and completion state.
- **Global queue:** An explicit ordered list across shows. It may contain a single active binge or interleave selected daily/current shows.
- **Current show:** A show—such as a daily news podcast—that continues adding episodes to the queue according to a separate newest/current policy.

## Functional Requirements — MVP

- **Feed management:** Add by RSS URL; validate and normalize feeds; edit subscription settings; unsubscribe without destroying optional listening history; refresh manually; import/export OPML.
- **Discovery:** Search shows through a server-side Podcast Index integration so API secrets never ship to the browser. Search results must expose the canonical feed URL used for subscription.
- **Library:** Display Active Binges, Accumulating, Caught Up, Current/Daily, and Archived sections. Each show card displays remaining eligible episodes and estimated listening time.
- **Episode browsing:** Support oldest/newest sorting, played/unplayed filters, search within a show, bulk mark played/unplayed, and “start binge here.”
- **Playback:** Play/pause; seek; skip forward/back; adjustable speed; per-show speed; persisted progress; completion threshold; next/previous; sleep timer; Media Session metadata and controls where supported.
- **Queue:** Manual reorder; play next; add to end; remove; clear completed; explanation of auto-added items; atomic queue updates to avoid duplicate insertion.
- **Binge policies:** Oldest-first; optional skip trailers/bonus episodes; resume accumulation after caught up; accumulate until N episodes, N days since last episode, or manual resume.
- **Daily/current exception:** A subscription can be designated Current. New eligible episodes may be placed into a dedicated priority lane without disrupting the active episode.
- **Offline resilience:** Cache the application shell and metadata. Persist commands while offline and reconcile them later. Full background episode downloads are experimental for the PWA and must not block the MVP.

## Explicit Non-Goals for MVP

- No public social network, comments, ratings, creator analytics, ad marketplace, transcript generation, podcast hosting, or recommendation algorithm.
- No promise of native-grade background downloads on iOS. The PWA should support normal streaming and installed-app playback as far as the browser permits, while documenting platform limits honestly.
- No CarPlay, Apple Watch, Siri intents, or native push integration in the first release. These are candidates for a later Swift/Capacitor/native companion.

## Recommended Technical Architecture

- **Frontend:** SvelteKit with TypeScript. Use a client-oriented application shell, responsive layouts, route-level data loading, and a single persistent audio element mounted near the root layout so navigation does not interrupt playback.
- **State:** Svelte stores or rune-based state modules organized by domain: player, queue, library, connectivity, and sync. Avoid putting business rules directly inside components.
- **Local persistence:** IndexedDB through Dexie. IndexedDB is the operational cache and offline source of truth for the device.
- **PWA layer:** Web app manifest plus SvelteKit service worker. Pre-cache versioned static assets; runtime-cache artwork and feed responses conservatively; never indiscriminately cache large audio files.
- **Playback:** One HTMLAudioElement managed by an AudioService. Integrate Media Session actions for play, pause, seek, previous, and next where supported.
- **Backend:** Supabase Postgres, Auth, Row Level Security, and Edge Functions. Realtime is optional; ordinary pull/push synchronization is simpler and sufficient initially.
- **Feed refresh:** Client refresh for local-only users; authenticated server refresh through Edge Functions for synced accounts. Persist ETag and Last-Modified values to support conditional requests.
- **Discovery proxy:** A Supabase Edge Function calls Podcast Index using server-side secrets and returns a normalized result. Rate-limit and cache responses.

## Repository Structure

### Suggested layout

```text
src/
  lib/
    components/
    domain/
      feeds/
      library/
      playback/
      queue/
      sync/
    services/
      audio.service.ts
      feed-parser.service.ts
      discovery.service.ts
      sync.service.ts
    stores/
    db/
      dexie.ts
      migrations.ts
    types/
    utils/
  routes/
    library/
    show/[subscriptionId]/
    episode/[episodeId]/
    queue/
    settings/
  service-worker.ts
supabase/
  functions/
    podcast-search/
    refresh-feed/
    sync-device/
  migrations/
tests/
  unit/
  integration/
  fixtures/feeds/
```

## Data Model

- **podcasts:** Canonical feed records shared across users: id, feed_url, resolved_feed_url, title, author, description, artwork_url, website_url, language, explicit, etag, last_modified, last_refreshed_at, feed_hash, created_at, updated_at.
- **episodes:** Canonical episode metadata: id, podcast_id, guid, enclosure_url, enclosure_type, enclosure_length, title, description_html, published_at, duration_seconds, artwork_url, episode_type, season_number, episode_number, explicit, source_hash, created_at, updated_at. Add a unique constraint using podcast_id plus a normalized identity key.
- **subscriptions:** User-specific settings: id, user_id, podcast_id, status, mode, start_episode_id, start_published_at, playback_speed, skip_intro_seconds, skip_outro_seconds, completion_percent, include_trailers, include_bonus, accumulation_rule, accumulation_value, caught_up_at, paused_at, created_at, updated_at.
- **episode_state:** User-specific state: user_id, episode_id, progress_seconds, duration_seconds_observed, played, completed_at, excluded, starred, downloaded, last_played_at, updated_at. Primary key: user_id + episode_id.
- **queue_items:** User queue: id, user_id, episode_id, position, lane, source, locked, created_at, updated_at. Enforce one active queue row per user/episode.
- **devices:** Optional sync metadata: id, user_id, device_name, platform, last_seen_at, last_sync_cursor.
- **sync_events:** Optional append-only change log for conflict resolution: id, user_id, device_id, entity_type, entity_id, operation, payload, client_timestamp, server_timestamp.

## Row-Level Security Rules

- Canonical podcast and episode metadata may be readable by authenticated users, but writes should occur through trusted server functions or tightly controlled policies.
- Subscriptions, episode state, queue items, devices, and sync events must require auth.uid() = user_id for select, insert, update, and delete.
- Never expose Podcast Index secrets or Supabase secret/service-role keys to the client. Browser code receives only publishable credentials.

## Feed Parsing and Identity Rules

- Prefer item GUID when present and plausibly stable. Otherwise derive an identity fingerprint from normalized enclosure URL, title, and publication date. Do not assume GUIDs are globally unique.
- Parse namespaced iTunes and Podcasting 2.0 fields opportunistically, but do not make them mandatory.
- Sanitize HTML descriptions before rendering. Resolve relative URLs against the feed URL. Store both original and final redirected feed URL.
- Refresh using conditional HTTP requests. A 304 response should update refresh timestamps without rewriting episodes.
- Never delete listening history merely because an episode disappears from a feed. Mark it unavailable/orphaned and retain its user state.
- Keep fixture feeds for malformed XML, changed GUIDs, redirects, missing dates, duplicate enclosures, unusual duration formats, and very large archives.

## Queue and Binge Algorithm

- **Eligibility order:** Select subscription episodes after the configured start boundary; remove excluded types and manually excluded episodes; remove completed episodes; sort by published_at ascending, then stable episode identity.
- **Queue refill:** When the active binge has fewer than the configured lookahead count, append the next eligible episodes not already queued. Never reorder manually locked items.
- **Completion:** When playback reaches the configured completion percentage—or the remaining duration falls below a configured number of seconds—mark complete and advance.
- **Caught up:** If no eligible unplayed episode exists, set caught_up_at. Apply the subscription’s post-catch-up mode: continue, accumulate, or ask.
- **Accumulation release:** Resume when the unplayed eligible count reaches N, when the oldest accumulated item reaches age N days, or on manual action. Release episodes oldest-first.
- **Current lane:** Current/daily shows use a separate lane. New items may be placed after the currently playing episode or at a configured daily priority position; they must never interrupt playback.

## Sync Strategy

- Phase 1 uses local-only IndexedDB and no login. Design IDs and timestamps so sync can be added without rewriting the model.
- Phase 2 adds Supabase Auth and synchronizes subscriptions, episode state, settings, and queue. Use last-write-wins for low-risk preferences, but use monotonic progress merging: do not replace a newer/higher playback position with stale device data unless the user explicitly restarts an episode.
- Represent destructive actions with tombstones or sync events long enough to prevent deleted queue items from reappearing from another device.
- Server timestamps determine ordering after upload; client timestamps help explain offline edits but are not trusted as authoritative.

## Screens and UX

- **Library:** Top-level sections for Continue Listening, Active Binges, Current Shows, Accumulating, and Caught Up. The primary button for a paused show is “Resume binge,” not “Play latest.”
- **Show detail:** Header, binge status, remaining count/time, policy controls, and chronological episode list. Include a visual marker showing the selected start boundary.
- **Now playing:** Artwork, title, show, scrubber, elapsed/remaining time, speed, skip controls, sleep timer, queue shortcut, and clear next-episode context.
- **Queue:** Separate Now, Binge Next, Current/Daily, and Manual items. Each auto-added item displays its source rule.
- **Caught-up celebration:** A restrained completion state that offers Continue with new releases, Let episodes build, or Archive. No confetti cannon unless taste deteriorates during implementation.
- **Settings:** Playback defaults, skip intervals, completion threshold, data/storage controls, OPML import/export, account/sync, and diagnostics.

## Accessibility and Quality Requirements

- All playback functions must be keyboard accessible and have visible focus states. Icon-only buttons require accessible labels.
- Do not rely on color alone for played, queued, downloaded, or unavailable states.
- Respect reduced-motion settings. Provide sufficient touch target sizes and contrast.
- Preserve playback across route changes. Recover cleanly from expired or failed media URLs.
- Do not log private feed credentials, signed enclosure URLs, auth tokens, or full user listening history to client analytics.

## Testing Strategy

- **Unit tests:** Feed normalization, duration parsing, episode identity, eligibility filters, completion logic, accumulation thresholds, queue refill, and progress conflict resolution.
- **Integration tests:** Dexie migrations, offline mutations, Supabase RLS, Edge Function authentication, feed redirects, conditional refresh, and Podcast Index normalization.
- **End-to-end tests:** Subscribe; choose start point; play and complete episodes; navigate without stopping audio; reach caught up; enter accumulation; release a new binge; refresh offline/online; sync two devices.
- **Manual device matrix:** At minimum: installed PWA and browser tab on current iPhone/Safari, desktop Safari, Chrome, and Edge. Confirm lock-screen/media controls rather than assuming browser parity.

## Milestones and Agent Tasks

- **Milestone 0 — Scaffold:** Create SvelteKit TypeScript project; linting/formatting/testing; base routes; design tokens; manifest; service worker; Dexie schema; CI. Deliver a runnable installable shell.
- **Milestone 1 — Local feed reader:** RSS URL subscription, parser, normalized feed/episode storage, library, show details, refresh, fixtures, and OPML import/export.
- **Milestone 2 — Playback:** Persistent audio service, now-playing UI, progress persistence, playback speed, skip controls, completion, Media Session handlers, and sleep timer.
- **Milestone 3 — Binge engine:** Start boundary, oldest-first eligibility, queue refill, caught-up state, accumulation policies, current/daily exception, and bulk episode actions.
- **Milestone 4 — Supabase sync:** Migrations, Auth, RLS, sync engine, conflict handling, Podcast Index proxy, optional server feed refresh, and diagnostics.
- **Milestone 5 — Hardening:** Offline recovery, malformed-feed suite, accessibility pass, device testing, performance, storage controls, error reporting, and release documentation.

## Definition of Done for MVP

- A user can install the PWA, add a feed, choose an episode as the beginning, and listen through eligible episodes oldest-to-newest.
- Playback progress and queue survive reloads and route changes.
- The app distinctly handles binge shows and current/daily shows.
- Reaching current triggers an explicit caught-up workflow with accumulation options.
- The app can import and export OPML.
- Core functionality works locally without creating an account.
- Automated tests cover feed identity, binge eligibility, queue ordering, and sync conflict rules.

## Instructions for Coding Agents

- Read this document before changing architecture. Treat Product Principles and Explicit Non-Goals as constraints, not suggestions.
- Work milestone-by-milestone. Before coding, identify the smallest vertical slice that produces user-visible value and list affected files.
- Do not introduce a dependency without documenting why platform APIs or existing dependencies are insufficient.
- Keep domain logic in pure TypeScript modules. Components may call domain functions; components must not become the only specification of queue behavior.
- Add or update tests with every business-rule change. Feed parser changes require a fixture demonstrating the issue.
- Use database migrations for every schema change. Never edit production tables manually as the implementation strategy.
- Apply Supabase RLS before connecting client code to new user-owned tables.
- Never commit secrets. Podcast discovery credentials belong in server/Edge Function secrets.
- Preserve backward compatibility for IndexedDB and server schema migrations or provide an explicit data-reset strategy during pre-release development.
- When browser limitations prevent a requirement, document the exact limitation and implement graceful degradation rather than faking support.

## Open Decisions

- Final product name and visual identity.
- Whether the first deployed version supports anonymous local use only or includes Supabase login from the first public build.
- Whether daily/current shows enter a shared priority lane or maintain a separate mini-queue.
- Whether episode downloads remain a browser-managed experimental feature or trigger a later native wrapper.
- Whether server-side scheduled feed refresh is worth the complexity before multi-device sync is proven useful.

## Reference Notes

- SvelteKit provides the application framework, and its service-worker integration exposes build/static asset lists for offline strategies. Svelte remains the official UI framework and SvelteKit its official application framework. [1]
- The Media Session API can expose metadata and playback actions to browser/operating-system media controls, but platform support must be tested rather than assumed. [2]
- Service workers support offline application caching; background synchronization and large background downloads vary by browser and should be treated as progressive enhancement. [3]
- Supabase Edge Functions are server-side TypeScript/Deno functions suited to authenticated HTTP endpoints and third-party API integration. Auth, Postgres, and Row Level Security make Supabase appropriate for optional sync. [4]
- Podcast Index exposes an API and OpenAPI specification suitable for podcast discovery. Its credentials should be called from a server-side proxy rather than embedded in the PWA. [5]

## Sources

- [1] Svelte and SvelteKit documentation: https://svelte.dev/ and SvelteKit service-worker documentation.
- [2] MDN, Media Session API: https://developer.mozilla.org/en-US/docs/Web/API/Media_Session_API
- [3] MDN, Service Worker API and Progressive Web Apps references: https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API and https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps
- [4] Supabase documentation, Edge Functions and authentication: https://supabase.com/docs/guides/functions and https://supabase.com/docs/guides/functions/auth-headers
- [5] Podcast Index API documentation: https://podcastindex-org.github.io/docs-api/
