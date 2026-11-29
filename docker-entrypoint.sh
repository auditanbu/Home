#!/bin/sh
#
# Applies any pending database migrations, then starts the server.
#
# Doing it here means no release command has to be set up on Railway. `prisma migrate deploy` is
# idempotent — it applies only migrations missing from the _prisma_migrations
# table — so it is safe on every boot, restart and redeploy. Because `set -e`
# aborts on failure, a container that cannot reach the database never starts
# serving: a bad DATABASE_URL fails the deploy instead of quietly going live
# with a broken app.
set -e

echo "==> Applying database migrations"
npx prisma migrate deploy

# One-time load of the AV Collections spreadsheet: does nothing once the
# module holds any data. A failure here must not keep the app down, so it only
# warns — the import can be re-run by hand with `npm run db:import-av`.
echo "==> AV Collections data (first boot only)"
npx tsx prisma/import-av.ts --if-empty || echo "!! AV Collections import failed; run npm run db:import-av by hand"

echo "==> Starting Next.js on ${HOSTNAME:-0.0.0.0}:${PORT:-3000}"
# exec so the server becomes PID 1 and receives Docker's SIGTERM directly,
# which lets Railway stop and redeploy the container cleanly.
exec npm run start
