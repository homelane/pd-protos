#!/usr/bin/env bash
# Build every preview. Each build fails on a duplicate top-level name.
cd "$(dirname "$0")/.."
for s in make-model-check make-preview make-insitepro make-vendor make-customer; do bash "scripts/$s.sh"; done
bash scripts/make-sandbox.sh
