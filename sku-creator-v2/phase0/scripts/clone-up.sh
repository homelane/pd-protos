#!/bin/zsh
# Phase 0: run v1's own server code, unchanged, against a copy of v1 (never v1's database, storage or SpaceCraft).
#   work/clone/pg          the snapshot from v1's read-only endpoint (scripts/snapshot.ts), unpacked
#   work/clone/storage     a copy of v1's uploads
#   work/clone/spacecraft  a stand-in SpaceCraft folder, so nothing v1 writes beside SpaceCraft lands in the real one
# Catalogue sync to SpaceCraft and Homebook asks are off. Port 4191 (not in Protos' port table; 4190 is on fetch's blocked list).
set -e
HERE=${0:A:h:h}; V1="$HERE/../../SKU Creator Alterego"; W="$HERE/work/clone"
if [ ! -d "$W/pg" ]; then
  mkdir -p "$W/pg" "$W/storage" "$W/spacecraft/prototype-3/data" "$W/spacecraft/spacecraft-homes"
  tar -xzf "$HERE/work/v1-snapshot.tar.gz" -C "$W/pg"
  /usr/bin/rsync -a "$V1/server/storage/" "$W/storage/"
fi
cd "$V1/server"
exec env PORT=4191 SKU_DATA_DIR="$W/pg" SKU_STORAGE_DIR="$W/storage" SPACECRAFT_DIR="$W/spacecraft/prototype-3" \
  CATALOGUE_SYNC_MINUTES=0 ROSTER_LEDGER=off "$V1/node_modules/.bin/tsx" src/index.ts
