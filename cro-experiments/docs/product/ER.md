<!-- hand-written data model: npm run docs leaves this file alone -->
# CRO Experiments: data model

The CRO Experiments prototype stores nothing. Its data is a set of constants in the script of `ai-cro/homepage.html` (a placeholder rate card, invented studios, the budget levels and the section orders) and one in-memory state object, `S`, for the visitor's conversation. A reload clears `S`. The brief and the rationale pages hold no data.

## Pricing

```mermaid
erDiagram
    RATE_ITEM {
        string key "kitchen, wardrobe, tv, crockery, study, pooja, ceiling, paint"
        string label
        int_array cost "4 levels, rupees"
        string per "home, bed or scale"
    }
    REGISTER {
        int index "0 to 3"
        string name "Sensible, Balanced, Special, Fully specified"
        string said
        string ack
        string lead
        string xp
    }
    BUDGET_BAND {
        string label
        int lo
        int hi
        int reg "register index or null"
    }
    SIZE_FACTOR {
        int bhk "1 to 5"
        float factor
    }
    CITY_FACTOR {
        string city "8 choices"
        float factor "Bengaluru 1.00"
    }
    BAND_RULE {
        float BASE "0.18"
        float STEP "0.03 per known fact"
        float FLOOR "0.05"
    }
    EXCLUSION {
        string what
        string range
    }
    RATE_ITEM ||--|{ REGISTER : "priced at each"
    BUDGET_BAND }o--|| REGISTER : "maps to"
    RATE_ITEM }o--o| SIZE_FACTOR : "per scale uses"
    RATE_ITEM }o--|| CITY_FACTOR : "multiplied by"
```

| Entity | Where it lives | What it holds |
|---|---|---|
| RATE_ITEM | `RATES` in `ai-cro/homepage.html` | 8 items, each a cost at 4 levels and how it scales (per home, per bedroom, or by home size). Placeholder, not HomeLane pricing |
| REGISTER | `REG` | The 4 self-descriptions a visitor picks instead of a material, with the lines the assistant says for each |
| BUDGET_BAND | `BUDGETS` | 5 budget chips (under ₹5L to above ₹22L, or no idea), each mapped to a register |
| SIZE_FACTOR | `SIZE` | Multiplier by BHK for "scale" items (ceiling, paint) |
| CITY_FACTOR | `CITY` | Multiplier by city; unknown counts as 1 |
| BAND_RULE | `BASE`, `STEP`, `FLOOR` | The estimate band: 18% less 3 points per known fact, never under 5% |
| EXCLUSION | `EXCL` | The 4 "Not in this number" lines with rupee ranges |

Scope sets which items count: `CORE` (kitchen, wardrobe, TV, paint), all items, or the kitchen alone (`scopeArr()`).

## Conversation and page

```mermaid
erDiagram
    VISITOR_STATE {
        int bhk
        string city
        string scope "one, core or all"
        int reg
        string regSrc "chosen or read from words"
        object budget
        string possession
        string entry "timeline or cost"
        string mode "xp or online"
        string slot
        int stage "0 to 5"
        string name
        string phone "10 digits, page memory only"
        string email
        bool wa
        bool captured
        array said
        array typed
        array asked
    }
    STUDIO {
        string city
        string n "centre name"
        string a "area"
        string who "named caller, invented"
    }
    SECTION_ORDER {
        int stage "0 to 5"
        string_array o "order of 5 sections"
        string_array w "heading and line for the stage"
    }
    VISITOR_STATE }o--|| CITY_FACTOR : "city"
    VISITOR_STATE }o--|| STUDIO : "nearest by city"
    VISITOR_STATE }o--o| REGISTER : "reg"
    VISITOR_STATE }o--o| BUDGET_BAND : "budget"
    VISITOR_STATE }o--o| SIZE_FACTOR : "bhk"
    VISITOR_STATE }o--|| SECTION_ORDER : "stage"
```

| Entity | Where it lives | What it holds |
|---|---|---|
| VISITOR_STATE | `S` in `ai-cro/homepage.html`, page memory only | What the visitor said and picked, the stage, and the booking fields. Never sent, never stored; a reload clears it |
| STUDIO | `STUDIO` | A centre and a named caller for each of the 8 city choices. Invented for the demo, staff names included |
| SECTION_ORDER | `ORD` | For each of 6 stages, the order of the 5 sections below the fold (cost, exclusions, studio, how it works, why) and the line naming the stage |
