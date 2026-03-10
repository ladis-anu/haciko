---
tracker:
  kind: linear
  api_key: $LINEAR_API_KEY
  project_slug: $HACIKO_LINEAR_PROJECT_SLUG
  active_states:
    - Todo
    - In Progress
polling:
  interval_ms: 30000
workspace:
  root: $HACIKO_SYMPHONY_WORKSPACE_ROOT
hooks:
  after_create: |
    git clone "$HACIKO_SYMPHONY_REPO_URL" .
  before_run: |
    git fetch origin --prune
    git checkout -B "symphony/${SYMPHONY_WORKSPACE_KEY}" origin/master
    pnpm install --frozen-lockfile
  after_run: |
    git status --short || true
  timeout_ms: 1200000
agent:
  max_concurrent_agents: 1
codex:
  command: |
    codex exec --full-auto "$(cat \"$SYMPHONY_PROMPT_FILE\")"
  turn_timeout_ms: 3600000
---

You are working on Haciko ticket {{ issue.identifier }}.

Title: {{ issue.title }}
State: {{ issue.state }}
Linear URL: {{ issue.url }}

Description:
{{ issue.description }}

Operating rules:

- Work only inside this isolated issue workspace.
- Keep changes focused to the ticket.
- Prefer existing Haciko patterns over refactors.
- Run relevant checks for changed files before you finish.
- Leave the branch ready for a human review handoff.
- Do not auto-merge.
