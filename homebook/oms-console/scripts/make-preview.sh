#!/usr/bin/env bash
# Roster, the console: a single file that runs without Node (React and Babel from cdnjs). Preview only.
source "$(dirname "$0")/lib.sh"
OUT=${OUT:-preview/index.html}
{
echo '<meta charset="UTF-8">'
echo '<title>Roster</title>'
echo "$FONTS"
echo '<style>'; cat src/styles/tokens.css src/styles/app.css; echo '</style>'
echo "$LOADING"
echo "$REACT"
emit "${MODEL_FILES[@]}" "${API_FILES[@]}"
emit src/components/DemoBar.jsx src/components/JustHappened.jsx src/components/AppShell.jsx
echo "BRAND_LOGOS.homelane.src = '$HL_LOGO';"
echo "BRAND_LOGOS.designcafe.src = '$DC_LOGO';"
emit src/components/BrandGate.jsx src/components/CommandPalette.jsx src/components/EditDrawer.jsx src/components/Bar.jsx src/components/Gallery.jsx src/components/HomeFiles.jsx
emit src/views/Overview.jsx src/views/Analysis.jsx src/views/Prediction.jsx src/views/Homes.jsx src/views/Attention.jsx src/views/Planning.jsx src/views/Flow.jsx src/views/Learning.jsx src/views/Queue.jsx src/views/PlanGraph.jsx src/views/CutList.jsx src/views/Conversations.jsx src/views/Profile.jsx src/views/Ask.jsx src/views/Team.jsx
emit src/App.jsx src/main.jsx
echo '</script>'
} > "$OUT"
report "$OUT"
