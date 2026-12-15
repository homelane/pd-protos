# The customer journey, end to end

The journey across the Protos prototypes as one circle, a first version for PD to fill in: the Roster database at the centre, the catalogue around it, nine steps flowing clockwise, five pockets (whose space each step sits in), and the customer with the communication layer as the outer ring. The page with the diagram is `docs/customer-journey.html` (published as a private artifact).

*As of 13 Nov 2026. Stages, gates and the systems each owns from Homebook's model (`OMS Alterego/oms-console/src/model/vocab.js` `SYSTEMS`, `TASKS`; `rules.js` gates); tools and connectors from the projects' `SPEC.html` files.*

## Names

| In this design | In the prototypes |
|---|---|
| Roster database | The single database layer (today Homebook's ledger, with AICore's copy and SKU Creator's store beside it) |
| SpaceCraft Pro | SpaceCraft v3, the designer's canvas (`SpaceCraft Alterego/prototype-3`) |
| First Plan | SpaceCraft v4 for visitors (`SpaceCraft Alterego/prototype-4/external`) |
| TraceFlow | The factory planner (`Factory Alterego`) and Timeline (`Timeline Alterego`): factory plan, production, dispatch, and the timeline commitment, which the customer also sees |
| Supernova | The conversation stack: a call recording service and an in-person recording service (today the Conversation Recorder, simulated) |
| Homebook | The order book, from order booked to ready to produce |
| Execution platform | Ready to produce to installation complete (today inside Homebook: InsitePro, the vendor app) |

## The shape

- **The Roster database is the one database.** Every system and tool reads and writes it, never each other.
- **Systems of record on it, by step:**
  - **CRM**: Salesforce today (could be another CRM): lead, customer, opportunity, booking. Holds the home until it is booked.
  - **Homebook**: the order book, from order booked to ready to produce.
  - **Execution platform**: ready to produce to installation complete.
  - **ERP**: SAP today (could be Odoo with our own builds). Every PO is raised in SAP; stock (IM) and the warehouse (EWM) are in SAP. The factory's production planning is not: a gap TraceFlow covers.
  - **Handover and after**: to define.
- **The communication layer** runs through every step: the customer app, a WhatsApp Business group (our bot with the family and the team) and **Supernova** (call recording service, in-person recording service), building the home's episodic memory in the Roster database.

## The five pockets

| Pocket | Steps | Record | Tools | People |
|---|---|---|---|---|
| Before booking | 1 Discover, 2 Design | CRM (Salesforce today) | Website, First Plan, SpaceCraft Pro | Inside sales, sales champ, designer |
| Order book | 3 Finalise | Homebook | Homebook, SpaceCraft Pro, InsitePro (measure) | Designer, measurement executive, design QC |
| Fulfilment | 4 Plan, 5 Procure, 6 Produce, 7 Dispatch | Execution platform; SAP for POs, IM, EWM | TraceFlow, SAP | Planner, procurement, factory floor, warehouse |
| On site | 8 Install | Execution platform | InsitePro, vendor app | PM, installers, QC |
| After | 9 Hand over | To define | InsitePro, customer app | PM, CX, technicians |

Around every pocket: the customer and the communication layer (customer app, WhatsApp Business group, Supernova), where the timeline commitment also sits. At the centre: the Roster database, with the catalogue and rules (SKU Creator) around it.

## The flow in nine steps

The customer sees six stages; inside, the flow widens once a home is ready to produce.

| Step | Customer sees | Inside | System of record | Tools |
|---|---|---|---|---|
| 1 Lead | Discover (gate: visit booked) | To the CRM; inside sales calls; visit booked | CRM | Website, First Plan |
| 2 Design | Design (gate: order booked) | Brief, design, quotes, alignment, booking | CRM | SpaceCraft Pro, First Plan |
| 3 Finalise | Finalise (gate: ready to produce) | Measure, re-fit, mask, QC, sign-off, lock, BOM | Homebook | SpaceCraft Pro, InsitePro, TraceFlow |
| 4 Plan | Made for you | Factory and slot; sales order and BOM to the ERP | Execution; SAP sales order | TraceFlow |
| 5 Procure | Made for you | POs raised in SAP; goods received into stock | Execution; SAP POs, IM | TraceFlow |
| 6 Produce | Made for you | Production plan, nest, machine files; make, QC, pack | Execution; not on SAP (gap) | TraceFlow |
| 7 Warehouse and dispatch | Made for you (gate: produced, balance paid) | Into the warehouse; balance paid; dispatch | Execution; SAP EWM | TraceFlow |
| 8 Install | Delivered and fitted (gate: installation complete) | Delivery, crews, installation, QC; missing items back | Execution; SAP vendor POs, finance | InsitePro, vendor app, TraceFlow |
| 9 Hand over | Live in it | Handover, feedback, service | To define | InsitePro |

SKU Creator (the catalogue, prices and rules) is used at every step.

## Data through the Roster database: who writes it, who reads it

*To build* = the connector does not exist yet.

| Step | Data | Writes → reads |
|---|---|---|
| 1 | Lead, brief, floor plan | Website → SpaceCraft Pro |
| 1 | First plan (*to build*) | First Plan → SpaceCraft Pro |
| 1 | Lead, customer (*to build*) | ⇄ Salesforce |
| 2 | Designs, quotes | SpaceCraft Pro → customer app |
| 2 | Order booked, payment plan | Homebook → customer app |
| 2 | Opportunity, booking (*to build*) | ⇄ Salesforce |
| 3 | Site measurements (*to build*; today typed into SpaceCraft's drawings) | InsitePro → SpaceCraft Pro |
| 3 | Locked design, BOM | SpaceCraft Pro → Homebook, TraceFlow |
| 3 | Plan of record | TraceFlow (timeline commitment) → everyone, the customer included |
| 4 | Factory and slot | Homebook → execution |
| 4 | Sales order, BOM (*to build*) | execution → SAP |
| 5 | POs, goods received (*to build*) | SAP → execution |
| 5 | Stock (*to build*) | SAP IM → TraceFlow |
| 6 | Batch, machine files, made BOM | TraceFlow → execution, Homebook |
| 6 | Factory stages, QC, packing (*to build*) | factory floor → execution |
| 7 | In the warehouse, dispatched (*to build*) | SAP EWM → execution, customer app |
| 7 | Balance paid | customer app → dispatch gate |
| 8 | Work orders, crew days | vendor app → InsitePro |
| 8 | Site photos, missing items (*to build*) | InsitePro → customer app, factory |
| 8 | Vendor POs, payments (*to build*) | execution → SAP |
| 9 | Handover, feedback | InsitePro → Roster database |
| 9 | Service visits (*to build*) | communication layer → care |
| all | Conversations and episodic memory (*to build*) | Supernova, WhatsApp, customer app → every tool |
| all | Catalogue, prices and rules | SKU Creator → SpaceCraft Pro, Homebook, TraceFlow |

## Today, in the prototypes

- Homebook's ledger plays the Roster database, with AICore's copy and SKU Creator's own store beside it.
- Homebook and the execution platform are one app; InsitePro and the vendor app sit inside it.
- Salesforce and SAP are not connected: Homebook's model names what each owns, nothing is exchanged yet.
- Supernova and the WhatsApp group are not built; the customer app reads the ledger.

## To fill in (PD)

- Which platform owns handover and after.
- SAP's modules and what each exchanges with the Roster database (sales order, POs, IM, EWM, finance).
- Who is in the WhatsApp group, and what the bot does there.
- What the Roster database holds beyond the home: the catalogue, people, factories, vendors.

## Related

- `README.md`, `SPECS.html`, `ER.html` (every store, entity and join today).
- Earlier versions of the page (13 Nov): the AI-first agent view (version 2), the external and internal architecture (version 3), the data flows (versions 4 and 5).
