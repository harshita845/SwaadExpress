#!/usr/bin/env bash
# One-time setup of a fresh Ubuntu VPS for SwaadExpress. Run as root on the server.
set -euo pipefail

apt-get update
DEBIAN_FRONTEND=noninteractive apt-get install -y curl ca-certificates nginx certbot python3-certbot-nginx rsync ufw

if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
npm install -g pm2

mkdir -p /var/www/swaadexpress/frontend /var/www/swaadexpress/backend /var/www/swaadexpress/backend/uploads





pm2 startup systemd -u root --hp /root >/dev/null
mkdir -p /var/www/letsencrypt
echo "Server ready: node $(node -v), pm2 $(pm2 -v), $(nginx -v 2>&1)"
