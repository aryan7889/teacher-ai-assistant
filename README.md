# After Bell

**Speak once. Parents get answers, new students get answers, and you get your evening back.**

## The problem

After class, a teacher becomes a call centre: one parent about a missed test, another about a fee, a third who couldn't be reached. At a coaching centre the phone also rings with new students who ask about fees and batches. So most parents hear nothing until the exam, and evening enquiries go unanswered.

## What it does

- **Speak once after class.** After Bell writes one note per student. The teacher checks and approves each one.
- **Parents are called,** most urgent first, one call per parent even with two children, in the parent's language: English, Hindi, Bengali, Gujarati, Kannada, Malayalam, Marathi, Tamil or Telugu. They can also call in with a PIN.
- **New students can ask about courses, timings and fees** without a PIN. The assistant uses only details the owner has approved.
- **It knows when to stop.** It is told never to guess or promise a discount. Unanswered questions, upset callers and possible danger go to a person, first in the report.

```mermaid
flowchart TD
    T["Teacher speaks feedback after class"] --> N["One note per student, names and safety checked"]
    O["Owner speaks institute details, types the fees"] --> D["Draft details"]
    N --> A{"A person approves"}
    D --> A
    A --> Q["Call list, most urgent first"]
    A --> I["Approved institute details"]
    Q --> P["Parent call: own child and institute details"]
    I --> P
    I --> E["Enquiry call: institute details only, no student data"]
    P --> R["Report: replies, questions, who needs you"]
    E --> L["Enquiry list: summary, warnings, whom to call back"]
    R -- "The teacher's answer joins the next call" --> Q
```

## How it uses Sarvam

| Product | Used for | Why |
| --- | --- | --- |
| Saaras v4, speech to text | Class recordings | Understands mixed Hindi and English, separates the voices, and is told the students' names |
| Dictate, speech to text | Speaking a school message or institute details | Short speech becomes text at once |
| Sarvam 105B, chat | Drafting notes, summarising calls, listing unanswered questions | Writes simple English from a mixed-language conversation |
| Sarvam Prism, decisions | Is it urgent? Is it a safety matter? Do the quotes support the note? Did the assistant over-promise? | Gives a score, so ordinary code can apply a fixed limit |
| EmbeddingGemma 2, embeddings | Finding questions the team has already answered, in other words or another language | Compares meaning. Prism then checks that the answer really fits |
| Voice Agents | Talking with parents and new students, in the browser | A live conversation in nine languages |

The models draft and score. **Ordinary code decides** who is called, what may be said and when a person must step in.

## Memory: RAG today, and what comes next

RAG (retrieval-augmented generation) means finding the right saved facts first, then letting the model speak from them.

**Working today: answers it has learned.** When the team answers a general question, they can save it for everybody. After each call, the questions that stayed open are matched against those answers:

```mermaid
flowchart LR
    Q["Open question, in any wording, English or Hindi"] --> E["EmbeddingGemma 2: the 3 closest saved answers"]
    E --> F{"Prism: does the answer really fit?"}
    F -- "Yes, 0.85 or more" --> U["Parent: the assistant says it in their next call. Enquiry: the team sees it, ready for the call back"]
    F -- "No, or unsure" --> T["The team answers, and can save it"]
    T --> S[("Learned answers and their vectors, in SQLite")]
    S --> E
```

Why two steps? In our test, "fee for Class 11" was 0.97 close to "fee for Class 12". Closeness alone would give the wrong fee, so a second check decides. The saved answers are only the team's own words, never a model's, and can't name a student or parent. The code is in [`src/lib/learned`](src/lib/learned).

During a call there is no search yet: the assistant gets the approved details and up to 400 words of learned answers when the call starts.

**Next, not built yet: Core Memory.** Parents ask hundreds of general questions, such as "What is the benefit of an Olympiad?" The plan is one checked library on Olympiads, JEE, NEET, boards and study habits, shared by every institute:

1. Search it during the call with the same two steps, so it can grow far beyond 400 words.
2. Keep general knowledge apart from facts about the institute, which still come only from approved details.
3. Before launch, test each institute with hundreds of real questions, and show the owner which ones their details can't answer.

## Try it in two minutes

Needs Node.js 22.18 or newer. No key is needed: practice mode uses a sample class and scripted calls, and spends no credits.

```bash
git clone https://github.com/shresthachawla13/teacher-ai-assistant.git
cd teacher-ai-assistant
npm install
npm run dev
```

Open http://localhost:3000. [docs/DEMO.md](docs/DEMO.md) walks through everything in three minutes. `npm test` checks the rules and never spends credits.

## Kept safe

- Nothing is said to anyone before a person approves it. Editing approved details changes nothing until they are approved again.
- An enquiry never gets student data, because the code never loads any. A parent's call gets only their own child's.
- Notes about danger or health can't be approved for a call. The teacher handles them personally.
- Keys stay on the server. A browser gets a token for one call only.
- Enquiries have daily limits, and every call has a time limit.

## Known limits

- Real parent and enquiry calls work online, but so far only the team has tried them. They need [three agents set up by hand](docs/SARVAM_AGENTS.md).
- Calls happen in the browser, not on the phone network. A parent opens `/parent-phone`, and a new student opens `/enquiry`.
- One institute and one teacher password per installation. Data is one SQLite file, so run one copy.
- The assistant can still say something wrong. The check after the call warns staff, but can't take it back.
- Calls work in nine languages, but the screens are in English. Punjabi and Odia are left out, because the assistant said fees wrongly in them.
- The greetings in the seven newest languages have not been checked by native speakers.

## Where things are

More in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/API_CONTRACTS.md](docs/API_CONTRACTS.md). Built with Next.js (App Router), TypeScript, Tailwind CSS 4, Motion and SQLite.

| Path | What lives there |
| --- | --- |
| `src/app` | Routes: `/`, `/home`, `/classroom`, `/notes/[id]`, `/students`, `/students/[id]`, `/report`, `/calls`, `/messages`, `/setup`, `/enquiry` (public), `/sign-in`, `/get-started` (both go to `/home`); design tokens in `globals.css` |
| `src/components/landing` | One file per landing page section |
| `src/lib/site.ts` | Product name, navigation links, routes |
| `src/lib/auth.ts` | `signIn` and `createAccount`, not used yet: put your auth provider here |
| `src/components/classroom` | The recording screen: teacher film, recorder controls, Start Recording button |
| `src/lib/recorder.ts` | Microphone recording, independent of React |
| `src/components/notes` | The review screen |
| `src/lib/notes/rules.ts` | Every decision about a note, in plain code |
| `src/lib/notes/pipeline.ts` | Recording to approved notes, step by step |
| `src/lib/notes/sarvam.ts` | The only file that talks to Sarvam; `practice.ts` stands in for it |
| `src/lib/db.ts` | The SQLite database, kept in `data/`: tables, migrations and the invented class |
| `src/lib/notes/store.ts` | Reads and writes students, recordings and notes |
| `src/lib/calls` | The call list: who is called first, one call per parent, and what the agent may say |
| `src/lib/learned` | Answers the team gave to general questions, and matching new questions to them |
| `src/lib/institute` | Institute details: draft, approval, and the text the assistant may use |
| `src/lib/enquiries` | Calls from new students, who have no PIN and get no student data |
| `src/components/calls` | The call list screen |
| `src/proxy.ts` | Teacher password |
| `public/media` | The looping classroom film (AV1 and H.264), the teacher's welcome and resting clips, and stills |

The film begins and ends at rest on the same frame, so a plain `<video loop>` has no visible jump. If you replace it, keep that property.

## Recording class feedback

**Start Recording** opens `/classroom`. The teacher records, pauses, stops, listens back and saves the audio file. Browsers only allow the microphone on `https` or `localhost`.

The teacher on that screen is two clips cut from the classroom film: `teacher-welcome` plays once and ends on the first frame of `teacher-listening`, which loops.

## Student notes

**Make Notes** turns a recording into one note per student:

1. Saaras v4 writes down the speech and separates the voices. The teacher confirms which voice is theirs.
2. Sarvam 105B drafts one note per student. Quotes are copied from the transcript by line number, never written by the model.
3. Prism scores each note for attention, safety and whether the quotes support it.
4. The teacher reviews. A name shared by two students, another child's name, or an unsupported claim blocks approval until it is fixed. Safety and health concerns are marked "Handle personally" and can never be approved for a call.

Approved notes appear in **Your class**. The class is invented and is created on first run. Their parents join the **Call list**, most urgent first. **Start Calls** rings the parent's page at `/parent-phone`.

### Practice mode and real recordings

Practice mode is on by default: the notes come from a sample class and no credits are spent. To use your own recordings, copy the settings file (PowerShell):

```powershell
Copy-Item .env.example .env.local
```

In `.env.local` set `MOCK_MODE=false`, `SARVAM_API_KEY` and `TEACHER_PASSWORD`, then restart the app. The browser asks for the password; the user name can be anything. Audio is deleted from this computer once it has been transcribed. To start over, stop the app and delete the `data` folder.

### Put it online

The app needs one server with a permanent disk, not serverless hosting. The `Dockerfile` has everything else.

1. Create a service from this repository. The host finds the `Dockerfile` by itself.
2. Add a permanent disk (a volume) at `/data`. Without it, every update deletes all data.
3. Set `TEACHER_PASSWORD`. Until then the teacher pages stay closed. For the demo, also set `IGNORE_CALL_HOURS=true`.
4. Run only one copy, because the data is one file.
5. For real calls and recordings, set `MOCK_MODE=false`, both Sarvam keys, and the organisation, workspace and three agent ids ([how to make the agents](docs/SARVAM_AGENTS.md)). `REAL_CALLS` does nothing online.
6. Check it: add a student, redeploy, and see that the student is still there. If not, the disk isn't used: set `DATA_DIR=/data` and `ONLINE=true` yourself.

`/enquiry` and `/parent-phone` are open to everybody. Every other page asks for the teacher password, so choose a long one.

The other settings are explained in `.env.example`. Never put keys in the repository.

### Invented parents

For the demo. The phone numbers cannot be real, and the PINs are public on purpose.

| Parent | Child | Phone | PIN | Language |
| --- | --- | --- | --- | --- |
| Sunita Gupta | Aman | 0000000001 | 1101 | Hindi |
| Meera Nair | Dev and Sara | 0000000002 | 1102 | English |
| Anil Rao | Ishaan | 0000000003 | 1103 | English |
| Farah Khan | Kabir | 0000000004 | 1104 | English |
| Prakash Joshi | Neha | 0000000005 | 1105 | Hindi |
| Pooja Sharma | Riya Sharma | 0000000006 | 1106 | English |
| Rohit Verma | Riya Verma | 0000000007 | 1107 | Hindi |
