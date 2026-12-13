#!/usr/bin/env bash
set -euo pipefail

PROJECT_ROOT=/var/www/QuizardBackendLive
BUN_BIN=/usr/local/bin/bun
CRON_FILE=/etc/cron.d/quizard-content-publish-live

if [[ $EUID -ne 0 ]]; then
  echo "Run this installer as root on the production VPS." >&2
  exit 1
fi
for required in "$BUN_BIN" /usr/bin/flock /usr/bin/timeout "$PROJECT_ROOT/scripts/publish-scheduled-content.sh"; do
  [[ -x "$required" ]] || { echo "Missing executable: $required" >&2; exit 1; }
done
[[ -r "$PROJECT_ROOT/.env" ]] || { echo "Missing production .env" >&2; exit 1; }

if systemctl cat cron.service >/dev/null 2>&1; then
  CRON_SERVICE=cron.service
elif systemctl cat crond.service >/dev/null 2>&1; then
  CRON_SERVICE=crond.service
else
  echo "Install the VPS cron package before deploying (cron or cronie)." >&2
  exit 1
fi

mkdir -p /etc/cron.d /run/lock
CRON_TEMP=$(mktemp /etc/cron.d/.quizard-content-publish-live.XXXXXX)
trap 'rm -f "$CRON_TEMP"' EXIT
cat > "$CRON_TEMP" <<'CRON'
# Managed by Quizard live deployment. Times are checked in Asia/Dhaka by SQL.
SHELL=/bin/bash
PATH=/usr/local/bin:/usr/bin:/bin
*/15 * * * * root BUN_BIN=/usr/local/bin/bun CONTENT_CRON_ENV_FILE=/var/www/QuizardBackendLive/.env /usr/bin/flock -n /run/lock/quizard-content-publish-live.lock /usr/bin/timeout 55s /var/www/QuizardBackendLive/scripts/publish-scheduled-content.sh >> /var/log/quizard-content-publish-live.log 2>&1
CRON
chown root:root "$CRON_TEMP"
chmod 0644 "$CRON_TEMP"
mv -f "$CRON_TEMP" "$CRON_FILE"
systemctl enable --now "$CRON_SERVICE"
systemctl is-active --quiet "$CRON_SERVICE"
echo "Installed $CRON_FILE: publishes due articles every 15 minutes."
