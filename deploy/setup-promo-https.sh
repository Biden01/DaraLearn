#!/usr/bin/env bash
# Один раз от root: подключает ielts/sat/labs.daralearn.kz в nginx и выпускает HTTPS-сертификат Let's Encrypt.
#   sudo bash deploy/setup-promo-https.sh
# DNS всех трёх поддоменов должен указывать на этот сервер (проверено 16.12.2026).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SITE=/etc/nginx/sites-available/promo.daralearn.kz

if [ -e "$SITE" ] && grep -q "managed by Certbot" "$SITE"; then
  echo "Уже настроено: $SITE (сертификат есть). Ничего не меняю."; exit 0
fi
install -m 644 "$ROOT/deploy/nginx-promo.daralearn.kz.conf" "$SITE"
ln -sf "$SITE" /etc/nginx/sites-enabled/promo.daralearn.kz
nginx -t
systemctl reload nginx

certbot --nginx --non-interactive --agree-tos --redirect --cert-name promo.daralearn.kz \
  -d ielts.daralearn.kz -d sat.daralearn.kz -d labs.daralearn.kz
nginx -t
systemctl reload nginx
echo "Готово: https://ielts.daralearn.kz https://sat.daralearn.kz https://labs.daralearn.kz"
