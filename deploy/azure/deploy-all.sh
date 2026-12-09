#!/usr/bin/env bash
# Everything in order, for a first deployment: resources, images, database (with demo data), apps.
set -euo pipefail
cd "$(dirname "$0")"
./01-provision.sh
./02-build.sh
./03-database.sh --seed
./04-deploy.sh
./05-status.sh
./06-access.sh
