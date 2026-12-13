#!/usr/bin/env bash

set -euo pipefail

# Run the daily winner settlement for every configured tournament.
# Optional argument: YYYY-MM-DD (useful for replaying a specific day).

# ADMIN_PASSWORD='your-admin-password' \
# ./scripts/run-previous-day-winners.sh 2026-09-28

API_BASE_URL="${QUIZARD_API_URL:-http://localhost:5001}"
API_BASE_URL="${API_BASE_URL%/}"
ADMIN_USERNAME="${ADMIN_USERNAME:-admin}"
PORTAL_ID="${QUIZARD_PORTAL_ID:-15}"
WINNER_LIMIT="${DAILY_WINNER_LIMIT:-50}"
EVENT_IDS="${DAILY_WINNER_EVENT_IDS:-34,75,149,150,157}"
KANAAN_EVENT_ID="${KANAAN_FROM_GAZA_EVENT_ID:-157}"

if ! command -v curl >/dev/null 2>&1; then
  echo "Error: curl is required." >&2
  exit 1
fi

if ! command -v jq >/dev/null 2>&1; then
  echo "Error: jq is required to read the admin login response." >&2
  exit 1
fi

if [[ $# -gt 1 ]]; then
  echo "Usage: $0 [YYYY-MM-DD]" >&2
  exit 1
fi

if [[ $# -eq 1 ]]; then
  PROCESS_DATE="$1"
else
  PROCESS_DATE="$(TZ=Asia/Dhaka date -d 'yesterday' '+%Y-%m-%d')"
fi

if [[ ! "$PROCESS_DATE" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]]; then
  echo "Error: date must use YYYY-MM-DD format." >&2
  exit 1
fi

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

# Validate the configured event list and produce a JSON array without relying
# on shell word splitting or allowing arbitrary SQL/API input.
event_json='[]'
IFS=',' read -r -a event_values <<< "$EVENT_IDS"
for event_id in "${event_values[@]}"; do
  if [[ ! "$event_id" =~ ^[0-9]+$ ]] || [[ "$event_id" -le 0 ]]; then
    echo "Error: DAILY_WINNER_EVENT_IDS contains an invalid event id: $event_id" >&2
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
  --arg date "$PROCESS_DATE" \
  --argjson event_ids "$event_json" \
  --argjson portal_id "$PORTAL_ID" \
  --argjson limit "$WINNER_LIMIT" \
  '{date: $date, event_ids: $event_ids, portal_id: $portal_id, limit: $limit, auto_approve: true}')"

echo "Processing daily winners for ${PROCESS_DATE} (Asia/Dhaka)."
echo "Events: ${EVENT_IDS} plus Kanaan event ${KANAAN_EVENT_ID}; portal: ${PORTAL_ID}; limit: ${WINNER_LIMIT}"

curl --fail-with-body --silent --show-error \
  --request POST "${API_BASE_URL}/api/admin/daily-winners/process" \
  --header 'Content-Type: application/json' \
  --header "Authorization: Bearer ${QUIZARD_ADMIN_TOKEN}" \
  --data "$request_body" \
  | jq .
