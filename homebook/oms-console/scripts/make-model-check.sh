#!/usr/bin/env bash
# The model check: the platform alone, no React, no Babel; runs the assertions and renders the anchors.
source "$(dirname "$0")/lib.sh"
OUT=preview/model.html
{
cat << 'HEAD'
<meta charset="UTF-8">
<title>OMS Model Check</title>
<style>
  body { font: 13px/1.45 -apple-system, Lato, Arial, sans-serif; margin: 0; padding: 20px 28px 60px; color: #111; background: #FAF9F5; }
  h1 { font-size: 20px; margin: 0 0 6px; } h2 { font-size: 16px; margin: 26px 0 6px; color: #284180; } h3 { font-size: 12px; text-transform: uppercase; letter-spacing: .06em; color: #646363; margin: 14px 0 4px; } h4 { font-size: 12px; margin: 10px 0 4px; color: #284180; }
  table { border-collapse: collapse; width: 100%; background: #fff; } td, th { padding: 4px 8px; border-bottom: 1px solid #E5E5E5; text-align: left; vertical-align: top; } th { font-size: 11px; text-transform: uppercase; letter-spacing: .05em; color: #646363; }
  .muted { color: #646363; } .good { color: #1f6f3f; } .bad { color: #E71C24; } .mono { font-family: ui-monospace, Menlo, monospace; }
  .chip { display: inline-block; font-size: 11px; padding: 2px 8px; border-radius: 999px; background: #EAF4FB; color: #284180; vertical-align: middle; } .chip.breach { background: #FCE4E5; color: #E71C24; } .chip.risk { background: #FDEBDD; color: #7a3a05; }
  .cols { display: grid; grid-template-columns: 1fr 1.4fr; gap: 20px; align-items: start; } section { background: #fff; border: 1px solid #E5E5E5; border-radius: 10px; padding: 14px 18px; margin-top: 16px; }
  tr.done td { color: #3777B6; } tr.overdue td { background: #FFF6F6; } details { margin-top: 10px; } summary { cursor: pointer; color: #284180; font-weight: 700; }
  .perm-E { background: #EAF4FB; font-weight: 700; } .perm-M { background: #FDEBDD; } .perm-H { color: #bbb; }
</style>
<div id="root">loading</div>
<script>
HEAD
emit "${MODEL_FILES[@]}" src/model/selfcheck.js
cat << 'TAIL'
try { window.__check = renderModelCheck(document.getElementById('root'), MODEL_TODAY) }
catch (err) { document.getElementById('root').innerHTML = '<pre class="bad">' + (err.stack || err) + '</pre>'; throw err }
</script>
TAIL
} > "$OUT"
report "$OUT"
