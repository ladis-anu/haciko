# Symphony pilot for Haciko

This is a small, repo-local experiment inspired by OpenAI's Symphony project.

It is **not** the full OpenAI prototype. Instead, it gives Haciko a practical first loop:

1. Read work from Linear
2. Pick issues in active states
3. Create one isolated workspace per issue
4. Render a repo-owned workflow prompt
5. Run a coding-agent command inside that issue workspace

## What this pilot does today

- Reads configuration and prompt instructions from `WORKFLOW.md`
- Fetches candidate issues from a single Linear project via GraphQL
- Creates deterministic per-issue workspaces under `workspace.root`
- Supports `after_create`, `before_run`, and `after_run` shell hooks
- Writes `.symphony/issue.json`, `.symphony/prompt.md`, and `.symphony/last-run.json` inside each issue workspace
- Runs a configurable agent command (`codex.command`) inside the workspace
- Supports `--dry-run`, `--issue`, `--max-issues`, and `--watch`

## What this pilot does **not** do yet

- No dashboard or web UI
- No persistent orchestrator state or retry queue
- No automatic cancellation of already-running work when Linear state changes
- No automatic Linear comments, status transitions, or PR-link writes
- No concurrency beyond simple sequential execution

That is deliberate. The goal is to validate the loop before building a bigger system.

## Environment variables

Add these to your local environment before running the pilot:

```bash
LINEAR_API_KEY=...
HACIKO_LINEAR_PROJECT_SLUG=...
HACIKO_SYMPHONY_REPO_URL=https://github.com/Haciko-Pet-Finder/haciko.git
HACIKO_SYMPHONY_WORKSPACE_ROOT=/home/clawdbot/.openclaw/workspace/haciko/.symphony-workspaces
```

Notes:

- `HACIKO_LINEAR_PROJECT_SLUG` is the Linear project slug from the project URL.
- `HACIKO_SYMPHONY_REPO_URL` can be HTTPS or SSH, depending on the machine setup.
- `HACIKO_SYMPHONY_WORKSPACE_ROOT` should point to a writable directory outside the main working tree.

## Commands

```bash
# Show what would run without invoking Codex
pnpm run symphony:plan

# Run one issue in sequence
pnpm run symphony:once

# Run a specific issue
pnpm run symphony:issue HAC-123

# Watch continuously
pnpm run symphony:watch
```

## Workflow contract

The pilot uses `WORKFLOW.md` as the repo-owned contract.

Front matter controls:

- `tracker.kind`, `tracker.api_key`, `tracker.project_slug`, `tracker.active_states`
- `polling.interval_ms`
- `workspace.root`
- `hooks.after_create`, `hooks.before_run`, `hooks.after_run`, `hooks.timeout_ms`
- `agent.max_concurrent_agents` (currently accepted, but the pilot still runs sequentially)
- `codex.command`, `codex.turn_timeout_ms`

The Markdown body becomes the prompt template. Supported template variables are:

- `{{ issue.identifier }}`
- `{{ issue.title }}`
- `{{ issue.description }}`
- `{{ issue.state }}`
- `{{ issue.url }}`
- `{{ attempt }}`

## Suggested pilot rollout

Start boring:

1. Run `pnpm run symphony:plan`
2. Verify the right Haciko Linear issues are selected
3. Run `pnpm run symphony:issue HAC-123` for one safe ticket
4. Inspect the isolated workspace and generated `.symphony/*` files
5. Only then move to `pnpm run symphony:watch`

## Next steps if the pilot proves useful

- Add retry/backoff and lock files
- Add PR/comment/status write-backs to Linear
- Add cancellation for issues that leave active states
- Add a lightweight status page or JSON API
- Add richer proof-of-work capture (tests, diff summary, PR URL, CI links)
