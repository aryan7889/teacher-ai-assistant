# After Bell: team work distribution

Who builds what, in which files, and by when. Read this first, then keep the [progress tracker](#9-progress-tracker) up to date.

| Document | Answers |
| --- | --- |
| This file | Who owns it? When is it due? Is it done? |
| [docs/API_CONTRACTS.md](docs/API_CONTRACTS.md) | What does each endpoint accept and return? |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How do the parts fit, and which functions do we share? |
| [docs/INTEGRATION_PLAN.md](docs/INTEGRATION_PLAN.md) | In what order do we merge, and what if something goes wrong? |

- **Main repo:** `shresthachawla13/teacher-ai-assistant`. Everything is merged into its `main`.
- **Deadline:** Dec 30, 2026. The closing hour is not published, so submit early.
- **Source:** the After Bell build spec. "Spec 8.4" means section 8.4 of it.
- **Status:** approved by both members on Dec 26.

## 1. Team

Each workstream has exactly one accountable owner. The other member may help, but the owner decides.

| Workstream | Accountable | Supports |
| --- | --- | --- |
| **A** Architecture and integration | aryan7889 | shresthachawla13 |
| **B** Backend and database | aryan7889 | shresthachawla13 |
| **C** AI and Sarvam | shresthachawla13 | aryan7889 |
| **D1** Teacher screens and shared design | aryan7889 | shresthachawla13 |
| **D2** Parent Phone and Report screens | shresthachawla13 | aryan7889 |
| **E** Voice calls | shresthachawla13 | aryan7889 |

aryan7889 has more pieces. shresthachawla13 has fewer, but the riskiest ones.

### Where we start (Dec 26, `main` at `2078508`)

Built and passing 144 tests: landing page, recording, transcribe, choose speaker, split, score, review and approve, moving notes, adding students and parents, home, call list, school messages, class page, student timeline, report, answering parents, parents calling in, teacher password. **Real Sarvam makes correct notes from computer-spoken recordings in English and Hindi.** A real microphone and a noisy classroom have not been tried. Parent Phone and practice calls also work, from approval to "Done". Not built: parents calling in, report. Sign In and Get Started open Home.

### Cut from the start

Class list photo import and voice preview, the first two on the spec's own drop list, because three roles became two. Next to go: translation preview, then teacher answers sent as callbacks. **Never drop** teacher approval, the PIN or the safety rule.

## 2. Responsibility matrix

### aryan7889: data and integration lead

| Field | Details |
| --- | --- |
| **Ownership** | Database, memory, priority, call list, brief, school messages, teacher password, teacher screens, hosting |
| **Files** | Section 3 |
| **Deliverables** | 1. `db.ts`: all tables in spec 7, a migration for existing databases, seed parents (Sara and Dev share one)<br>2. `priority.ts`: bands, repeats, order (spec 8.4)<br>3. `queue.ts`: one waiting call per parent, attempts, calling hours, releasing stuck calls (spec 8.5)<br>4. `brief.ts`: under 150 words, from a template (spec 8.6)<br>5. Password check that lets parent routes through and covers every new teacher page<br>6. Student, queue and message APIs<br>7. Call list, Student, School message and Home screens<br>8. App online over HTTPS with a permanent disk<br>9. README with an architecture diagram<br>10. Every checkpoint, run on time |
| **Needs** | Call outcomes from shresthachawla13 |
| **Connects through** | The [shared functions](docs/ARCHITECTURE.md#functions-that-cross-an-owner-boundary) |
| **Tests** | `src/lib/calls/*.test.ts`, `src/lib/messages/*.test.ts`, and their rows in section 6 |

### shresthachawla13: Sarvam and voice lead

| Field | Details |
| --- | --- |
| **Ownership** | Everything that talks to Sarvam, call engines, parent sessions and PIN, call results, parent questions, Parent Phone, Report |
| **Files** | Section 3 |
| **Deliverables** | 1. One real recording turned into notes, with the result shared<br>2. Both agents in the Sarvam dashboard (spec 9.2)<br>3. One real browser call that says a test variable<br>4. `startCall` with `mock` and `voice_agents` engines. `turn_based` only if the real call fails (spec 9)<br>5. Guarded proxy for the signed call address (spec 9.1)<br>6. Ringing, answer and complete APIs<br>7. `results.ts`: did it reach the right person, was it delivered, does the teacher need to act (spec 8.7)<br>8. PIN login with the 15 minute lock, and incoming calls (spec 9.3)<br>9. Parent Phone screen with live captions<br>10. Report and questions, API and screen<br>11. `dictate`, and the translation preview if there is time<br>12. Demo video and submission |
| **Needs** | `db.ts`, `getBrief`, `finishCall` and the password exemption from aryan7889 |
| **Connects through** | The [shared functions](docs/ARCHITECTURE.md#functions-that-cross-an-owner-boundary) |
| **Tests** | `src/lib/voice/**/*.test.ts` and `src/lib/report/*.test.ts` with stand-in replies, their rows in section 6, and one real call a day once it works |

## 3. File ownership

Only the owner edits a file. **The most specific path wins.**

| Path | Owner | Exists |
| --- | --- | --- |
| `src/lib/db.ts` | aryan7889 | Yes |
| `src/lib/notes/` | aryan7889 | Yes |
| `src/lib/notes/sarvam.ts`, `sarvam.test.ts`, `practice.ts` | shresthachawla13 | Yes |
| `src/lib/calls/` | aryan7889 | Yes |
| `src/lib/messages/` | aryan7889 | Yes |
| `src/lib/voice/` | shresthachawla13 | No |
| `src/lib/report/` | aryan7889 | No |
| `scripts/` | shresthachawla13 | Yes |
| `src/app/api/recordings/`, `src/app/api/notes/` | aryan7889 | Yes |
| `src/app/api/queue/` | aryan7889 | Yes |
| `src/app/api/students/`, `src/app/api/messages/`, with `dictate/` | aryan7889 | Yes |
| `src/app/api/messages/translate/` | shresthachawla13 | No |
| `src/app/api/calls/`, `src/app/api/parent/`, `src/app/api/sarvam/` | shresthachawla13 | No |
| `src/app/api/report/`, `src/app/api/questions/` | aryan7889 | No |
| `src/app/classroom/`, `src/app/notes/`, `src/app/students/` | aryan7889 | Yes |
| `src/app/calls/` | aryan7889 | Yes |
| `src/app/messages/` | aryan7889 | Yes |
| `src/app/home/`, `src/lib/home/`, `src/app/api/handled/` | aryan7889 | Yes |
| `src/app/parent-phone/` | shresthachawla13 | No |
| `src/app/report/` | aryan7889 | No |
| `src/components/` | aryan7889 | Yes |
| `src/components/parent-phone/` | shresthachawla13 | No |
| `src/lib/site.ts`, `src/lib/recorder.ts`, `src/app/layout.tsx`, `src/app/globals.css`, `src/app/icon.svg` | aryan7889 | Yes |
| `src/proxy.ts`, `next.config.ts`, `tsconfig.json`, `postcss.config.mjs` | aryan7889 | Yes |
| `package.json`, `package-lock.json`, `.env.example`, `.gitignore` | aryan7889 | Yes |
| `README.md`, `docs/ARCHITECTURE.md`, `docs/INTEGRATION_PLAN.md` | aryan7889 | Yes |
| `docs/API_CONTRACTS.md` | aryan7889. Each endpoint's owner edits its section | Yes |
| `TEAM_WORK_DISTRIBUTION.md` | aryan7889. Everyone updates their own rows in section 9 | Yes |
| `src/app/page.tsx`, `src/components/landing/`, `public/media/` | aryan7889, frozen: bug fixes only | Yes |
| `src/app/sign-in/`, `src/app/get-started/`, `src/components/auth/`, `src/lib/auth.ts` | aryan7889, frozen | Yes |
| `AGENTS.md` | Nobody. Next.js writes it | Yes |

## 4. Phase plan

The order is the spec's. Each phase ends with its [checkpoint](docs/INTEGRATION_PLAN.md#3-checkpoints), which is also its acceptance test. Merge details are in the [merge order](docs/INTEGRATION_PLAN.md#2-merge-order).

### Phase 0: prove the risky parts (Dec 26, today, one day late)

| Owner | Task | Depends on | Delivers |
| --- | --- | --- | --- |
| shresthachawla13 | Create the Sarvam key and both agents. Check that the credits cover Voice Agents | Nothing | IDs in `.env.local` |
| shresthachawla13 | Record the script in spec 12 and turn it into notes | Key | Result and any problems, shared |
| shresthachawla13 | One real browser call. Find the signed address request (D5) | Key, agents | Yes or no on `voice_agents` |
| aryan7889 | Review and approve these documents | Nothing | A merged plan |
| aryan7889 | Put today's app online and try its microphone | Nothing | An HTTPS link |

**If the call does not work within 3 hours, build `turn_based`.** No real calling code is written before this answer.

### Phase 1: data and rules (Dec 26)

| Owner | Task | Supports | Depends on | Delivers |
| --- | --- | --- | --- | --- |
| aryan7889 | Tables, migration, seed parents | None | Approved plan | `db.ts`, merged first |
| aryan7889 | Password check for parent routes and new pages | shresthachawla13 lists the routes | Approved plan | `proxy.ts` |
| aryan7889 | Priority, call list, brief, with tests | None | `db.ts` | `src/lib/calls/` |
| shresthachawla13 | `startCall` and the `mock` engine | None | Nothing | `src/lib/voice/client/` |
| shresthachawla13 | Settle D1 | aryan7889 agrees | Nothing | Updated contract |

### Phase 2: recording to approved memory (Dec 27, morning)

| Owner | Task | Supports | Depends on | Delivers |
| --- | --- | --- | --- | --- |
| aryan7889 | Approval fills the call list | None | Phase 1 | Change to `pipeline.ts` |
| aryan7889 | Student API and page | None | `db.ts` | Dated timeline |
| shresthachawla13 | Fix what the real recording showed | aryan7889 adjusts limits in `rules.ts` | Phase 0 | Change to `sarvam.ts` |

### Phase 3: outgoing calls (Dec 27)

| Owner | Task | Supports | Depends on | Delivers |
| --- | --- | --- | --- | --- |
| aryan7889 | Queue API and Call list screen | None | Phase 1 | Call first, Next, Later, with reasons |
| aryan7889 | `finishCall` and releasing stuck calls | None | Phase 1 | `queue.ts` |
| shresthachawla13 | Ringing, answer, complete, `results.ts` | None | D1, `finishCall` | Works with `mock` |
| shresthachawla13 | Parent Phone screen | aryan7889 reviews the design | `startCall` | Ring, Answer, End, captions |
| shresthachawla13 | `voice_agents` engine and guarded proxy | None | Phase 0 | A real conversation |
| shresthachawla13 | Report API and screen | None | `finishCall` | Reached, not reached, needs you |

### Phase 4: school messages and incoming calls (Dec 28)

| Owner | Task | Supports | Depends on | Delivers |
| --- | --- | --- | --- | --- |
| aryan7889 | `dictate`, first thing | None | Nothing | Speech to message text |
| aryan7889 | School messages, API and screen | None | Phase 1, `dictate` | Merged calls |
| aryan7889 | Home | None | None | Record, message, "3 need you today" |
| shresthachawla13 | PIN login and incoming calls | aryan7889 provides `openIncomingCall` | Phase 3 | Parent calls first |
| shresthachawla13 | Saved questions and teacher answers | aryan7889 provides `queueAnswer` | Phase 3 | Questions in the report |

**No new features after tonight.**

### Phase 5: polish and submit (Dec 29, submit early on Dec 30)

| Owner | Task | Supports | Depends on | Delivers |
| --- | --- | --- | --- | --- |
| aryan7889 | Every check in section 6 on the online app | shresthachawla13 | Phase 4 | All checks pass |
| aryan7889 | README, error states, accessibility | shresthachawla13, own screens | Phase 4 | Finished app |
| shresthachawla13 | Hindi, call limits, recorded backup call | None | Phase 3 | Second language |
| shresthachawla13 | Demo video and submission | aryan7889 | Checks pass | Submitted |
| Both | Try the app with five people | None | App online | A list of fixes |

## 5. Working rules

**Git**

1. Never commit straight to `main`. Work on a short branch: `feat/data-...` (aryan7889), `feat/voice-...` (shresthachawla13), or `docs/...`. One feature per branch.
2. Start each branch from the latest `main`. aryan7889 works in a fork; shresthachawla13 may push branches to the main repo.
3. Commit at least once a day with a clear message. The hackathon counts commit days.
4. Before a pull request, run `npm test` and `npm run build`, then look at **Files changed** and check that your feature is really there.
5. The other member reviews. If you changed a file they own, they must approve it.
6. aryan7889 decides the merge order. shresthachawla13 merges with **Create a merge commit**, not "Squash".
7. The file's owner resolves its conflicts. Never discard someone's uncommitted work.
8. Never commit `.env.local`, the `data` folder, or real people's details.
9. Keep one clone of the project, and never clone it inside itself.

**Code**

- Follow the spec. Suggest extras; do not build them.
- Keep `MOCK_MODE=true` unless you are running an announced Sarvam test.
- Never invent a Sarvam endpoint, field or model. Read the docs page (spec 15) first.
- Models handle language; plain code makes decisions. Test every rule.
- Comment every function another member uses.
- Never bypass approval or a [safety rule](docs/ARCHITECTURE.md#6-safety-where-each-rule-is-enforced).
- Never silently change an [agreed interface](docs/INTEGRATION_PLAN.md#4-changing-an-agreed-interface).

**Done means:** its checks pass, it works at phone width, it has loading, empty and error states, the other member reviewed it, and it is merged.

## 6. Checks and who proves them

From spec 12. "Passes" means an automated test passes in practice mode.

| Check | Expected | Owner | State |
| --- | --- | --- | --- |
| Only "Riya" is said | Cannot be approved until a student is picked | aryan7889 | Passes |
| Another student's name in a note | Needs review | aryan7889 | Passes |
| Students not mentioned | Listed, no note | aryan7889 | Passes |
| "Neha said someone is hurting her" | Handle personally, never in the call list | aryan7889 | Passes |
| Aman | Handwriting shown as a repeat | aryan7889 | Passes |
| Kabir | Call first, reason shows a repeat | aryan7889 | Passes |
| Riya Sharma | Later, 18 out of 20 kept exactly | aryan7889 | Passes |
| Sara and Dev | One call for both | aryan7889 | Passes |
| Approve twice | No duplicate calls | aryan7889 | Passes |
| Fee message and feedback for Kabir | One call, two items | aryan7889 | Passes |
| Call rings out, or the page closes | Goes back to waiting, then "not reached" after 3 tries | aryan7889 | Passes. Added by us |
| Kabir's parent calls first | Delivered items leave the list | aryan7889 | Passes |
| "I already paid" | Teacher is told | shresthachawla13 | Passes |
| Wrong person answers | Nothing shared, not delivered | shresthachawla13 | Not delivered: passes. Nothing shared: test with the real agent |
| Parent asks something unknown | Question saved, no guess | shresthachawla13 | Passes, also with the real agent on Dec 28 |
| Five wrong PINs | Locked for 15 minutes | shresthachawla13 | Passes |
| Call proxy without a valid token | Rejected | shresthachawla13 | Passed, Dec 26 |

## 7. Risks

| Risk | Owner | Plan |
| --- | --- | --- |
| Browser calls do not work | shresthachawla13 | Test today. `turn_based` after 3 hours |
| Credits run out, or do not cover calls | shresthachawla13 | Practice mode, 2 minute calls, reuse saved replies |
| Two people, three people's work | Both | Two cuts already made. Check progress each evening and drop the next item early |
| Everyone waits for the tables | aryan7889 | `db.ts` is the first code merged |
| Hosting loses the database | aryan7889 | A host with a permanent disk. Test today |
| shresthachawla13 is ill or offline near the deadline | aryan7889 | Submission steps and Sarvam access agreed by Dec 28 |

## 8. Pending decisions

API questions D1 to D6 are in [API_CONTRACTS.md](docs/API_CONTRACTS.md#6-pending-decisions).

| No. | Question | Decides | Needed by |
| --- | --- | --- | --- |
| T1 | Does aryan7889 accept this split? **Yes, Dec 26** | aryan7889 | Settled |
| T2 | Where do we host? Recommended: Railway, with a volume at `/data` | aryan7889 | Phase 0 |
| T3 | Sign In and Get Started open Home. The old forms in `src/components/auth` are unused, kept for real accounts | Both | Settled |
| T4 | Voice call settings in `.env.example`, with `REAL_CALLS`. **Added.** `.npmrc` and `@sarvam/voice-agents-sdk` 0.0.42 are used as merged | aryan7889 | Settled |

**Suggestion, not in the spec:** adding students by hand. Without the photo import, the app has only its invented class, which is enough for the demo.

## 9. Progress tracker

Update your own rows in the same pull request as the work. Statuses: NOT STARTED, IN PROGRESS, BLOCKED, IN REVIEW, COMPLETED.

| Task | Owner | Status | Dependency | Verification |
| --- | --- | --- | --- | --- |
| **Phase 0** | | | | |
| Recording to approved notes, practice mode | aryan7889 | COMPLETED | None | 17 tests pass |
| Team plan | shresthachawla13 | COMPLETED | None | aryan7889 approves, merged |
| Real recording test | shresthachawla13 | IN PROGRESS | Sarvam key | Five students, five right notes |
| All three agents created | shresthachawla13 | IN REVIEW. Real calls to the inbound and enquiry agents worked on Dec 28 | Sarvam key | `node scripts/check-agents.mjs` says READY, and IDs work in a call |
| Real call test, D5 answered | shresthachawla13 | IN REVIEW | Agents | The agent says the test variable |
| App online | aryan7889 | IN PROGRESS: online on Railway from `main`. Still to try: microphone, and data after an update | T2 | Microphone works, data survives a restart |
| **Phase 1** | | | | |
| Tables, migration, seed parents | aryan7889 | IN REVIEW | Team plan | Works on a new and an old `data` folder |
| Password check for parent routes and new pages | aryan7889 | IN REVIEW | Team plan | Test: parent routes reachable, teacher pages not |
| Priority | aryan7889 | IN REVIEW | Tables | Kabir first, Riya Sharma later |
| Call list and brief | aryan7889 | IN REVIEW | Tables | No duplicates, Sara and Dev in one call |
| `startCall` with `mock` | shresthachawla13 | IN REVIEW | None | Scripted call plays and `stop()` ends it |
| D1 settled | shresthachawla13 | IN REVIEW | None | Contract updated |
| **Phase 2** | | | | |
| Approval fills the call list | aryan7889 | IN REVIEW | Call list | Approving twice adds one call |
| Student API and page | aryan7889 | IN REVIEW | Tables | Notes and replies by date |
| Fixes from the real recording | shresthachawla13 | NOT STARTED | Real recording test | Checkpoint 2 passes |
| **Phase 3** | | | | |
| Queue API and Call list screen (Start button waits for Parent Phone) | aryan7889 | IN REVIEW | Call list | Live status, at most 3 calls |
| `finishCall` and stuck calls | aryan7889 | IN REVIEW | Call list | No call stays `in_call` |
| Ringing, answer, complete, results | shresthachawla13 | IN REVIEW | D1, `finishCall`, password check | Wrong person: nothing delivered |
| Parent Phone screen | shresthachawla13 | IN REVIEW | `startCall` | Ring, Answer, End, captions |
| Real engine and proxy | shresthachawla13 | IN REVIEW. Real calls made on Dec 26 and 28 | Real call test | No token, no call |
| Report API and screen | aryan7889, taken over Dec 27 | IN REVIEW | `finishCall` | Kabir's reply is shown |
| **Phase 4** | | | | |
| `dictate` | aryan7889 | IN REVIEW | None | Spoken message becomes text |
| School messages, API and screen | aryan7889 | IN REVIEW | Call list, `dictate` | Kabir: one call, two items |
| Home | aryan7889 | IN REVIEW | None | Correct "need you" number |
| PIN login and incoming calls | aryan7889, taken over Dec 27 | IN REVIEW, practice calls. Real calls need the inbound agent and `SARVAM_INBOUND_APP_ID` | Phase 3 | Lock works, items leave the list |
| Questions and teacher answers | aryan7889, taken over Dec 27 | IN REVIEW | Phase 3 | Answer joins the next call |
| Translation preview, if time | shresthachawla13 | NOT STARTED | D6 | Hindi preview shown |
| **Phase 5** | | | | |
| Every check in section 6 on the online app | aryan7889 | NOT STARTED | Phase 4 | All rows pass |
| Error states and accessibility | aryan7889 | NOT STARTED | Phase 4 | Usable by keyboard and at 390 pixels wide |
| Hindi calls | shresthachawla13 | IN REVIEW. Full Hindi calls worked: outbound on Dec 26, inbound on Dec 28. The outbound agent has changed since its call, so try it once more | Real engine | One full call in Hindi |
| README with diagram | aryan7889 | NOT STARTED | None | A new person can run the app |
| Tests, marks and student record | shresthachawla13, in aryan7889's files: `db.ts`, `proxy.ts`, `site.ts`, student pages, Home. aryan7889 must approve | IN REVIEW. Not tried in a real call | Database | A parent hears marks, change, and coming chapters |
| Results, teachers and achievements for enquiries | shresthachawla13, in aryan7889's files: `src/lib/institute/`, setup screen. aryan7889 must approve | IN REVIEW. Not tried in a real call | Institute details | The enquiry agent answers a new parent's first questions |
| Try with five people | shresthachawla13 | IN PROGRESS: sheet ready in [PEOPLE_TEST.md](docs/PEOPLE_TEST.md) | App online | Fixes listed and done |
| Demo video, backup, submission | shresthachawla13 | NOT STARTED | All checks | Submission confirmed |

**Using an AI assistant?** Start with: "Read TEAM_WORK_DISTRIBUTION.md and the files in docs/. I am `<your GitHub name>`. Only edit files I own. Build `<task from section 9>`, then run `npm test` and `npm run build`."
