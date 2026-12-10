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

# Optional mail catcher: a fake mail server (Mailpit) as a third app. The worker sends to it, and you read
# every email in its web page (password protected). Nothing leaves Azure. Turn on with MAIL_CATCHER=true.
ensure_mail_catcher() {
  local yaml; yaml="$(mktemp)"; chmod 600 "$yaml"
  # Layout follows the Microsoft Learn example "Use other TCP ports" (ingress-how-to): one external HTTP port
  # plus one internal TCP port in additionalPortMappings. Other apps reach the mail port as <app name>:21025.
  cat > "$yaml" <<YAML
location: $AZ_LOCATION
name: $MAIL_APP
type: Microsoft.App/containerApps
properties:
  managedEnvironmentId: $(az containerapp env show -g "$RG" -n "$CAE" --query id -o tsv)
  workloadProfileName: Consumption
  configuration:
    activeRevisionsMode: Single
    ingress:
      additionalPortMappings:
        - exposedPort: 21025
          external: false
          targetPort: 1025
      allowInsecure: false
      external: true
      targetPort: 8025
      traffic:
        - latestRevision: true
          weight: 100
      transport: http
    secrets:
      - name: ui-auth
        value: "$MAIL_UI_USER:$MAIL_UI_PASS"
  template:
    containers:
      - image: docker.io/axllent/mailpit:latest
        name: mailpit
        resources:
          cpu: 0.25
          memory: 0.5Gi
        env:
          - name: MP_UI_AUTH
            secretRef: ui-auth
          - name: MP_MAX_MESSAGES
            value: "500"
    scale:
      maxReplicas: 1
      minReplicas: 1
YAML
  if app_exists "$MAIL_APP"; then
    az containerapp update -g "$RG" -n "$MAIL_APP" --yaml "$yaml" -o none
  else
    az containerapp create -g "$RG" -n "$MAIL_APP" --environment "$CAE" --yaml "$yaml" -o none
  fi
  rm -f "$yaml"
}
if [ "${MAIL_CATCHER:-false}" = "true" ]; then
  say "Mail catcher ($MAIL_APP): a fake mail server with a password-protected inbox page"
  ensure_mail_catcher
  : "${SMTP_URL:=smtp://${MAIL_APP}:21025}"
  : "${MAIL_FROM:=Nirmaan <no-reply@nirman.local>}"
fi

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
  az containerapp ingress update -g "$RG" -n "$API_APP" --type "$API_INGRESS" -o none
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
