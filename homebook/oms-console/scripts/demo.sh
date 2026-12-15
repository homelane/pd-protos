#!/usr/bin/env bash
# Start the demo on this machine: the static preview on 8767 and the ask proxy
# on 8770, then open the console. Needs ANTHROPIC_API_KEY in the environment or
# in ~/.homevista-oms/proxy.env. Ctrl+C stops both.
set -euo pipefail
cd "$(dirname "$0")/.."
bash scripts/make-preview.sh >/dev/null && bash scripts/make-customer.sh >/dev/null && bash scripts/make-model-check.sh >/dev/null
( cd preview && exec python3 -m http.server 8767 --bind 127.0.0.1 >/dev/null 2>&1 ) &
STATIC=$!
python3 proxy/ask_proxy.py &
PROXY=$!
sleep 1
open "http://127.0.0.1:8767/index.html#/ask" 2>/dev/null || true
echo "Console: http://127.0.0.1:8767/index.html   Customer page: http://127.0.0.1:8767/customer.html   Proxy: http://127.0.0.1:8770/health"
trap 'kill $STATIC $PROXY 2>/dev/null' EXIT
wait $PROXY
