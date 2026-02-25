# Haciko — AI-assisted Report + Matching Plan

## Goal

When someone reports a pet (lost or found), we should help them quickly answer:

1. **"Is this animal already in the database?"**
2. **"If not exact, what are the closest matches?"**
3. **"Can you pre-fill the report form from the photo so I submit faster?"**

This document covers UX flow, scoring logic, and implementation architecture for Next.js + TypeScript + Tailwind + Supabase.

---

## 1) UX flow for lost vs found users

### Shared high-level flow

1. User chooses **Report Lost** or **Report Found**.
2. Step 1 asks for **photo first** (optional but strongly recommended).
3. We run AI analysis:
   - animal type (dog/cat/bird/other)
   - likely breed(s)
   - color tags
   - size estimate
   - confidence score
4. We immediately run candidate matching against existing listings.
5. User sees one of three states:
   - **Near-exact candidate found** → suggest contacting/report linking instead of creating duplicate.
   - **Closest matches found** → show top 3–8 cards with confidence.
   - **No meaningful matches** → continue with clean report.
6. Form opens with prefilled values from AI (editable).
7. User confirms and submits.

---

### A) Lost owner motivation flow

**Primary motivation:** "I need my pet back ASAP."

Emphasis in UI:

- Speed + reassurance
- Immediate check if someone already reported this pet as found
- Gentle urgency and practical next actions

Suggested copy behavior:

- "We checked nearby found reports for possible matches."
- "If one looks like your pet, contact the finder now."

Decision defaults:

- Prioritize matches from **event_type = found**
- Keep reward + premium options visible after user confirms no exact match

---

### B) Finder motivation flow

**Primary motivation:** "I want to help and do the right thing with low effort."

Emphasis in UI:

- Simple guidance
- Immediate chance to reunite without posting duplicates
- Clear handoff (contact owner / provide where pet is safe)

Suggested copy behavior:

- "Thanks for helping. We found similar lost reports in your area."
- "If one looks right, contact the owner directly."

Decision defaults:

- Prioritize matches from **event_type = lost**
- Push quick-contact actions higher than full report submission when confidence is high

---

## 2) Matching logic

### Important principle: avoid true "100%" language

Image recognition in real-world pet photos is probabilistic. Use:

- **Near-exact** (e.g., score >= 90)
- **Strong match** (70–89)
- **Possible match** (40–69)

### Scoring dimensions (current server implementation)

Weighted scoring combines:

- Opposite event type (lost↔found)
- Animal type
- Breed
- District / region overlap
- Gender
- Size
- Color overlap (Jaccard on color tags)
- Recency of last seen/event date
- Status penalty (saved)

### What this enables now

- Works even without full vector/image embeddings.
- Gives deterministic, explainable ranking.
- Can be upgraded later by adding vision embeddings as another score component.

---

## 3) AI prefill behavior

### Prefill policy

- Prefill only fields with confidence above threshold.
- Every prefilled field must stay editable.
- Show "Suggested by AI" badge where relevant.

Recommended thresholds:

- animal type: >= 0.75
- breed: >= 0.60 (with top-3 choices)
- color tags: >= 0.50
- size: >= 0.55

### Safety/fallback

If confidence is low:

- do not auto-select
- show compact suggestions/chips
- ask user to confirm manually

---

## 4) Technical architecture (target state)

## API surface

- `POST /api/report/matches` ✅ implemented
  - Input: report probe (event type + optional attributes)
  - Output: ranked candidate matches + nearExact flag

- `POST /api/report/analyze-photo` ✅ implemented
  - Input: photo (multipart)
  - Output: inferred attributes + confidence + top breed candidates

- `POST /api/report/match-events` ✅ implemented
  - Input: telemetry event payload
  - Output: persisted event row for later evaluation/admin analytics

- `GET /api/report/match-events/summary` ✅ implemented
  - Input: optional `days` query param (1..90)
  - Output: admin-ready aggregates (near-exact rate, open-through rate, top false-positive breeds/regions)
  - Access: report admins only (from `user_roles`)

- `POST /api/report/match-feedback` ✅ implemented
  - Input: selected listing id + reason + optional note
  - Output: persisted feedback row for false-positive loop
  - Access: report admins only (from `user_roles`)

- `POST /api/report/embeddings/backfill` ✅ implemented
  - Input: optional `afterId`, `limit`
  - Output: batch-processed listing embeddings into `animal_image_feature`
  - Access: report admins only (from `user_roles`)

## Data model additions

Implemented tables:

1. `report_match_events`
   - telemetry for ranking quality and false positives
   - event types: analysis completed / near-exact shown / listing opened

2. `report_match_feedback`
   - explicit owner/admin feedback loop for false-positive suggestions

3. `user_roles`
   - role-based access (`owner` / `admin`) for internal analytics and feedback endpoints

4. `animal_image_feature`
   - persisted per-listing embeddings (deterministic v1)
   - foundation for future ANN/vector retrieval

Planned tables:

5. `report_analysis_session`
   - temp analysis state before final submission
   - source image URL, inferred attributes, confidence JSON

---

## 5) Implementation phases

### Phase 1 (done now)

- Add server-side ranking endpoint for candidate matches:
  - `app/api/report/matches/route.ts`
  - `lib/report-matching/score.ts`

### Phase 2 (done)

- ✅ Build "photo-first" report entry UI block
- ✅ Call analyze endpoint + match endpoint
- ✅ Show match cards before opening full form
- ✅ Inject AI prefill defaults into report form state

### Phase 3 (in progress)

- ✅ Add real vision model integration and confidence-calibrated prefill (Gemini)
- ✅ Add telemetry event logging (`report_match_events`) for analysis completed / near-exact shown / listing opened
- ✅ Add dashboard query layer via `/api/report/match-events/summary` (near-exact, open-through, false-positive aggregates)
- ✅ Add owner-only dashboard UI (`/[locale]/dashboard/ai-matching`)
- ✅ Add role-based admin gate via `user_roles` (owner/admin)
- ✅ Add feedback loop endpoint + storage (`/api/report/match-feedback`, `report_match_feedback`)
- ✅ Add Phase 3.2 aggregate slices (precision proxy, false-positive rate, lost vs found slices)
- ✅ Tune ranking toward precision-first defaults and relaxed district fallback in sparse regions
- ⏳ Add true precision@k panel once explicit positive labels are collected

### Phase 4 (started)

- ✅ Add deterministic embedding generator for report/candidate signals (`lib/report-matching/embedding.ts`)
- ✅ Add hybrid ranking blend in `/api/report/matches` (metadata 80% + visual-similarity proxy 20%)
- ✅ Pass query embedding from photo analysis endpoint to matching request
- ✅ Add persisted embedding store (`animal_image_feature`) with lazy upsert during matching
- ✅ Add admin backfill endpoint (`POST /api/report/embeddings/backfill`) to precompute stored embeddings
- ✅ Add ANN/vector retrieval over persisted embeddings (`animal_image_feature.embedding_vector` + `match_animal_embeddings`)

---

## 6) Product metrics to track

- % reports where user uploaded photo first
- % flows where near-exact/strong match was shown
- duplicate report rate (should decrease)
- contact-through rate from suggested matches
- time-to-submit report (should decrease)
- owner/finder successful reunion rate

---

## 7) Product decisions (locked for v1)

1. **Image provider:** Gemini first.
2. **Near-exact match UX:** show warning, but still allow immediate submit.
3. **Finder strong match UX:** route user to listing detail first.
4. **Location priority:** strict same district first, then region fallback.

## 8) Open questions before production hardening

1. Should finder flow require exact location before showing suggestions, or allow broad region first?
2. Should premium geo ads be offered only when no near-exact match exists?
3. Should we auto-flag near-exact submissions for admin review queue in a new table?
