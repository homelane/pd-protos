#!/usr/bin/env bash
# Shared by every build script. The previews run without Node: each script strips ES module
# syntax, concatenates the source in dependency order and wraps it for the browser. The order
# below is the one truth about which file needs which; a new module is added here, once.
set -euo pipefail
cd "$(dirname "$0")/.."

# Node strips module syntax (imports may span lines after formatting); sed stays as the fallback where Node is absent.
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
if command -v node > /dev/null 2>&1; then strip() { node scripts/strip.mjs "$1"; }
else strip() { sed -E '/^import /d; s/^export default function /function /; /^export default /d; s/^export (async function|const|function|let) /\1 /' "$1"; }; fi
b64() { base64 < "$1" | tr -d '\n'; }
HL_LOGO="data:image/svg+xml;base64,$(b64 public/brand/HomeLane_Logo_Primary_FullColor.svg)"
DC_LOGO="data:image/svg+xml;base64,$(b64 public/brand/DesignCafe_Logo_FullColor.svg)"

# The platform: ledger, derivation, rules, data, money, prediction. No React.
MODEL_FILES=(
  src/lib/dates.js src/lib/format.js
  src/model/vocab.js src/model/planning.js src/model/rules.js src/model/ledger.js
  src/data/hl-catalogue.js src/data/hl-catalogue-v2.js src/data/catalogue.js
  src/model/derive.js src/model/metrics.js src/model/permissions.js src/model/policy.js src/model/edits.js src/model/quoteview.js src/model/customer.js src/model/outlook.js src/model/assistant.js src/model/redact.js
  src/data/stories.js src/data/complete.js src/data/book.js
  src/data/customers/c1.js src/data/customers/c2.js src/data/customers/c3.js src/data/customers/c4.js src/data/customers/index.js
  src/data/rates.js src/data/bill.js src/data/optimise.js src/data/bom.js src/data/testset.js src/data/testset-snapshot.js src/model/learn.js
  src/model/predict.js src/model/workorders.js src/model/duties.js
  src/model/conversations.js src/model/memory.js src/model/people.js
)
# The API and Intelligence over the platform, shared by Roster and InsitePro.
API_FILES=(
  src/lib/stage.js src/lib/apps.js src/lib/photos.js src/lib/api.js src/lib/figures.js
  src/intel/queries.js src/lib/trail.js src/intel/planner.js src/intel/model.js
  src/lib/router.js src/lib/scope.js src/lib/replay.js
)
# The sandbox pages take every home from the ledger, so they leave the sample book out: the 4 hand-written homes, the
# stories, the 1,300-home generator and the bundled test-set snapshot. That is about 570 KB a page, and about 160,000
# events built at load that the sandbox then threw away. seed-stub.js declares the 2 names the API still mentions
# (both behind !SANDBOX). make-sandbox.sh builds with SANDBOX_BUILD=1; every other build keeps the full list.
SEED_FILES=(
  src/data/stories.js src/data/complete.js src/data/book.js
  src/data/customers/c1.js src/data/customers/c2.js src/data/customers/c3.js src/data/customers/c4.js src/data/customers/index.js
  src/data/testset-snapshot.js
)
if [ "${SANDBOX_BUILD:-}" = 1 ]; then
  keep=()
  for f in "${MODEL_FILES[@]}"; do case " ${SEED_FILES[*]} " in *" $f "*) ;; *) keep+=("$f") ;; esac; done
  MODEL_FILES=("${keep[@]}" src/data/seed-stub.js)
fi
emit() { for f in "$@"; do strip "$f"; done; }

FONTS='<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Lato:ital,wght@0,300;0,400;0,600;0,700;0,900;1,400&family=Open+Sans:wght@400;600;700;800&family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400&display=swap" rel="stylesheet">'
REACT='<script src="https://cdnjs.cloudflare.com/ajax/libs/react/18.2.0/umd/react.production.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.2.0/umd/react-dom.production.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/babel-standalone/7.26.4/babel.min.js"></script>
<script type="text/babel" data-presets="react">
const { useState, useMemo, useEffect, useRef, useCallback, Fragment } = React;
const { createRoot } = ReactDOM;'
LOADING='<div id="root"><div style="font: 14px Lato, -apple-system, Arial, sans-serif; color: #646363; padding: 40px; text-align: center">Deriving the book from the ledger…</div></div>'

# A concatenated bundle shares one scope: two files declaring the same top-level name break it silently. Fail the build instead.
check_dupes() {
  python3 - "$1" << 'PY'
import re, sys, collections
s = open(sys.argv[1]).read(); i = s.find('<script'); body = s[i:]
names = re.findall(r'^(?:const|let|function|async function|class) ([A-Za-z_$][\w$]*)', body, re.M)
d = [k for k, v in collections.Counter(names).items() if v > 1]
if d: print(f'{sys.argv[1]}: duplicate top-level names: {d}'); sys.exit(1)
PY
}
# Compile the page's JSX now (scripts/precompile.mjs), so no browser downloads Babel or compiles it at load.
report() { check_dupes "$1"; node scripts/precompile.mjs "$1"; echo "wrote $1 ($(wc -c < "$1") bytes)"; }
