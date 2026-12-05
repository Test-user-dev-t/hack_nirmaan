#!/bin/sh
set -e

echo "Applying Prisma database migrations..."
prisma migrate deploy

echo "Starting Next.js server..."
exec node server.js
