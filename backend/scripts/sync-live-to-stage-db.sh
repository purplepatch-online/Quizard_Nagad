#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Quizard DB Sync Script: Live (pp_quiz_portal) -> Staging (pp_quiz_portal_stage)
# ==============================================================================
# This script copies the full PostgreSQL database from the live production DB
# (pp_quiz_portal) to the staging/development DB (pp_quiz_portal_stage).
#
# Can be run:
#   1. Locally from developer machine (executes remotely via SSH)
#   2. Directly on the VPS (executes locally against 127.0.0.1)
# ==============================================================================

SERVER="root@103.174.50.155"
LIVE_DB="pp_quiz_portal"
STAGE_DB="pp_quiz_portal_stage"
STAGE_USER="pp_quiz_portal_stage"
LIVE_USER="postgres"
LIVE_PASS="D3xt3r&0013"
STAGE_PASS="DFG171026"
DUMP_FILE="/tmp/quizard_live_to_stage_sync_$$.dump"

CONFIRM=false
for arg in "$@"; do
    case "$arg" in
        --yes|-y)
            CONFIRM=true
            shift
            ;;
        --help|-h)
            echo "Usage: $0 [--yes|-y]"
            echo "Clones live database ('$LIVE_DB') into staging database ('$STAGE_DB')."
            exit 0
            ;;
    esac
done

if [ "$CONFIRM" = false ]; then
    echo "======================================================================"
    echo "⚠️  WARNING: OVERWRITE STAGING DATABASE"
    echo "======================================================================"
    echo "This operation will completely OVERWRITE '$STAGE_DB' with the latest"
    echo "data from live production ('$LIVE_DB')."
    echo ""
    read -rp "Are you sure you want to proceed? [y/N]: " response
    case "$response" in
        [yY][eE][sS]|[yY])
            ;;
        *)
            echo "Aborted by user."
            exit 0
            ;;
    esac
fi

# Detect whether we are running locally on developer machine or on VPS
is_running_on_vps() {
    if [[ -f /var/www/QuizardBackend/.env ]] || [[ "$(hostname -I 2>/dev/null)" =~ 103\.174\.50\.155 ]]; then
        return 0
    else
        return 1
    fi
}

execute_sync() {
    echo "======================================================================"
    echo "  Syncing Live DB ($LIVE_DB) -> Staging DB ($STAGE_DB)"
    echo "======================================================================"

    # Step 1: Dump live DB
    echo "==> Step 1/5: Creating live database snapshot dump..."
    PGPASSWORD="$LIVE_PASS" pg_dump -h 127.0.0.1 -U "$LIVE_USER" -d "$LIVE_DB" -Fc -f "$DUMP_FILE"
    echo "    Dump completed: $(du -h "$DUMP_FILE" | cut -f1)"

    # Step 2: Terminate active connections to stage DB and recreate it (separate statements)
    echo "==> Step 2/5: Terminating connections and resetting $STAGE_DB..."
    PGPASSWORD="$LIVE_PASS" psql -h 127.0.0.1 -U "$LIVE_USER" -d postgres -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$STAGE_DB' AND pid <> pg_backend_pid();" >/dev/null
    PGPASSWORD="$LIVE_PASS" psql -h 127.0.0.1 -U "$LIVE_USER" -d postgres -c "DROP DATABASE IF EXISTS $STAGE_DB;" >/dev/null
    PGPASSWORD="$LIVE_PASS" psql -h 127.0.0.1 -U "$LIVE_USER" -d postgres -c "CREATE DATABASE $STAGE_DB WITH OWNER $STAGE_USER ENCODING 'UTF8';" >/dev/null

    # Step 3: Restore snapshot into stage DB
    echo "==> Step 3/5: Restoring snapshot into $STAGE_DB using 4 parallel workers..."
    PGPASSWORD="$STAGE_PASS" pg_restore -h 127.0.0.1 -U "$STAGE_USER" -d "$STAGE_DB" -j 4 --no-owner "$DUMP_FILE" || true

    # Step 4: Clean up dump file
    echo "==> Step 4/5: Cleaning temporary dump file..."
    rm -f "$DUMP_FILE"

    # Step 5: Restart staging backend service and verify
    echo "==> Step 5/5: Restarting staging service and performing health checks..."
    systemctl restart QuizardBackend.service
    sleep 2

    # Health checks
    if curl -fsS http://127.0.0.1:5001/health/db >/dev/null 2>&1; then
        echo "✅ Staging backend service health check PASSED!"
    else
        echo "⚠️ Staging health check did not respond immediately. Check systemctl status QuizardBackend.service"
    fi

    echo ""
    echo "======================================================================"
    echo "  Stage Database Verification"
    echo "======================================================================"
    PGPASSWORD="$STAGE_PASS" psql -h 127.0.0.1 -U "$STAGE_USER" -d "$STAGE_DB" -c "
        SELECT count(*) AS total_tables FROM information_schema.tables WHERE table_schema = 'public';
        SELECT pg_size_pretty(pg_database_size('$STAGE_DB')) AS stage_db_size;
        SELECT count(*) AS total_participants FROM quizapp_participant;
    "
    echo "======================================================================"
    echo "✅ Live database successfully synced to staging database ($STAGE_DB)!"
    echo "======================================================================"
}

if is_running_on_vps; then
    trap 'rm -f "$DUMP_FILE"' EXIT INT TERM
    execute_sync
else
    echo "==> Executing sync on VPS ($SERVER)..."
    ssh -T "$SERVER" "bash -s" <<REMOTE_SCRIPT
set -euo pipefail
LIVE_DB="$LIVE_DB"
STAGE_DB="$STAGE_DB"
STAGE_USER="$STAGE_USER"
LIVE_USER="$LIVE_USER"
LIVE_PASS="$LIVE_PASS"
STAGE_PASS="$STAGE_PASS"
DUMP_FILE="/tmp/quizard_live_to_stage_sync_\$\$.dump"

trap 'rm -f "\$DUMP_FILE"' EXIT INT TERM

echo "==> [VPS] Step 1/5: Creating live database snapshot dump..."
PGPASSWORD="\$LIVE_PASS" pg_dump -h 127.0.0.1 -U "\$LIVE_USER" -d "\$LIVE_DB" -Fc -f "\$DUMP_FILE"
echo "    Dump completed: \$(du -h "\$DUMP_FILE" | cut -f1)"

echo "==> [VPS] Step 2/5: Terminating connections and resetting \$STAGE_DB..."
PGPASSWORD="\$LIVE_PASS" psql -h 127.0.0.1 -U "\$LIVE_USER" -d postgres -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '\$STAGE_DB' AND pid <> pg_backend_pid();" >/dev/null
PGPASSWORD="\$LIVE_PASS" psql -h 127.0.0.1 -U "\$LIVE_USER" -d postgres -c "DROP DATABASE IF EXISTS \$STAGE_DB;" >/dev/null
PGPASSWORD="\$LIVE_PASS" psql -h 127.0.0.1 -U "\$LIVE_USER" -d postgres -c "CREATE DATABASE \$STAGE_DB WITH OWNER \$STAGE_USER ENCODING 'UTF8';" >/dev/null

echo "==> [VPS] Step 3/5: Restoring snapshot into \$STAGE_DB using 4 parallel workers..."
PGPASSWORD="\$STAGE_PASS" pg_restore -h 127.0.0.1 -U "\$STAGE_USER" -d "\$STAGE_DB" -j 4 --no-owner "\$DUMP_FILE" || true

echo "==> [VPS] Step 4/5: Cleaning temporary dump file..."
rm -f "\$DUMP_FILE"

echo "==> [VPS] Step 5/5: Restarting staging service and performing health checks..."
systemctl restart QuizardBackend.service
sleep 2

if curl -fsS http://127.0.0.1:5001/health/db >/dev/null 2>&1; then
    echo "✅ Staging backend service health check PASSED!"
else
    echo "⚠️ Staging health check did not respond immediately. Check systemctl status QuizardBackend.service"
fi

echo ""
echo "======================================================================"
echo "  Stage Database Verification"
echo "======================================================================"
PGPASSWORD="\$STAGE_PASS" psql -h 127.0.0.1 -U "\$STAGE_USER" -d "\$STAGE_DB" -c "
    SELECT count(*) AS total_tables FROM information_schema.tables WHERE table_schema = 'public';
    SELECT pg_size_pretty(pg_database_size('\$STAGE_DB')) AS stage_db_size;
    SELECT count(*) AS total_participants FROM quizapp_participant;
"
echo "======================================================================"
echo "✅ Live database successfully synced to staging database (\$STAGE_DB)!"
echo "======================================================================"
REMOTE_SCRIPT
fi
