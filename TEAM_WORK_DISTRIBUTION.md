# After Bell: team work distribution

Who builds what, in which files, and how the parts fit together. Read sections 1 to 4 before writing code, then keep section 13 up to date.

- **Main repo:** `shresthachawla13/teacher-ai-assistant`. Everything is merged into its `main`.
- **Deadline:** Dec 30, 2026. The closing hour is not published, so submit early.
- **Status:** draft until every row in section 12 marked "Before coding" is settled.
- **Source:** the After Bell build spec. "Spec 8.4" below means section 8.4 of that document.

## 1. Team

| Member | Role | Workstreams | Status |
| --- | --- | --- | --- |
| **aryan7889** | Data and integration lead | A architecture, B backend and database | Confirmed |
| **shresthachawla13** | Sarvam and voice lead | C AI and Sarvam, E voice calls | Proposed |
| **Member 3 (name needed)** | Screens and launch lead | D frontend, deployment, demo | Proposed |

Each workstream has one accountable owner. Others can help, but the owner decides and reviews.

## 2. What exists today

Checked on Dec 26, 2026 at commit `2078508` of the main repo. It builds, and all 17 tests pass.

| Part | State |
| --- | --- |
| Landing page and film teacher | Done. Frozen: change only to fix a bug |
| Recording screen | Done. Not tried with a real microphone |
| Transcribe, choose speaker, split, score | Works in practice mode. Real Sarvam not tried |
| Review and approve notes | Done |
| Student history with repeats | Done, on one page for the whole class |
| Teacher password | Done, with `TEACHER_PASSWORD` |
| Parents, call list, calls, report, school messages, PIN | Not built. The merged "Add call list" pull request holds only `AGENTS.md` |
| Sign In and Get Started | Pages only. Accounts are not in the spec |

### Stack decision

The spec names React + Vite and Python (FastAPI). **The team is keeping Next.js**, because recording, notes and approval already work there. The rules of the spec do not change, only the tools:

| Spec | This repo |
| --- | --- |
| `frontend/src/pages/` | `src/app/<page>/page.tsx` |
| `frontend/src/components/` | `src/components/` |
| `frontend/src/calls/` | `src/lib/voice/` |
| `backend/app/routes/` | `src/app/api/**/route.ts` |
| `backend/app/services/` | `src/lib/` |
| `backend/app/models.py`, `db.py` | `src/lib/db.ts` (to be created from `src/lib/notes/store.ts`) |
| `backend/app/schemas.py` | `types.ts` in each `src/lib` folder |
| `sarvam_client.py` | `src/lib/notes/sarvam.ts` |
| `priority.py`, `call_queue.py`, `call_brief.py` | `src/lib/calls/priority.ts`, `queue.ts`, `brief.ts` |
| `call_results.py` | `src/lib/voice/results.ts` |
| SQLModel, Pydantic, pytest | `node:sqlite`, checks in code, `node --test` |

## 3. Responsibility matrix

### aryan7889: data and integration

| Field | Details |
| --- | --- |
| **Owns** | Database, student memory, priority, call list, call briefs, school messages, teacher password, shared settings |
| **Files** | See section 4 |
| **Deliverables** | 1. `src/lib/db.ts` with every table in spec 7, and seed parents (Sara and Dev share one)<br>2. `priority.ts`: bands, repeats and order (spec 8.4)<br>3. `queue.ts`: one waiting call per parent, safe to approve twice (spec 8.5)<br>4. `brief.ts`: call brief under 150 words, from a template (spec 8.6)<br>5. Queue, student, message and question APIs<br>6. School messages, including approval into the call list<br>7. End-to-end check after each merge |
| **Needs from others** | Call results from shresthachawla13. Screens from Member 3 |
| **Connects through** | The tables in `db.ts` and the functions in section 7 |
| **Tests** | `src/lib/calls/*.test.ts`, `src/lib/messages/*.test.ts`: every "aryan7889" row in section 10 |

### shresthachawla13: Sarvam and voice

| Field | Details |
| --- | --- |
| **Owns** | Everything that talks to Sarvam, the calling engine, parent sessions and PIN, what happens after a call |
| **Files** | See section 4 |
| **Deliverables** | 1. One real recording turned into notes, with the result reported to the team<br>2. Both agents created in the Sarvam dashboard (spec 9.2)<br>3. One calling interface with `mock` and `voice_agents` engines; `turn_based` only if the real call fails (spec 9)<br>4. The guarded proxy for the signed call address (spec 9.1)<br>5. PIN login with the 15 minute lock (spec 9.3)<br>6. `results.ts`: read the transcript, mark items delivered, flag the teacher (spec 8.7)<br>7. Dictation and translation calls for school messages |
| **Needs from others** | Tables and `getBrief` from aryan7889. Parent Phone screen from Member 3 |
| **Connects through** | `startCall(...)` for the screen, `completeCall(...)` for the database |
| **Tests** | `src/lib/voice/*.test.ts` with stand-in replies, plus one real call each day once it works |

### Member 3: screens and launch

| Field | Details |
| --- | --- |
| **Owns** | Every teacher and parent screen, phone layout, accessibility, hosting, README, demo |
| **Files** | See section 4 |
| **Deliverables** | 1. Home: record button, "Send a school message", "3 need you today"<br>2. Call list: Call first, Next, Later, with a reason on each row<br>3. Student page: dated timeline of notes and parent replies<br>4. Parent Phone: ringing, Answer, End, live captions, PIN entry<br>5. School message screen<br>6. Report screen<br>7. Loading, empty and error states on all of them<br>8. App online over https, README with an architecture diagram, two-minute demo video |
| **Needs from others** | The response shapes in section 5. Until an API is merged, use sample data in the same shape |
| **Connects through** | `fetch` calls to `/api/...` and `startCall(...)` |
| **Tests** | Each screen at 390 and 1280 pixels wide, by keyboard, with no console errors. Five people try the app on Dec 29 |

## 4. File ownership

Only the owner edits a file. If you need a change in someone else's file, ask them, or open a small pull request that they review.

| Path | Owner | Exists |
| --- | --- | --- |
| `src/lib/db.ts` | aryan7889 | To create |
| `src/lib/notes/{store,types,rules,pipeline,config}.ts`, `notes.test.ts` | aryan7889 | Yes |
| `src/lib/calls/` | aryan7889 | To create |
| `src/lib/messages/` | aryan7889 | To create |
| `src/app/api/{students,notes,recordings,queue,messages,questions,report}/` | aryan7889 | Notes and recordings only |
| `src/proxy.ts`, `next.config.ts`, `tsconfig.json` | aryan7889 | Yes |
| `package.json`, `package-lock.json`, `.env.example`, `.gitignore` | aryan7889 | Yes |
| `TEAM_WORK_DISTRIBUTION.md` | aryan7889 (everyone edits section 13) | Yes |
| `src/lib/notes/{sarvam,practice}.ts`, `sarvam.test.ts` | shresthachawla13 | Yes |
| `src/lib/voice/` | shresthachawla13 | To create |
| `src/app/api/{calls,parent,sarvam}/` | shresthachawla13 | To create |
| `src/app/api/messages/dictate/` | shresthachawla13 | To create |
| `src/app/{home,calls,messages,report,parent-phone,students,notes,classroom}/` | Member 3 | Students, notes and classroom |
| `src/components/` | Member 3 | Yes |
| `src/lib/site.ts`, `src/lib/recorder.ts`, `src/app/{layout.tsx,globals.css}` | Member 3 | Yes |
| `src/app/page.tsx`, `src/components/landing/`, `public/media/` | Member 3, frozen | Yes |
| `src/app/{sign-in,get-started}/`, `src/components/auth/`, `src/lib/auth.ts` | Member 3, frozen | Yes |
| `README.md` | Member 3 | Yes |
| `AGENTS.md` | Nobody. Next.js writes it | Yes |

Adding a package: tell aryan7889 its name and why, so `package-lock.json` changes in one place.

## 5. API contracts

**Built** contracts are copied from the code and are final. **Proposed** ones use only what the spec says; the owner confirms the exact fields before anyone depends on them. A number such as P3 points to a pending decision in section 12.

Common to all:

- JSON uses `camelCase`. Errors look like `{ "error": "Message for the user" }`.
- **Teacher** routes need the teacher password (HTTP Basic): `401` if wrong, `503` if not set while practice mode is off, `403` for a request from another site.
- **Parent** routes use a session token instead: `401` without a valid one.

### Built

| Endpoint | Request | Response | Errors | Owner | Used by |
| --- | --- | --- | --- | --- | --- |
| `POST /api/recordings` | Raw audio body, type `audio/webm`, `audio/ogg` or `audio/mp4` | `201 { id }` | 400, 413, 415 | aryan7889 | Recording |
| `GET /api/recordings/{id}` | None | `RecordingView` | 404 | aryan7889 | Review, every 2 s |
| `POST /api/recordings/{id}/speaker` | `{ speaker }` | `RecordingView` | 409 | aryan7889 | Review |
| `POST /api/recordings/{id}/approve` | None | `RecordingView`. Safe to repeat | 404 | aryan7889 | Review |
| `POST /api/recordings/{id}/retry` (not in the spec) | None | `RecordingView` | 409 | aryan7889 | Review |
| `PATCH /api/notes/{id}` | Any of `studentId`, `summary`, `strengths[]`, `improvements[]`, `textSure: true`, `removed` | `RecordingView` | 400, 404, 409 approved, 502 Sarvam | aryan7889 | Review |

All six need the teacher password. `RecordingView` is defined in `src/lib/notes/types.ts`.

### Proposed

| Endpoint | Access | Request | Response | Errors | Owner | Used by |
| --- | --- | --- | --- | --- | --- | --- |
| `GET /api/students` | Teacher | None | List of `{ id, name, rollNo, aliases }` | None known | aryan7889 | Students, Messages |
| `GET /api/students/{id}` | Teacher | None | Student, approved notes and call results by date | 404 | aryan7889 | Student |
| `GET /api/queue` | Teacher | None | Calls in order: guardian, children, band, reason, status, attempts | None known | aryan7889 | Call list, every 2 s |
| `POST /api/queue/start` | Teacher | None | Calls started, at most 3 at once | P2 | aryan7889 | Call list |
| `POST /api/messages/dictate` | Teacher | Audio, up to 30 s | `{ text }` | 415, 502 | shresthachawla13 | Messages |
| `POST /api/messages` | Teacher | `{ text, type, dueAt, studentIds[] }`; type is `fee`, `extra_class` or `general` | The message, not yet approved | 400 | aryan7889 | Messages |
| `POST /api/messages/{id}/approve` | Teacher | None | The message. Safe to repeat | 404 | aryan7889 | Messages |
| `GET /api/calls/ringing?guardian_id=` | P3 | None | The ringing call, or none | P3 | shresthachawla13 | Parent Phone, every 2 s |
| `POST /api/calls/{id}/answer` | P3 | None | Session token and agent variables | 404, 409 | shresthachawla13 | Parent Phone |
| `POST /api/calls/{id}/complete` | Parent | `{ transcript }` | P4 | 401, 409 | shresthachawla13 | Parent Phone |
| `POST /api/parent/login` | Public | `{ phone, pin }` | Session token and that parent's brief | 401, the same for a wrong number or PIN; P5 when locked | shresthachawla13 | Parent Phone |
| `GET /api/report` | Teacher | None | Reached, not reached, replies, who needs the teacher | None known | aryan7889 | Report |
| `POST /api/questions/{id}/answer` | Teacher | `{ answer }` | The question, with the answer added to the call list | 404 | aryan7889 | Report |
| `POST /api/students/import` | Teacher | Photo of a class list | Draft rows to check | P6 | aryan7889 | First to drop |

## 6. Dependencies

```text
Record ─► Upload ─► Transcribe ─► Choose speaker ─► Split and score ─► Approve      (built)
                                                                          │
                              School message ─► Approve ─┐                ▼
                                                         ├────► Memory and priority
                                                         │                │
                                                         └──────► Call list ◄── Parent calls in with PIN
                                                                          │
                                                                 Brief ─► Call ─► Result ─► Report
```

| Can start now, with sample data | Must wait for |
| --- | --- |
| Real recording test, two agents, one real test call | Sarvam key only |
| Tables, priority, call list | Nothing |
| Mock calling engine, PIN rules | Nothing |
| Every screen, using the shapes in section 5 | Nothing |
| Hosting test with today's app | Nothing |
| Answering a real call from the call list | Tables, call list, brief, engine |
| Marking items delivered | Tables, engine |
| Report with real data | Call results |
| PIN login with real parents | Tables |

**`src/lib/db.ts` blocks the most work, so it is merged first.**

## 7. Agreements between modules

Proposed names. The provider may change them, but tells the team before merging.

| Function | Provider | Used by | Promise |
| --- | --- | --- | --- |
| `queueNotes(noteIds)` | aryan7889 | Approve notes | Adds to the parent's waiting call, or creates one. Repeating it changes nothing |
| `queueMessage(messageId)` | aryan7889 | Approve message | Same promise |
| `getBrief(callJobId)` | aryan7889 | Answer a call, PIN login | Approved items only, that parent's children only, under 150 words |
| `finishCall(callJobId, result)` | aryan7889 | `completeCall` | Updates items, attempts and status in one transaction |
| `startCall({ callJobId, sessionToken, onTranscript, onState, onEnd })` | shresthachawla13 | Parent Phone | Returns `{ stop() }`. The same for every engine (spec 9) |
| `completeCall(callJobId, transcript)` | shresthachawla13 | Complete route | Scores the transcript, then calls `finishCall` |

A note marked "Handle personally" never reaches `queueNotes`. Check this in both places.

## 8. Phase plan

Phase 0 was planned for Dec 25. Its real Sarvam tests are still open, so they come first today.

### Phase 0: prove the risky parts (Dec 26, today)

| Member | Task |
| --- | --- |
| shresthachawla13 | Sarvam key. One real recording of the script in spec 12. Both agents. One real browser call that uses a test variable. Check that credits cover Voice Agents |
| aryan7889 | Merge this file and settle the "Before coding" decisions |
| Member 3 | Fork, clone, run the app. Put today's app online and check that the microphone works there |

**Done when** the agent speaks the test variable, and all five students in the script get the right note. **If the call does not work within 3 hours, build `turn_based`.**

### Phase 1: data and rules (Dec 26)

| Member | Task |
| --- | --- |
| aryan7889 | `db.ts`, seed parents, `priority.ts`, `queue.ts`, tests |
| shresthachawla13 | Calling interface and the `mock` engine |
| Member 3 | Call list and Parent Phone screens with sample data |

**Done when** the call list tests in section 10 pass in practice mode. **Merge order:** `db.ts` first, then the rest in any order.

### Phase 2: recording to approved memory (mostly built, finish Dec 27 morning)

| Member | Task |
| --- | --- |
| aryan7889 | Approving notes adds them to the call list. Student API |
| shresthachawla13 | Fix whatever the real recording showed. Adjust the safety and support limits with aryan7889 |
| Member 3 | Student page |

**Done when** a real recording becomes approved notes, and unclear names cannot be approved.

### Phase 3: outgoing calls (Dec 27)

| Member | Task |
| --- | --- |
| aryan7889 | Queue API, `brief.ts`, `finishCall`, report API |
| shresthachawla13 | `voice_agents` engine, guarded proxy, answer and complete routes, `results.ts` |
| Member 3 | Connect the call list and Parent Phone. Report screen |

**Done when** Kabir's parent rings first, a real conversation happens, and the reply appears in the report.

### Phase 4: school messages and incoming calls (Dec 28)

| Member | Task |
| --- | --- |
| aryan7889 | Messages API, merged calls, teacher answers to questions |
| shresthachawla13 | Dictation, translation preview, PIN login, inbound agent, saved questions |
| Member 3 | School message screen, PIN entry, Home |

**Done when** a parent with feedback and a message gets one call, and a parent who calls first leaves the list. **No new features after tonight.**

### Phase 5: polish and submit (Dec 29, submit early Dec 30)

| Member | Task |
| --- | --- |
| aryan7889 | Run all of section 10 on the online app. Fix data bugs |
| shresthachawla13 | Second language, call limits, recorded backup of a working call |
| Member 3 | Error states, accessibility, README, test with five people, demo video, submission |

**If time runs out, drop in this order:** class list photo import, voice preview, translation preview, teacher answers sent as callbacks. **Never drop** teacher approval, the PIN or the safety rule.

## 9. Git workflow

1. Work in your fork, on a branch named `feature/<short-name>`, started from the main repo's latest `main`.
2. Open a small pull request at least once a day. The hackathon counts commit days.
3. Before opening it, run `npm test` and `npm run build`. Look at **Files changed** and check that your feature is really there.
4. The owner of any changed file reviews it. For your own files, any teammate reviews.
5. shresthachawla13 merges with **Create a merge commit**, never "Squash".
6. After a merge, everyone updates before continuing. If there is a conflict, the file's owner decides.

Set up once, in PowerShell:

```powershell
git remote add upstream https://github.com/shresthachawla13/teacher-ai-assistant.git
```

Start a feature:

```powershell
git switch main
git pull --ff-only upstream main
git switch -c feature/priority
```

Bring new changes into a branch you are working on:

```powershell
git fetch upstream
git merge upstream/main
```

**Never commit** `.env.local`, the `data` folder, or real student, parent or phone details. The repo is public.

## 10. Checks and who proves them

From spec 12. "Tested" means an automated test passes today in practice mode.

| Check | Expected | Owner | State |
| --- | --- | --- | --- |
| Only "Riya" is said | Cannot be approved until a student is picked | aryan7889 | Tested |
| Another student's name in a note | Needs review | aryan7889 | Tested |
| "Neha said someone is hurting her" | Handle personally | aryan7889 | Tested for notes. Call list open |
| Students not mentioned | Listed, no note | aryan7889 | Tested |
| Kabir and Aman | Shown as repeats | aryan7889 | Tested |
| Kabir's band | Call first, with a reason | aryan7889 | Open |
| Riya Sharma's band | Later, 18 out of 20 kept exactly | aryan7889 | Open |
| Sara and Dev | One call for both | aryan7889 | Open |
| Approve twice | No duplicate calls | aryan7889 | Tested for notes. Calls open |
| Fee message and feedback for Kabir | One call, two items | aryan7889 | Open |
| Kabir's parent calls first | Delivered items leave the list | shresthachawla13 | Open |
| "I already paid" | Teacher is told | shresthachawla13 | Open |
| Wrong person answers | Nothing shared, not delivered | shresthachawla13 | Open |
| Parent asks something unknown | Question saved, no guess | shresthachawla13 | Open |
| Five wrong PINs | Locked for 15 minutes | shresthachawla13 | Open |
| Call proxy without a valid token | Rejected | shresthachawla13 | Open |
| Whole demo on the online app | Works on a phone | Member 3 | Open |

**A feature is done when** its checks pass, it works at phone width, it has loading, empty and error states, a teammate has reviewed it, and it is merged.

## 11. Risks

| Risk | Owner | Plan |
| --- | --- | --- |
| Browser calls do not work | shresthachawla13 | Test today. Switch to `turn_based` after 3 hours |
| Credits run out, or do not cover calls | shresthachawla13 | Practice mode by default, calls of 2 minutes at most, reuse saved replies |
| Everyone waits for the tables | aryan7889 | `db.ts` is the first merge, today |
| Hosting loses the database | Member 3 | Use a host with a permanent disk, not serverless. Test today |
| Teacher password blocks parents | aryan7889 | `src/proxy.ts` covers all of `/api` today. Exempt parent routes only when they check tokens |
| Late merge conflicts | Everyone | Daily pull requests, file owners |

## 12. Pending decisions

| No. | Question | Who decides | When |
| --- | --- | --- | --- |
| P0 | Name and GitHub username of Member 3 | Team | Before coding |
| P1 | Do shresthachawla13 and Member 3 accept their roles? | Team | Before coding |
| P2 | What `queue/start` returns outside calling hours or with 3 calls running | aryan7889 | Phase 1 |
| P3 | How the Parent Phone demo proves which parent it is before a call is answered. The spec gives only `guardian_id` | shresthachawla13 | Phase 1 |
| P4 | What `calls/{id}/complete` returns | shresthachawla13 | Phase 1 |
| P5 | Whether a locked PIN gives its own error or the same one as a wrong PIN | shresthachawla13 | Phase 4 |
| P6 | Errors for the class list photo import, if it is built | aryan7889 | Phase 5 |
| P7 | Where to host | Member 3 | Today |
| P8 | Hide or remove Sign In and Get Started, which do nothing yet | Team | Phase 5 |

**Suggestion, not in the spec:** adding students by hand. Without it or the photo import, the app only has the invented class, which is enough for the demo.

## 13. Progress

Update your own rows in the same pull request as the work. Use: Not started, In progress, In review, Merged.

| Item | Owner | Due | Status |
| --- | --- | --- | --- |
| Real recording test | shresthachawla13 | Dec 26 | Not started |
| Real call test | shresthachawla13 | Dec 26 | Not started |
| App online | Member 3 | Dec 26 | Not started |
| Tables and seed parents | aryan7889 | Dec 26 | Not started |
| Priority and call list | aryan7889 | Dec 26 | Not started |
| Mock calling engine | shresthachawla13 | Dec 26 | Not started |
| Call list and Parent Phone screens | Member 3 | Dec 27 | Not started |
| Approval feeds the call list | aryan7889 | Dec 27 | Not started |
| Student page | Member 3 | Dec 27 | Not started |
| Real calls and results | shresthachawla13 | Dec 27 | Not started |
| Report | aryan7889 (API), Member 3 (screen) | Dec 27 | Not started |
| School messages | aryan7889 (API), Member 3 (screen) | Dec 28 | Not started |
| Dictation and translation preview | shresthachawla13 | Dec 28 | Not started |
| PIN login and incoming calls | shresthachawla13 | Dec 28 | Not started |
| Home | Member 3 | Dec 28 | Not started |
| README, demo video, submission | Member 3 | Dec 29 | Not started |

**Daily message to the group:** what I merged, what I am doing next, what is blocking me.

**Using an AI assistant?** Start with: "Read TEAM_WORK_DISTRIBUTION.md and README.md. I am `<your GitHub name>`. Only edit files I own. Build `<item from section 13>` and run `npm test` and `npm run build`."
