#!/usr/bin/env bash
# Creates (or updates) the two one-off jobs and runs them: migrations always, demo data with --seed.
#   ./03-database.sh           apply migrations
#   ./03-database.sh --seed    apply migrations, then load the demo accounts and projects
. "$(dirname "$0")/lib.sh"

TAG="$(current_tag)"; [ -n "$TAG" ] || die "No image built yet. Run ./02-build.sh first."
SEED=false; [ "${1:-}" = "--seed" ] && SEED=true

REG="$(registry_server)"; RUSER="$(acr_user)"; RPASS="$(acr_pass)"
DB_URL="$(database_url)"

ensure_job() { # name image-task secrets... -- env...
  local name="$1" task="$2"; shift 2
  local secrets=() envs=("TASK=$task") parsing=secrets
  for arg in "$@"; do
    if [ "$arg" = "--" ]; then parsing=envs; continue; fi
    if [ "$parsing" = secrets ]; then secrets+=("$arg"); else envs+=("$arg"); fi
  done
  if job_exists "$name"; then
    az containerapp job secret set -g "$RG" -n "$name" --secrets "${secrets[@]}" -o none
    az containerapp job update -g "$RG" -n "$name" --image "$REG/nirman-tools:$TAG" \
      --replace-env-vars "${envs[@]}" -o none
  else
    az containerapp job create -g "$RG" -n "$name" --environment "$CAE" \
      --trigger-type Manual --replica-timeout 900 --replica-retry-limit 0 --replica-completion-count 1 --parallelism 1 \
      --image "$REG/nirman-tools:$TAG" --cpu 0.5 --memory 1Gi \
      --registry-server "$REG" --registry-username "$RUSER" --registry-password "$RPASS" \
      --secrets "${secrets[@]}" --env-vars "${envs[@]}" -o none
  fi
}

say "Applying database migrations"
ensure_job "$MIGRATE_JOB" migrate "db-url=$DB_URL" -- "DATABASE_URL=secretref:db-url"
run_job "$MIGRATE_JOB"

if $SEED; then
  say "Loading demo accounts and projects (password from ADMIN_SEED_PASSWORD)"
  ensure_job "$SEED_JOB" seed \
    "db-url=$DB_URL" "seed-password=$ADMIN_SEED_PASSWORD" "storage-conn=$(storage_conn)" -- \
    "DATABASE_URL=secretref:db-url" "SEED_PASSWORD=secretref:seed-password" \
    "AZURE_STORAGE_CONNECTION_STRING=secretref:storage-conn" "AZURE_STORAGE_CONTAINER=$CONTAINER" \
    "AZURE_STORAGE_BOOTSTRAP_LOCAL=false" "APP_TIME_ZONE=${APP_TIME_ZONE:-Asia/Kolkata}"
  run_job "$SEED_JOB"
  echo "Demo logins: admin@nirman.org, partnership@nirman.org, ops@nirman.org with your ADMIN_SEED_PASSWORD."
fi

say "Done. Next: ./04-deploy.sh"
