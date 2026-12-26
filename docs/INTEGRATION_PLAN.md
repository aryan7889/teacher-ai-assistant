# Integration plan

In what order the parts are joined, how each join is checked, and how the two of us keep from breaking each other's work. Tasks and owners are in [TEAM_WORK_DISTRIBUTION.md](../TEAM_WORK_DISTRIBUTION.md).

## 1. What depends on what

```text
Record ─► Upload ─► Transcribe ─► Choose speaker ─► Split and score ─► Approve   (built, practice mode)
                                                                         │
                            School message ─► Approve ──┐                ▼
                                                        ├──────► Memory and priority
                          Teacher answers a question ───┘                │
                                                                         ▼
                                          Parent calls in, PIN ───► Call list
                                                                         │
                                                                         ▼
                                                     Brief ─► Call ─► Result ─► Report
```

| Can start now, with sample data | Needs first |
| --- | --- |
| Real recording test, both agents, one real test call | Sarvam key only |
| Tables, priority, call list, brief | Nothing |
| `startCall` with the `mock` engine, PIN rules, reading a transcript with stand-in replies | Nothing |
| Every screen, using the shapes in [API_CONTRACTS.md](API_CONTRACTS.md) | Nothing |
| Hosting test with today's app | Nothing |

| Must wait | For |
| --- | --- |
| Final `voice_agents` engine and the proxy | Phase 0 call test, D5 |
| Parent Phone API | D1, `db.ts` |
| Answering a call from the call list | Merges 1 to 5 and 8 below |
| Marking items delivered | `finishCall` |
| Report with real data | `finishCall` |
| PIN login with real parents | `db.ts` |

**Not being blocked:** the user of a function writes against its signature in [ARCHITECTURE.md](ARCHITECTURE.md#functions-that-cross-an-owner-boundary) with a stand-in in their own folder, and removes the stand-in when the real one is merged.

## 2. Merge order

One small pull request per row. Rows in the same phase without a "Needs" can merge in any order.

| No. | Merge | Owner | Needs | Phase |
| --- | --- | --- | --- | --- |
| 1 | These four documents | shresthachawla13 | Approval by aryan7889 | 0 |
| 2 | `db.ts`, migration, seed parents, `calls/types.ts` | aryan7889 | 1 | 1 |
| 3 | Password check: exempt parent routes, protect new teacher pages | aryan7889 | 1 | 1 |
| 4 | `priority.ts`, `queue.ts`, `brief.ts` and tests | aryan7889 | 2 | 1 |
| 5 | `startCall` and the `mock` engine | shresthachawla13 | 1 | 1 |
| 6 | Approving notes fills the call list; student API and page | aryan7889 | 4 | 2 |
| 7 | Fixes from the real recording test | shresthachawla13 | Phase 0 | 2 |
| 8 | `finishCall`, stuck calls, queue API and Call list screen | aryan7889 | 4 | 3 |
| 9 | Ringing, answer, complete, `results.ts`, Parent Phone, all on `mock` | shresthachawla13 | 3, 5, 8, D1 | 3 |
| 10 | `voice_agents` engine and guarded proxy | shresthachawla13 | 9, D5 | 3 |
| 11 | Report API and screen | shresthachawla13 | 9 | 3 |
| 12 | `dictate` | shresthachawla13 | None | 4 |
| 13 | School messages, API and screen | aryan7889 | 4. The Speak button needs 12 | 4 |
| 14 | PIN login, incoming calls, parent questions | shresthachawla13 | 9 | 4 |
| 15 | Home | aryan7889 | 11 | 4 |
| 16 | Second language, error states, README | Both | All | 5 |

**Merge 3 before merge 9.** Otherwise every parent request gets a 401 from the teacher password.

## 3. Checkpoints

Both members run the checkpoint together on `main`, in practice mode unless it says otherwise. **The next phase starts only when it passes.** If it fails, the owner of the failing part fixes that first.

| After | Do this | Pass when |
| --- | --- | --- |
| **Phase 0** | Real Sarvam: transcribe the script in spec 12, and start one browser call with a test variable | All five students get the right note, and you hear the agent say the variable |
| **Phase 1** | Run the tests on a new `data` folder, and again on one made before merge 2 | Call list tests pass on both |
| **Phase 2** | Real Sarvam: record, choose the speaker, fix a name, approve. Approve again | Notes reach the student page. One waiting call per parent, and no duplicates. An unclear name cannot be approved |
| **Phase 3** | Start calls, answer as Kabir's parent, finish. Then let one ring out, and close the page during another | Kabir rings first, the reply is in the report, and no call stays stuck |
| **Phase 4** | Give Kabir feedback and a fee message. Then log in as Kabir's parent before the call goes out | One call with two items, and it leaves the list afterwards |
| **Phase 5** | The whole two-minute demo on the online app, on a phone | Works twice in a row, and a backup video is saved |

## 4. Changing an agreed interface

**Nobody silently changes an agreed interface.** This covers endpoints, the shared functions and types, tables, status names and `.env` names.

1. Tell the other member in the group chat: what changes, why, and what breaks.
2. Wait for a yes. If there is no answer and you are stuck, keep the old shape working and add the new one beside it.
3. Change the document, the code and the tests in **one** pull request. The other member reviews it.

Adding an optional field needs only a message.

## 5. When something happens

| Situation | Do this |
| --- | --- |
| You need the other's API or function | Use its documented shape with sample data. Ask if a field is missing; do not add it yourself |
| You need a table or column | Ask aryan7889. Every change to `db.ts` includes a migration |
| You need a package | Tell aryan7889 its name and why. They add it, so `package-lock.json` changes in one place |
| You need a new `.env` setting | The same, so `.env.example` stays complete |
| Something breaks after a merge | Report the steps, what you expected and what happened. The owner of the failing file fixes it. If the demo flow is broken for more than 30 minutes, revert the merge |
| You are blocked | Say so at once, set the row to BLOCKED and name the cause. Take your next unblocked row |
| You finish a module | Open a pull request with what was built and how to check it. Set the row to IN REVIEW, then COMPLETED once merged and checked |
| Both need the same file | Its owner edits it. The other describes the change |

**Daily message:** what I merged, what is next, what is blocking me.

## 6. Test data and credits

- Practice mode is the default. Tests never use the network or spend credits.
- Every student, parent and phone number is invented. The repo is public.
- Only shresthachawla13 runs real Sarvam tests, so one person watches the credits. Announce it in the chat first.
- Save real replies from invented data as fixtures and reuse them.
