#!/usr/bin/env bash
# Build and ship SwaadExpress to the VPS. Run from anywhere on your Mac:
#   ./deploy/deploy.sh            # frontend + backend
#   ./deploy/deploy.sh backend    # backend only
#   ./deploy/deploy.sh frontend   # frontend only
# The server's Backend .env lives only on the server (/var/www/swaadexpress/backend/.env).
set -euo pipefail

HOST="${DEPLOY_HOST:-root@200.97.178.83}"
KEY="${DEPLOY_KEY:-$HOME/.ssh/swaadexpress_vps}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP=/var/www/swaadexpress
SSH="ssh -i $KEY -o IdentitiesOnly=yes"
WHAT="${1:-all}"

if [[ "$WHAT" == all || "$WHAT" == frontend ]]; then
  echo "==> Building frontend"
  (cd "$ROOT/Frontend" && npm run build)
  echo "==> Uploading frontend"
  rsync -az --delete -e "$SSH" "$ROOT/Frontend/dist/" "$HOST:$APP/frontend/"
fi

if [[ "$WHAT" == all || "$WHAT" == backend ]]; then
  echo "==> Uploading backend"
  rsync -az --delete -e "$SSH" \
    --exclude /node_modules --exclude /.env --exclude '/.env.*' --exclude /uploads \
    --exclude '*.log' --exclude '/scratch*.js' --exclude /tests --exclude /api --exclude /vercel.json \
    "$ROOT/Backend/" "$HOST:$APP/backend/"
  echo "==> Installing packages and restarting"
  $SSH "$HOST" "cd $APP/backend && npm ci --omit=dev --no-audit --no-fund \
    && pm2 startOrReload ecosystem.config.cjs --update-env \
    && pm2 save"
fi

echo "==> Done: https://swaadexpres.in  (API: https://swaadexpres.in/api/v1)"
