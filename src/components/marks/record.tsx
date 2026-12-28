import { TrendingDown, TrendingUp } from "lucide-react";
import type { TestRecord } from "@/lib/marks/marks";
import { change, heldAt, kindNames, type ClassTest, type TakenTest } from "@/lib/marks/types";
import { day } from "@/lib/notes/labels";

const chapters = (test: ClassTest) => test.parts.map((p) => p.chapter).join(", ");

/** How each subject is going, oldest test first, and what is coming. */
export function Record({ record: { taken, coming, unmarked } }: { record: TestRecord }) {
  if (!taken.length && !coming.length && !unmarked.length) return null;
  const subjects = [...new Set(taken.map(({ test }) => test.subject))];
  return (
    <section className="mt-8 rounded-3xl bg-white p-5 shadow-card sm:p-7">
      <h2 className="text-2xl font-semibold tracking-tight">Tests</h2>
      <div className="mt-4 grid gap-x-10 gap-y-7 sm:grid-cols-2">
        {subjects.map((subject) => {
          const tests = taken.filter(({ test }) => test.subject === subject);
          const latest = tests.find(({ score }) => score)?.score;
          const Trend = latest?.before && latest.percent !== latest.before.percent ? (latest.percent > latest.before.percent ? TrendingUp : TrendingDown) : null;
          return (
            <div key={subject}>
              <h3 className="text-xl font-semibold">{subject}</h3>
              {latest?.before && <p className="mt-0.5 flex items-center gap-1.5 text-ink-soft">{Trend && <Trend className="size-5 shrink-0" aria-hidden />}{latest.percent}%, {change(latest.percent, latest.before.percent)} {latest.before.percent}%</p>}
              <ol className="mt-3 grid gap-3">
                {tests.toReversed().map(({ test, score }) => (
                  <li key={test.id}>
                    <p className="flex justify-between gap-3"><span>{test.name}</span><span className="font-semibold">{score ? `${score.percent}%` : "Absent"}</span></p>
                    <div aria-hidden className="mt-1 h-2.5 overflow-hidden rounded-full bg-ink/10"><div className="h-full rounded-full bg-blazer" style={{ width: `${score?.percent ?? 0}%` }} /></div>
                  </li>
                ))}
              </ol>
            </div>
          );
        })}
      </div>
      {coming.length + unmarked.length > 0 && (
        <ul className="mt-7 grid gap-3 border-t border-ink/10 pt-5">
          {unmarked.map((test) => <li key={test.id}><strong className="font-semibold">Marks not entered: {test.subject}, {test.name}</strong>, {day(heldAt(test))}</li>)}
          {coming.map((test) => (
            <li key={test.id}><strong className="font-semibold">Coming: {test.subject}, {test.name}</strong>, {day(heldAt(test))}{test.startsAt && ` at ${test.startsAt}`}<span className="block text-ink-soft">{kindNames[test.kind]}: {chapters(test)}</span></li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** One test in the timeline. */
export function TestResult({ taken: { test, score } }: { taken: TakenTest }) {
  return (
    <>
      <h2 className="mt-0.5 text-xl font-semibold tracking-tight">{test.subject}, {test.name} · {score ? `${score.marks} out of ${score.max}, ${score.percent}%` : "Absent"}</h2>
      <p className="mt-1 text-ink-soft">{kindNames[test.kind]}: {chapters(test)}{score?.before && `. ${change(score.percent, score.before.percent).replace(/^./, (c) => c.toUpperCase())} ${score.before.percent}% in ${score.before.testName}.`}</p>
      {score && score.parts.length > 1 && (
        <ul className="mt-2 grid gap-1 text-lg">
          {score.parts.map(({ chapter, marks, max, before }) => (
            <li key={chapter}>{chapter}: <strong className="font-semibold">{marks} out of {max}</strong>{before && <span className="text-ink-soft">, {change(marks / max, before.marks / before.max)} {before.marks} out of {before.max} in {before.testName}</span>}</li>
          ))}
        </ul>
      )}
    </>
  );
}
