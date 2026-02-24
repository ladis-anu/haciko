# Watchdog Phase 1 (MVP) — Implementation Plan

Date: 2026-02-22  
Owner: Product / Matching  
Status: Ready to implement

## Goal

Allow users who lost an animal to save a watchdog and receive an email when a newly created **found** listing matches their criteria.

## MVP Scope (Phase 1)

### In-scope

- Watchdog for **lost -> found** only
- Instant email notifications only (no digest yet)
- Manual watchdog creation (from report success screen and/or profile page)
- Match threshold + dedupe
- Pause/activate watchdog

### Out of scope (Phase 2+)

- Daily digest
- Telegram/in-app push
- Auto-threshold learning
- Found -> lost watchdogs

---

## Architecture (Phase 1)

1. **Watchdog subscriptions** stored in Supabase table.
2. On new listing creation (`animal` row), when `event_type='found'`:
   - Evaluate active watchdogs in same broad area
   - Compute match score using existing report scoring model
   - For matches above threshold, write notification log row
   - Send email via Resend
3. Dedupe via unique `(watchdog_id, animal_id)` in notification log.

---

## Data Model

## 1) `watchdog_subscription`

- `id` bigint PK
- `user_id` uuid (auth.users)
- `target_event_type` text check in ('found')
- `is_active` bool default true
- `min_match_score` int default 75
- `criteria_json` jsonb (animalType, breedId, districtId, regionId, gender, size, colorCodes)
- `name` text nullable
- `last_notified_at` timestamptz nullable
- `created_at`, `updated_at`

Indexes:

- `(is_active, target_event_type)`
- `((criteria_json->>'regionId'))`
- `((criteria_json->>'districtId'))`
- `(user_id)`

## 2) `watchdog_notification_log`

- `id` bigint PK
- `watchdog_id` bigint FK -> watchdog_subscription(id)
- `animal_id` int FK -> animal(id)
- `match_score` int
- `match_tier` text
- `sent_to_email` text
- `delivery_status` text check in ('queued','sent','failed')
- `error_message` text nullable
- `created_at` timestamptz
- `sent_at` timestamptz nullable

Indexes:

- unique `(watchdog_id, animal_id)` for dedupe
- `(created_at desc)`
- `(delivery_status)`

---

## API Surface (Phase 1)

## `GET /api/watchdogs`

- Return current user watchdogs

## `POST /api/watchdogs`

- Create watchdog for logged-in user
- Validate criteria with zod
- Default `min_match_score=75`

## `PATCH /api/watchdogs/:id`

- Update `is_active`, `min_match_score`, or criteria
- Ownership check by `user_id`

## `POST /api/watchdogs/evaluate-new-listing`

- Internal-only endpoint
- Input: `animalId`
- Loads listing, evaluates matching watchdogs, sends emails, logs results
- Called as fire-and-forget after listing create

---

## Matching Rules (Phase 1)

Use existing `lib/report-matching/score.ts` to avoid parallel scoring logic.

Recommended behavior:

- probe.eventType = 'lost' (watchdog perspective)
- candidate.eventType = found listing
- require score >= watchdog.min_match_score
- include short reason summary in email:
  - same district/region
  - same breed
  - color overlap
  - recent event

Default threshold: **75** (strong+)

---

## Email Template (Phase 1)

New template: `watchdog-alert-email-template.ts`

Subject examples:

- CS: `Možná shoda nalezence: {animalType} v oblasti {district}`
- EN: `Possible found-pet match: {animalType} in {district}`

Body:

- Listing photo + quick facts
- Why this matched
- CTA: open listing
- CTA: pause watchdog
- Unsubscribe/pause hint

---

## UI Plan (Phase 1)

## Report completion (lost flow)

- Checkbox/toggle: “Watch for found pets matching this report” (default ON)
- Uses submitted report fields to prefill criteria
- Creates watchdog after listing submit success

## Watchdog management (simple)

- Show list in user area: active/paused, threshold, created_at
- Actions: pause/resume, delete

---

## Delivery Plan (PRs)

## PR A — Data + backend foundation

- Migration for both watchdog tables
- Zod schemas + API CRUD (`/api/watchdogs`)
- Internal evaluation endpoint (without UI)

## PR B — Trigger + email

- Trigger call from listing submit success path
- Resend email template + localization strings
- Notification log + dedupe + retry-safe behavior

## PR C — UX

- Lost-flow toggle/prefill
- Watchdog management page (list + pause/resume)
- Minimal success/error feedback

---

## Observability & Safety

- Log counters:
  - watchdogs evaluated
  - matched
  - sent
  - failed
- Rate limits:
  - max 10 emails/day/watchdog
- Hard dedupe on `(watchdog_id, animal_id)`
- Fail-soft: listing submit must never fail due to watchdog email failure

---

## Acceptance Criteria (Phase 1 Done)

1. User can create and pause a watchdog.
2. New found listing triggers evaluation.
3. Matching watchdog receives one email per listing max.
4. Logs capture sent/failed delivery status.
5. Listing submission remains non-blocking even if watchdog processing fails.

---

## Suggestions (Product)

1. **Ship district-first default now** to reduce early false positives.
2. Use **single threshold 75** in MVP; postpone per-user tuning.
3. Add one-click **Pause watchdog** action in email before adding full unsubscribe center.
4. Keep Phase 1 constrained to **lost -> found** so we can calibrate quality quickly.

---

## PR A Status Note (2026-02-22)

Implemented backend foundation in codebase:

- Added Supabase migration for `watchdog_subscription` and `watchdog_notification_log` with indexes, dedupe (`unique watchdog_id + animal_id`), constraints, RLS, and ownership-based policies.
- Added API endpoints:
  - `GET /api/watchdogs`
  - `POST /api/watchdogs`
  - `PATCH /api/watchdogs/[id]`
- Added internal evaluation skeleton endpoint:
  - `POST /api/watchdogs/evaluate-new-listing`
  - Validates payload, loads found listing, evaluates active watchdogs with existing `scoreMatch`, and returns summary counts/IDs.
- Email delivery and trigger wiring intentionally deferred to PR B.

## PR B Status Note (2026-02-22)

Implemented email trigger wiring in codebase:

- Added watchdog alert email template with `cs/en` translations (`emails.watchdogAlert.*`).
- Extended `POST /api/watchdogs/evaluate-new-listing` to:
  - compute matched watchdogs
  - dedupe by existing `(watchdog_id, animal_id)` log rows
  - write notification logs (`queued` -> `sent` / `failed`)
  - send emails through Resend (`RESEND_API_KEY`, `RESEND_FROM_EMAIL`)
  - return summary counters (`sentCount`, `failedCount`, `skippedDuplicateCount`)
- Wired non-blocking trigger from listing creation flow for new `found` listings.

## PR C1 Status Note (2026-02-22)

Implemented lost-submit watchdog offer in codebase:

- Added prechecked lost-flow review checkbox “Notify me about matching found animals”.
- Added localized labels/help text in `messages/cs.json` and `messages/en.json` (`form.report.watchdogOffer.*`).
- On successful **lost** listing create, if opt-in stays enabled, app now creates watchdog via `POST /api/watchdogs` using listing-derived criteria (animal type, region, district, optional breed/color/size/gender) in fire-and-forget mode.
- Listing creation remains non-blocking even if watchdog creation fails.

## PR C2 Status Note (2026-02-22)

Implemented `/found` filter CTA watchdog entry:

- Added empty-results CTA when at least one filter is active: “Can’t see your lost animal yet? Save this filter and get notified.”
- CTA creates watchdog via `POST /api/watchdogs` from active filter scope (animal type, region, district, optional breed/color/size/gender).
- Added auth-aware path: when unauthorized, CTA shows sign-in button preserving current `/found` query as `next`.
- Added localized CTA/status texts in `messages/cs.json` and `messages/en.json` (`filters.watchdogCta.*`).
