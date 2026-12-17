# Construction agents for modular cabinets: what the best systems do, what research shows, and how to build ours

Research note, 8 Dec 2026. Public sources only. Every claim carries a source at the end of its section; anything marked **(inference)** is my reading, not a published fact. Vendor pages describe features; none of them are measured results.

## The short version

1. Every serious cabinet system splits the work into the same three layers: **the box** (construction method or principle), **the hardware item** (a fitting that carries its own drilling), and **the placement rule** (where that fitting goes on a part of a given size). Changing a hardware maker means changing the hardware layer, not the box. Our rulebook should keep the same split.
2. Drilling is not drawn by hand anywhere. It is computed from the fitting's drilling pattern plus a placement rule, on the 32 mm line (5 mm holes, 32 mm pitch, first row 37 mm in), which is the reason one side panel can serve many fittings.
3. The big German makers sell a *small, fixed set* of carcass widths. Nobilia's base type list gives one carcass (561 mm deep, 720 mm high) in about ten widths from 15 to 120 cm, with drawer units in the same fixed widths, and keeps "variable" sizes to fillers, corner planning sizes and panels. That is the strongest public evidence for "drawer units stay standard, the rest absorbs the run".
4. Research from 2024 to 2026 agrees on one point: language models are good at turning intent into a structured proposal and bad at guaranteeing exact geometry. The systems that work have the model propose and a **solver or checker decide**: Holodeck, I-Design, Co-Layout (layout), ReliCAD, Physics-in-the-Loop, ArtiCAD (CAD), cadrille, CAD-Coder (trained on executable, checked output). ReliCAD reports 99.8% valid models when a CAD kernel and a verification loop sit behind the model.
5. Our architecture: the rulebook is **data**. The same data renders the agent's instructions and runs the checks. The agent only fills a typed proposal (family, width, front set, fittings, maker). Deterministic code expands it into parts, drilling and machine files, and checks every rule. Nothing reaches a saw or a drilling centre unless the checker passes it.

---

## 1. How the established parametric cabinet systems structure construction

### The common pattern: box, fitting, placement rule

| System | Box / construction layer | Hardware layer | Placement / drilling layer | Maker swap |
|---|---|---|---|---|
| **Polyboard (Wood Designer)** | "Manufacturing methods", each a group of sub-methods (carcass, materials, drawers) | Fittings library: each fitting stores its machining (drills, grooves, shapes) | Rules library: positioning rules (for example `0080-0080/0200-n`), added or removed as the cabinet resizes | Replace the "Fitting links" sub-method; the vendor's own example swaps cam and dowel for Cabineo this way |
| **imos iX (Homag)** | Construction principles (CPs), copied from a similar one and renamed | Connectors from maker data | Linear division strings, for example `80 mm:n* 128 mm:60 mm` (80 mm from front, 128 mm steps, 60 mm from back); inserting a connector adds the drilling to neighbouring parts | Change the connector; Article Designer handles "similar furniture with different dimensions or front divisions" |
| **Microvellum** | Products with formulas on product variables (Width, Depth, global gaps) | Hardware items in the material file, each with machine tokens (BORE, ROUTEDHOLE, polyline) | "Associative hardware": the fitting's origin inside a panel decides which face is machined; drilling follows the product's dimensions | Specification groups and Global File hardware tab (hinge, handle, lock) set hardware per job or client |
| **Cabinet Vision (Hexagon)** | Hierarchy of construction methods and materials; job-level Construction settings | Job-level Hardware schedules (for example a drawer-guide schedule), overridable per drawer | Connectors (13 by default) carry the machining; UCS scripts (now also JavaScript) encode shop rules | Change the job-level hardware choice; drawers inherit it unless overridden |
| **Mozaik (Cyncly)** | Customisable construction methods in a Product Editor | Preloaded Blum, Grass, Hettich, Richelieu; custom drawer-box methods with sizing rules | Machine templates, drill and dowel machine support, beam saw support (CNC edition) | Library construction method change updates products built from it (vendor claim) |
| **SWOOD (SolidWorks)** | SolidWorks parametric parts | "SwoodBox" smart components carry the 3D fitting *and* the machining they put on neighbouring panels; Hettich library built in | SWOOD CAM: automatic optimised drilling with a drilling aggregate | Swap the smart component |
| **TopSolid'Wood** | Parasolid parametric model | Hettich library (10,000+ fittings) with drill positions; Blum data via BXF | CAM from the same model | Swap the library item |
| **Homag woodWOP / CutRite** | n/a (machine side) | n/a | woodWOP MPR is a parametric macro language, variables can hold formulas; CutRite optimises and sends PTX to saws | n/a |
| **Biesse bSolid / bSuite** | bSolid is parametric 3D CAD-CAM for the machining centre; Biesse also resells iX with the iFurn fittings cloud | iFurn "always updated fittings and hardware library" | bSolid macros | Not documented publicly |

Hardware makers feed all of these the same way: Blum supplies its data to partners as an embedded configurator, a **BXF** file, or a fittings library, and lists imos, Cabinet Vision, Polyboard, TopSolid'Wood, Swood and others as partners. Hettich has a strategic partnership with SWOOD so that shops "no longer have to build a hardware library by hand".

### What this means for a maker swap
In every system the drilling belongs to the fitting, and the fitting is chosen at the job (or "specification group") level. Swapping Hettich for Blum is a change of one hardware set; the box does not change, the placement rules re-run, and the drilling regenerates. **(inference)** The reason this works is that the box only ever exposes *mounting zones* (a 32 mm row at 37 mm, a hinge-cup zone) and each maker's fitting declares which zone it uses.

### Fixed versus variable sizes, fillers and keeping part counts low
- **Line boring is the backbone.** System 32: 5 mm holes, 12 to 14 mm deep, 32 mm centres, first row 37 mm from the front edge; a rear row at 37 mm from the back "obviates the need to retool"; first hole from the bottom equals last hole from the top, which "simplifies setup of single row drilling machines". **(inference)** That symmetry is what lets one drilled side serve left and right (turned end for end) and one side serve hinge, runner and shelf fittings from any 32 mm-compatible maker.
- **Odd heights break it.** A WOODWEB thread notes that panels not built to 32 mm multiples cannot use a 32 mm boring machine for the construction and rear runner holes. This is the strongest argument for our **10 mm height steps being checked against the 32 mm grid** (only heights that keep the row symmetrical, or a declared exception).
- **Programs, not drawings.** woodWOP's MPR is a parametric macro format with variables and formulas, so one program per part family with variables (length, width) is possible **(inference from the format; not a vendor statement about program counts)**.
- None of the vendors publish a number for "parts or programs saved". Treat all productivity claims in their case studies as marketing.

Sources: [Polyboard manufacturing methods](https://wooddesigner.org/help-centre/polyboard-manufacturing-methods/), [Polyboard cabinet fittings](https://wooddesigner.org/help-centre/polyboard-cabinet-fittings/), [Polyboard and Blum](https://wooddesigner.org/the-perfect-fit-blum-and-polyboard/), [imos iX CAD](https://www.imos3d.com/en/products/design-order/ix-cad-1/), [imos shopfitting](https://www.imos3d.com/en/industries/shopfitting/), [imos basic manual (Scribd, unofficial)](https://www.scribd.com/document/205446066/imos), [imos iX 2021 SR2 notes](https://3dall.ro/en/2022/09/02/imos-ix-2021-sr2/), [Microvellum associative hardware](https://intercom.help/microvellum-knowledge-base/en/articles/14860329-associative-hardware-tutorial), [Microvellum machine tokens](https://intercom.help/microvellum-knowledge-base/en/articles/14080879-machine-tokens), [Microvellum global variables](https://intercom.help/microvellum-knowledge-base/en/articles/13908877-understanding-the-project-wizard-global-variables-material-files-and-door-wizard-interfaces), [Microvellum specification groups](https://intercom.help/microvellum-knowledge-base/en/articles/13918981-understanding-the-project-specification-groups-user-interface), [Cabinet Vision product history (UCS JavaScript)](https://hexagon.com/hu/products/product-groups/computer-aided-manufacturing-cad-cam-software/cabinet-vision/release-history), [Cabinet Vision Vero Slim guide](https://cabinetvision.screenstepslive.com/s/cvappstore/m/86347/l/1057241-vero-slim-drawers-user-guide), [Cabinet Vision Hafele Dispensa guide](https://cabinetvision.screenstepslive.com/s/cvappstore/m/107201/l/1472326-hafele-dispensa-junior-iii-user-guide), [WOODWEB on Cabinet Vision hierarchy](https://www.woodweb.com/cgi-bin/forums/cnc.pl?read=790932), [Mozaik features](https://www.mozaiksoftware.com/products/mozaik-manufacturing/additional-features), [Cyncly Mozaik overview](https://www.cyncly.com/en/product-overviews/mozaik/), [SWOOD x Hettich](https://web.hettich.com/en-de/press/detail/hettich-and-swood-now-strategy-partners), [SWOOD CAM datasheet](https://www.solidsolutions.co.uk/Uploaded/Documents/Partner%20Products/SWOOD/SWOOD-CAM-datasheet.pdf), [Hettich TopSolid package](https://www.hettich.com/en-au/services/hettich-cad/cad-data-packages/topsolid), [Blum CAD/CAM interface](https://www.blum.com/in/en/services/industrial-production/cad-cam-interface/), [Blum TopSolid partner page](https://blum.com/ca/en/services/industrial-production/cad-cam-interface/software-partners/topsolid/), [woodWOP brochure](https://www.homag.com/fileadmin/product/cnc/brochures/woodwop/CNC-Software-woodWOP-EN.pdf), [MPR variable reference (Mozaik)](https://mozaik.support.cyncly.com/hc/en-us/articles/44440810771601), [CutRite brochure](https://indiashop.homag.com/cdn/shop/files/Brochure_-_CutRite.pdf), [Microvellum PTX to CutRite](https://intercom.help/microvellum-knowledge-base/en/articles/13909668-cut-rite-ptx-parts-file-import-from-microvellum-overview), [Biesse bSuite](https://wtp.hoechsmann.com/fr/lexikon/pdf/bie_bsuite_2023_en.pdf), [Biesse iX/iFurn flyer](https://old.biesse.com/downloads/77810/2430/LYQK100032_Biesse_Flyer_Imos_ENG_mag23_Lr.pdf), [32 mm system (Wikipedia)](https://en.wikipedia.org/wiki/32_mm_cabinetmaking_system), [WOODWEB: odd heights and 32 mm](https://woodweb.com/knowledge_base/Odd_Cabinet_Heights_with_32mm.html).

Gaps: no public, detailed documentation found for 2020 Design, KD Max, "Biesse Ready", or the Biesse .cix rule layer. Their internals are not described here.

---

## 2. Standardisation in modular kitchens

### What the big makers publish
- **Nobilia** (about 2,600 to 3,000 kitchens a working day, batch size one): one base carcass, **561 mm deep, 720 mm high**, plinth 20 to 200 mm. Base door units in 20/30/40/45/50/60 cm (one door) and 80/90/100/120 cm (two doors); the 3-drawer-plus-pull-out unit U3SA in 30/40/45/50/60/80/90/100/120 cm. Only corner units have "planning dimensions (variable)" (carcass 900 or 1000 mm). Variable-width parts are fillers and panels: an angle filler with a 50 to 170 mm front, a drawer front fitting 150 to 600 mm, a back panel 250 to 2000 mm. Carcass joints: 8 x 30 mm hardwood dowels; back 2.8 mm HDF grooved into the sides. Nobilia's height system is a 14.4 cm drawer grid (72 cm standard, 86.4 cm and others). At the line, a bar code identifies each front and the drilling unit "automatically adjusts itself to the size of the front panel and the required hole pattern".
- **IKEA METOD**: the frame and the front are sold separately; frames come in a short list of widths and two depths (60 and 37 cm), with fronts, drawers, plinths and cover panels added. IKEA tells customers to leave at least 50 mm between wall and cabinet, closed with a filler cut from a cover panel, so doors and drawers clear the wall.
- **Industry grids** (Neff's planning guide): 10 cm and 15 cm width grids, giving 20 to 120 cm or 15/30/45/60/90/120 cm cabinets. next125 (Schüller's premium brand) uses a 125 mm grid.
- **India**: public guides (secondary, uneven quality) cite 300/450/600/900 mm modules, 720 mm carcass height, 560 mm depth. No Indian maker publishes its carcass variant count.

### Fillers and made-to-measure
- Retail practice keeps fillers narrow and cuttable (Kaboodle: 100 mm filler cut down; centre the run so gaps are equal) and, when a gap gets large, **re-plans with slightly narrower units** rather than a wide filler (DIY Kitchens resolves a 225 mm gap by swapping two 1000 mm units for 950 mm ones).
- Made-to-measure exists where the box is simple: Kaboodle cut-to-measure covers base, wall, pantry and slimline units; one UK supplier sells drawer-line units only in a fixed set of widths.
- Drawer systems constrain widths at the low end (Blum lists TANDEMBOX and LEGRABOX minimum cabinet widths around 150 to 200 mm, and nominal lengths 270 to 650 mm tied to cabinet depth).

### What this says about our rule (inference)
The published evidence supports our plan: **one carcass per family, variable width where the box is only panels and a door, fixed widths where metal-side drawer systems set the price and the tooling.** Nobilia does exactly this at volume. No public source gives a hard number like "N carcasses cover X% of kitchens"; the closest published proxy is Nobilia's type list (one depth, one standard height, about ten widths per front type). Our own utilisation data will be a better source than anything public.

Sources: [Festo on Nobilia](https://www.festo.com/us/en/e/journal/the-art-of-making-kitchens-id_31522), [Beckhoff on Nobilia (2014)](https://www-edge.beckhoff.com/media/downloads/application-reports-downloads/2014/pcc_0414_nobilia_e.pdf), [Nobilia type list](https://www.nobilia.de:443/fileadmin/assets/downloads/nobilia_typenuebersicht_kurztypenliste_EN.pdf), [Nobilia technical product description](https://www.nobilia.de/fileadmin/assets/downloads/nobilia-Technische-Produktbeschreibung-en.pdf), [Nobilia ergonomics / heights](https://nobilia.de/en/products/interior-fittings/ergonomics), [top-shelf on Nobilia height grid](https://top-shelf.de/en/pages/nobilia-neues-hoehen-raster), [Nobilia drawer front fitting](https://top-shelf.de/en/products/nobilia-schubkasten-frontpassstuck-uspt60-60-cm), [IKEA METOD buying guide](https://www.ikea.com/au/en/files/pdf/aa/24/aa2441d4/metod-kitchen-cabinets-buying-guide.pdf), [IKEA filler sizes](https://www.ikea.com/se/en/customer-service/knowledge/articles/c1e96847-f558-469e-9651-c21026bf18c2.html), [IKEA cover panel width](https://www.ikea.com/se/en/customer-service/knowledge/articles/508cfc22-116d-46c3-9dcc-82g76f7c3423.html), [Neff kitchen grids](https://neff-home.com/ie/discover/kitchen-planning-tips/steps/kitchen-grids), [next125 grid](https://www.next125.com/en/brand/125-mm-grid-system), [Kaboodle fillers and cut-to-measure](https://kaboodle.com.au/design-blog/what-if-my-cabinets-dont-exactly-fit-into-my-space), [DIY Kitchens 225 mm gap](https://advice.diy-kitchens.com/customer-questions/fill-in-a-225mm-gap-in-kitchen-run/), [Kitchen Warehouse drawer-line widths](https://kitchenwarehouseltd.com/unit-specification/drawerlined-base-unit), [Blum catalogue 2022 (TANDEMBOX)](https://publications.blum.com/2022/catalogue/en/309/), [Blum SPACE TWIN widths](https://blum.com/eu/en/products/cabinet-applications/space-twin/programme), [Coohom Indian widths](https://www.coohom.com/article/modular-kitchen-basket-sizes-demystified), [StudioMatrx guide](https://www.studiomatrx.org/guides/modular-kitchen-guide), [Forest Products mass customisation study](https://biobus.swst.org/index.php/bpbj/issue/download/109/53).

---

## 3. Research: AI that generates CAD or furniture under constraints (2024 to 2026)

### A. CAD as code (the model writes a program; a kernel runs it)

| Work | What it does | Rulebook + verifier? | Result | Usable for us |
|---|---|---|---|---|
| **Text2CAD** (NeurIPS 2024) | Text to sketch-and-extrude sequences; 170K models, 660K prompts | No verifier | Spotlight paper; first text-to-parametric CAD framework | Low. Free-form shapes, not configured products |
| **FlexCAD** (ICLR 2025) | Fine-tuned LLM edits a masked part of a CAD-as-text model | No | Controllable edits at every CAD level | Idea only: "mask what may change, keep the rest" maps to "the agent may only change fronts" |
| **CADCodeVerify** (ICLR 2025) | VLM writes CadQuery, renders it, asks itself check questions, repairs | Model-based checks, not a rulebook | GPT-4: 7.3% lower point-cloud distance, 5% higher success | The loop shape is useful; the checker should be our code, not a model |
| **CAD-Assistant** (2024/25) | Training-free planner that runs FreeCAD's Python API and reads back the state | Tool feedback, constraint analysis tool | Beats VLM baselines and some supervised methods (authors) | Pattern: agent acts only through tools that return the real state |
| **CAD-Recode** (ICCV 2025) | Point cloud to CadQuery code with a 1.5B model trained on 1M synthetic programs | No | 10x lower Chamfer distance on DeepCAD/Fusion360 | Shows small models learn a constrained code language well from synthetic data |
| **cadrille** (ICLR 2026) | Multimodal to CAD code; SFT then online RL with programmatic rewards | Reward is computed by running the code | SOTA on 10 benchmarks; RL "ensures validity" of code | If we ever fine-tune, our rule checker is a ready reward |
| **CAD-Coder** (NeurIPS 2025), **CAD-RL** (2025) | Text to CadQuery with chain-of-thought and GRPO; rewards gated on the program executing | Execution gate plus geometric reward | 110K verified triplets (CAD-Coder) | Same: executable-and-valid as the gate |
| **PhyCAD** (2026) | CadQuery checked by a CAD plus CAE pipeline; outcomes become RL rewards | Yes, physics checks | Preprint | Our load and span rules could play the CAE role |
| **ReliCAD** (Sept 2026) | Requirements to a structured spec, then constraint-aware instructions to a CAD kernel through an agent-ready API, with a verification-feedback loop that localises and repairs errors | **Yes**: kernel constraint solving plus spec-vs-model verification | **99.8% validity**, IoU 0.875 on HistCAD and an editing set | Closest to our design: structured spec, kernel API, verify-and-repair |
| **Physics-in-the-Loop** (IJCAI-ECAI 2026) | Agents plan, generate, evaluate and revise with validated knowledge-based engineering tools in the loop | **Yes**: engineering tools as the verifier | +3.5% compile rate vs similar agents | Supports putting our existing engine checks inside the agent loop |
| **ArtiCAD** (Apr 2026) | Design, Generation, Assembly and Review agents produce articulated assemblies; connectors fixed at design time; rollback across stages | Review agent plus validation | Evaluated on three benchmarks (no numbers in abstract) | "Connector defined up front" matches our mounting-zone idea for drawers and doors |
| **Survey** (ACM CSUR 2026) | Taxonomy of LLMs for CAD | n/a | n/a | Map of the field |

### B. Layout and furniture (model proposes relations; a solver places)
- **Holodeck** (CVPR 2024): the LLM proposes spatial relations, not coordinates; a DFS or MILP solver places objects under hard constraints.
- **I-Design** (2024): several LLM agents produce a scene graph; a backtracking solver computes placement.
- **FlairGPT** (2025): LLM writes a constraint graph, mapped to a fixed library of cost functions, then optimised.
- **Co-Layout** (AAAI 2026): LLM extracts constraints; grid-based integer programming solves room and furniture layout jointly, coarse to fine; beats two-stage pipelines.
- **Kitchen Layout Generation as an Optimization Problem** (Charles University thesis): a formal kitchen layout model solved with CP-SAT, which beat Gurobi on their data. No LLM; a good base for a run-filling solver.
- **FurniMAS** (2025): mixed LLM and non-LLM agents; the placement agent is a non-LLM optimiser.
- **Agentic Designer** (2026): Generator, Evaluator, Refiner; each placement checked against walls, doors and windows before it is committed.

### C. Manufacturing checks
- **AgentsCAD** (July 2026): deterministic STEP parsing and overhang detection, Claude Sonnet proposes fixes, GPT-4o checks renders. One test part only.
- **MAKA** (2026): LLM decision support for CNC machining that deliberately keeps the model away from generating machining strategy.
- **Cyncly** (vendor): lists "AI design and order validation against manufacturing rules" as "available / in development"; its CEO argues general AI lacks the engineering rules for a buildable kitchen. Vendor claim, no data.
- **MIT, "LLMs for design and manufacturing"** (2023/24): GPT-4 wrote a parametric cabinet and an optimiser for volume vs material cost, and caught a board-size limit. Early, but on our exact object.

### What the research says, plainly
- Models fail at exact numbers and hidden constraints; every strong 2025 to 2026 result moves exactness into a kernel, solver or checker (ReliCAD, Co-Layout, Holodeck, Physics-in-the-Loop).
- Asking the model to emit **relations or a structured spec** instead of coordinates is consistently better (Holodeck, I-Design, ReliCAD).
- Executable-and-valid is the reward everyone converges on when they train (cadrille, CAD-Coder, CAD-RL, PhyCAD). **(inference)** Our checker gives us that reward for free if we ever fine-tune, but we do not need to train: a configured product is a far smaller space than free-form CAD.
- Model-as-judge (CADCodeVerify, AgentsCAD's vision check) helps but is not a guarantee. For a saw file it must be code.

Sources: [Text2CAD](https://proceedings.neurips.cc/paper_files/paper/2024/hash/0e5b96f97c1813bb75f6c28532c2ecc7-Abstract.html), [FlexCAD](https://arxiv.org/abs/2411.05823), [CADCodeVerify](https://arxiv.org/abs/2410.05340), [CAD-Assistant](https://arxiv.org/abs/2412.13810), [CAD-Recode](https://arxiv.org/abs/2412.14042), [cadrille](https://arxiv.org/abs/2505.22914), [CAD-Coder](https://arxiv.org/abs/2505.19713), [CAD-RL](https://arxiv.org/abs/2508.10118), [PhyCAD](https://arxiv.org/pdf/2611.09401), [ReliCAD](https://arxiv.org/abs/2609.22325), [Physics-in-the-Loop](https://arxiv.org/abs/2605.19717), [ArtiCAD](https://arxiv.org/abs/2604.10992), [LLMs for CAD survey](https://arxiv.org/abs/2505.08137), [Holodeck](https://arxiv.org/abs/2312.09067), [I-Design](https://arxiv.org/abs/2404.02838), [FlairGPT](https://arxiv.org/abs/2501.04648), [Co-Layout](https://arxiv.org/abs/2511.12474), [Kitchen layout as optimisation](https://dspace.cuni.cz/bitstream/handle/20.500.11956/200842/130423149.pdf?sequence=1&isAllowed=y), [FurniMAS](https://arxiv.org/abs/2507.04770), [Agentic Designer](https://arxiv.org/pdf/2607.20866), [AgentsCAD](https://arxiv.org/abs/2607.02448), [MAKA](https://arxiv.org/pdf/2605.04003), [Cyncly AI](https://cyncly.com/about-us/cyncly-ai), [KBB interview with Cyncly CEO](https://kbbonline.com/?p=169559), [MIT LLMs for design and manufacturing](https://mit-genai.pubpub.org/pub/nmypmnhs), [arXiv 2307.14377](https://arxiv.org/html/2307.14377v1).

---

## 4. "Agent proposes, code verifies": best practice

### Evidence for the pattern
- **LLM-Modulo** (Kambhampati et al., ICML 2024): LLMs cannot plan reliably alone but are useful as generators inside a loop with sound external verifiers ("critics"); correctness comes from the verifiers.
- **AlphaGeometry** (Nature 2024): the language model only proposes auxiliary constructions; a symbolic engine does every deduction step. AlphaGeometry2 reached 84% of 25 years of IMO geometry problems.
- **Anthropic, Building effective agents**: the evaluator-optimizer loop works "when we have clear evaluation criteria". A rule checker is the clearest criterion there is.
- **Policy-to-guard code** (IBM, EMNLP 2025 industry): turn policy documents into verifiable guard code offline, run the guard before each agent action at runtime; deterministic, transparent, modular.
- **Policy as code for agents** (OPA/Rego in Vercel AI SDK, TrueFoundry): the agent emits a structured action, a deterministic policy decides before anything runs; the docs warn that rules needing judgement of free text are not enforceable this way.
- **Structured outputs**: Claude's strict tool use constrains sampling to a JSON Schema, so a proposal is always well-formed; well-formed is not the same as valid, which is the checker's job.
- **Rules as code** (Catala, OpenFisca): one source of truth that is both readable to people and executable, with a one-to-one mapping from each rule to its code.

### How to write the rulebook so it is both the instructions and the checks
1. **One record per rule**, stored as data: `id`, `family` (base, wall, tall, wardrobe), `statement` (one plain sentence), `kind` (range, enum, grid, relation, count), the parameters (for example `width: {min: 300, max: 1200, step: 1}`, `height: {step: 10, onGrid32: true}`), `severity` (must or should), `source` (CID, maker manual, PD's decision, assumed), and an optional `fix_hint`.
2. **Generate the agent's prompt from the records** (the statements and allowed values, grouped by family). Generate the **JSON Schema** of the proposal from the same records (enums for front sets, makers and families; numeric ranges and steps for sizes). Run the **checker** on the same records. Nothing is typed twice.
3. **Check results quote rule ids.** A failure returns `{rule: "BASE.DRAWER.STD_WIDTH", got: 637, allowed: [300,450,600,900], fix_hint: "use a shutter unit or a filler"}`. The agent repairs against that, as in ReliCAD and LLM-Modulo.
4. **Compiled rules for hard cases.** Relations that a table cannot hold (drilling clashes, minimum hinge distances, one maker per kitchen) live as small named functions, each tied to a rule id and with tests. Their statement still goes into the prompt.
5. **Golden set and regression.** Keep every case that once went wrong as a test; a new rule version must still pass them (as our release gate already does elsewhere).

Sources: [LLM-Modulo](https://proceedings.mlr.press/v235/kambhampati24a.html), [AlphaGeometry](https://www.nature.com/articles/s41586-023-06747-5.pdf), [AlphaGeometry2](https://arxiv.org/abs/2502.03544), [Anthropic: Building effective agents](https://www.anthropic.com/engineering/building-effective-agents), [Policy adherence in agentic workflows](https://arxiv.org/abs/2507.16459), [AI SDK policy tool approvals](https://ai-sdk.dev/docs/agents/policy-tool-approvals), [TrueFoundry OPA guardrails](https://www.truefoundry.com/docs/ai-gateway/opa-guardrails), [Claude structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs), [Claude strict tool use](https://platform.claude.com/docs/en/agents-and-tools/tool-use/strict-tool-use), [Catala](https://arxiv.org/abs/2103.03198), [OpenFisca](https://interoperable-europe.ec.europa.eu/collection/joinup/solution/openfisca).

---

## 5. Recommended architecture for our construction agents

```
 brief / run to fill
        |
  [Planner agent]  proposes: family, width, height, front set, fittings, maker      (LLM, typed proposal only)
        |          (strict JSON Schema generated from the rulebook)
  [Run solver]     fills a run: fixed-width drawer units first, shutter units take the rest,
        |          filler only up to the rulebook's max; CP-SAT style, deterministic
  [Expander]       box + front + fittings -> parts, edges, drilling (32 mm rows, maker's pattern)
        |          deterministic code; the only place geometry is made
  [Checker]        every rule id, must/should; returns failures with rule ids and fix hints
        |   fail -> back to Planner with the failures (bounded retries) -> else flagged for a person
        v pass
  [Machine writers] PTX for the beam saw, .mpr / .cix for the drilling centre; each replayed and checked
                    before it is kept; nothing machine-ready until proven on a machine
```

Why each piece:
- **Box, fitting, placement in separate layers**, because every vendor that does maker swaps well does it this way (Polyboard fitting links, Microvellum associative hardware, imos connectors). A maker swap is one hardware set; the drilling regenerates.
- **The agent never writes geometry or drilling.** Research and vendors agree that exactness lives in code (ReliCAD, Holodeck, LLM-Modulo). The agent's job is the choice; the expander's job is the part.
- **A deterministic run solver**, because filling a run with standard drawer widths plus variable shutters is a small integer problem (Co-Layout, the CP-SAT kitchen thesis). The model can explain and propose preferences; the solver guarantees the sum.
- **Expensive units fixed, shutters variable**, because that is what Nobilia publishes at 3,000 kitchens a day, and fillers stay narrow and bounded (IKEA's 50 mm minimum; retail practice of re-planning large gaps).
- **10 mm height steps checked against the 32 mm grid**, so every side stays on one line-boring setup (System 32; WOODWEB on odd heights). Heights that break symmetry become explicit, named exceptions.
- **One rulebook, three renderings** (prompt, schema, checker), so the agent and the code never disagree and a rule change is one edit.
- **One maker per kitchen as a must rule** at the job level, mirroring Cabinet Vision's job-level hardware schedule and Microvellum's specification groups.
- **A person decides the exceptions.** Failures that survive retries go to a queue; the agent never approves.

What to build first (inference): the base-unit rulebook as data, the checker, and the expander for one box with three front sets and two makers; then the planner prompt and schema generated from it; then the run solver; then wall, tall and wardrobe families on the same layers.
