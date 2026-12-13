#!/usr/bin/env bash

set -euo pipefail

# Run the weekly winner settlement for the previous complete Thursday-Wednesday week.
# Optional argument: YYYY-MM-DD week start override.

API_BASE_URL="${QUIZARD_API_URL:-http://localhost:5001}"
API_BASE_URL="${API_BASE_URL%/}"
ADMIN_USERNAME="${ADMIN_USERNAME:-admin}"
PORTAL_ID="${QUIZARD_PORTAL_ID:-15}"
WINNER_LIMIT="${WEEKLY_WINNER_LIMIT:-50}"
EVENT_IDS="${WEEKLY_WINNER_EVENT_IDS:-75,149,150,157}"
KANAAN_EVENT_ID="${KANAAN_FROM_GAZA_EVENT_ID:-157}"

command -v curl >/dev/null 2>&1 || { echo "Error: curl is required." >&2; exit 1; }
command -v jq >/dev/null 2>&1 || { echo "Error: jq is required." >&2; exit 1; }

if [[ $# -gt 1 ]]; then
  echo "Usage: $0 [YYYY-MM-DD-week-start]" >&2
  exit 1
fi

if [[ $# -eq 1 ]]; then
  WEEK_START="$1"
else
  TODAY="$(TZ=Asia/Dhaka date '+%Y-%m-%d')"
  DAY_OF_WEEK="$(TZ=Asia/Dhaka date -d "$TODAY" '+%w')"
  CURRENT_WEEK_OFFSET=$(( (DAY_OF_WEEK + 3) % 7 ))
  CURRENT_WEEK_START="$(TZ=Asia/Dhaka date -d "$TODAY -${CURRENT_WEEK_OFFSET} days" '+%Y-%m-%d')"
  WEEK_START="$(TZ=Asia/Dhaka date -d "$CURRENT_WEEK_START -7 days" '+%Y-%m-%d')"
fi

if [[ ! "$WEEK_START" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]]; then
  echo "Error: week start must use YYYY-MM-DD format." >&2
  exit 1
fi

WEEK_END="$(TZ=Asia/Dhaka date -d "$WEEK_START +6 days" '+%Y-%m-%d')"

if [[ -z "${QUIZARD_ADMIN_TOKEN:-}" ]]; then
  if [[ -z "${ADMIN_PASSWORD:-}" ]]; then
    echo "Error: set ADMIN_PASSWORD or QUIZARD_ADMIN_TOKEN." >&2
    exit 1
  fi
  login_response="$(curl --fail-with-body --silent --show-error \
    --request POST "${API_BASE_URL}/api/admin/login" \
    --header 'Content-Type: application/json' \
    --data "$(jq -n --arg username "$ADMIN_USERNAME" --arg password "$ADMIN_PASSWORD" \
      '{username: $username, password: $password}')")"
  QUIZARD_ADMIN_TOKEN="$(jq -er '.token' <<<"$login_response")"
fi

event_json='[]'
IFS=',' read -r -a event_values <<< "$EVENT_IDS"
for event_id in "${event_values[@]}"; do
  if [[ ! "$event_id" =~ ^[0-9]+$ ]] || [[ "$event_id" -le 0 ]]; then
    echo "Error: WEEKLY_WINNER_EVENT_IDS contains an invalid event id: $event_id" >&2
    exit 1
  fi
  event_json="$(jq --argjson event "$event_id" '. + [$event]' <<<"$event_json")"
done

if [[ ! "$KANAAN_EVENT_ID" =~ ^[0-9]+$ ]] || [[ "$KANAAN_EVENT_ID" -le 0 ]]; then
  echo "Error: KANAAN_FROM_GAZA_EVENT_ID must be a positive event id." >&2
  exit 1
fi
if ! jq -e --argjson event "$KANAAN_EVENT_ID" 'index($event) != null' <<<"$event_json" >/dev/null; then
  event_json="$(jq --argjson event "$KANAAN_EVENT_ID" '. + [$event]' <<<"$event_json")"
fi

request_body="$(jq -n \
  --arg start "$WEEK_START" \
  --arg end "$WEEK_END" \
  --argjson event_ids "$event_json" \
  --argjson portal_id "$PORTAL_ID" \
  --argjson limit "$WINNER_LIMIT" \
  '{week_start_date: $start, week_end_date: $end, event_ids: $event_ids, portal_id: $portal_id, limit: $limit, auto_approve: true}')"

echo "Processing weekly winners for ${WEEK_START} through ${WEEK_END} (Asia/Dhaka)."
echo "Events: ${EVENT_IDS} plus Kanaan event ${KANAAN_EVENT_ID}; portal: ${PORTAL_ID}; limit: ${WINNER_LIMIT}"

curl --fail-with-body --silent --show-error \
  --request POST "${API_BASE_URL}/api/admin/weekly-winners/process" \
  --header 'Content-Type: application/json' \
  --header "Authorization: Bearer ${QUIZARD_ADMIN_TOKEN}" \
  --data "$request_body" \
  | jq .
