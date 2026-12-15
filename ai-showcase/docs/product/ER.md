<!-- hand-written data model: npm run docs leaves this file alone -->
# AI Showcase: data model

The AI Showcase prototype keeps no database and no runtime store of its own (its `data/` folder is empty). It reads three seed files, made once, and the catalogue and design engine of SpaceCraft in place. The concierge keeps each chat in memory until the server restarts. Everything it records goes to one home in the Homebook sandbox, journey 10 (`Ben-T-3020000010`), as events and files.

## Seeds and what is read in place

```mermaid
erDiagram
  HOME_RECORD ||--o{ TEAM_MEMBER : team
  HOME_RECORD ||--o{ PAYMENT : payments
  HOME_RECORD ||--|| PLAN : plan
  PLAN ||--o{ STEP : steps
  HOME_RECORD ||--o{ HOME_EVENT : events
  HOME_RECORD ||--o{ ROOM : rooms
  ROOM ||--o{ UNIT : units
  SOCIETY_FILE ||--o{ UNIT_TYPE : types
  UNIT_TYPE ||--|{ TIER_DESIGN : "designs (3)"
  TIER_DESIGN ||--o{ PLACED_UNIT : "plan units"
  STUDIO_VISIT ||--o{ VISIT_LINE : lines
  CATALOGUE ||--o{ CAT_UNIT : units
  CATALOGUE ||--o{ LOOK : styles

  HOME_RECORD {
    string id
    string note
    object home "config, area, locality, plan"
    string household
    list looks
    object order "valueExGst, gst, payableWithGst, version, warrantyYears"
  }
  TEAM_MEMBER {
    string role
    string name "an initial and a surname"
  }
  PAYMENT {
    string milestone
    number amount
    date linkSent
    date paid
    string method
  }
  PLAN {
    date promisedHandover
    date moveIn
  }
  STEP {
    string step
    date planned
    date actual
  }
  HOME_EVENT {
    date date
    string kind
    string text
  }
  ROOM {
    string room
    list other
  }
  UNIT {
    string code
    string name
    number w_mm
    number h_mm
    number d_mm
    number qty
  }
  SOCIETY_FILE {
    object society "name, place, towers, homes, handover, note"
    datetime generatedAt
    string catalogue
  }
  UNIT_TYPE {
    string id "SpaceCraft template plan"
    string name
    string bhk
    string area
    string brief
    string who
  }
  TIER_DESIGN {
    string tier "essential, comfort, luxury"
    string grade
    number payable
    number list
    number gst
    number modules
    number appliances
    number services
    number designFee
    string kitchenLook
    list rooms
  }
  PLACED_UNIT {
    string label
    string room
    number price
    number x
    number y
    number w
    number h
  }
  STUDIO_VISIT {
    text transcript
  }
  VISIT_LINE {
    string who
    string text
  }
  CATALOGUE {
    object release
  }
  CAT_UNIT {
    string code
    string name
    string group
    string room
    number w_mm
    number price
  }
  LOOK {
    string id
    string name
    list moods
    object palette
    bool white
  }
```

| Entity | Where it lives | What it holds |
|---|---|---|
| Home record | `seed/home.json` (from OMS fixtures by `npm run seed`) | Journey 10's synthetic home: config and locality, household, looks, order value, team, payment milestones, the plan's steps with planned and actual dates, the home's events, and each room's units. The concierge answers only from this, up to the chosen day |
| Studio visit | `seed/studio-visit.txt` (copied by `npm run seed`) | A synthetic studio visit, one "who: what" line each, played line by line by the copilot |
| Society | `seed/society.json` (written by `npm run predesign`) | A made-up society, five unit types on SpaceCraft template plans, each designed at three tiers: quote totals, kitchen look, rooms and every placed unit with its price |
| Sample photos | `public/samples/*.jpg` (copied by `npm run seed`) | Four HomeLane renders used as sample photos for photo checks |
| Catalogue | Read in place through `SpaceCraft Alterego/prototype-5/server/catalogue.mjs` | Units with price (the concierge's price an addition) and looks (the copilot's list; white looks never offered first) |
| Look names | Read in place from `SpaceCraft Alterego/prototype-3/data/hl_catalogue.js` | Kitchen look names by id, for a design's summary |

## Held in memory and handed on

```mermaid
erDiagram
  CONCIERGE_SESSION ||--o{ CHAT_TURN : history
  CONCIERGE_SESSION ||--o{ SNAG : snags
  CONCIERGE_SESSION ||--o{ VISIT : visits
  SNAG ||--o| SNAG_RAISED : "sent as"
  COPILOT_PANEL ||--|| SC_BRIEF : "for_spacecraft becomes"
  SC_BRIEF ||--|| FIRST_DESIGN : "designed by SpaceCraft as"
  PHOTO_CHECK ||--o| PHOTOS_UPLOADED : "sent as"
  PHOTO_CHECK ||--o{ ITEMS_REQUESTED : "one per missing or damaged"
  SNAG_RAISED ||--o| FILE_STORED : photo
  PHOTOS_UPLOADED ||--o| FILE_STORED : photo

  CONCIERGE_SESSION {
    string sessionId
  }
  CHAT_TURN {
    string role
    string content
  }
  SNAG {
    string id "S-n"
    string room
    string unit
    string problem
    string raised
    string visit
    string fixBy
    object homebook
  }
  VISIT {
    string purpose
    string on
    string with
  }
  COPILOT_PANEL {
    object brief
    list show_now
    list promises
    list ask_next
    string moment
  }
  SC_BRIEF {
    string schema "aicore.brief.v1"
    string id
    object customer
    object budget
    object needs
    object persona_mix
  }
  FIRST_DESIGN {
    string plan "type-b3"
    number payable
    list rooms
    list units
  }
  PHOTO_CHECK {
    string mode "dispatch or progress"
    string room
    list what_i_see
    string verdict
    list missing
    list damaged
    number progress_pct
    list remaining
    string next_step
    string confidence
    string for_the_customer
  }
  SNAG_RAISED {
    string id
    string type "snag.raised"
    string actor "customer"
    string snagId
    string room
    string product
    string note
  }
  PHOTOS_UPLOADED {
    string id
    string type "photos.uploaded"
    string actor "role:project_manager"
    string kind
    number count
    list photoIds
  }
  ITEMS_REQUESTED {
    string id "IR-n"
    string type "missing or defective"
    string moduleId
    string part
    number qty
    string note
  }
  FILE_STORED {
    string orderId
    string name
    string kind "photo"
    string mime
    string source
    string sha256
  }
```

| Entity | Where it lives | What it holds |
|---|---|---|
| Concierge session | In memory (`src/concierge.mjs`), by session id; gone on restart or Reset | The last 24 turns as text (photos described, not kept), the snags raised and visits booked in that chat |
| Copilot panel | Returned to the page, not kept (`src/copilot.mjs`) | The brief so far, looks to show, promises, next questions, the room's mood; at wrap-up the follow-up, handover, record entries and the brief for SpaceCraft |
| SpaceCraft brief | Built per request (`briefOf` in `src/copilot.mjs`) | The visit's brief in the shared `aicore.brief.v1` format (SpaceCraft `engine/brief.js`): budget, must-haves, persona mix |
| First design | Returned to the page, not kept (`src/sc-engine.mjs`) | SpaceCraft's design of the Type B3 plan from the brief: rooms, units with place and price, the quote |
| Photo check | Returned to the page, not kept (`src/photos.mjs`) | Claude's structured check of a photo against the room's units |
| Homebook writes | Homebook sandbox ledger, journey 10 only (`src/homebook.mjs`) | `snag.raised` from the customer; `photos.uploaded` and up to six `items.requested` from InsitePro; each photo as a stored file. Taken back by `npm run journey -- reset 10 --to <name>` |
