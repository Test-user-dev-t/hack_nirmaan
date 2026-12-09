#!/usr/bin/env bash
# Applies migrations, and with --seed loads the demo accounts and projects.
#   ./03-database.sh           apply migrations
#   ./03-database.sh --seed    apply migrations, then load demo data
#
# MIGRATE_MODE=job    run them as one-off Container Apps jobs inside Azure
# MIGRATE_MODE=local  run the same tools image with your own Docker, through a temporary database
#                     firewall opening for this machine (use when jobs are not allowed, e.g. labs)
# MIGRATE_MODE=auto   (default) try the jobs, fall back to local
. "$(dirname "$0")/lib.sh"

TAG="$(current_tag)"; [ -n "$TAG" ] || die "No image built yet. Run ./02-build.sh first."
SEED=false; [ "${1:-}" = "--seed" ] && SEED=true
MIGRATE_MODE="${MIGRATE_MODE:-auto}"
case "$MIGRATE_MODE" in job|local|auto) ;; *) die "MIGRATE_MODE must be job, local or auto." ;; esac

REG="$(registry_server)"; RUSER="$(acr_user)"; RPASS="$(acr_pass)"
DB_URL="$(database_url)"
TOOLS_IMAGE="$REG/nirman-tools:$TAG"

# ---- mode 1: Container Apps jobs -------------------------------------------------------------
ensure_job() { # name task secrets... -- env...
  local name="$1" task="$2"; shift 2
  local secrets=() envs=("TASK=$task") parsing=secrets
  for arg in "$@"; do
    if [ "$arg" = "--" ]; then parsing=envs; continue; fi
    if [ "$parsing" = secrets ]; then secrets+=("$arg"); else envs+=("$arg"); fi
  done
  if job_exists "$name"; then
    az containerapp job secret set -g "$RG" -n "$name" --secrets "${secrets[@]}" -o none
    az containerapp job update -g "$RG" -n "$name" --image "$TOOLS_IMAGE" --replace-env-vars "${envs[@]}" -o none
  else
    az containerapp job create -g "$RG" -n "$name" --environment "$CAE" \
      --trigger-type Manual --replica-timeout 900 --replica-retry-limit 0 --replica-completion-count 1 --parallelism 1 \
      --image "$TOOLS_IMAGE" --cpu 0.5 --memory 1Gi \
      --registry-server "$REG" --registry-username "$RUSER" --registry-password "$RPASS" \
      --secrets "${secrets[@]}" --env-vars "${envs[@]}" -o none
  fi
}

run_with_jobs() {
  say "Applying database migrations (Container Apps job)"
  ensure_job "$MIGRATE_JOB" migrate "db-url=$DB_URL" -- "DATABASE_URL=secretref:db-url"
  run_job "$MIGRATE_JOB"
  if $SEED; then
    say "Loading demo accounts and projects (Container Apps job)"
    ensure_job "$SEED_JOB" seed \
      "db-url=$DB_URL" "seed-password=$ADMIN_SEED_PASSWORD" "storage-conn=$(storage_conn)" -- \
      "DATABASE_URL=secretref:db-url" "SEED_PASSWORD=secretref:seed-password" \
      "AZURE_STORAGE_CONNECTION_STRING=secretref:storage-conn" "AZURE_STORAGE_CONTAINER=$CONTAINER" \
      "AZURE_STORAGE_BOOTSTRAP_LOCAL=false" "APP_TIME_ZONE=${APP_TIME_ZONE:-Asia/Kolkata}"
    run_job "$SEED_JOB"
  fi
}

# ---- mode 2: this machine's Docker ------------------------------------------------------------
FW_RULE=""
close_firewall() {
  [ -n "$FW_RULE" ] || return 0
  az postgres flexible-server firewall-rule delete -g "$RG" -s "$PG" -n "$FW_RULE" --yes -o none 2>/dev/null \
    && echo "Closed the temporary database opening ($FW_RULE)." \
    || echo "WARNING: could not remove firewall rule $FW_RULE. Remove it: az postgres flexible-server firewall-rule delete -g $RG -s $PG -n $FW_RULE --yes" >&2
  FW_RULE=""
}

open_firewall() {
  command -v docker >/dev/null 2>&1 || die "MIGRATE_MODE=local needs Docker on this machine."
  local ip
  ip="$(curl -fsS --max-time 15 https://api.ipify.org)" || die "Could not find this machine's public address."
  FW_RULE="nirman-runner-$(date +%s)"
  trap close_firewall EXIT          # closed again even if something below fails
  echo "Opening the database to $ip for the next few minutes (rule $FW_RULE)."
  az postgres flexible-server firewall-rule create -g "$RG" -s "$PG" -n "$FW_RULE" \
    --start-ip-address "$ip" --end-ip-address "$ip" -o none
  sleep 25                          # the rule takes a moment to apply
}

docker_task() { # task, extra docker -e names...
  local task="$1"; shift
  local args=(-e TASK="$task" -e DATABASE_URL)
  for name in "$@"; do args+=(-e "$name"); done
  docker run --rm "${args[@]}" "$TOOLS_IMAGE"
}

run_locally() {
  acr_pass | docker login "$REG" -u "$RUSER" --password-stdin >/dev/null
  docker pull -q "$TOOLS_IMAGE" >/dev/null
  open_firewall
  export DATABASE_URL="$DB_URL"       # passed to Docker by name, so it never shows in the process list
  say "Applying database migrations (local Docker, tag $TAG)"
  docker_task migrate
  if $SEED; then
    say "Loading demo accounts and projects (local Docker)"
    export SEED_PASSWORD="$ADMIN_SEED_PASSWORD" AZURE_STORAGE_CONNECTION_STRING AZURE_STORAGE_CONTAINER="$CONTAINER" \
           AZURE_STORAGE_BOOTSTRAP_LOCAL=false APP_TIME_ZONE="${APP_TIME_ZONE:-Asia/Kolkata}"
    AZURE_STORAGE_CONNECTION_STRING="$(storage_conn)"
    docker_task seed SEED_PASSWORD AZURE_STORAGE_CONNECTION_STRING AZURE_STORAGE_CONTAINER AZURE_STORAGE_BOOTSTRAP_LOCAL APP_TIME_ZONE
  fi
  close_firewall
}

case "$MIGRATE_MODE" in
  job) run_with_jobs ;;
  local) run_locally ;;
  auto)
    if ! run_with_jobs; then
      echo "Jobs are not possible here; running the same tools image with local Docker instead."
      run_locally
    fi
    ;;
esac

$SEED && echo "Demo logins: admin@nirman.org, partnership@nirman.org, ops@nirman.org with your ADMIN_SEED_PASSWORD."
say "Done. Next: ./04-deploy.sh"
