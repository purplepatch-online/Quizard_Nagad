#!/usr/bin/env bash
set -euo pipefail

backend_dir="${1:?Usage: install-winner-cron.sh BACKEND_DIR SERVICE_NAME}"
service_name="${2:?Usage: install-winner-cron.sh BACKEND_DIR SERVICE_NAME}"

case "${backend_dir}:${service_name}" in
  /var/www/QuizardBackend:QuizardBackend) instance=staging ;;
  /var/www/QuizardBackendLive:QuizardBackendLive) instance=live ;;
  *) echo "Refusing unknown backend/service mapping." >&2; exit 1 ;;
esac

env_file="${backend_dir}/.env"
[[ -f "$env_file" ]] || { echo "Missing environment file: ${env_file}" >&2; exit 1; }
[[ $EUID -eq 0 ]] || { echo 'Run this installer as root on the VPS.' >&2; exit 1; }
for required in /usr/local/bin/bun /usr/bin/flock /usr/bin/timeout python3; do
  command -v "$required" >/dev/null 2>&1 || { echo "Missing required command: ${required}" >&2; exit 1; }
done
[[ -f "${backend_dir}/scripts/runWinnerSettlement.ts" && -r "${backend_dir}/scripts/runWinnerSettlement.ts" ]] || {
  echo "Missing or unreadable settlement runner in ${backend_dir}." >&2
  exit 1
}

if systemctl cat cron.service >/dev/null 2>&1; then
  cron_service=cron.service
elif systemctl cat crond.service >/dev/null 2>&1; then
  cron_service=crond.service
else
  echo 'Install the VPS cron service before deploying (cron or cronie).' >&2
  exit 1
fi

python3 - "$env_file" <<'PY'
import os, pathlib, sys, tempfile
path = pathlib.Path(sys.argv[1])
original = path.stat()
keys = {'ENABLE_DAILY_WINNER_SCHEDULER', 'ENABLE_WEEKLY_WINNER_SCHEDULER'}
lines = [line for line in path.read_text().splitlines() if line.split('=', 1)[0].strip() not in keys]
lines.extend(['ENABLE_DAILY_WINNER_SCHEDULER=false', 'ENABLE_WEEKLY_WINNER_SCHEDULER=false'])
fd, temp = tempfile.mkstemp(dir=path.parent, prefix='.winner-cron-env-')
os.fchmod(fd, original.st_mode & 0o777)
os.fchown(fd, original.st_uid, original.st_gid)
with os.fdopen(fd, 'w') as output:
    output.write('\n'.join(lines) + '\n')
os.replace(temp, path)
PY

cron_file="/etc/cron.d/quizard-winner-settlement-${instance}"
mkdir -p /etc/cron.d /run/lock
cron_temp="$(mktemp "/etc/cron.d/.quizard-winner-settlement-${instance}.XXXXXX")"
trap 'rm -f "$cron_temp"' EXIT
cat > "$cron_temp" <<CRON
# Managed by Quizard ${instance} deployment. Schedule uses Bangladesh time.
SHELL=/bin/bash
PATH=/usr/local/bin:/usr/bin:/bin
CRON_TZ=Asia/Dhaka
30 4 * * * root cd ${backend_dir} && /usr/bin/flock -n /run/lock/quizard-${instance}-daily-winners.lock /usr/bin/timeout 1800s /usr/local/bin/bun --env-file=.env run scripts/runWinnerSettlement.ts daily >> /var/log/quizard-${instance}-daily-winners.log 2>&1
30 5 * * 4 root cd ${backend_dir} && /usr/bin/flock -n /run/lock/quizard-${instance}-weekly-winners.lock /usr/bin/timeout 1800s /usr/local/bin/bun --env-file=.env run scripts/runWinnerSettlement.ts weekly >> /var/log/quizard-${instance}-weekly-winners.log 2>&1
CRON
chown root:root "$cron_temp"
chmod 0644 "$cron_temp"
mv -f "$cron_temp" "$cron_file"
systemctl enable --now "$cron_service"
systemctl is-active --quiet "$cron_service"

echo "Installed ${cron_file}; in-process winner schedulers are disabled in ${env_file}. Restart ${service_name} to apply the scheduler flags."
