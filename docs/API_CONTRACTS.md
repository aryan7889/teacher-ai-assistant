# API contracts

What each endpoint accepts and returns, so screens and server code can be built at the same time. Owners and file paths are in [TEAM_WORK_DISTRIBUTION.md](../TEAM_WORK_DISTRIBUTION.md). "Spec 8.4" means section 8.4 of the After Bell build spec.

| Label | Meaning | May I build on it? |
| --- | --- | --- |
| **Built** | Copied from the code | Yes |
| **Agreed** | Follows the spec. Field names are ours | Yes, once both members have approved this file |
| **Pending** | Waits for a decision in [section 6](#6-pending-decisions) | Only behind sample data |

Changing anything here follows the [change rule](INTEGRATION_PLAN.md#4-changing-an-agreed-interface).

## 1. Rules for every endpoint

- JSON in and out, with `camelCase` names. Times are ISO 8601 text in UTC.
- Errors from a route are `{ "error": "Message for the user" }`.
- Errors from the password check in `src/proxy.ts` are **plain text**, not JSON. Screens must handle both.

| Access | How it works | Errors |
| --- | --- | --- |
| **Teacher** | HTTP Basic with `TEACHER_PASSWORD`. Optional only in practice mode | 401 wrong password, 403 request from another site, 503 no password set while practice mode is off |
| **Parent** | `Authorization: Bearer <sessionToken>`. A token works for one call only. The database stores only its hash | 401 missing, wrong or expired token |
| **Paired phone** | `Authorization: Bearer <phoneToken>`, from [`POST /api/parent/pair`](#post-apiparentpair). Says which parent it is | 401 missing, wrong or expired token, or the PIN was changed |
| **Enquiry** | `Authorization: Bearer <sessionToken>` from [`POST /api/enquiry/start`](#post-apienquirystart). Works for that one enquiry only, never for a parent's call | 401 missing, wrong or expired token |
| **Public** | No check beforehand | As listed |

`src/proxy.ts` lets `/api/parent/*`, `/api/calls/*`, `/api/sarvam/*` and `/api/enquiry/*` past the teacher password, so **each route there must check its own token or PIN first**. Only `enquiry/start` has neither, so it has daily limits. Teacher routes about enquiries belong under `/api/enquiries/`, which needs the password. Requests from other sites are still refused.

## 2. Summary

| Endpoint | Access | State | Server owner | Used by |
| --- | --- | --- | --- | --- |
| [`POST /api/recordings`](#post-apirecordings) | Teacher | Built | aryan7889 | Recording |
| [`GET /api/recordings/{id}`](#get-apirecordingsid) | Teacher | Built | aryan7889 | Review |
| [`POST /api/recordings/{id}/speaker`](#post-apirecordingsidspeaker) | Teacher | Built | aryan7889 | Review |
| [`POST /api/recordings/{id}/approve`](#post-apirecordingsidapprove) | Teacher | Built | aryan7889 | Review |
| [`POST /api/recordings/{id}/retry`](#post-apirecordingsidretry) | Teacher | Built, not in the spec | aryan7889 | Review |
| [`PATCH /api/notes/{id}`](#patch-apinotesid) | Teacher | Built | aryan7889 | Review |
| [`POST /api/students`](#post-apistudents) | Teacher | Built | aryan7889 | Students |
| [`PUT`, `DELETE /api/students/{id}/parent`](#put-apistudentsidparent) | Teacher | Built | aryan7889 | Students, Review |
| [`POST /api/students/{id}/parent/pin`](#post-apistudentsidparentpin) | Teacher | Built | aryan7889 | Students |
| [`GET /api/students`](#get-apistudents) | Teacher | Built | aryan7889 | Students, School message |
| [`GET /api/students/{id}`](#get-apistudentsid) | Teacher | Built | aryan7889 | Student |
| [`GET /api/queue`](#get-apiqueue) | Teacher | Built | aryan7889 | Call list |
| [`POST /api/queue/start`](#post-apiqueuestart) | Teacher | Built | aryan7889 | Call list |
| [`POST /api/messages`](#post-apimessages) | Teacher | Built | aryan7889 | School message |
| [`POST /api/messages/{id}/approve`](#post-apimessagesidapprove) | Teacher | Built | aryan7889 | School message |
| [`POST /api/messages/dictate`](#post-apimessagesdictate) | Teacher | Built | aryan7889 | School message |
| [`GET`, `POST /api/tests`; `PUT`, `DELETE /api/tests/{id}`](#get-apitests) | Teacher | Built | shresthachawla13, aryan7889 reviews | Tests and marks |
| [`GET`, `PUT /api/institute`](#get-apiinstitute) | Teacher | Built | aryan7889 | Institute details |
| [`POST /api/institute/approve`](#post-apiinstituteapprove) | Teacher | Built | aryan7889 | Institute details |
| [`POST /api/parent/pair`](#post-apiparentpair) | Public | Built, not in the spec | shresthachawla13 | Parent Phone |
| [`GET /api/calls/ringing`](#get-apicallsringing) | Paired phone | Built | shresthachawla13 | Parent Phone |
| [`POST /api/calls/{id}/answer`](#post-apicallsidanswer) | Paired phone | Built | shresthachawla13 | Parent Phone |
| [`POST /api/calls/{id}/complete`](#post-apicallsidcomplete) | Parent | Built | shresthachawla13 | Parent Phone |
| [`POST /api/parent/login`](#post-apiparentlogin) | Public | Built | aryan7889 | Parent Phone |
| [`POST /api/enquiry/start`](#post-apienquirystart) | Public | Built | aryan7889 | Enquiry page |
| [`POST /api/enquiry/{id}/complete`](#post-apienquiryidcomplete) | Enquiry | Built | aryan7889 | Enquiry page |
| [`POST /api/enquiries/{id}/handled`](#post-apienquiriesidhandled) | Teacher | Built | aryan7889 | Report |
| [`/api/sarvam/...`](#apisarvam) | Parent, Enquiry | Built | shresthachawla13 | Voice Agents package |
| [`GET /api/report`](#get-apireport) | Teacher | Built | aryan7889 | Report, Home |
| [`POST /api/questions/{id}/answer`](#post-apiquestionsidanswer) | Teacher | Built | aryan7889 | Report |
| [`POST /api/learned`; `PUT`, `DELETE /api/learned/{id}`](#post-apilearned) | Teacher | Built, not in the spec | aryan7889 | Report, Institute details |

`POST /api/students/import` is in the spec but is cut. The translation preview has no endpoint in the spec: see D6.

## 3. Built

All of these need Teacher access. `RecordingView` and its parts are defined in `src/lib/notes/types.ts`; that file is the contract.

### POST /api/recordings
- **Request:** the raw audio as the body, with `Content-Type` `audio/webm`, `audio/ogg` or `audio/mp4`. At most 100 MB.
- **Response:** `201 { id: number }`. Work continues in the background.
- **Errors:** 400 empty, 413 too large, 415 unsupported type.

### GET /api/recordings/{id}
- **Response:** `RecordingView`. Poll every 2 seconds while `status` is `transcribing` or `splitting`.
- **Errors:** 404.

### POST /api/recordings/{id}/speaker
- **Request:** `{ speaker: string }`, one of the values in `speakers`.
- **Response:** `RecordingView`.
- **Errors:** 409 if the recording is not waiting for this choice, does not exist, or has no such voice.

### POST /api/recordings/{id}/approve
- **Request:** none. Approves every clear note and leaves unclear and "Handle personally" notes behind.
- **Response:** `RecordingView`. Safe to repeat.
- **Errors:** 404.
- The approved notes join the call list in the same transaction.

### POST /api/recordings/{id}/retry
- **Response:** `RecordingView`.
- **Errors:** 409 if there is nothing to retry.

### PATCH /api/notes/{id}
- **Request:** at least one of `studentId: number`, `newStudent: { name: string; className: string }` (adds the student; `className` is empty for the teacher's own class; 409 if they already exist), `lines: number[]` (with a student: moves only these quotes, counted from 0, into a new note for them), `summary: string`, `strengths: string[]`, `improvements: string[]`, `textSure: true`, `removed: boolean`. Each text is at most 600 characters; each list has at most 10 items.
- **Response:** `RecordingView`, because one note can change what the others show. `null` for a seeded note that has no recording.
- **Errors:** 400, 404, 409 already approved, 502 Sarvam failed and nothing was saved.

## 4. Agreed: teacher side

Shared types. aryan7889 puts them in `src/lib/calls/types.ts`.

```ts
type Band = "first" | "next" | "later";
type CallStatus = "waiting" | "in_call" | "done" | "no_answer" | "needs_teacher" | "cancelled";
type ItemKind = "feedback" | "message" | "answer";
type ReplyType = "agreed" | "declined" | "already_done" | "asked_question" | "upset" | "unclear";
```

### POST /api/students
- **Request:** `{ name: string; className: string }`. `className` is empty for the teacher's own class.
- **Response:** `201 { id: number }`
- **Errors:** 400 without a name, 409 if the student already exists.

### PUT /api/students/{id}/parent
- Saves the student's parent, or corrects the one they have. A correction also shows for brothers and sisters.
- **Request:** `{ name: string; phone: string; language: Language; sameParent?: boolean }`
- **Response:** `{ name: string; pin: string | null }`. `pin` is set only for a new parent and can never be read again. Feedback approved in the last 7 days joins the call list.
- **Errors:** 400 for a name, number or language that isn't valid. 404. 409 `{ error, taken: { name, students } }` when the number is already saved; send it again with `sameParent: true` to link that parent.

### DELETE /api/students/{id}/parent
- Unlinks the parent from this student and takes the student out of their waiting call. **Errors:** 404, or 409 while the parent is on the phone.

### POST /api/students/{id}/parent/pin
- **Response:** `{ name: string; pin: string }`, a new PIN. The old one stops working and any lock ends. **Errors:** 404.

### GET /api/students
- **Response:** `Student[]`, as in `src/lib/notes/types.ts`: `{ id, name, rollNo, aliases, className, hasParent }`. `rollNo` is 0 when unknown, and `className` is null for the teacher's own class.

### GET /api/students/{id}
- **Response:**
  ```ts
  {
    student: Student;
    guardian: { name: string; language: string } | null;   // never the phone or PIN
    timeline: ({ kind: "note"; at: string; note: Note } | { kind: "test"; at: string; taken: TakenTest } | CallEntry)[];   // approved notes only, newest first
    record: TestRecord;   // tests taken, coming, and not marked yet
  }
  ```
- `CallEntry` is in `src/lib/students/timeline.ts`: `summary` and `replyType` (null when nobody answered), `delivered`, `topics`, `questions` and `conversation`. Topics and questions are only this student's, not a brother's or sister's.
- **Errors:** 404.

### GET /api/queue
- **Response:** in calling order (spec 8.4). Poll every 2 seconds.
  ```ts
  {
    calls: {
      id: number; guardianName: string; students: string[];
      band: Band; reason: string;           // "Forgot test, 2nd time this month"
      status: CallStatus; ringing: boolean;
      attempts: number; earliestAt: string | null;
      items: { kind: ItemKind; studentName: string }[];
    }[]
  }
  ```

### POST /api/queue/start
- **Request:** none.
- **Response:** `{ started: number[], reason?: "outside_hours" | "busy" }`, the ids of the calls now ringing. Never more than 3 active at once. `reason` is set only when calling hours or the limit of 3 stopped it. An empty `started` with no `reason` means nobody is due.

### POST /api/messages
- **Request:** `{ text: string; type: "fee" | "extra_class" | "general"; dueAt: string | null; studentIds: number[] }`
- **Response:** `201 { id, text, type, dueAt, studentIds, status: "draft" }`. Nothing is queued yet.
- **Errors:** 400 for empty text, more than 300 characters, no students, an unknown student or type, a date that has passed, or a text that names a child to another family.
- `dueAt` at midnight in India means that only a date was given. The brief then leaves out the time.

### DELETE /api/messages/{id}
- Deletes a draft. **Errors:** 409 once it is approved.

### POST /api/messages/{id}/approve
- **Response:** the message with `status: "approved"`. Joins waiting calls. Safe to repeat.
- **Errors:** 404.

### POST /api/messages/dictate
- **Request:** raw audio as the body, with the same types as `POST /api/recordings`. At most 30 seconds, which is Dictate's limit.
- **Response:** `{ text: string; sample: boolean }`. The teacher can edit it. Nothing is saved. `sample` is true in practice mode, where the text is not what was said.
- `?for=institute` and `?for=answer` only change that sample sentence.
- **Errors:** 400 empty, 413 too long, 415, 422 no speech heard, 502 Sarvam failed.

### GET /api/tests
- **Response:** `ClassTest[]`, as in `src/lib/marks/types.ts`, newest first. `POST` adds a test and answers 201. `PUT` and `DELETE /api/tests/{id}` change and delete one. All need the teacher password.
- **Request** for `POST` and `PUT`: `TestInput`: `{ name, subject, kind: "chapter" | "full", heldOn: "2027-01-04", startsAt: "15:00" | null, parts: { chapter, max }[], results: { studentId, marks: number[] | null }[] }`. Null marks mean absent. The screen sends it only after the teacher has read it back.
- **Errors:** 400 with the reason, for example marks above the full marks, marks for a coming test, or a student's name in the title. 404.
- `call_brief` ends with each child's test record. The app works out totals, percentages and changes, never a model.

### GET /api/institute
- **Response:** `Institute`, as in `src/lib/institute/types.ts`: `{ draft, approved, approvedAt, waiting }`. `draft` and `approved` are `InstituteDetails` or null. `waiting` means that the draft differs from the approved text.

### PUT /api/institute
- Saves a draft. The approved text stays in use.
- **Request:** `InstituteDetails`: `{ kind: "school" | "coaching", name, timings, courses, fees, scholarships, admission, results, teachers, achievements, other, neverSay }`, all text. A missing box counts as empty.
- **Response:** `Institute`. Line breaks become one line, with a semicolon where needed.
- **Errors:** 400 for more than 500 characters in a box, more than 600 words in total, or a missing required box: `name`, and for coaching also `courses` and `fees`. Text is never shortened.

### POST /api/institute/approve
- **Request:** the `InstituteDetails` that the owner has just read.
- **Response:** `Institute`. Safe to repeat.
- **Errors:** 400 if it isn't valid or names a student. 409 if the saved draft is a different text, or nothing is saved.

### GET /api/report
- **Response:**
  ```ts
  {
    reached: number; notReached: number;   // parents in the last 7 days, each by their latest call
    waiting: number;                       // parents waiting for a call, or on the phone
    needsYou: {
      callId: number | null;                // null for a "Handle personally" note
      guardianName: string | null; students: string[]; reason: string;
      questions: { id: number; text: string }[];
    }[];
    // Only parents who heard the message. readOn is the student whose timeline has the conversation.
    replies: { callId: number; guardianName: string; incoming: boolean; students: string[]; readOn: number | null; summary: string; replyType: ReplyType; at: string }[];
  }
  ```
- Home already shows "3 need you today", from `listNeedsYou()` in `src/lib/home/home.ts`. The report uses it for `needsYou` too, so both show the same number. It returns the fields above, plus `kind`, `id`, `phone` and `recordingId`.
- It holds serious notes, calls that ended as `needs_teacher` or `no_answer`, and calls with an open question, until the teacher marks them as handled.

### POST /api/handled
- Built, by aryan7889. **Request:** `{ kind: "note" | "call"; id: number; handled: boolean }`. `false` takes it back.
- **Response:** `{}`. **Errors:** 400, 404.

### POST /api/questions/{id}/answer
- **Request:** `{ answer: string; remember?: string }`. `remember` is the question as others would ask it. It saves the answer for everybody, with the rules of [`POST /api/learned`](#post-apilearned).
- **Response:** `{ id, text, answer, status: "answered" }`, with `remembered: { id, replaced }` when it was saved. The answer joins that parent's next call. If questions were the only reason the call needed the teacher, it is marked as handled.
- **Errors:** 400 empty, over 300 characters, or naming another family's child. 404. 409 already answered, or the parent has no child in the class any more.

### POST /api/learned
Learned answers: what the team replied to a general question, for everybody who asks it later, also people who are not parents.
- **Request:** `{ enquiryId: number; asked: string; question: string; answer: string }`. `asked` is the question exactly as it is in the enquiry.
- **Response:** `201 { id: number; replaced: string | null }`. `replaced` is the earlier wording, when the same question had an answer already.
- **Errors:** 400 empty, question over 200 or answer over 300 characters, naming a student or parent, a parent's phone number, or a word such as "tomorrow" that is soon wrong. 404 when that question isn't in the enquiry.
- `PUT /api/learned/{id}` takes `{ question, answer }`, and `DELETE` removes it. Both answer `{}`, or 404.
- **During a call:** the newest and most used ones, up to 400 words, are at the end of `institute_info`. The agent finds the right one itself, in any language.
- **After a call:** every open question is compared with all of them. Embeddings (`POST /v2/embeddings`, `embeddinggemma-2`) pick the nearest three, then `sarvam-prism` decides whether the answer really fits. Closeness alone would mix up the fees of Class 11 and Class 12. A match for a parent is answered as if the teacher had, in their next call. For an enquiry it is only shown to the team, who call back themselves.
- **Which questions are open:** the report of a call is checked again, question by question. One that was answered in the call, or that only the assistant asked, is dropped. Questions that need the same answer, such as 28 or 30 children in a batch, become one in general words.
- **Always left to the team:** questions about one child or family, and calls where the parent was upset or anything else needs the teacher. Also everything, when Sarvam can't be reached.

## 5. Parent side

Pairing, ringing, answering and completing a call are built, for practice calls.

### POST /api/parent/pair
- Done once on each phone, so that it can ring for one parent.
- **Request:** `{ phone: string; pin: string }`
- **Response:** `{ phoneToken: string; guardianName: string }`. Parent Phone keeps the token in the browser.
- **Errors:** the same as [`POST /api/parent/login`](#post-apiparentlogin). Both count wrong PINs together, so pairing is no way around the lock.
- **The token** holds the parent's id and an end date 30 days away, signed with that parent's `pin_hash` (HMAC-SHA256). It needs no new table, and a new PIN from the teacher unpairs every phone. It gives no access to a brief: only answering a ringing call does.

### GET /api/calls/ringing
- **Request:** nothing but the phone token. The `?guardian_id=` in the spec is not used (D1).
- **Response:** `{ callJobId: number } | null`. It must never include a child's name or the brief. Poll every 2 seconds.

### POST /api/calls/{id}/answer
- **Request:** nothing but the phone token. The call must be ringing for that parent.
- **Response:** `{ sessionToken: string; direction: "outgoing" | "incoming"; engine: "mock" | "voice_agents"; maxSeconds: number; agent: AgentSettings }`. Pass it all to `startCall`. `maxSeconds` is `MAX_CALL_SECONDS`. `engine` is `mock` in practice mode. `REAL_CALLS=true` makes it `voice_agents` while recordings stay in practice mode, only under `npm run dev`. `turn_based` was dropped because the Phase 0 call worked.
  ```ts
  type AgentSettings = {
    orgId: string; workspaceId: string; appId: string;
    language: LanguageName;   // "English", "Hindi", "Tamil"…
    greeting: string;   // what the assistant says first
    variables: { guardian_name: string; call_brief: string; institute_name: string; institute_info: string };
  };
  ```
- `institute_name` and `institute_info` hold only approved institute details, then the [learned answers](#post-apilearned). Until some are approved they are `your institute` and `No institute details have been approved.` Both agents in the Sarvam dashboard need all four variables. For a Hindi call, amounts also have their Hindi words, as in `28,000 rupees (अट्ठाईस हज़ार रुपये)`, because the agent misread digits in real calls.
- `call_brief` ends with a line for every child it has no feedback about, so that the agent doesn't make any up.
- **Errors:** 401, 404 if it is not this parent's call, 409 if it is no longer ringing or was already answered, 503 if practice mode is off and the agent ids are missing. The phone then keeps ringing.

### POST /api/calls/{id}/complete
- **Request:** `{ transcript: { role: string; content: string }[] }`. An empty list is allowed and means nothing was delivered.
- `role` is `bot` for the assistant. Anything else is the person on the phone.
- **Response:** `204`, at once. The result is worked out afterwards, within 20 seconds.
- **Errors:** 400, 401 without a valid token or when the call has already ended. Sending it twice does not process the call twice.
- If Sarvam cannot read the call, it goes to the teacher with the conversation, and nothing counts as delivered.

### POST /api/parent/login
- **Request:** `{ phone: string; pin: string }`
- A paired phone still asks for the PIN here, because this call shares the brief straight away.
- **Response:** the same shape as `answer`, plus `callJobId`, for an incoming call. Only that parent's own brief. The agent is `SARVAM_INBOUND_APP_ID`.
- If their phone is ringing, this call takes its place and that try is not counted.
- **Errors:** 409 while they are talking on a call we made. 429 after `MAX_INCOMING_PER_DAY` real calls. 503 when four calls are going on, or the agent isn't set up. 401 with one identical message for a wrong number and a wrong PIN. Locked for 15 minutes after five wrong tries.

### POST /api/enquiry/start
- For people who are not parents yet. There is no PIN, and no student or parent data is ever read for it.
- **Request:** `{ name: string; phone: string; language: Language }`. The name is letters only, at most 40 characters, because it reaches the agent.
- **Response:** `{ enquiryId: number; sessionToken; engine; maxSeconds; agent }`, the last four as in [`answer`](#post-apicallsidanswer). `call_brief` is always `New enquiry. No student information.` The agent is `SARVAM_ENQUIRY_APP_ID`.
- **Errors:** 400 for a name, number or language that isn't valid. 409 unless a coaching centre's details are approved. 429 after `MAX_ENQUIRIES_PER_DAY` in 24 hours, or `MAX_ENQUIRIES_PER_NUMBER` (2) from one number in which the caller spoke, with the same message for both. 503 when four calls are going on, counting parents, or the agent isn't set up.
- A parent's number is treated like any other, and nothing says that it is known.

### POST /api/enquiry/{id}/complete
- **Request:** as in [`calls/{id}/complete`](#post-apicallsidcomplete), with the same size limits.
- **Response:** `204`, once the conversation is saved. The enquiry becomes `new`, or `missed` if nobody spoke. It is read after the reply, which adds the summary, course, unanswered questions and warning. If that fails, the conversation stays, with a warning to read it.
- **Errors:** 400, 401 without a valid token or when the enquiry has already ended. An enquiry that never completes becomes `missed` after `MAX_CALL_SECONDS` and 30 seconds.

### POST /api/enquiries/{id}/handled
- Under `enquiries`, **not** `enquiry`, because everything under `/api/enquiry/` skips the teacher password.
- **Request:** `{ handled: boolean }`. `false` takes it back.
- **Response:** `{}`.
- **Errors:** 400, 401 without the teacher password, 404 when there is no such enquiry or they are still talking.
- The report reads the list itself, from `listToCallBack()` in `src/lib/enquiries/enquiries.ts`: warnings first, then unanswered questions, then newest. Home shows how many there are.

### /api/sarvam/...
- The guarded proxy for the Voice Agents package (spec 9.1). It allows only the one request that gets the signed call address, and only with a valid session token.
- **Request, sent by the package:** `GET /api/sarvam/orgs/{org}/workspaces/{workspace}/apps/{app}/url?interaction_type=call`. The three ids must be ours, and the app must be the one for this kind of call: an enquiry can't reach the agents for parents, nor the other way round.
- **Passed on to:** the same path under `https://apps.sarvam.ai/api/app-runtime/`, with the key in an `X-API-Key` header.
- **Response:** `{ url, reference_id }` only. The browser then connects straight to `url`, so call audio does not pass through our server.
- **Errors:** 401 without a valid token or once the call has ended. 404 for any other path, and in practice mode. 429 after 3 addresses for one call. 503 without `SARVAM_VOICE_API_KEY`. Sarvam's own errors keep their status, but not their text.
- **Source (D5):** `@sarvam/voice-agents-sdk` 0.0.42, `dist/modules/socket-manager.js`. Confirmed by real calls on Dec 26. Working example: `scripts/try-voice-agent/server.mjs`.
- **Learned from the real calls:**
  - Voice Agents needs its own key, from Settings, API Key in its dashboard. The key for speech and chat is refused with 401.
  - `initial_language_name` is a name such as `"English"` or `"Tamil"`, not a code such as `en-IN`. The languages and both forms are in `src/lib/languages.ts`. The package also accepts Punjabi and Odia, but the agent said fees wrongly in them.
  - "App not found for the interaction type" (404) also means that the agent has no committed version.
  - The greeting arrives as sound without a caption. So the app sends its own as `initial_bot_message`, shows it, and puts it first in `transcript`. The greeting in the dashboard is then not used.
  - An agent whose variable has another name, such as `Institute_info`, never gets the value, and no error says so.

## 6. Pending decisions

The decider writes the outcome here and updates the endpoint in the same pull request.

| No. | Question | Recommendation | Decides | Needed by |
| --- | --- | --- | --- | --- |
| D1 | How does Parent Phone prove which parent it is? The spec sends only `guardian_id`, so anyone could try numbers, answer another family's call and read the brief | Pair the phone once with number and PIN, then use that token for `ringing` and `answer` instead of `guardian_id`. **Settled Dec 26 as recommended**, see [pair](#post-apiparentpair). aryan7889 agrees by approving the pull request | shresthachawla13, agreed with aryan7889 | Settled |
| D2 | What does `queue/start` return outside calling hours, or with 3 calls active? | `200 { started: [], reason: "outside_hours" \| "busy" }`, as neither is a mistake by the teacher. **Settled Dec 26 as recommended** | aryan7889 | Settled |
| D3 | What does `complete` return? | `204` with no body. The parent does not need the scoring result. **Settled Dec 26 as recommended** | shresthachawla13 | Settled |
| D4 | Does a locked PIN give its own error? | The same 401 as a wrong PIN, with a message that says to wait 15 minutes if it keeps failing. Shows a stranger nothing. **Settled Dec 26 as recommended** | shresthachawla13 | Settled |
| D5 | Path and upstream address for the signed call address | **Settled**, see [/api/sarvam](#apisarvam) | shresthachawla13 | Phase 0 |
| D6 | Endpoint for the translation preview, which the spec shows on a screen but not in its API | `POST /api/messages/translate`, `{ text, language }` to `{ text }`, Teacher access | shresthachawla13 | Phase 4, if not cut |
