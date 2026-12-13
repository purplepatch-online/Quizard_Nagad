#!/usr/bin/env bash
set -euo pipefail
export TZ=Asia/Dhaka
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_ROOT"
# Set BUN_BIN to an absolute path when cron has a minimal PATH.
BUN_BIN="${BUN_BIN:-bun}"
ENV_FILE="${CONTENT_CRON_ENV_FILE:-$PROJECT_ROOT/.env}"
if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing environment file: $ENV_FILE" >&2
  exit 1
fi
exec "$BUN_BIN" --env-file="$ENV_FILE" run scripts/publishScheduledContent.ts
