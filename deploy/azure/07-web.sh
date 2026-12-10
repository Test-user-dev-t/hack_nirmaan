#!/usr/bin/env bash
# Builds and deploys the Next.js web app. Configure WEB_URL and API_INGRESS=internal first.
. "$(dirname "$0")/lib.sh"

[ -n "${WEB_URL:-}" ] || die "Set WEB_URL in sandbox.env to $(web_url)."
[ "$API_INGRESS" = "internal" ] || die "Set API_INGRESS=internal in sandbox.env before deploying the web app."
[ "${WEB_URL%/}" = "$(web_url)" ] || die "WEB_URL must be $(web_url)."

"$HERE/01-provision.sh"
"$HERE/04-deploy.sh"

cd "$ROOT"
TAG="$(current_tag)"; [ -n "$TAG" ] || die "No image built yet. Run ./02-build.sh first."
REG="$(registry_server)"; RUSER="$(acr_user)"; RPASS="$(acr_pass)"
IMAGE="$REG/nirman-web:$TAG"

command -v docker >/dev/null 2>&1 || die "Deploying the web app needs Docker on this machine."
acr_pass | docker login "$REG" -u "$RUSER" --password-stdin >/dev/null
say "Building web image $IMAGE with API proxy $(internal_api_url)"
docker build --platform linux/amd64 --build-arg "API_URL=$(internal_api_url)" \
  -f apps/web/Dockerfile -t "$IMAGE" .
docker push "$IMAGE"

say "Deploying web app ($WEB_APP) at ${WEB_URL%/}"
if app_exists "$WEB_APP"; then
  az containerapp update -g "$RG" -n "$WEB_APP" --image "$IMAGE" -o none
else
  az containerapp create -g "$RG" -n "$WEB_APP" --environment "$CAE" --image "$IMAGE" \
    --registry-server "$REG" --registry-username "$RUSER" --registry-password "$RPASS" \
    --target-port 3000 --ingress external --transport http \
    --min-replicas 1 --max-replicas 1 --cpu 0.5 --memory 1Gi -o none
fi

curl -fsS --max-time 30 "${WEB_URL%/}/" >/dev/null || die "The web app did not answer at ${WEB_URL%/}."
curl -fsS --max-time 30 "${WEB_URL%/}/api/health" || die "The API proxy did not answer through the web app."
echo
say "Web app and API proxy are healthy: ${WEB_URL%/}"
