#!/usr/bin/env bash
# Run once DNS for swaadexpres.in and www points at the VPS: gets the certificate and switches Nginx to HTTPS.
set -euo pipefail
HOST="${DEPLOY_HOST:-root@200.97.178.83}"
KEY="${DEPLOY_KEY:-$HOME/.ssh/swaadexpress_vps}"
DIR="$(cd "$(dirname "$0")" && pwd)"
SSH="ssh -i $KEY -o IdentitiesOnly=yes"

$SSH "$HOST" "certbot certonly --webroot -w /var/www/letsencrypt --non-interactive --agree-tos --register-unsafely-without-email \
  --cert-name swaadexpres.in -d swaadexpres.in -d www.swaadexpres.in \
  --deploy-hook 'systemctl reload nginx'"
scp -q -i "$KEY" -o IdentitiesOnly=yes "$DIR/nginx-swaadexpres-ssl.conf" "$HOST:/etc/nginx/sites-enabled/swaadexpress.conf"
$SSH "$HOST" "nginx -t && systemctl reload nginx"
echo "HTTPS on: https://swaadexpres.in"
