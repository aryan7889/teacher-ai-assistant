"use client";

import { Check, CircleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { primary, secondary } from "@/components/notes/review";
import { MAX_MESSAGE, type MessageType, type SentMessage } from "@/lib/messages/types";
import { day } from "@/lib/notes/labels";
import { routes } from "@/lib/site";
import { Speak } from "./speak";

type Target = { id: number; name: string; className: string | null; parentId: number | null };

const typeLabels: Record<MessageType, string> = { fee: "Fee", extra_class: "Extra class", general: "Something else" };
const field = "mt-1.5 min-h-12 w-full rounded-2xl border border-ink/25 bg-white px-4 py-3";
const names = new Intl.ListFormat("en-IN", { type: "conjunction" });
const parentsText = (n: number) => `${n} ${n === 1 ? "parent" : "parents"}`;

/** Times are Indian time. A date alone counts from the start of that day, so parents are called the day before. */
const toIso = (date: string, time: string) => (date ? new Date(`${date}T${time || "00:00"}:00+05:30`).toISOString() : null);
function when(iso: string) {
  const at = new Date(iso);
  const time = at.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
  return /^(12:00\s*am|0:00)/i.test(time) ? day(iso) : `${day(iso)}, ${time}`;
}
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

export function Messages({ students, sent, practice }: { students: Target[]; sent: SentMessage[]; practice: boolean }) {
  const [text, setText] = useState("");
  const [type, setType] = useState<MessageType>("fee");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [chosen, setChosen] = useState<number[]>([]);
  const [checking, setChecking] = useState(false);
  const [draftId, setDraftId] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  const reachable = students.filter((s) => s.parentId !== null);
  const own = reachable.filter((s) => !s.className);
  const whole = own.length > 0 && own.every((s) => chosen.includes(s.id));
  const parents = new Set(reachable.filter((s) => chosen.includes(s.id)).map((s) => s.parentId)).size;
  const dueAt = toIso(date, time);

  async function request(route: string, method: "POST" | "DELETE", body?: object) {
    setBusy(true);
    setProblem(null);
    const response = await fetch(route, { method, headers: { "Content-Type": "application/json" }, body: body && JSON.stringify(body) }).catch(() => null);
    const result = await response?.json().catch(() => null);
    setBusy(false);
    if (response?.ok) return result;
    setProblem(result?.error ?? "The app can’t be reached. Check that it is running, then try again.");
    return null;
  }

  /** Saving checks the message too, so problems show before anything is approved. */
  async function check() {
    const draft = await request("/api/messages", "POST", { text, type, dueAt, studentIds: chosen });
    if (!draft) return;
    setDraftId(draft.id);
    setText(draft.text);
    setChecking(true);
  }
  async function change() {
    if (draftId !== null) await request(`/api/messages/${draftId}`, "DELETE");
    setDraftId(null);
    setChecking(false);
  }
  async function approve() {
    if (!(await request(`/api/messages/${draftId}/approve`, "POST"))) return;
    setDone(parents);
    setText("");
    setDate("");
    setTime("");
    setChosen([]);
    setDraftId(null);
    setChecking(false);
    router.refresh();
  }
  const old = async (route: string, method: "POST" | "DELETE") => (await request(route, method)) && router.refresh();

  const drafts = sent.filter((m) => m.status === "draft" && m.id !== draftId);
  const approved = sent.filter((m) => m.status === "approved");
  const alert = problem && <p role="alert" className="mt-5 flex items-start gap-2 font-medium text-[#9c3522]"><CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />{problem}</p>;

  return (
    <main className="mx-auto max-w-4xl px-5 pb-24 pt-10 sm:px-8">
      <h1 className="text-4xl font-bold tracking-[-0.03em] sm:text-5xl">School messages</h1>
      <p className="mt-3 text-lg text-ink-soft">Fees, extra classes and other news. Each message joins the parent’s one call, after any feedback.</p>
      {done !== null && (
        <p role="status" className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-sun-light/70 px-5 py-3.5">
          <Check className="size-5 shrink-0" aria-hidden /><strong className="font-semibold">Approved for {parentsText(done)}.</strong>
          <Link href={routes.calls} className="font-semibold text-blazer underline underline-offset-4">See the Call List</Link>
        </p>
      )}

      {checking ? (
        <section className="mt-8 rounded-3xl bg-white p-5 shadow-card sm:p-7">
          <h2 className="text-2xl font-semibold tracking-tight">Is this right?</h2>
          <p className="mt-4 border-l-2 border-sun pl-4 text-lg leading-relaxed">{text}</p>
          <dl className="mt-5 grid gap-x-6 gap-y-1 sm:grid-cols-[8rem_1fr] [&>dd]:mb-2 [&>dt]:font-semibold">
            <dt>Kind</dt><dd>{typeLabels[type]}</dd>
            {dueAt && <><dt>Date</dt><dd>{when(dueAt)}</dd></>}
            <dt>For</dt><dd>{parentsText(parents)}, about {names.format(students.filter((s) => chosen.includes(s.id)).map((s) => s.name))}</dd>
          </dl>
          {alert}
          <div className="mt-5 flex flex-wrap gap-3">
            <button type="button" disabled={busy} onClick={approve} className={primary}><Check className="size-5" aria-hidden />Approve for {parentsText(parents)}</button>
            <button type="button" disabled={busy} onClick={change} className={secondary}>Change It</button>
          </div>
        </section>
      ) : (
        <form
          className="mt-8 grid gap-7 rounded-3xl bg-white p-5 shadow-card sm:p-7"
          onChange={() => {
            setDone(null);
            setProblem(null);
          }}
          onSubmit={(event) => {
            event.preventDefault();
            void check();
          }}
        >
          <div>
            <label htmlFor="message-text" className="text-xl font-semibold tracking-tight">What do you want to tell parents?</label>
            <textarea id="message-text" required maxLength={MAX_MESSAGE} rows={3} value={text} onChange={(event) => setText(event.target.value)} placeholder="The board exam fee is pending. Please pay it by Monday." className={`${field} text-lg leading-relaxed placeholder:text-ink-soft`} />
            <p className="mb-3 mt-1 text-ink-soft">{text.length} of {MAX_MESSAGE} characters</p>
            <Speak onText={(said) => setText((now) => `${now.trim()} ${said}`.trim().slice(0, MAX_MESSAGE))} className="inline-flex min-h-12 items-center gap-2 rounded-full px-6 font-semibold transition duration-300 ease-settle active:scale-[0.98] disabled:opacity-60" />
            {practice && <p className="mt-2 text-ink-soft">Practice mode: Speak gives a sample message, not your words.</p>}
          </div>

          <fieldset>
            <legend className="text-xl font-semibold tracking-tight">What is it about?</legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {(Object.keys(typeLabels) as MessageType[]).map((key) => (
                <label key={key} className="flex min-h-12 cursor-pointer items-center gap-2.5 rounded-full border border-ink/25 px-5 font-semibold transition has-checked:border-ink has-checked:bg-sun-light">
                  <input type="radio" name="type" checked={type === key} onChange={() => setType(key)} className="size-4 accent-ink" />
                  {typeLabels[key]}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-xl font-semibold tracking-tight">Is there a date?</legend>
            <p className="mt-1 text-ink-soft">If you add one, the parent hears it, and is called first when it’s less than a day away.</p>
            <div className="mt-2 grid gap-4 sm:max-w-md sm:grid-cols-2">
              <div>
                <label htmlFor="message-date" className="font-semibold">Date, if any</label>
                <input id="message-date" type="date" min={today()} value={date} onChange={(event) => setDate(event.target.value)} className={field} />
              </div>
              <div>
                <label htmlFor="message-time" className="font-semibold">Time, if any</label>
                <input id="message-time" type="time" disabled={!date} value={date ? time : ""} onChange={(event) => setTime(event.target.value)} className={`${field} disabled:opacity-50`} />
              </div>
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-xl font-semibold tracking-tight">Whose parents?</legend>
            <label className="mt-3 flex min-h-11 items-center gap-3 font-semibold">
              <input type="checkbox" checked={whole} onChange={() => setChosen(whole ? chosen.filter((id) => !own.some((s) => s.id === id)) : [...new Set([...chosen, ...own.map((s) => s.id)])])} className="size-5 accent-ink" />
              My whole class
            </label>
            <div className="mt-1 grid border-t border-ink/10 pt-1 sm:grid-cols-2">
              {students.map((s) => (
                <label key={s.id} className={`flex min-h-11 items-center gap-3 ${s.parentId === null ? "text-ink-soft" : ""}`}>
                  <input type="checkbox" disabled={s.parentId === null} checked={chosen.includes(s.id)} onChange={(event) => setChosen(event.target.checked ? [...chosen, s.id] : chosen.filter((id) => id !== s.id))} className="size-5 shrink-0 accent-ink" />
                  <span>{s.name}{s.className && `, ${s.className}`}{s.parentId === null && ": no parent saved"}</span>
                </label>
              ))}
            </div>
            {students.some((s) => s.parentId === null) && <p className="mt-2 text-ink-soft">Add a missing parent in <Link href={routes.students} className="font-semibold text-blazer underline underline-offset-4">Your class</Link>.</p>}
          </fieldset>

          <div>
            {alert && <div className="-mt-5 mb-4">{alert}</div>}
            <button type="submit" disabled={busy || !text.trim() || !chosen.length} className={primary}>Check the Message</button>
            {!chosen.length && text.trim() !== "" && <p className="mt-2 text-ink-soft">Choose at least one student first.</p>}
          </div>
        </form>
      )}

      {drafts.length > 0 && (
        <section className="mt-12">
          <h2 className="text-2xl font-semibold tracking-tight">Not approved yet</h2>
          <ul className="mt-4 grid gap-4">
            {drafts.map((m) => (
              <li key={m.id} className="rounded-3xl bg-white p-5 shadow-card sm:p-6">
                <p className="text-lg leading-relaxed">{m.text}</p>
                <p className="mt-1 text-ink-soft">{[typeLabels[m.type], m.dueAt && when(m.dueAt), `for ${parentsText(m.parents)}: ${names.format(m.students)}`].filter(Boolean).join(" · ")}</p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <button type="button" disabled={busy} onClick={() => old(`/api/messages/${m.id}/approve`, "POST")} className={primary}>Approve</button>
                  <button type="button" disabled={busy} onClick={() => old(`/api/messages/${m.id}`, "DELETE")} className={secondary}>Delete</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {approved.length > 0 && (
        <section className="mt-12">
          <h2 className="text-2xl font-semibold tracking-tight">Approved</h2>
          <ul className="mt-4 border-t border-ink/15">
            {approved.map((m) => (
              <li key={m.id} className="border-b border-ink/15 py-5">
                <p className="text-lg leading-relaxed">{m.text}</p>
                <p className="mt-1 text-ink-soft">{[typeLabels[m.type], m.dueAt && when(m.dueAt), names.format(m.students)].filter(Boolean).join(" · ")}</p>
                <p className="mt-1 font-semibold">{m.heard ? `${m.heard} of ${parentsText(m.parents)} told` : `Waiting to tell ${parentsText(m.parents)}`}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
