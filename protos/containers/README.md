# Protos in containers

Each Protos product in its own container, built from this folder and run on this Mac only. PD, 21 Nov 2026: "structure Protos as the repository with containerization for each of the different products", with nothing pushed.

**State (21 Nov 2026): built and run, all but one.** Docker runs through Colima (installed in `~/.local/bin`; run `colima start` after a restart). Every image builds. Each product was run in a throwaway trial pod on spare ports, with throwaway volumes and the keys mounted read-only, and checked:

| Product | Result in its container |
|---|---|
| Customer 360 | Page and API answered: the same 2,461 customers as on the Mac, Claude on |
| Timeline | API and page answered; the page reached the API inside the shared network; with no Homebook it used its mock book; no seed quotes in the image |
| Homebook sandbox | Ledger, launcher, the four sandbox pages (built in the image) and the Recorder answered; `sandbox:baseline` seeded 3 homes and 374 events |
| SpaceCraft v3, v4, v4 agent, plan lab | All answered; the catalogue, key and v4's linked files were served; the libraries started empty |
| Website, HomeLane and DesignCafe | Both kept their own ports and served full pages |
| Storefront | Answered |
| SKU Creator V2 | Started on its own Postgres with an empty store ("no Latest"): restore a backup to use it |
| Factory planner | Answered (after the fix below), on V2's offline fixture |
| 3D Studio | Answered |
| AI showcase | Answered, Claude key loaded |
| AICore | Rebuilt its store from the others in the pod, then stopped |
| **SKU Creator v1** | **Doesn't start on an empty store**: its own sample items fail today's margin rule, so the first-start seed stops (this happens on the Mac too). It needs a copy of the live database (with the Mac's server stopped) or its seed brought in line with the price rule |
| SpaceCraft v4 for visitors | Up (22 Nov): signed in with the prototype's code, opened Aspen Greens villa B1, and its 3D was drawn by the container's own Chromium. Its token secret, first drafts and scenes are in its own volume; the Mac's first drafts can be copied in, and it remakes them in the background (CPU-heavy: software 3D) |

Fixed on the way: Homebook's page build used a macOS-only `mktemp` (`scripts/make-sandbox.sh`); SKU Creator V2's lockfile was missing its `@v2/sap` workspace (`npm ci` refused); the factory planner's `npm start` never served, because the folder's name has a space (`src/server.ts`, so this was broken on the Mac too); and the gateway now listens on each port + 20000, since Vite and Astro check their port on every address.

## How it works

- **One image per product, built from the Protos folder.** Each `containers/<product>/Dockerfile` copies that product and the files it reads from other projects, at the same paths under `/protos`. The cross-folder paths therefore work unchanged ([README.md](../README.md), "Code that reaches into other folders"). No project folder moves.
- **The apps are unchanged and still listen on 127.0.0.1.** Every product's container shares one network with the **gateway** (`base/gateway.mjs`), so the apps reach each other on 127.0.0.1 exactly as they do on the Mac. Docker publishes each app's port on the Mac's 127.0.0.1 only, to the gateway's port + 20000, and the gateway passes it to the app's own port on loopback. It never holds an app's own port number, so a dev server that checks its port everywhere (Vite, Astro) keeps it. Nothing outside this Mac can reach them.
- **Keys are never in an image.** `../.dockerignore` keeps out every key, `.env`, runtime store and piece of real customer data. `compose.yaml` mounts the keys read-only when a container starts: `spacecraft-claude-key.js`, `~/.protos/claude.env`, `~/.protos/sku-creator-v2.env`, SKU Creator's and the website's `.env`, and `~/.protos/spacecraft-visitors/`.
- **Runtime data lives in volumes**, one per store (below). A container never opens the Mac's own stores, since two processes on one store corrupt it.
- **Images have local-only names** (`localhost/protos/…`). A missing image fails to build instead of being fetched from a registry. The images hold the catalogue and prices: never push them anywhere.

## The products

| Service | Port | Image | Volumes (runtime data) | Keys, read-only |
|---|---|---|---|---|
| `gateway` | every port below | `base` | | |
| `homebook` (sandbox ledger) | 5280 | `homebook` | homebook-sandbox | |
| `spacecraft` (v3) | 5199 | `spacecraft` | sc-catalogue, sc-homes, sc-plans, sc-drawings | SpaceCraft key |
| `spacecraft-v4` | 5210 | `spacecraft` | sc-catalogue, sc4-data | SpaceCraft key |
| `spacecraft-v4-agent` | 5211 | `spacecraft` | sc-catalogue, sc4-data | SpaceCraft key |
| `spacecraft-visitors` (First Plan) | 5212 | `spacecraft-visitors` (adds Chromium) | sc-catalogue, sc-societies, sc-visitors-home (its own token secret, first drafts, scenes); plan-corpus and photos from this Mac | SpaceCraft key |
| `spacecraft-lab` (v5 plan lab) | 5220 | `spacecraft` | sc-catalogue, sc5-lab-plans; plan-corpus from this Mac | SpaceCraft key |
| `timeline` | 5190, 5191 | `timeline` | timeline-data | |
| `sku-creator` (v1) | 4100, 5195 | `sku-creator` | sc-catalogue, sc-homes, sku-data, sku-storage | `server/.env` |
| `storefront` | 5260 | `sku-creator` | sc-catalogue | |
| `sku-creator-v2` | 4192 (its Postgres 4196 stays inside) | `sku-creator-v2` | v2-data | `sku-creator-v2.env` |
| `factory` | 5270 | `factory` | factory-data | `claude.env` |
| `3d-studio` | 5285 | `3d-studio` | v2-data (V2's token and 3D spend), studio-data | `sku-creator-v2.env` |
| `website` (HomeLane) | 5201 | `website` | website-data | `web/.env` |
| `website-dc` (DesignCafe) | 5202 | `website` | website-data-dc | `web/.env` |
| `customer-360` | 5230 | `customer-360` (its book made at build) | c360-data | `claude.env` |
| `ai-showcase` | 5250 | `ai-showcase` | sc-catalogue | `claude.env`, SpaceCraft key |
| `aicore` (a job: rebuilds its store, then stops) | none | `aicore` | aicore-data; the others' volumes read-only | |

SKU Creator, the AI showcase and AICore build on the SpaceCraft image, because they run SpaceCraft's engine or write its catalogue. The factory planner and the 3D Studio install SKU Creator V2's workspace first, because they run on V2's installs, as on the Mac. SKU Creator's catalogue releases reach SpaceCraft through the shared `sc-catalogue` volume.

## Commands (from `Protos/`)

```bash
npm run containers -- check
```
Needs no Docker. It checks that every file an image copies exists and isn't left out, that no key or real customer data can reach an image, that every port is published on 127.0.0.1 only and passed by the gateway, and that every image has a local name.

```bash
npm run containers -- build
```
Builds the base (as the gateway), then SpaceCraft, then the rest. `build <service>` builds one.

```bash
npm run containers -- up core
```
Starts a group with the gateway: `core` is Homebook, SpaceCraft v3, Timeline, SKU Creator and both websites; the others are `spacecraft`, `catalogue` and `all`. You can also name services, for example `up spacecraft-visitors`. `up aicore` runs AICore's rebuild once.

```bash
npm run containers -- down
```
Stops everything and keeps the volumes.

The containers use the same ports as the apps on the Mac, so stop those first (`npm run status` shows what's up).

## A first run

Fresh volumes start empty, or with what the image holds. Data on the Mac isn't copied in; copying a store is a choice, made with the Mac's app stopped.
- **Homebook:** the sandbox's save points come with the image. Restore one to fill the ledger: `docker compose -f containers/compose.yaml exec homebook npm run sandbox:baseline`.
- **SKU Creator v1:** makes its database on first start.
- **SKU Creator V2:** starts with an empty store. Restore one of its daily backups into `v2-data` with `npm run pg:restore` inside the container.
- **SpaceCraft:** the plans library comes from the image. Saved homes start empty, since they are real customers' and are never built in.

## What isn't done

1. **SKU Creator v1 on a fresh store** (see the table above). The others have run only in a trial pod, not yet with `up` for real use.
2. **v4 for visitors in a container is slow to draw 3D:** Chromium there draws in software on the VM's CPUs, so a first 3D takes about two minutes while it also remakes its first drafts. (`tools/release/chrome.mjs` now finds `/usr/bin/chromium` and runs it with `--no-sandbox` on Linux only, where the container is the sandbox.)
3. **SKU Creator's export runs the release gate,** which needs all of Protos on one machine. In the container it will refuse, so catalogue releases still come from the Mac.
4. **Homebook's catalogue file and sandbox pages are built into its image.** A new release reaches the container's Homebook only on a rebuild.
5. **Not containerised:** Homebook's dev ledger (:5180, PD: stays down), SpaceCraft's deployed build and live server (`SpaceCraft Alterego/deploy`, they run from `~/.protos/spacecraft`), the release gate, the journey player, V2's Nucleus and SAP staging (they need the dumps mounted), and the factory planner's demo.
6. **Timeline's seed quotes are real customers' and stay out of the image,** so Timeline works from Homebook's published quotes only.
