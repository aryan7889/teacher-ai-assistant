# teacher-ai-assistant

Landing page and class recorder for After Bell: the teacher speaks once in class, approves the notes, and an AI assistant calls the parents. Next.js (App Router), TypeScript, Tailwind CSS 4, and Motion.

```bash
npm install
npm run dev
```

| Path | What lives there |
| --- | --- |
| `src/app` | Routes: `/`, `/classroom`, `/sign-in`, `/get-started`; design tokens in `globals.css` |
| `src/components/landing` | One file per landing page section |
| `src/lib/site.ts` | Product name, navigation links, routes |
| `src/lib/auth.ts` | `signIn` and `createAccount`, not connected yet: put your auth provider here |
| `src/components/classroom` | The recording screen: teacher film, recorder controls, Start Recording button |
| `src/lib/recorder.ts` | Microphone recording, independent of React |
| `public/media` | The looping classroom film (AV1 and H.264), the teacher's welcome and resting clips, and stills |

The film begins and ends at rest on the same frame, so a plain `<video loop>` has no visible jump. If you replace it, keep that property.

## Recording class feedback

**Start Recording** opens `/classroom`. The teacher records, pauses, stops, listens back and saves the audio file. Browsers only allow the microphone on `https` or `localhost`.

The recording stays in the browser tab. Turning it into student notes, the call list and the parent calls are not built yet.

The teacher on that screen is two clips cut from the classroom film: `teacher-welcome` plays once and ends on the first frame of `teacher-listening`, which loops.
