<!-- hand-written data model: npm run docs leaves this file alone -->

# Conversation Recorder: data model

The Recorder stores nothing. Everything below lives in the page's memory (`ConversationRecorder-prototype.html`) and is gone on reload, except the hand-off that Homebook's own scripts make today: the test homes' transcripts filed on the sandbox ledger with source `recorder`. The planned hand-off (sessions and recordings written by this app) is shown last, marked planned.

## In the page

```mermaid
erDiagram
  Settings {
    string CHAMP "fixed champ name"
    string DEMO_OTP "1234"
    int MAX_ATTEMPTS "3"
  }
  CrmRecord {
    string phone PK "10 digits, the key of crm"
    bool neo "a NeoSapien is paired"
  }
  Customer {
    string id "HLC- placeholder format"
    string name
    string city
  }
  Lead {
    string id "00Q5j + 10 characters"
    string stage "New for a created lead"
    string owner "the champ"
  }
  Session {
    number token "guards late timers"
    string step "verify, details, record, saved"
    string phone FK
    bool otpSent
    int attempts
    bool isNew "created in this session"
    string type "meeting type, or Other: description"
    string device "phone or neosapien"
    int elapsed "seconds recorded"
    bool paused
  }
  SavedSummary {
    string customer "name or number"
    string customerId
    string leadId
    string meetingType
    string recordedOn
    string duration "mm:ss"
  }
  MeetingType {
    string label "8 types plus Other"
  }
  CrmRecord ||--|| Customer : holds
  CrmRecord ||--|| Lead : holds
  Session }o--|| CrmRecord : "rec, found or created"
  Session }o--|| MeetingType : tagged
  Session ||--o| SavedSummary : "on Stop and save"
  Settings ||--o{ Session : governs
```

| Entity | Where it lives | What it holds |
|---|---|---|
| Settings | constants in the `<script>` of `ConversationRecorder-prototype.html` | The fixed champ, the demo code (1234, shared with the website and the sandbox) and the number of tries |
| CrmRecord | `crm` object in the same script | Mock Salesforce, keyed by a 10-digit number: one seeded record with a paired NeoSapien; created records are added in memory and lost on reload |
| Customer | `crm[phone].customer` | Customer ID (placeholder `HLC-` format), name (typed for a new lead), city |
| Lead | `crm[phone].lead` | Lead ID, stage, owner |
| Session | `S`, made by `fresh()` | One run of the four screens: number, OTP state and tries, the record found or created, meeting type, device, timer, pause |
| MeetingType | options of `<select id="mtype">` | First meeting (Experience Centre), First meeting (virtual), Site measurement, Design presentation, Quote discussion, Booking, Design finalisation, Follow-up, Other |
| SavedSummary | rendered by `renderSummary()` into `#summary` | What the Saved screen shows; not stored or sent anywhere |

## Handed on today (by Homebook's scripts, not by this app)

```mermaid
erDiagram
  Event {
    string id PK
    string order_id "Ben-T-30200000NN"
    string type "meeting.transcribed"
    json data "kind, who, mode"
  }
  FileStored {
    string orderId
    string kind "transcript"
    string source "recorder or insitepro"
    string sha256
    json about "type meeting, eid"
    string note "minutes and words"
  }
  TranscriptFixture {
    string path "date-kind.txt"
  }
  TranscriptFixture ||--o| FileStored : "attach-files.js posts"
  Event ||--o{ FileStored : "about"
```

| Entity | Where it lives | What it holds |
|---|---|---|
| TranscriptFixture | `../OMS Alterego/oms-console/server/scripts/fixtures/files/<home>/transcripts/` | Synthetic whole conversations, one file per meeting, named by date and kind |
| Event (meeting) | Homebook sandbox ledger, `events` table | The conversation as the ledger knows it (`meeting.transcribed`, or `customer.notified` for a delivery date call) |
| FileStored | Homebook ledger, `file.stored` event plus `file_blob` bytes by SHA-256 | The transcript filed against its meeting, with source `recorder`, or `insitepro` when a project or installation manager took part (`attach-files.js`) |

## Planned hand-off (not built)

```mermaid
erDiagram
  RecorderSession {
    string orderId "the home's Ben-T ID"
    string meetingType
    string device
    int seconds
  }
  Recording {
    string sha256
    string mime
  }
  RecorderSession ||--o| Recording : "stored in the file store"
```

| Entity | Where it would live | What it would hold |
|---|---|---|
| RecorderSession | Homebook ledger, an event on the home's trail | The verified customer's home, meeting type, device and length (sandbox phase 1) |
| Recording | Homebook's file store, by SHA-256 | The recording and its transcript (sandbox phase 2; no speech-to-text in the sandbox) |
