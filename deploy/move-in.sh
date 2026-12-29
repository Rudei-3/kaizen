#!/usr/bin/env bash
# Moves the data from the free hosting to this server. Run it after setup.sh:
#   sudo bash kaizen/deploy/move-in.sh
# It asks for two private values, copies everything, and checks that both sides match.
# The old database is only read, never changed.
set -euo pipefail
APP=/opt/kaizen-portal; ENVF=/etc/kaizen-portal.env; PORT=4100
die() { printf '\nSTOPPED: %s\n' "$*" >&2; exit 1; }
[[ $EUID -eq 0 ]] || die "Run this with sudo."
[[ -f $ENVF && -f $APP/app/server/move-in.js ]] || die "Install the portal first with deploy/setup.sh."
[[ ${1:-} == '' || ${1:-} == --replace ]] || die "The only option is --replace."

echo "What you paste stays hidden. Press Enter after each one."
read -rsp "Old database address (DATABASE_URL_UNPOOLED): " OLD; echo
read -rsp "PORTAL_SECRET from .env.portal: " KEY; echo
OLD=${OLD//[$'\r"']/}; OLD=${OLD#DATABASE_URL_UNPOOLED=}; KEY=${KEY//[$'\r"']/}; KEY=${KEY#PORTAL_SECRET=}
[[ $OLD =~ ^postgres(ql)?://[^[:space:]]+$ ]] || die "That database address should start with postgresql://"
[[ $KEY =~ ^[0-9a-f]{64}$ ]] || die "PORTAL_SECRET should be 64 letters and digits."

echo; echo "==> Backing up what is on this server now"
"$APP/backup.sh"
echo "==> Copying (the portal is off for a moment)"
back_on() { systemctl start kaizen-portal; }
trap back_on EXIT
systemctl stop kaizen-portal
(cd "$APP/app" && printf %s "$OLD" | runuser -u kaizen -- "$APP/node/bin/node" server/move-in.js ${1:-}) || die "The portal here is unchanged and running again."
# Every passcode was made with the old key, so this server has to use it too.
(umask 077; cp "$ENVF" "$ENVF.before-move"; sed "s/^PORTAL_SECRET=.*/PORTAL_SECRET=$KEY/" "$ENVF.before-move" > "$ENVF.new"); mv "$ENVF.new" "$ENVF"
trap - EXIT; back_on
for _ in $(seq 20); do curl -fs -m 3 "http://127.0.0.1:$PORT/health" >/dev/null && { printf '\n==> Done. Everyone can sign in here with the code and passcode they already have.\n'; exit 0; }; sleep 1; done
die "The data was copied, but the portal did not start. Look at: sudo journalctl -u kaizen-portal -n 50"
