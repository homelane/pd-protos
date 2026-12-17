#!/usr/bin/env bash
# The customer's app: a separate surface over the same model, rendering only the customer projection.
source "$(dirname "$0")/lib.sh"
OUT=${OUT:-preview/customer.html}
{
echo '<meta charset="UTF-8">'
echo '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">'
echo '<meta name="theme-color" content="#284180"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes">'
echo '<title>Your home</title>'
echo "$FONTS"
echo '<style>'; cat src/styles/tokens.css src/styles/customer-app.css; echo '</style>'
echo "$LOADING"
# Timeline's planner (its own code, bundled): what lies ahead for a home with no plan of record yet
echo '<script>'
node_modules/.bin/esbuild scripts/timeline-planner.mjs --bundle --format=iife --log-level=error
echo '</script>'
echo "$REACT"
emit "${MODEL_FILES[@]}" src/lib/stage.js src/lib/api.js src/intel/queries.js
echo "window.ROSTER_SOURCE = window.ROSTER_SOURCE || 'customer';"
echo "const CUSTOMER_LOGOS = { homelane: { src: '$HL_LOGO', name: 'HomeLane' }, designcafe: { src: '$DC_LOGO', name: 'DesignCafe' } };"
emit src/customer/CustomerApp.jsx
echo 'createRoot(document.getElementById("root")).render(<CustomerApp />)'
echo '</script>'
} > "$OUT"
report "$OUT"
