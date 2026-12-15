#!/usr/bin/env bash
# The sandbox builds: Roster, InsitePro, the vendor app and the customer page, told before anything runs that they are in the
# sandbox, and that their ledger is the server that serves them (the sandbox ledger, :5280).
# Each is built from its own script with SANDBOX_BUILD=1 (scripts/lib.sh), so the sample book stays out of it:
# every home in the sandbox comes from the ledger. A failed build stops here and leaves the last good page in place.
# PREVIEW_DIR builds them into another folder (Protos' release gate: a throwaway build the sandbox serves with ROSTER_PAGES_DIR).
set -euo pipefail
cd "$(dirname "$0")/.."
OUTDIR="${PREVIEW_DIR:-preview}"
mkdir -p "$OUTDIR"
mk() { # build script, page, source name
  local tmp; tmp="$(mktemp -t sandbox.XXXXXX)" # the Xs: Linux's mktemp needs them (the Homebook container builds these pages)
  local pre="<script>window.ROSTER_SANDBOX = true; window.ROSTER_LEDGER = location.origin; window.ROSTER_SOURCE = '$3';</script>"
  if ! out="$(SANDBOX_BUILD=1 OUT="$tmp" bash "scripts/$1.sh" 2>&1)"; then echo "$out"; echo "scripts/$1.sh failed" >&2; exit 1; fi
  awk -v pre="$pre" 'NR==1 { print; print pre; next } { print }' "$tmp" | sed "s#<title>\(.*\)</title>#<title>\1 · Sandbox</title>#" > "$2.new"
  mv "$2.new" "$2"
  rm -f "$tmp"
  printf 'wrote %s (%9d bytes)\n' "$2" "$(wc -c < "$2")"
}
mk make-preview "$OUTDIR/sandbox-roster.html" roster
mk make-insitepro "$OUTDIR/sandbox-insitepro.html" insitepro
mk make-vendor "$OUTDIR/sandbox-vendor.html" vendor-portal
mk make-customer "$OUTDIR/sandbox-customer.html" customer
