#!/usr/bin/env bash
# Shows addresses and checks that the API answers. Add --logs to see recent API and worker logs.
. "$(dirname "$0")/lib.sh"

say "Apps"
az containerapp list -g "$RG" --query "[].{name:name, state:properties.runningStatus, image:properties.template.containers[0].image}" -o table
az containerapp job list -g "$RG" --query "[].{job:name}" -o table 2>/dev/null || true

if [ "$API_INGRESS" = "external" ]; then
  URL="$(api_url)"
  say "Health check: $URL/api/health"
  curl -fsS --max-time 30 "$URL/api/health" && echo || die "The API did not answer. Run ./05-status.sh --logs"
  echo "API address: $URL"
  [ "${API_DOCS:-true}" != "true" ] || echo "Live API docs (Swagger): $URL/api/docs/"
  if [ "${MAIL_CATCHER:-false}" = "true" ]; then
    echo "Mail inbox: $(mail_url)   user: $MAIL_UI_USER   password: $MAIL_UI_PASS"
  fi
  echo "Sign in check: curl -s -X POST $URL/api/auth/sign-in/email -H 'Content-Type: application/json' -H 'Origin: $URL' -d '{\"email\":\"admin@nirman.org\",\"password\":\"<ADMIN_SEED_PASSWORD>\"}'"
else
  echo "The API has an internal address only (API_INGRESS=internal). Reach it through the web app."
fi

if app_exists "$WEB_APP"; then
  URL="$(web_url)"
  say "Web app: $URL"
  curl -fsS --max-time 30 "$URL/" >/dev/null || die "The web app did not answer. Run ./05-status.sh --logs"
  echo "Web app address: $URL"
  if [ "$API_INGRESS" = "internal" ]; then
    curl -fsS --max-time 30 "$URL/api/health" && echo || die "The API proxy did not answer through the web app."
  fi
fi

if [ "${1:-}" = "--logs" ]; then
  for app in "$API_APP" "$WORKER_APP" "$WEB_APP"; do
    app_exists "$app" || continue
    say "Recent log: $app"
    az containerapp logs show -g "$RG" -n "$app" --tail 40 --format text 2>&1 || true
  done
fi
