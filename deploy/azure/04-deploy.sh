#!/usr/bin/env bash
# Creates or updates the API (public address) and the worker (no address, always exactly one copy).
. "$(dirname "$0")/lib.sh"

TAG="$(current_tag)"; [ -n "$TAG" ] || die "No image built yet. Run ./02-build.sh first."
REG="$(registry_server)"; RUSER="$(acr_user)"; RPASS="$(acr_pass)"
IMAGE="$REG/nirman-api:$TAG"
API_PUBLIC_URL="$(api_url)"

# Settings both apps share.
common_secrets=("db-url=$(database_url)")
common_env=("DATABASE_URL=secretref:db-url" "APP_TIME_ZONE=${APP_TIME_ZONE:-Asia/Kolkata}")
# Links in emails and photo-upload origins need the web address; left out until there is one.
[ -z "${WEB_URL:-}" ] || common_env+=("APP_URL=$WEB_URL")

# API: secrets and settings.
api_secrets=("${common_secrets[@]}" "auth-secret=$AUTH_SECRET" "storage-conn=$(storage_conn)")
api_env=("${common_env[@]}"
  "BETTER_AUTH_SECRET=secretref:auth-secret"
  "BETTER_AUTH_URL=${WEB_URL:-$API_PUBLIC_URL}"
  "TRUST_PROXY=true"
  "AZURE_STORAGE_CONNECTION_STRING=secretref:storage-conn"
  "AZURE_STORAGE_CONTAINER=$CONTAINER"
  "AZURE_STORAGE_BOOTSTRAP_LOCAL=false")
[ -z "${WEB_URL:-}" ] || api_env+=("BLOB_CORS_ORIGINS=$WEB_URL")
# Live API docs at /api/docs. A sandbox convenience; set API_DOCS=false to switch them off.
[ "${API_DOCS:-true}" != "true" ] || api_env+=("ENABLE_API_DOCS=true")

# Worker: reminders and notification delivery. Email and push settings are optional.
worker_secrets=("${common_secrets[@]}")
worker_env=("${common_env[@]}" "REMINDER_CRON=${REMINDER_CRON:-0 7 * * *}" "DELIVERY_CRON=${DELIVERY_CRON:-* * * * *}")
if [ -n "${SMTP_URL:-}" ]; then
  worker_secrets+=("smtp-url=$SMTP_URL")
  worker_env+=("SMTP_URL=secretref:smtp-url" "MAIL_FROM=${MAIL_FROM:?Set MAIL_FROM when SMTP_URL is set}")
fi
if [ -n "${VAPID_PUBLIC_KEY:-}" ] && [ -n "${VAPID_PRIVATE_KEY:-}" ]; then
  worker_secrets+=("vapid-private=$VAPID_PRIVATE_KEY")
  worker_env+=("VAPID_PUBLIC_KEY=$VAPID_PUBLIC_KEY" "VAPID_PRIVATE_KEY=secretref:vapid-private" "VAPID_SUBJECT=${VAPID_SUBJECT:?Set VAPID_SUBJECT when VAPID keys are set}")
fi


say "API ($API_APP) on $IMAGE, ingress: $API_INGRESS"
if app_exists "$API_APP"; then
  az containerapp secret set -g "$RG" -n "$API_APP" --secrets "${api_secrets[@]}" -o none
  az containerapp update -g "$RG" -n "$API_APP" --image "$IMAGE" --replace-env-vars "${api_env[@]}" -o none
else
  az containerapp create -g "$RG" -n "$API_APP" --environment "$CAE" --image "$IMAGE" \
    --registry-server "$REG" --registry-username "$RUSER" --registry-password "$RPASS" \
    --target-port 4000 --ingress "$API_INGRESS" --transport http \
    --min-replicas 1 --max-replicas 1 --cpu 0.5 --memory 1Gi \
    --secrets "${api_secrets[@]}" --env-vars "${api_env[@]}" -o none
fi

say "Worker ($WORKER_APP): exactly one copy, no public address"
if app_exists "$WORKER_APP"; then
  az containerapp secret set -g "$RG" -n "$WORKER_APP" --secrets "${worker_secrets[@]}" -o none
  az containerapp update -g "$RG" -n "$WORKER_APP" --image "$IMAGE" --replace-env-vars "${worker_env[@]}" -o none
else
  az containerapp create -g "$RG" -n "$WORKER_APP" --environment "$CAE" --image "$IMAGE" \
    --registry-server "$REG" --registry-username "$RUSER" --registry-password "$RPASS" \
    --command node --args dist/worker.js \
    --min-replicas 1 --max-replicas 1 --cpu 0.25 --memory 0.5Gi \
    --secrets "${worker_secrets[@]}" --env-vars "${worker_env[@]}" -o none
fi

say "Deployed. Next: ./05-status.sh"
