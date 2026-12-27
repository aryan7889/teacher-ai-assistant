# teacher-ai-assistant

Landing page and class recorder for After Bell: the teacher speaks once in class, approves the notes, and an AI assistant calls the parents. Next.js (App Router), TypeScript, Tailwind CSS 4, and Motion.

```bash
npm install
npm run dev
```

Needs Node.js 22.18 or newer. `npm test` checks the rules and never spends Sarvam credits.

| Path | What lives there |
| --- | --- |
| `src/app` | Routes: `/`, `/home`, `/classroom`, `/notes/[id]`, `/students`, `/students/[id]`, `/report`, `/calls`, `/messages`, `/sign-in`, `/get-started` (both go to `/home`); design tokens in `globals.css` |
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
