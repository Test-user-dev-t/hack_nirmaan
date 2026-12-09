#!/usr/bin/env bash
# Builds the images in Azure (no local Docker needed) and pushes them to the registry.
. "$(dirname "$0")/lib.sh"

cd "$ROOT"
TAG="$(date +%Y%m%d%H%M%S)-$(git rev-parse --short HEAD 2>/dev/null || echo nogit)"
if [ -n "$(git status --porcelain 2>/dev/null)" ]; then
  echo "Note: you have uncommitted changes. They are included in this build."
fi

say "Building nirman-api:$TAG (API and worker run from this one image)"
az acr build -r "$ACR" -t "nirman-api:$TAG" -f apps/api/Dockerfile --target runner .

say "Building nirman-tools:$TAG (migration and seed jobs)"
az acr build -r "$ACR" -t "nirman-tools:$TAG" -f apps/api/Dockerfile --target tools .

state_set IMAGE_TAG "$TAG"
say "Built tag $TAG. Next: ./03-database.sh"
