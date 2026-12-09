#!/bin/sh
# One-off tasks for a deployed environment. The task comes from the TASK variable, so a job needs
# no command override: TASK=migrate applies migrations, TASK=seed loads the demo data.
set -eu
case "${TASK:-migrate}" in
  migrate)
    exec npx prisma migrate deploy
    ;;
  seed)
    : "${SEED_PASSWORD:?Set SEED_PASSWORD: the demo accounts must not use the public default password}"
    npm run db:seed
    npm run db:seed:templates
    npm run db:seed:demo
    ;;
  *)
    echo "Unknown TASK '${TASK}'. Use migrate or seed." >&2
    exit 2
    ;;
esac
