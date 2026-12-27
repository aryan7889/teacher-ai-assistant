"use client";

import { Phone } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { complete, startEnquiry } from "@/components/parent-phone/api";
import { field, InCall, Problem, round, type Line } from "@/components/parent-phone/in-call";
import { Logo } from "@/components/ui/logo";
import type { StartedEnquiry } from "@/lib/enquiries/enquiries";
import { startCall } from "@/lib/voice/client/start-call";
import type { EndReason } from "@/lib/voice/client/types";
import { askForMicrophone } from "@/lib/voice/client/voice-agents";

type Screen = { name: "form" } | { name: "call"; practice: boolean; connected: boolean } | { name: "ended"; reason: EndReason };

const thanks = "Thank you. Our team will call you back.";
const endings: Record<EndReason, [title: string, text: string]> = {
  agent: ["Call ended", thanks],
  stopped: ["Call ended", thanks],
  time_limit: ["Time is up", `Calls are kept short. ${thanks}`],
  no_microphone: ["The microphone is off", "The assistant couldn’t hear you. Allow the microphone for this page in your browser, then try again."],
  unavailable: ["The call didn’t start", "The assistant isn’t available right now, or the internet is off. We have your number, so our team can still call you."],
  failed: ["The call was cut off", "Something went wrong with the connection. We have your number, so our team can still call you."],
};
const microphoneOff = "The microphone is off, so the assistant couldn’t hear you. Allow it for this page in your browser, then try again.";

export function EnquiryCall({ institute, real }: { institute: string; real: boolean }) {
  const [screen, setScreen] = useState<Screen>({ name: "form" });
  const [lines, setLines] = useState<Line[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const hangUp = useRef<(() => void) | null>(null);
  const id = useId();

  // Closing the page or leaving it hangs up, and what was said is still sent.
  useEffect(() => {
    const leave = () => hangUp.current?.();
    addEventListener("pagehide", leave);
    return () => {
      removeEventListener("pagehide", leave);
      leave();
    };
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setProblem(null);
    // Asked for before the call starts, because each number has only a few calls a day.
    const heard = !real || (await askForMicrophone().then(() => true, () => false));
    const reply = heard ? await startEnquiry(String(data.get("name")), String(data.get("phone")), String(data.get("language"))) : null;
    setBusy(false);
    if (!reply) setProblem(microphoneOff);
    else if (!reply.ok) setProblem(reply.error ?? "The assistant couldn’t be called. Check your internet and try again.");
    else begin(reply.data);
  }

  function begin({ enquiryId, ...call }: StartedEnquiry) {
    const said: Line[] = [];
    const practice = call.engine === "mock";
    setLines([]);
    setScreen({ name: "call", practice, connected: false });
    hangUp.current = startCall({
      ...call,
      callJobId: enquiryId,
      direction: "enquiry",
      onTranscript(role, content) {
        said.push({ role, content });
        setLines([...said]);
      },
      onState(state) {
        if (state === "connected") setScreen({ name: "call", practice, connected: true });
      },
      onEnd(reason) {
        hangUp.current = null;
        void complete(call.sessionToken, enquiryId, said, "enquiry");
        setScreen({ name: "ended", reason });
      },
    }).stop;
  }

  return (
    <main className="min-h-svh bg-ink text-white">
      <div className={`mx-auto flex min-h-svh max-w-md flex-col px-6 pb-8 pt-6 ${screen.name === "call" ? "h-svh" : ""}`}>
        {screen.name !== "call" && <Logo />}

        {screen.name === "form" && (
          <form onSubmit={submit} className="my-auto py-8">
            <h1 className="break-words text-4xl font-bold tracking-[-0.03em]">Ask {institute}</h1>
            <p className="mt-4 text-xl text-white/85">Ask about courses, timings, fees and how to join.</p>
            <label htmlFor={`${id}-name`} className="mt-7 block text-lg font-semibold">Your name</label>
            <input id={`${id}-name`} name="name" autoComplete="name" required maxLength={40} className={field} />
            <label htmlFor={`${id}-phone`} className="mt-5 block text-lg font-semibold">Mobile number</label>
            <input id={`${id}-phone`} name="phone" type="tel" inputMode="tel" autoComplete="tel-national" required maxLength={20} className={field} />
            <fieldset className="mt-5">
              <legend className="text-lg font-semibold">Language</legend>
              <div className="mt-1.5 grid grid-cols-2 gap-3">
                {[["en-IN", "English"], ["hi-IN", "हिन्दी"]].map(([code, label]) => (
                  <label key={code} lang={code} className="flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border border-white/40 px-4 text-xl font-semibold has-checked:border-sun has-checked:bg-white/10 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-sun">
                    <input type="radio" name="language" value={code} defaultChecked={code === "en-IN"} className="size-5 accent-sun" />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
            <p className="mt-6 text-lg text-white/85">An AI assistant will answer. The conversation is saved so that our team can call you back. If you are under 18, please ask a parent to call.</p>
            {problem && <Problem>{problem}</Problem>}
            <button type="submit" disabled={busy} className={`${round} mt-7 bg-[#a8e0b9] text-ink hover:bg-[#c0ebcd]`}><Phone className="size-6" aria-hidden />{busy ? "Calling…" : "Call the Assistant"}</button>
          </form>
        )}

        {screen.name === "call" && <InCall title={`AI assistant of ${institute}`} practice={screen.practice} connected={screen.connected} lines={lines} onEnd={() => hangUp.current?.()} />}

        {screen.name === "ended" && (
          <>
            <div role="status" className="my-auto">
              <h1 className="text-4xl font-bold tracking-[-0.03em]">{endings[screen.reason][0]}</h1>
              <p className="mt-4 text-xl text-white/85">{endings[screen.reason][1]}</p>
            </div>
            <button type="button" autoFocus onClick={() => setScreen({ name: "form" })} className={`${round} bg-sun text-ink hover:bg-sun-light`}>Done</button>
          </>
        )}
      </div>
    </main>
  );
}
