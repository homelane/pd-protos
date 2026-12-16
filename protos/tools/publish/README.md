# Daily publish to PD's public fork

PD, 16 Dec 2026: merge into the fork every day at 10:30 pm, one PR per product.

- `npm run publish:public:dry` says what would go up; `npm run publish:public` pushes, opens and merges the PRs.
- Run by the Claude app's scheduled task `protos-daily-publish` (22:30, up to 15 minutes late). A launchd job can't
  read `~/Downloads` without Full Disk Access for Node, which is PD's call.
- Only committed work goes up. Per product: what changed since its last publish, local changes merged onto the public
  copy so earlier redactions stay, files left out before stay out, docs auto-redacted (₹ figures, usage counts) when
  a merge clashes, and every file scanned. A hit holds the file back; held files are tried again every run
  (`--clear <Product>` drops them). `products.json` maps each local folder to its public folder.
- State (last published commit per product, held files), the fork's clone and the daily reports are in
  `~/.protos/publish/`.
