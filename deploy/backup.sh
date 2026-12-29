#!/usr/bin/env bash
# Runs every night at 3:30 and before each update. Keeps 14 days.
set -euo pipefail
umask 077
OUT=/var/backups/kaizen-portal; T=$(date +%F-%H%M%S); mkdir -p "$OUT"; cd /
runuser -u kaizen -- pg_dump --format=custom kaizen_portal > "$OUT/$T.dump.part"
mv "$OUT/$T.dump.part" "$OUT/$T.dump"
tar -czf "$OUT/$T-files.tgz" -C /var/lib/kaizen-portal files
find "$OUT" -type f -mtime +14 -delete
