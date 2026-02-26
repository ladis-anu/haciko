#!/usr/bin/env bash
# ──────────────────────────────────────────────────────────────
# backfill-ai-data.sh
#
# Pre-computes deterministic embeddings and photo fingerprints
# for existing animal listings so the AI matching pipeline has
# warm data from the start.
#
# This is primarily needed after importing listings that bypass
# the normal photo-upload flow (e.g. the Psí Detektiv import).
# New listings created through the app's report form already
# produce embeddings and fingerprints automatically.
#
# Usage:
#   APP_URL=https://your-app.vercel.app \
#   ADMIN_TOKEN=your-token \
#   bash scripts/backfill-ai-data.sh
# ──────────────────────────────────────────────────────────────
set -euo pipefail

: "${APP_URL:?❌ Set APP_URL (e.g. https://your-app.vercel.app)}"
: "${ADMIN_TOKEN:?❌ Set ADMIN_TOKEN}"

backfill() {
  local endpoint="$1"
  local limit="$2"
  local after_id=0
  local processed="-1"
  local total=0

  echo ""
  echo "▸ Backfilling ${endpoint}…"

  while [ "$processed" != "0" ]; do
    local resp
    resp=$(curl -sf -X POST "${APP_URL}/api/report/${endpoint}/backfill" \
      -H "Authorization: Bearer ${ADMIN_TOKEN}" \
      -H "Content-Type: application/json" \
      -d "{\"afterId\":${after_id},\"limit\":${limit}}")

    processed=$(echo "$resp" | python3 -c "import sys,json; print(json.load(sys.stdin).get('processed',0))" 2>/dev/null || echo "0")
    after_id=$(echo "$resp" | python3 -c "import sys,json; print(json.load(sys.stdin).get('nextAfterId',0))" 2>/dev/null || echo "0")
    total=$((total + processed))

    echo "  batch: ${processed} processed   (nextAfterId=${after_id}, total so far: ${total})"
  done

  echo "✓ ${endpoint} complete — ${total} total processed."
}

backfill "embeddings"          200
backfill "photo-fingerprints"  100

echo ""
echo "✅ All backfills done."
