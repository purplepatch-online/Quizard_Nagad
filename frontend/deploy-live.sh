#!/usr/bin/env bash
set -euo pipefail

# ======================================================
# Quizard Next.js Frontend LIVE Production Deployment Script
# Targets: QuizardFrontendLive.service -> quizard.live
# ======================================================

SERVER="root@103.174.50.155"
DEST="/var/www/QuizardFrontendLive/"
SERVICE="QuizardFrontendLive.service"
FRONTEND_PORT="3004"
BACKEND_URL="${BACKEND_URL:-https://cms.quizard.live}"
PUBLIC_URL="https://quizard.live"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "======================================================"
echo "  Deploying LIVE Next.js Frontend -> quizard.live"
echo "  Backend Target API: $BACKEND_URL"
echo "  Target Server:      $SERVER:$DEST"
echo "  Service Name:       $SERVICE (Port: $FRONTEND_PORT)"
echo "  Public URL:         $PUBLIC_URL"
echo "======================================================"

echo "==> Checking live backend health..."
BACKEND_HEALTH="$(curl -fsS --max-time 10 "${BACKEND_URL%/}/")"
printf '%s' "$BACKEND_HEALTH" | node -e '
let body = "";
process.stdin.on("data", chunk => body += chunk);
process.stdin.on("end", () => {
  try {
    const health = JSON.parse(body);
    if (health.service !== "Quizard Backend Node" || health.ok !== true) {
      throw new Error("Unexpected backend health response");
    }
  } catch {
    console.error("BACKEND_URL does not point to a healthy Quizard Node backend.");
    process.exit(1);
  }
});'

echo "==> Step 1: Building Next.js production build for $BACKEND_URL..."
export NEXT_PUBLIC_BASE_URL="$BACKEND_URL"
export NEXT_PUBLIC_SITE_URL="$PUBLIC_URL"
export WEB_BASE_URL="$PUBLIC_URL"
npm run build

echo "==> Step 2: Ensuring destination directory exists on server..."
ssh "$SERVER" "mkdir -p $DEST"

echo "==> Step 3: Syncing build assets to server..."
# Transfer full file contents and defer destination replacement/deletion until the
# complete bundle arrives. This avoids rsync basis-file errors on existing .next files.
rsync -avz --whole-file --delete-delay --delay-updates \
  --exclude="node_modules" \
  --exclude=".git" \
  --exclude=".env*" \
  --exclude=".next/cache" \
  --exclude=".next/dev" \
  --exclude=".next/diagnostics" \
  --exclude="deploy*.sh" \
  --exclude="secrets.json" \
  --exclude=".open-next" \
  --exclude=".vinext" \
  --exclude=".wrangler" \
  --exclude=".vercel" \
  --exclude="dist" \
  --exclude=".claude" \
  --exclude=".openai" \
  --exclude=".superdesign" \
  --exclude=".playwright-mcp" \
  --exclude="docs" \
  --exclude="tests" \
  --exclude="scripts" \
  --exclude="coverage" \
  --exclude="reports" \
  --exclude="report" \
  --exclude="*.log" \
  --exclude="AGENT.md" \
  --exclude="AGENTS.md" \
  --exclude="CLAUDE.md" \
  --exclude="DESIGN_SYSTEM.md" \
  --exclude="fix-imports.py" \
  --exclude="generate_layouts.js" \
  ./ "$SERVER:$DEST"

# Ensure .env permissions remain secured on the server
ssh "$SERVER" "if [ -f $DEST/.env.production ]; then chmod 600 $DEST/.env.production; fi"

echo "==> Step 4: Installing production dependencies on server..."
ssh "$SERVER" "cd $DEST && npm ci --omit=dev --prefer-offline --no-audit"

echo "==> Step 5: Restarting systemd service ($SERVICE)..."
ssh "$SERVER" "systemctl restart $SERVICE"

echo "==> Step 6: Checking service status..."
ssh "$SERVER" "systemctl status $SERVICE --no-pager -l"

echo "======================================================"
echo "  Checking deployment health..."
echo "======================================================"
ssh "$SERVER" "for attempt in 1 2 3 4 5 6 7 8 9 10 11 12; do if curl -fsS --max-time 5 http://127.0.0.1:$FRONTEND_PORT/ >/dev/null; then exit 0; fi; sleep 2; done; echo 'Frontend health check failed on the target server.' >&2; exit 1"
curl -fsS --max-time 15 "${PUBLIC_URL%/}/" >/dev/null
echo "======================================================"
echo "✅ Quizard Frontend LIVE deployment successfully completed!"
echo "======================================================"
