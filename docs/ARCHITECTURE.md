# Architecture

How After Bell fits together. Owners are in [TEAM_WORK_DISTRIBUTION.md](../TEAM_WORK_DISTRIBUTION.md), endpoints in [API_CONTRACTS.md](API_CONTRACTS.md), and build order in [INTEGRATION_PLAN.md](INTEGRATION_PLAN.md).

**The idea that shapes everything: one memory, one call list, one call per parent.**

## 1. The system

```mermaid
flowchart LR
  subgraph Browser
    T[Teacher screens]
    P[Parent Phone]
  end
  subgraph Server["Next.js server"]
    X[proxy.ts: teacher password]
    A[API routes]
    N[lib/notes]
    C[lib/calls]
    M[lib/messages]
    V[lib/voice/server]
    R[lib/report]
    S[notes/sarvam.ts]
    D[(SQLite: lib/db.ts)]
  end
  Z[Sarvam]
  T --> X --> A
  P -->|session token| A
  A --> N & C & M & V & R
  N & M & V --> S --> Z
  N & C & M & V & R --> D
  P <-->|live call audio| Z
```

One Next.js app holds the screens and the server. Data is in one SQLite file, so the app needs **one server with a permanent disk**, not serverless hosting.

## 2. Stack

The spec names React + Vite and FastAPI. The team keeps Next.js because recording, notes and approval already work there. The spec's rules still apply; only the tools change.

| Spec | This repo |
| --- | --- |
| `frontend/src/pages/`, `components/` | `src/app/<page>/page.tsx`, `src/components/` |
| `frontend/src/calls/` | `src/lib/voice/client/` |
| `backend/app/routes/` | `src/app/api/**/route.ts` |
| `models.py`, `db.py`, `seed.py` | `src/lib/db.ts` |
| `schemas.py` | `types.ts` in each `src/lib` folder |
| `sarvam_client.py` | `src/lib/notes/sarvam.ts` |
| `transcribe.py`, `split_notes.py` | `src/lib/notes/pipeline.ts`, `rules.ts` |
| `audio.py` | Not needed so far: the recording is uploaded to Sarvam as recorded. The Phase 0 test confirms this |
| `priority.py`, `call_queue.py`, `call_brief.py` | `src/lib/calls/priority.ts`, `queue.ts`, `brief.ts` |
| `call_results.py` | `src/lib/voice/server/results.ts` |
| `mocks/` | `src/lib/notes/practice.ts`, `src/lib/voice/client/mock.ts` |
| SQLModel, Pydantic, pytest | `node:sqlite`, checks in code, `node --test` |

## 3. Modules

Arrows in the code go one way: screens → routes → `src/lib` → `db.ts`.

| Module | Does | Must not |
| --- | --- | --- |
| `src/lib/db.ts` | Tables, migrations, transactions, seed data | Contain rules |
| `src/lib/notes/` | Recording to approved notes | Know about calls, beyond `queueNotes` |
| `src/lib/calls/` | Priority, one waiting call per parent, brief, call status | Use the network |
| `src/lib/messages/` | School messages | Queue anything before approval |
| `src/lib/institute/` | Institute details: draft, approval, and the approved text | Give out a draft |
| `src/lib/enquiries/` | Calls from people who are not parents yet: form, limits, token, saved conversation, warnings, whom to call back | Read students, parents, notes or their questions |
| `src/lib/learned/` | Memory for general questions: the team's answers, and finding the one that fits a new question (embeddings, then a check) | Save a model's words, or anything that names a student or parent |
| `src/lib/voice/client/` | `startCall` and its engines, in the browser | See the Sarvam key |
| `src/lib/voice/server/` | Sessions, PIN, reading the result of a call | Change call status except through `finishCall` |
| `src/lib/report/` | Report and parent questions | Change call status |
| `src/lib/notes/sarvam.ts` | Every request to Sarvam's API | Make decisions |

### Functions that cross an owner boundary

| Function | Provider | Used by | Promise |
| --- | --- | --- | --- |
| `queueNotes(noteIds)` | aryan7889 | Note approval | Adds to the parent's waiting call or creates one. Repeating it changes nothing |
| `queueMessage(messageId)` | aryan7889 | Message approval | Same promise |
| `queueAnswer(questionId)` | aryan7889 | `questions/{id}/answer` | Same promise |
| `getBrief(callJobId)` | aryan7889 | `answer`, `login` | Approved items only, that parent's children only, under 150 words, from a template |
| `getInstituteInfo()`, `instituteVariables()` | aryan7889 | `answer`, `login` | The approved institute details only, at most 250 words, from a template |
| `ringingCall(guardianId)` | aryan7889 | `ringing` | The ringing call's id, or null |
| `markAnswered(callJobId, tokenHash)` | aryan7889 | `answer` | True for only one caller, even if two phones answer together |
| `openIncomingCall(guardianId, tokenHash)` | aryan7889 | `login` | Creates the incoming call and its items |
| `finishCall(callJobId, outcome)` | aryan7889 | `results.ts` | Updates items, attempts and status in one transaction. A second call changes nothing |
| `dictate(audio, type, names)` in `sarvam.ts` | aryan7889 | `messages/dictate` | Text only. Saves nothing |
| `startCall({ callJobId, sessionToken, engine, maxSeconds, agent, onTranscript, onState, onEnd })` | shresthachawla13 | Parent Phone | Returns `{ stop() }`, the same for every engine. `engine`, `maxSeconds` and `agent` are added to the spec's list and come from `answer`. `onEnd` is called exactly once |

```ts
// src/lib/calls/types.ts
type CallOutcome = {
  delivered: boolean;        // right_person and delivered both at least 0.70
  needsTeacher: boolean; reason: string | null;
  replyType: ReplyType; summary: string; transcript: string;
  questions: { studentId: number | null; text: string }[];
};
```

`finishCall` saves the result and questions as well, so a call is never half recorded. It returns false if the call has already ended.

Details the spec leaves open, decided in `src/lib/calls/`:

- An answer to a parent's question is ranked like an ordinary message: `next`, priority 0.
- `attempts` goes up when the phone rings, not when the call ends.
- If something is approved while a parent is on the phone, it waits as a new call. If the current call fails, the two are joined again.
- An incoming call that delivers nothing ends as `cancelled`. Its items stay in the waiting call.
- A parent who calls in with nothing waiting can still ask about each child's latest approved note from the last 28 days.

## 4. Data

Tables follow spec section 7 and are all in `src/lib/db.ts`. `questions` also has a `call_job_id`, so the report can show a question beside its call.

```mermaid
erDiagram
  guardians ||--o{ students : "parent of"
  recordings ||--o{ notes : produces
  students ||--o{ notes : "is about"
  school_messages ||--o{ message_targets : "sent to"
  students ||--o{ message_targets : receives
  guardians ||--o{ call_jobs : "is called"
  call_jobs ||--o{ call_items : contains
  call_jobs ||--o{ call_results : "ends with"
  guardians ||--o{ questions : asks
  call_jobs ||--o{ questions : "asked in"
```

- **`institute` has one row**, with a draft and an approved copy. Calls may only use the approved one, through `getInstituteInfo`.
- **`enquiries` is for callers who are not parents yet.** It is apart from `call_jobs`, where every row belongs to a parent.
- **`learned_answers` holds the team's answers to general questions**, each with the vector of its question. `match.ts` compares vectors in plain code, because one institute has few answers. A much larger library would need a vector index.
- **Existing databases are migrated.** `db.ts` keeps a list of steps and uses SQLite's `user_version` to run each one once. To change a table, add a step; never edit one that is merged.
- **`transaction` can be nested.** The inner one joins the outer, so approving notes and filling the call list succeed or fail together.
- **PINs:** `hashPin` and `matchesPin` in `db.ts` define how a PIN is stored. Counting wrong tries and locking belong to the PIN login.
- **One waiting call per parent** is enforced by the database: a unique index on `guardian_id` for outgoing calls with status `waiting`.
- **No duplicate items:** `call_items` is unique per call, student, kind and source.
- **Memory is a list of dated facts**, never one text that a model rewrites. Replies are labelled "Parent said".

## 5. Life of a call

```mermaid
stateDiagram-v2
  [*] --> waiting: approved
  waiting --> in_call: queue/start (ringing)
  in_call --> done: delivered
  in_call --> needs_teacher: delivered, teacher must act
  in_call --> waiting: not delivered, attempts left
  in_call --> no_answer: not delivered, 3 attempts used
  waiting --> cancelled: parent called in and heard everything
```

- **Ringing:** the spec has no "ringing" status. We use `in_call` with no answered time yet, so the status list stays as the spec has it. This adds `started_at` and `answered_at` to `call_jobs`.
- **Stuck calls:** nobody may answer, or the page may close during a call. aryan7889's `releaseStale(now)` ends any call that has rung too long, or has passed `MAX_CALL_SECONDS` plus a short margin, as not delivered. It runs whenever the call list is read or started, so no background job is needed. Ring time is a setting; start with 30 seconds.
- **Teacher needed but not delivered:** for example an upset parent who hangs up. The call goes to `needs_teacher` and is not retried.
- **Order is worked out when the list is read**, because a message moves to `first` once it is due within 24 hours.

## 6. Safety: where each rule is enforced

| Rule (spec 3) | Enforced in | Owner |
| --- | --- | --- |
| Nothing leaves without approval | `queueNotes` and `queueMessage` reject anything not approved | aryan7889 |
| Institute details are used only after approval | `getInstituteInfo` reads the approved copy only. `approve` needs the exact text the owner read | aryan7889 |
| An enquiry gets no student data | `src/lib/enquiries/` never loads any, so there is nothing to leak. Its token opens only the enquiry agent | aryan7889 |
| A saved answer is reused only when it fits | `match.ts`: at least 0.8 close, then a check of at least 0.85. Never for a parent who was upset or spoke of danger. If matching fails, the question stays with the team | aryan7889 |
| Public calls can't use up the credits | `startEnquiry`: daily limits, time limit, and four lines shared with parents through `linesInUse` | aryan7889 |
| A person sees what the assistant couldn't settle | `decideEnquiry`: warnings for harm, a promise that isn't in the approved details, or an upset caller. A failed reading is a warning too | aryan7889 |
| Only their own child | `rules.ts` for notes, `getBrief` for calls | aryan7889 |
| Says it is an AI assistant | Agent greeting | shresthachawla13 |
| Confirms the parent first | Agent instructions, then `right_person` in `results.ts` | shresthachawla13 |
| Never guesses | Agent instructions. Unknown questions are saved | shresthachawla13 |
| No harsh words, no comparing | Note-splitting prompt, agent instructions | shresthachawla13 |
| Fees: no threats, no payment details | Agent instructions. "Already paid" sets `needs_teacher` | shresthachawla13 |
| "Handle personally" is never called | `rules.ts`, and again in `queueNotes` and `getBrief` | aryan7889 |
| At most 3 tries, inside calling hours | `queue.ts` | aryan7889 |

**Access:** teacher pages and routes sit behind the password in `src/proxy.ts`, whose list must grow with every new teacher page. Parent routes check a phone token or a session token instead. The Sarvam key stays on the server.

**Known limits of the demo:**

- The brief reaches the parent's browser when the call is answered, before the person confirms who they are. Pairing the phone (decision D1) reduces this. Real phone calls would not have the problem.
- The transcript comes from the parent's browser, so it could be altered. That is acceptable for a demo, not for a school.
