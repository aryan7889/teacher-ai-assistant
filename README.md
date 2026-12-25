# teacher-ai-assistant

Landing page for Teacher AI Assistant. Next.js (App Router), TypeScript, Tailwind CSS 4 and Motion.

```bash
npm install
npm run dev
```

| Path | What lives there |
| --- | --- |
| `src/app` | Routes: `/`, `/sign-in`, `/get-started`; design tokens in `globals.css` |
| `src/components/landing` | One file per landing page section |
| `src/lib/site.ts` | Product name, navigation links, routes |
| `src/lib/auth.ts` | `signIn` and `createAccount`, not connected yet: put your auth provider here |
| `public/media` | The looping classroom film (AV1 and H.264), its poster and a still |

The film begins and ends at rest on the same frame, so a plain `<video loop>` has no visible jump. If you replace it, keep that property.
