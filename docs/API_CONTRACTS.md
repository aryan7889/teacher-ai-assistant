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
| **Public** | No check beforehand | As listed |

**Not true yet:** today the teacher password covers all of `/api`. Parent and Public routes work only after `src/proxy.ts` exempts them, and each one must check its own token first.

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
| [`GET /api/students/{id}`](#get-apistudentsid) | Teacher | Agreed | aryan7889 | Student |
| [`GET /api/queue`](#get-apiqueue) | Teacher | Built | aryan7889 | Call list |
| [`POST /api/queue/start`](#post-apiqueuestart) | Teacher | Built | aryan7889 | Call list |
| [`POST /api/messages`](#post-apimessages) | Teacher | Built | aryan7889 | School message |
| [`POST /api/messages/{id}/approve`](#post-apimessagesidapprove) | Teacher | Built | aryan7889 | School message |
| [`POST /api/messages/dictate`](#post-apimessagesdictate) | Teacher | Built | aryan7889 | School message |
| [`GET /api/calls/ringing`](#get-apicallsringing) | Pending D1 | Pending D1 | shresthachawla13 | Parent Phone |
| [`POST /api/calls/{id}/answer`](#post-apicallsidanswer) | Pending D1 | Pending D1 | shresthachawla13 | Parent Phone |
| [`POST /api/calls/{id}/complete`](#post-apicallsidcomplete) | Parent | Pending D3 | shresthachawla13 | Parent Phone |
| [`POST /api/parent/login`](#post-apiparentlogin) | Public | Pending D4 | shresthachawla13 | Parent Phone |
| [`/api/sarvam/...`](#apisarvam) | Parent | Pending D5 | shresthachawla13 | Voice Agents package |
| [`GET /api/report`](#get-apireport) | Teacher | Agreed | shresthachawla13 | Report, Home |
| [`POST /api/questions/{id}/answer`](#post-apiquestionsidanswer) | Teacher | Agreed | shresthachawla13 | Report |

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
- **Request:** `{ name: string; phone: string; language: "en-IN" | "hi-IN"; sameParent?: boolean }`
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
    guardian: { name: string; language: string };   // never the phone or PIN
    timeline: (
      | { kind: "note"; at: string; note: Note }                               // approved only
      | { kind: "call"; at: string; summary: string; replyType: ReplyType }    // shown as "Parent said"
    )[];                                            // newest first
  }
  ```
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
- **Response:** `{ text: string }`. The teacher can edit it. Nothing is saved.
- **Errors:** 400 empty, 413 too long, 415, 422 no speech heard, 502 Sarvam failed.

### GET /api/report
- **Response:**
  ```ts
  {
    reached: number; notReached: number; waiting: number;
    needsYou: {
      callId: number | null;                // null for a "Handle personally" note
      guardianName: string | null; students: string[]; reason: string;
      questions: { id: number; text: string }[];
    }[];
    replies: { callId: number; guardianName: string; students: string[]; summary: string; replyType: ReplyType; at: string }[];
  }
  ```
- Home already shows "3 need you today", from `listNeedsYou()` in `src/lib/home/home.ts`. **Use that function for `needsYou` in the report too**, so both show the same number. It returns the fields above, plus `kind`, `id`, `phone` and `recordingId`.
- It holds serious notes, calls that ended as `needs_teacher` or `no_answer`, and calls with an open question, until the teacher marks them as handled.

### POST /api/handled
- Built, by aryan7889. **Request:** `{ kind: "note" | "call"; id: number; handled: boolean }`. `false` takes it back.
- **Response:** `{}`. **Errors:** 400, 404.

### POST /api/questions/{id}/answer
- **Request:** `{ answer: string }`
- **Response:** `{ id, text, answer, status: "answered" }`. The answer joins that parent's next call.
- **Errors:** 400 empty, 404, 409 already answered.

## 5. Pending: parent side

The shapes below are proposals. **Parent Phone uses sample data until D1 is settled.**

### GET /api/calls/ringing
- **Request:** `?guardian_id=` in the spec. See D1.
- **Response:** `{ callJobId: number } | null`. It must never include a child's name or the brief. Poll every 2 seconds.

### POST /api/calls/{id}/answer
- **Response:** `{ sessionToken: string; engine: "mock" | "voice_agents" | "turn_based"; agent: AgentSettings }`
  ```ts
  type AgentSettings = {
    orgId: string; workspaceId: string; appId: string;
    language: string;
    variables: { guardian_name: string; call_brief: string };
  };
  ```
- **Errors:** 404, 409 if it is no longer ringing or was already answered.

### POST /api/calls/{id}/complete
- **Request:** `{ transcript: { role: string; content: string }[] }`. An empty list is allowed and means nothing was delivered.
- **Response:** Pending D3.
- **Errors:** 401. Sending it twice must not process the call twice.

### POST /api/parent/login
- **Request:** `{ phone: string; pin: string }`
- **Response:** the same shape as `answer`, plus `callJobId`, for an incoming call. Only that parent's own brief.
- **Errors:** 401 with one identical message for a wrong number and a wrong PIN. Locked for 15 minutes after five wrong tries: D4.

### /api/sarvam/...
- The guarded proxy for the Voice Agents package (spec 9.1). It allows only the one request that gets the signed call address, and only with a valid session token.
- **Request, sent by the package:** `GET /api/sarvam/orgs/{org}/workspaces/{workspace}/apps/{app}/url?interaction_type=call`. The three ids must be ours.
- **Passed on to:** the same path under `https://apps.sarvam.ai/api/app-runtime/`, with the key in an `X-API-Key` header.
- **Response:** `{ url, reference_id }`, unchanged. The browser then connects straight to `url`, so call audio does not pass through our server.
- **Errors:** 401 without a valid token. Any other path or method is refused. Sarvam's own errors keep their status.
- **Source (D5):** `@sarvam/voice-agents-sdk` 0.0.42, `dist/modules/socket-manager.js`. Confirmed by real calls on Dec 26. Working example: `scripts/try-voice-agent/server.mjs`.
- **Learned from the real calls:**
  - Voice Agents needs its own key, from Settings, API Key in its dashboard. The key for speech and chat is refused with 401.
  - `initial_language_name` is `"English"` or `"Hindi"`, not `en-IN` or `hi-IN`.
  - "App not found for the interaction type" (404) also means that the agent has no committed version.
  - The greeting arrives as sound without a caption, so it is missing from `transcript` in `complete`.
  - The dashboard stores the greeting once per language. After changing it, regenerate the translations and commit.

## 6. Pending decisions

The decider writes the outcome here and updates the endpoint in the same pull request.

| No. | Question | Recommendation | Decides | Needed by |
| --- | --- | --- | --- | --- |
| D1 | How does Parent Phone prove which parent it is? The spec sends only `guardian_id`, so anyone could try numbers, answer another family's call and read the brief | Pair the phone once with number and PIN, then use that token for `ringing` and `answer` instead of `guardian_id` | shresthachawla13, agreed with aryan7889 | Before the Parent Phone API |
| D2 | What does `queue/start` return outside calling hours, or with 3 calls active? | `200 { started: [], reason: "outside_hours" \| "busy" }`, as neither is a mistake by the teacher. **Settled Dec 26 as recommended** | aryan7889 | Settled |
| D3 | What does `complete` return? | `204` with no body. The parent does not need the scoring result | shresthachawla13 | Phase 1 |
| D4 | Does a locked PIN give its own error? | The same 401 as a wrong PIN, with a message that says to wait 15 minutes if it keeps failing. Shows a stranger nothing | shresthachawla13 | Phase 4 |
| D5 | Path and upstream address for the signed call address | **Settled**, see [/api/sarvam](#apisarvam) | shresthachawla13 | Phase 0 |
| D6 | Endpoint for the translation preview, which the spec shows on a screen but not in its API | `POST /api/messages/translate`, `{ text, language }` to `{ text }`, Teacher access | shresthachawla13 | Phase 4, if not cut |
