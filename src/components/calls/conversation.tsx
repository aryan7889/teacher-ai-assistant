/** What was said in a call, closed until somebody wants to read it. */
export function Conversation({ lines, caller }: { lines: { assistant: boolean; text: string }[]; caller: string }) {
  if (!lines.length) return null;
  return (
    <details className="mt-2">
      <summary className="min-h-11 w-fit cursor-pointer py-2.5 font-semibold text-blazer">Read the conversation</summary>
      <dl className="mt-1 grid gap-3 rounded-3xl bg-white p-5 shadow-card">
        {lines.map((line, i) => (
          <div key={i}>
            <dt className="font-semibold">{line.assistant ? "Assistant" : caller}</dt>
            <dd className="leading-relaxed">{line.text}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
