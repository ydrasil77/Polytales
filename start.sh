#!/bin/sh
set -e

echo "Initialising database schema..."
node node_modules/.bin/prisma db push --schema=./prisma/schema.prisma --skip-generate

echo "Starting Next.js..."
exec node node_modules/.bin/next start
