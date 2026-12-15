# How order‑to‑manufacture‑to‑install systems work: a reference scan

**Purpose:** check the model we have drafted against how the industry and its standards structure the same problem, before the semantic model is written. Interiors specifically, and the adjacent industries that share the shape: a customer's requirements become a design, the design becomes a bill of materials and a cut list, materials come from a warehouse or a vendor, a factory makes, a crew installs, services happen on site, money moves on milestones.
**Outcome:** the drafted model is largely in adherence. Six things should be adopted or renamed. Listed in section 8.

---

## 1. The reference chain

Two frameworks describe the whole chain, from different sides.

**SCOR** (Supply Chain Operations Reference, ASCM) describes the supply side as six processes: **Plan, Source, Make, Deliver, Return, Enable**. Its Level 2 categories include Make‑to‑Order and Source‑to‑Order, which is exactly this business. SCOR's contribution here is vocabulary and metrics for the operational chain; it says nothing about the customer's experience of it.

**Engineer‑to‑Order / Configure‑to‑Order** describes the order side: engineering work is part of lead time, the sales order carries a configuration, order‑specific BOM changes flow into material planning, and installed‑base records tie each delivered product back to its engineering data and project history.

HomeLane's journey mapped onto both:

| Customer chapter | SCOR | ETO stage | OrderWise evidence |
|---|---|---|---|
| Before we met | Plan | quote, configure | Salesforce, quote versions, pre‑OB MoM |
| Designing the home | Plan | engineering, order BOM | Design dates, 2D drawing sets, Final Design QC, R2P |
| Building | Source, Make | MRP, procurement, production | BOM versions, factory files, Production tab, "Procured 100% Material available" |
| Installing | Deliver | delivery, installation, commissioning | Dispatch, site readiness, Segregation to Handover |
| After handover | Return | warranty, service | Warranty fields, snags |

Both views are needed. SCOR is how the factory and planner see the order. The chapters are how the customer and the PM see it. The semantic model has to carry both without contradiction.

## 2. Where the OMS sits: the system layering

**ISA‑95** (IEC 62264) layers manufacturing systems: Level 4 is the enterprise (ERP: orders, BOMs, materials, finance), Level 3 is manufacturing operations (MES: scheduling, execution, quality, shop‑floor files), Levels 0 to 2 are the machines. Its main content is the interface between 3 and 4: which information originates on the shop floor, which is managed by the MES, which stays in the ERP.

Applied here:

| Layer | System | Owns |
|---|---|---|
| Level 4, enterprise | **SAP** | sales order, materials, purchase orders, stock, plant, finance |
| Level 4, customer and order | **OMS (ours)** and **Salesforce** | the customer, the order's journey, milestones, tasks, stakeholders, conversations |
| Design (CAD/CAM) | **SpaceCraft Pro** | drawings, quotes, BOM generation, cut lists, nesting outputs |
| Level 3, manufacturing operations | factory systems, today partly OrderWise's Production tab | production orders, factory files (Cutlist, MPR, CIX, Edge Band, Beam Saw, Cutlist Pattern), QC, packing |
| Field | PM's phone | readiness, installation steps, snags, handover |

The OMS is not an MES and not an ERP. It is the **order and journey layer** that orchestrates between a CRM, a CAD/CAM tool, an ERP and a field team. That is a recognised position (ETO systems call it project or order management) and the rule that goes with it is ISA‑95's: **do not hold a competing copy of another layer's facts.** Reference them, read their status back, never edit them. The revision plan already says this for SAP; it should say it for SpaceCraft Pro too.

## 3. The bills of materials: there are several, and that is normal

Industry practice distinguishes at least four BOMs, each owned by a different function:

| BOM type | Purpose | HomeLane equivalent |
|---|---|---|
| **Sales BOM** | how the product is sold and priced | the quote version (Used in order) |
| **Configurable BOM** | one structure, options selected per customer | SpaceCraft's design of the home from a module catalogue (M01 to M11) |
| **Engineering BOM (EBOM)** | how the product is designed; one line per part type | BOM 2.x, 3.0, 5.0 from Spacecraft |
| **Manufacturing BOM (MBOM)** | how it is built; parts listed where they are consumed, plus consumables | the BOM as synced to SAP, and the factory files that derive from it |

Two findings from the scan that matter:

- **EBOM to MBOM is a handoff with a transformation, not a copy.** The manufacturing BOM adds consumables and packaging, and restructures by assembly. Our model should record which BOM version went to SAP and treat SAP's version as the MBOM of record.
- **Cut lists and nesting outputs are generated from the design model, regenerate when it changes, and are not edited by hand.** This is exactly the rule set in the revision plan for system‑generated artefacts. The kitchen‑cabinet tool market (Cabinet Vision, Mozaik, imos, CabBuilder) is built on it: model‑linked cut lists that regenerate from geometry, nesting integrated with ERP for material planning.

## 4. Materials: how input material actually flows

In the standard make‑to‑order flow (SAP's is representative), the sales order creates the demand; MRP explodes the BOM; shortages become **planned orders**; planned orders become **production orders** for what is made in house and **purchase requisitions, then purchase orders**, for what is bought; components are issued to the production order from stock; and the stock is **account‑assigned to the sales order** (sales‑order stock), so material bought for one home cannot silently be consumed by another.

Consequences for our model:

- Boards, laminates, edge band and hardware are **warehouse inputs reserved against the order**. The OMS should show reservation and availability as read from SAP. "Procured, 100% Material available" is the visible outcome of MRP; the OMS should be able to show the percentage before it reaches 100.
- **Purchase orders are raised in SAP, not in the OMS.** The OMS shows them. This confirms the revision plan's stance and gives the PO object its type.
- **Production orders are the factory's unit of work.** Our Production‑phase Plan tasks (Received Files, Reviewed Files, Production Start, Produced) are the journey‑level view of them.

## 5. Four ways a scope item gets fulfilled, and the standard for each

The scan confirms that a single order routinely mixes fulfilment paths, and that systems model the path **per line item**, not per order. SAP does it through item categories; the pattern is general.

| Path | Standard pattern | HomeLane examples | Our archetype |
|---|---|---|---|
| **Make** | production order from the MBOM, inputs issued from reserved stock | modular kitchen, wardrobes, units | MANUFACTURED |
| **Source, stocked** | purchase to warehouse, then deliver with the order | hardware, some appliances, lighting | PROCURED (stocked) |
| **Source, third‑party / drop‑ship** | vendor ships directly to the customer site; the sales order line auto‑creates the purchase requisition; with or without a shipping notification | appliances, granite, chimney and hob | PROCURED (direct) |
| **Service** | work order or service purchase order, executed on site by own crew or subcontractor | false ceiling, painting, HDS, installation labour | SITE_WORK and SERVICE |

Two things follow. First, the archetypes in Schema v1 are the right cut; they need one refinement, splitting Procured into stocked and direct, because the two have different dates, different risks and different dispatch behaviour. Second, **"Customer Scope" items** (granite, hob and chimney on the Bengaluru order) are a fifth path: not fulfilled by us at all, but they gate our work and they appear as snag reasons. The model should carry them as scope items with fulfilment path "customer".

## 6. Delivery, installation and handover: the field‑service pattern

Field service and construction fit‑out software converge on the same objects: a **work order** per site visit, a **site readiness** or pre‑installation checklist, an **installation checklist**, a **punch list** (the American term) or **snag list** (the British and Indian term) of defects to close before sign‑off, a **handover form** with digital signature and photos, and an **installed base** record linking what was installed to its design and serial data.

OrderWise already has every one of these: the 17‑field Site Readiness Status, the Installation steps in Plan, Snags with photos and approval, Handover Signoff Document, Finished Home Photos, Warranty. Snags attaching to module codes is the installed‑base idea in embryo: the module is the as‑built unit. The gap is that OrderWise does not have a work‑order object for a crew visit; the PM's Plan tasks stand in for it.

## 7. Money: milestone billing is the standard, and the pre‑shipment gate is normal

Milestone or progress billing, invoicing at predefined deliverables rather than on a schedule, is the standard for project‑based manufacturing. The published milestone sets are almost exactly HomeLane's: deposit, design completion, fabrication, **shipment**, installation, commissioning. Payment before shipment is the common gate, because shipped goods are the hardest to recover. Our A, A1, A2, B and the pre‑dispatch balance are a conventional structure. Two refinements the standard practice suggests: the tranche schedule should be an object on the order (it varies per order here), and each milestone should name the deliverable that triggers it, which the Plan tab's "Design Finalize Payment Milestone" and "Dispatch Payment Milestone" tasks already do.

## 8. Adherence: keep, adopt, rename

**In adherence, keep:**
- Event log as the base; state derived. Standard across ERP, MES and field service.
- Versioned, system‑generated BOMs and cut lists; no hand edits.
- Sales‑order‑linked stock and purchase orders raised in the ERP.
- Milestone billing with a pre‑shipment gate.
- Site readiness, snag list, handover sign‑off as first‑class objects.
- The OMS as an orchestration layer that references other systems' facts.

**Adopt:**
1. **Fulfilment path per scope item**, five values: make, source stocked, source direct, service, customer scope. It drives dates, gates, dispatch behaviour and which PO type to expect.
2. **Reservation and availability** on input materials, read from SAP, shown as a percentage before "Procured".
3. **Purchase order object with a type**: material, service, third‑party. Read from SAP.
4. **Work order** for a crew visit, so installation steps have a container with a date, a crew and an outcome. Lightweight; the Plan tasks attach to it.
5. **Installed base per module**: what was installed, from which BOM version, with its snags and warranty. Snags already point at modules; make the module the record.
6. **Explicit EBOM/MBOM distinction** in naming: Spacecraft BOM version (design) versus the BOM of record in SAP (manufacturing), with the sync between them an event.

**Deviate, deliberately:**
- The customer‑journey chapters are not a SCOR view and should not be forced into one. The supply chain view (Plan, Source, Make, Deliver) belongs to the Planner and Factory roles; the journey view belongs to the customer, the PM and leadership. One model, two projections.
- The OMS does not become an MES. Factory files pass through it for visibility and sync; execution stays in the factory's systems.

## 9. Additions to the semantic model from this scan
Fulfilment path (enum on scope item) · Reservation and material availability · Purchase order with type · Work order · Installed base record per module · EBOM and MBOM as distinct artefact roles · Customer‑scope items.

## 10. Sources
- [ISA‑95 standard](https://www.isa.org/standards-and-publications/isa-standards/isa-95-standard) and [Siemens on the ISA‑95 layers](https://www.siemens.com/en-us/technology/isa-95-framework-layers/)
- [SAP: sales order processing with engineer‑to‑order production](https://help.sap.com/docs/SAP_S4HANA_ON-PREMISE/af7b53c5551645ef806bdca5d990bac5/3783c1536ca9b54ce10000000a174cb4.html) and [performing MRP for a sales order](https://learning.sap.com/courses/detailing-production-accounting-by-order-in-sales-order-related-production/performing-material-requirements-planning-mrp-for-a-sales-order)
- [Engineer‑to‑order process flow and best practices, MRPeasy](https://www.mrpeasy.com/blog/engineer-to-order-process-flow-and-best-practices/)
- [EBOM vs MBOM vs SBOM, Rootstock](https://www.rootstock.com/cloud-erp-blog/ebom-vs-mbom-management-best-practices/) and [10 types of BOM, OptiProERP](https://www.optiproerp.com/blog/10-types-boms-explained/)
- [ERP plus nesting integration, Genius ERP](https://www.geniuserp.com/cut-waste-boost-efficiency/) and [CNC nesting workflow for cabinet production](https://www.caelus-intel.com/article/cnc-nesting-machine-workflow-for-cabinet-and-panel-furniture-production.html)
- [Drop shipping with SAP S/4HANA Sales](https://blog.sap-press.com/an-overview-of-drop-shipping-with-sap-s4hana-sales) and [third‑party versus individual purchase order](https://community.sap.com/t5/enterprise-resource-planning-q-a/third-party-shipment-and-dropship-differences/qaq-p/7274127)
- [SCOR model, ASCM via ISM](https://www.ism.ws/supply-chain/scor-model/) and [Wikipedia](https://en.wikipedia.org/wiki/Supply_chain_operations_reference)
- [Milestone‑based billing, NetSuite](https://www.netsuite.com/portal/resource/articles/accounting/milestone-based-billing.shtml) and [milestone‑matched payments in equipment manufacturing](https://www.elevexcapital.com/milestone-based-equipment-payments)
- [Snag lists and handover forms in field service, NestForms](https://www.nestforms.com/blog/272/Project-Handover-Forms-for-Efficient-Field-Service) and [construction handover checklist, Inspectly360](https://www.inspectly360.com/checklists/construction/construction-project-handover-checklist/)
