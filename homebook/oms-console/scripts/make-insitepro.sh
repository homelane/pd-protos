#!/usr/bin/env bash
# InsitePro, the field tool: a single file that runs without Node. Preview only.
source "$(dirname "$0")/lib.sh"
OUT=${OUT:-preview/insitepro.html}
{
echo '<meta charset="UTF-8">'
echo '<meta name="viewport" content="width=device-width, initial-scale=1">'
echo '<title>InsitePro</title>'
echo "$FONTS"
echo '<style>'; cat src/styles/tokens.css src/styles/app.css src/insitepro/insite.css; echo '</style>'
echo "$LOADING"
echo "$REACT"
emit "${MODEL_FILES[@]}" "${API_FILES[@]}"
echo "window.ROSTER_SOURCE = 'insitepro';"
emit src/components/AppShell.jsx
echo "BRAND_LOGOS.homelane.src = '$HL_LOGO';"
echo "BRAND_LOGOS.designcafe.src = '$DC_LOGO';"
emit src/components/Gallery.jsx src/insitepro/IpSheet.jsx src/insitepro/InsiteApp.jsx src/insitepro/main.jsx
echo '</script>'
} > "$OUT"
report "$OUT"
