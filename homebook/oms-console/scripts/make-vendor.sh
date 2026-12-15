#!/usr/bin/env bash
# The vendor app (HomeLane Partner), a partner firm's phone app: a single file that runs without Node. Preview only.
source "$(dirname "$0")/lib.sh"
OUT=${OUT:-preview/vendor.html}
{
echo '<meta charset="UTF-8">'
echo '<meta name="viewport" content="width=device-width, initial-scale=1">'
echo '<title>HomeLane Partner</title>'
echo "$FONTS"
echo '<style>'; cat src/styles/tokens.css src/styles/app.css src/insitepro/insite.css src/vendor/vendor.css; echo '</style>'
echo "$LOADING"
echo "$REACT"
emit "${MODEL_FILES[@]}" "${API_FILES[@]}"
echo "window.ROSTER_SOURCE = 'vendor-portal';"
emit src/insitepro/IpSheet.jsx src/vendor/VendorApp.jsx src/vendor/main.jsx
echo '</script>'
} > "$OUT"
report "$OUT"
