#!/usr/bin/env bash
set -euo pipefail
report_backend_dir="${1:-/var/www/QuizardBackendLive}"
if [[ "$report_backend_dir" != /var/www/QuizardBackendLive ]]; then
  echo 'Analytics email cron can only be installed for /var/www/QuizardBackendLive.' >&2
  exit 1
fi
[[ -f "$report_backend_dir/.env" && -f "$report_backend_dir/jobs/sendAnalyticsReports.ts" ]]
# Database/timezone checks and idempotency live in the command. Polling every minute
# is independent of the VPS cron timezone and catches a brief service/host restart.
python3 - "$report_backend_dir/.env" <<'PY'
import re,sys
path=sys.argv[1]
with open(path) as f: content=f.read()
for key,value in [('ENABLE_ANALYTICS_REPORT_EMAILS','true'),('ANALYTICS_REPORT_EMAIL_DRIVER','cron')]:
    line=f'{key}="{value}"'
    if re.search(r'^'+key+r'=',content,re.M): content=re.sub(r'^'+key+r'=.*$',line,content,flags=re.M)
    else: content=content.rstrip()+'\n'+line+'\n'
with open(path,'w') as f:f.write(content)
PY
cat > /etc/cron.d/quizard-analytics-reports-live <<'CRON'
SHELL=/bin/bash
PATH=/usr/local/bin:/usr/bin:/bin
# Application gates at 11:20 campaign / 11:40 revenue in Asia/Dhaka; reports yesterday.
* * * * * root cd /var/www/QuizardBackendLive && /usr/bin/flock -n /run/lock/quizard-analytics-report-emails.lock /usr/local/bin/bun --env-file=.env run jobs/sendAnalyticsReports.ts >> /var/log/quizard-analytics-report-emails.log 2>&1
CRON
chmod 0644 /etc/cron.d/quizard-analytics-reports-live
cat > /etc/logrotate.d/quizard-analytics-report-emails <<'ROTATE'
/var/log/quizard-analytics-report-emails.log {
  daily
  rotate 14
  compress
  missingok
  notifempty
  copytruncate
}
ROTATE
if systemctl list-unit-files cron.service --no-legend 2>/dev/null | grep -q cron.service; then
 systemctl enable --now cron.service
elif systemctl list-unit-files crond.service --no-legend 2>/dev/null | grep -q crond.service; then
 systemctl enable --now crond.service
else
 echo 'Install cron/crond before deploying scheduled report emails.' >&2
 exit 1
fi
echo 'Live analytics email cron installed: campaign 11:20, revenue 11:40 Asia/Dhaka; previous-day reports.'
