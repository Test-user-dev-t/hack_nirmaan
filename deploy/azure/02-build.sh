#!/usr/bin/env bash
# Builds the images and pushes them to the registry.
#   BUILD_MODE=acr    build inside Azure (ACR Tasks): no Docker needed on your machine
#   BUILD_MODE=local  build with your own Docker and push (use when Azure builds are not allowed, e.g. labs)
#   BUILD_MODE=auto   (default) try Azure first, fall back to local Docker
. "$(dirname "$0")/lib.sh"

cd "$ROOT"
BUILD_MODE="${BUILD_MODE:-auto}"
TAG="$(date +%Y%m%d%H%M%S)-$(git rev-parse --short HEAD 2>/dev/null || echo nogit)"
if [ -n "$(git status --porcelain 2>/dev/null)" ]; then
  echo "Note: you have uncommitted changes. They are included in this build."
fi

build_acr() { az acr build -r "$ACR" -t "$1:$TAG" -f apps/api/Dockerfile --target "$2" . ; }

build_local() {
  command -v docker >/dev/null 2>&1 || die "BUILD_MODE=local needs Docker on this machine."
  # The registry's admin login. Passed on stdin so it never shows in the process list.
  acr_pass | docker login "$(registry_server)" -u "$(acr_user)" --password-stdin >/dev/null
  # Container Apps run linux/amd64, whatever machine builds the image.
  docker build --platform linux/amd64 -f apps/api/Dockerfile --target "$2" -t "$(registry_server)/$1:$TAG" .
  docker push "$(registry_server)/$1:$TAG"
}

build() { # image-name docker-target
  case "$BUILD_MODE" in
    acr) build_acr "$1" "$2" ;;
    local) build_local "$1" "$2" ;;
    auto)
      if ! build_acr "$1" "$2"; then
        echo "Azure build was not possible here; building with local Docker instead."
        BUILD_MODE=local
        build_local "$1" "$2"
      fi
      ;;
    *) die "BUILD_MODE must be acr, local or auto." ;;
  esac
}

say "Building nirman-api:$TAG (API and worker run from this one image)"
build nirman-api runner

say "Building nirman-tools:$TAG (migration and seed jobs)"
build nirman-tools tools

state_set IMAGE_TAG "$TAG"
say "Built tag $TAG. Next: ./03-database.sh"
