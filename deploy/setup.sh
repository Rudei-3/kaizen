#!/usr/bin/env bash
# Installs or updates the Kaizen portal on an Ubuntu server that already runs nginx.
#   sudo bash deploy/setup.sh ambassadors.nssiitd.in you@example.com
#
# It adds its own user, folder, service, database and nginx site. It never edits another site,
# and it uses a private copy of Node so other apps keep the version they have.
set -euo pipefail
DOMAIN=${1:-}; LEAD=${2:-}
APP=/opt/kaizen-portal; DATA=/var/lib/kaizen-portal; ENVF=/etc/kaizen-portal.env; PORT=4100
NGX=/etc/nginx/sites-available/$DOMAIN
SRC=$(cd "$(dirname "$0")/.." && pwd)
say() { printf '\n==> %s\n' "$*"; }
die() { printf '\nSTOPPED: %s\n' "$*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || die "Run this with sudo."
[[ $DOMAIN =~ ^[a-z0-9-]+(\.[a-z0-9-]+)+$ ]] || die "Usage: sudo bash deploy/setup.sh ambassadors.nssiitd.in you@example.com"
[[ -f $SRC/server/index.js && -f $SRC/web/index.html ]] || die "The server/ and web/ folders must sit next to deploy/."
command -v nginx >/dev/null || die "nginx is not installed here. Is this the right server?"
[[ -f $ENVF || $LEAD =~ ^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$ ]] || die "Add the first team lead's email after the domain."
if [[ ! -f $ENVF ]] && ss -ltnH "sport = :$PORT" | grep -q .; then die "Port $PORT is already used by another app."; fi
if [[ ! -e $NGX ]] && grep -rqsE "server_name[^;]*[[:space:]]${DOMAIN//./\\.}[[:space:];]" /etc/nginx/sites-enabled /etc/nginx/conf.d; then die "$DOMAIN is already used by another nginx site."; fi
nginx -t 2>/dev/null || die "nginx already has a configuration error. Fix that first (sudo nginx -t)."
(( $(df --output=avail -m / | tail -1) > 1500 )) || die "Less than 1.5 GB of disk is free."

if ! command -v psql >/dev/null || ! compgen -G '/usr/lib/postgresql/*/bin/postgres' >/dev/null; then
  say "Installing PostgreSQL"
  apt-get update -q; DEBIAN_FRONTEND=noninteractive apt-get install -yq --no-upgrade postgresql
fi
command -v curl >/dev/null && command -v xz >/dev/null || DEBIAN_FRONTEND=noninteractive apt-get install -yq --no-upgrade curl xz-utils
systemctl enable --now postgresql

say "Creating the portal's user and database"
id kaizen &>/dev/null || useradd --system --home-dir "$DATA" --shell /usr/sbin/nologin kaizen
install -d -o kaizen -g kaizen -m 700 "$DATA" "$DATA/files"
install -d -m 755 "$APP"
pg() { (cd /; runuser -u postgres -- psql -X -v ON_ERROR_STOP=1 -tAc "$1"); }
[[ $(pg "select 1 from pg_roles where rolname = 'kaizen'") == 1 ]] || pg "create role kaizen login"
[[ $(pg "select 1 from pg_database where datname = 'kaizen_portal'") == 1 ]] || pg "create database kaizen_portal owner kaizen"
pg "revoke connect on database kaizen_portal from public" >/dev/null

if [[ ! -x $APP/node/bin/node ]]; then
  say "Downloading a private copy of Node"
  case $(uname -m) in x86_64) A=x64;; aarch64) A=arm64;; *) die "Unsupported processor: $(uname -m)";; esac
  T=$(mktemp -d); BASE=https://nodejs.org/dist/latest-v24.x
  curl -fsS "$BASE/SHASUMS256.txt" -o "$T/sums"
  F=$(grep -oE "node-v[0-9.]+-linux-$A\.tar\.xz" "$T/sums" | head -1)
  curl -fsS "$BASE/$F" -o "$T/$F"
  (cd "$T" && grep " $F\$" sums | sha256sum -c --quiet) || die "The Node download is damaged. Run this again."
  mkdir "$T/node"; tar -xJf "$T/$F" -C "$T/node" --strip-components=1
  chown -R root:root "$T/node"; chmod 755 "$T/node"; mv "$T/node" "$APP/node"; rm -rf "$T"
fi

FIRST=
if [[ ! -f $ENVF ]]; then
  say "Writing settings to $ENVF"
  rnd() { "$APP/node/bin/node" -e "$1"; }
  PASS=$(rnd "const c=require('crypto');let s='';while(s.length<8)s+='ABCDEFGHJKMNPQRSTUVWXYZ23456789'[c.randomInt(31)];console.log(s)")
  (umask 077; cat > "$ENVF" <<EOF
# Changing PORTAL_SECRET breaks every login.
PORTAL_SECRET=$(rnd "console.log(require('crypto').randomBytes(32).toString('hex'))")
LEAD_EMAIL=$LEAD
LEAD_PASS=$PASS
SITE_URL=https://$DOMAIN/
FILES_DIR=$DATA/files
PORT=$PORT
# Optional: automatic login emails through Resend. Restart afterwards: sudo systemctl restart kaizen-portal
#RESEND_API_KEY=
#MAIL_FROM="Kaizen <kaizen@nssiitd.in>"
EOF
  ); FIRST=1
fi

if [[ -d $APP/app ]]; then say "Backing up before the update"; [[ -x $APP/backup.sh ]] && "$APP/backup.sh"; fi

say "Installing the portal"
NEW=$APP/app.new; rm -rf "$NEW"; install -d -m 755 "$NEW"
cp -r "$SRC/server" "$SRC/web" "$SRC/package.json" "$SRC/package-lock.json" "$NEW/"
(cd "$NEW" && PATH=$APP/node/bin:$PATH npm ci --omit=dev --ignore-scripts --no-audit --no-fund --cache "$NEW/.npm" >/dev/null && rm -rf .npm)
chown -R root:root "$NEW"; chmod -R u=rwX,go=rX "$NEW"
install -m 700 "$SRC/deploy/backup.sh" "$APP/backup.sh"

cat > /etc/systemd/system/kaizen-portal.service <<EOF
[Unit]
Description=Kaizen ambassador portal
After=network.target postgresql.service
[Service]
User=kaizen
EnvironmentFile=$ENVF
WorkingDirectory=$APP/app
ExecStart=$APP/node/bin/node server/index.js
Restart=always
RestartSec=3
MemoryMax=400M
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=$DATA
[Install]
WantedBy=multi-user.target
EOF
printf '30 3 * * * root %s/backup.sh\n' "$APP" > /etc/cron.d/kaizen-portal
systemctl daemon-reload; systemctl enable kaizen-portal 2>/dev/null

healthy() { for _ in $(seq 20); do curl -fs -m 3 "http://127.0.0.1:$PORT/health" >/dev/null && return 0; sleep 1; done; return 1; }
rm -rf "$APP/app.old"; [[ -d $APP/app ]] && mv "$APP/app" "$APP/app.old"
mv "$NEW" "$APP/app"; systemctl restart kaizen-portal
if ! healthy; then
  journalctl -u kaizen-portal -n 20 --no-pager || true
  if [[ -d $APP/app.old ]]; then
    rm -rf "$APP/app"; mv "$APP/app.old" "$APP/app"; systemctl restart kaizen-portal
    die "The new version did not start, so the previous one is running again. The log is above."
  fi
  die "The portal did not start. The log is above."
fi

if [[ ! -e $NGX ]]; then
  say "Adding the nginx site for $DOMAIN"
  cat > "$NGX" <<EOF
# Kaizen ambassador portal. A whole college can share one address, so the limit is generous.
limit_req_zone \$binary_remote_addr zone=kaizen_portal:5m rate=30r/s;
server {
    listen 80;
    listen [::]:80;
    server_name $DOMAIN;
    client_max_body_size 12m;
    # Pictures and fonts are small and kept by the browser, so they don't count toward the limit.
    location /a/ {
        proxy_pass http://127.0.0.1:$PORT;
        proxy_set_header Host \$host;
    }
    location / {
        limit_req zone=kaizen_portal burst=400 nodelay;
        proxy_pass http://127.0.0.1:$PORT;
        proxy_set_header Host \$host;
        proxy_read_timeout 60s;
    }
}
EOF
  ln -s "$NGX" "/etc/nginx/sites-enabled/$DOMAIN"
  if ! nginx -t; then rm -f "/etc/nginx/sites-enabled/$DOMAIN" "$NGX"; die "nginx refused the new site, so it was removed. Your other sites were not touched."; fi
  systemctl reload nginx
fi

say "The portal is running."
if [[ -n $FIRST ]]; then printf '\n    First login:  %s\n    Passcode:     %s\n    Save this now. Only root can read it later, in %s\n' "$LEAD" "$PASS" "$ENVF"; fi
if ! grep -q "listen .*443" "$NGX"; then printf '\nNEXT: turn on HTTPS before anyone signs in:\n    sudo certbot --nginx --redirect -d %s\n' "$DOMAIN"; command -v certbot >/dev/null || printf '  certbot is missing. Install it first: sudo apt install certbot python3-certbot-nginx\n'; fi
