# Haciko — Phase 4 KPI Review Playbook

Date: 2026-02-22  
Owner: Product / Matching  
Status: Ready for execution once traffic threshold is met

## 1) Goal

Run one focused KPI review pass for report matching quality after enough real data exists, then decide whether to tune thresholds/scoring profiles.

---

## 2) "Enough Data" Gate (proposed)

Use this as the go/no-go gate before tuning:

### Minimum sample (14-day window)

- `analysis_completed` >= **200** sessions total
- At least **80** sessions per flow:
  - lost -> found matching flow
  - found -> lost matching flow
- At least **30** sessions with `near_exact_shown = true`
- At least **30** sessions where a match card was opened (`match_opened`)
- Telemetry completeness:
  - missing `session_id` < **2%**
  - invalid event names = **0**

### Better confidence sample (preferred)

- `analysis_completed` >= **500** sessions total
- At least **200** sessions per flow
- At least **100** near-exact sessions

If only minimum sample is met, tune conservatively and re-check after 1 week.

### Locked execution standard (selected)

**Preset: Balanced** (locked for Phase 4).  
Use this as the only gate unless explicitly changed.

- `analysis_completed` >= **500** (14 days)
- > = **200** sessions per flow
- > = **100** near-exact sessions
- > = **100** `match_opened` sessions
- missing `session_id` < **2%**

Policy:

- Start with **Profile 0 vs Profile 1** comparison
- 10% rollout for 48h, then 50% if stable

---

## 3) KPI Checklist (Phase 4 Review)

## A. Data integrity (must pass first)

- [ ] Event stream present for all 5 names:
  - `analysis_completed`
  - `near_exact_shown`
  - `match_opened`
  - `report_continued`
  - `report_submitted`
- [ ] No unknown event names in `report_match_events`
- [ ] `session_id` coverage >= 98%
- [ ] Timestamp sanity (no large future skew)
- [ ] `listing_id` present for `match_opened` where expected
- [ ] `event_type`, `animal_type` shape consistent enough for segmentation

## B. Funnel KPI checks

- [ ] Analysis -> near-exact rate
- [ ] Analysis -> match-open rate
- [ ] Analysis -> report-continued rate
- [ ] Analysis -> report-submitted rate
- [ ] Near-exact -> report-continued rate
- [ ] Near-exact -> report-submitted rate

## C. Quality / relevance checks

- [ ] Top false-positive breeds
- [ ] Top false-positive region/district pairs
- [ ] Outlier sessions (high confidence but no open/continue)
- [ ] Compare lost-flow vs found-flow behavior

## D. Decision outputs

- [ ] Keep current profile unchanged
- [ ] or Apply profile A/B thresholds (defined below)
- [ ] Define rollback trigger before shipping changes

---

## 4) Candidate Tuning Scenarios

Start with one profile change at a time.

### Profile 0 — Baseline (current)

- No scoring/threshold changes.
- Use as control for comparison.

### Profile 1 — Precision-first

Use when too many near-exact suggestions look noisy.

- Raise near-exact threshold (example: +3 to +5 points)
- Slightly increase weight on location consistency (district > region)
- Slightly reduce tolerance on breed mismatch

Expected effect:

- Lower near-exact rate
- Higher trust/precision
- Possible drop in open-through volume

### Profile 2 — Recall-first

Use when users rarely see useful candidates.

- Lower near-exact threshold (example: -3 points)
- Increase color/size overlap contribution slightly
- Keep opposite-event requirement strict (lost <-> found)

Expected effect:

- More candidate exposure
- Higher open-through opportunity
- Higher false-positive risk

### Profile 3 — Geo-strict with soft fallback

Use when cross-region noise dominates.

- Strong district bonus
- Region fallback only when district candidates are weak
- Keep recency weight moderate

Expected effect:

- Better local relevance
- May reduce candidate count in sparse areas

### Profile 4 — Finder-assist bias

Use when found-report users need faster owner handoff.

- In found flow, prioritize likely owner-side matches more aggressively
- Prefer recency + district + opposite event type

Expected effect:

- Better reunite path for finders
- Must watch for owner-side false positives

---

## 5) Experiment + Rollback Rules

- Roll out to **10%** traffic for 48h first.
- Promote to 50% only if:
  - report-submitted does not drop > 5%
  - near-exact false-positive indicators do not spike materially
- Full rollout after 7-day stable read.

Rollback immediately if any:

- report-submitted rate drops > 10% for 24h
- near-exact shown rises sharply without corresponding open-through gain
- telemetry quality degrades (missing sessions > 5%)

---

## 6) Telemetry Sanity Checks (ready-to-run)

## API quick check (admin)

```bash
curl -s "${APP_URL}/api/report/match-events/summary?days=14&compareDays=14" \
  -H "Authorization: Bearer ${ADMIN_TOKEN}" | jq
```

## SQL check #1 — event coverage

```sql
select event_name, count(*) as events
from public.report_match_events
where created_at >= now() - interval '14 days'
group by event_name
order by events desc;
```

## SQL check #2 — missing session_id

```sql
select
  count(*) filter (where session_id is null or session_id = '') as missing,
  count(*) as total,
  round(100.0 * count(*) filter (where session_id is null or session_id = '') / nullif(count(*),0), 2) as missing_pct
from public.report_match_events
where created_at >= now() - interval '14 days';
```

## SQL check #3 — flow volume by event_type

```sql
select coalesce(event_type, 'unknown') as event_type, event_name, count(*)
from public.report_match_events
where created_at >= now() - interval '14 days'
group by 1,2
order by 1,2;
```

## SQL check #4 — near-exact + opens (session-level)

```sql
with sessions as (
  select
    session_id,
    bool_or(event_name = 'analysis_completed') as analysis,
    bool_or(event_name = 'near_exact_shown') as near_exact,
    bool_or(event_name = 'match_opened') as opened,
    bool_or(event_name = 'report_continued') as continued,
    bool_or(event_name = 'report_submitted') as submitted
  from public.report_match_events
  where created_at >= now() - interval '14 days'
    and session_id is not null
  group by session_id
)
select
  count(*) filter (where analysis) as sessions_analysis,
  count(*) filter (where near_exact) as sessions_near_exact,
  count(*) filter (where opened) as sessions_opened,
  count(*) filter (where continued) as sessions_continued,
  count(*) filter (where submitted) as sessions_submitted
from sessions;
```

---

## 7) Weekly Rhythm (when active)

- Mon: run sanity checks + gate check
- Wed: compare profile metrics vs baseline
- Fri: decision (keep / tune / rollback)

---

## 8) Output Template (for review note)

- Window: [date range]
- Preset: Balanced (locked)
- Sample size: [analysis sessions]
- Gate status: pass/fail
- Key KPI deltas:
  - analysis -> near-exact: x%
  - analysis -> open: x%
  - analysis -> submitted: x%
- False-positive hotspots: [breed/region]
- Decision: [no change / Profile X / rollback]
- Next check date: [date]
