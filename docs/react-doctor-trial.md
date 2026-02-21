# React Doctor Trial — Haciko

Date: 2026-02-19
Branch: `chore/react-doctor-trial`

## What we ran

```bash
npx -y react-doctor@latest . --verbose
```

## Results

- Score: **98 / 100** (Great)
- Findings: **88 warnings across 41 files**
- Runtime: ~10s
- Share URL: https://www.react.doctor/share?p=haciko&s=98&w=88&f=41

## Important caveat

During lint phase, React Doctor reported a non-fatal internal failure in oxlint (panic), then continued with dead-code diagnostics.

This means the current score may be slightly incomplete until lint phase is stable for this codebase/tooling combination.

## Most relevant findings for us

- Unused files (small set)
- Unused exports/types in shared UI/util modules

These are mostly cleanup opportunities, not urgent product blockers.

## Recommendation

React Doctor is useful for Haciko as a **periodic hygiene tool** (weekly or pre-release), but should not be a strict CI blocker yet due to occasional lint-engine instability.

Suggested workflow:

1. Run React Doctor manually on a maintenance branch.
2. Triage only high-confidence issues first (dead code, obvious unused exports).
3. Batch cleanup in small PRs.
4. Revisit CI integration after 2–3 stable runs.
