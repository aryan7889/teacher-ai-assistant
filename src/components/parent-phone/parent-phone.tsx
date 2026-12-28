"use client";

import { Phone, PhoneCall } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Logo } from "@/components/ui/logo";
import { startCall } from "@/lib/voice/client/start-call";
import type { EndReason } from "@/lib/voice/client/types";
import type { AnsweredCall } from "@/lib/voice/server/session";
import { answer, callIn, complete, loadPairing, pair, ringing, savePairing, type Pairing } from "./api";
import { field, InCall, Problem, round, type Line } from "./in-call";
import { ring } from "./ring";

type Screen =
  | { name: "loading" | "pair" | "ready" | "callIn" }
  | { name: "ringing"; callJobId: number }
  | { name: "call"; practice: boolean; connected: boolean }
  | { name: "ended"; reason: EndReason };

const POLL_MS = 2000;

const endings: Record<EndReason, [title: string, text: string]> = {
  agent: ["Call ended", "Thank you. The teacher will see your reply."],
  stopped: ["Call ended", "The teacher will see what you said. If you didn’t hear everything, you may be called again."],
  time_limit: ["Time is up", "Calls are kept short. The teacher will see what you said."],
  no_microphone: ["The microphone is off", "The assistant couldn’t hear you, so the call didn’t start. Allow the microphone for this page in your browser. You may be called again."],
  unavailable: ["The call didn’t start", "The assistant isn’t available right now, or the internet is off. You may be called again."],
  failed: ["The call was cut off", "Something went wrong with the connection. You may be called again."],
};

export function ParentPhone() {
  const [screen, setScreen] = useState<Screen>({ name: "loading" });
  const [pairing, setPairing] = useState<Pairing | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const hangUp = useRef<(() => void) | null>(null);
  const token = pairing?.phoneToken;
  const listening = screen.name === "ready" || screen.name === "ringing";

  // The pairing is only known in the browser.
  useEffect(() => {
    const saved = loadPairing();
    setPairing(saved);
    setScreen({ name: saved ? "ready" : "pair" });
  }, []);

  function connect(next: Pairing | null, message: string | null = null) {
    savePairing(next);
    setPairing(next);
    setNotice(message);
    setOffline(false);
    setScreen({ name: next ? "ready" : "pair" });
  }

  useEffect(() => {
    if (!listening || !token) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      const reply = await ringing(token);
      if (stopped) return;
      if (!reply.ok && reply.unpaired) return connect(null, "This phone is no longer connected. Enter your number and PIN again.");
      setOffline(!reply.ok);
      if (reply.ok) {
        const id = reply.data?.callJobId;
        if (id) setNotice(null);
        setScreen((now) => {
          if (now.name !== "ready" && now.name !== "ringing") return now;
          if (!id) return now.name === "ready" ? now : { name: "ready" };
          return now.name === "ringing" && now.callJobId === id ? now : { name: "ringing", callJobId: id };
        });
      }
      timer = setTimeout(poll, POLL_MS);
    };
    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [listening, token]);

  const isRinging = screen.name === "ringing";
  useEffect(() => (isRinging ? ring() : undefined), [isRinging]);

  // Closing the page or leaving it hangs up, and what was said is still sent.
  useEffect(() => {
    const leave = () => hangUp.current?.();
    addEventListener("pagehide", leave);
    return () => {
      removeEventListener("pagehide", leave);
      leave();
    };
  }, []);

  async function takeCall(callJobId: number) {
    if (busy || !token) return;
    setBusy(true);
    const reply = await answer(token, callJobId);
    setBusy(false);
    if (!reply.ok) {
      if (reply.unpaired) return connect(null, "This phone is no longer connected. Enter your number and PIN again.");
      if (reply.status !== 0) setScreen({ name: "ready" });
      return setNotice(reply.error ?? "The call couldn’t be answered. Check your connection and try again.");
    }

    begin(callJobId, reply.data);
  }

  function begin(callJobId: number, call: AnsweredCall) {
    const { sessionToken, engine } = call;
    const said: Line[] = [];
    setNotice(null);
    setLines([]);
    setScreen({ name: "call", practice: engine === "mock", connected: false });
    try {
      hangUp.current = startCall({
        ...call,
        callJobId,
        onTranscript(role, content) {
          said.push({ role, content });
          setLines([...said]);
        },
        onState(state) {
          if (state === "connected") setScreen({ name: "call", practice: engine === "mock", connected: true });
        },
        onEnd(reason) {
          hangUp.current = null;
          void complete(sessionToken, callJobId, said);
          setScreen({ name: "ended", reason });
        },
      }).stop;
    } catch (error) {
      console.error(error);
      void complete(sessionToken, callJobId, said);
      setScreen({ name: "ended", reason: "failed" });
    }
  }

  return (
    <main className="min-h-svh bg-ink text-white">
      <div className="mx-auto flex h-svh min-h-[34rem] max-w-md flex-col px-6 pb-8 pt-6">
        {screen.name !== "call" && screen.name !== "ringing" && <Logo />}

        {screen.name === "loading" && <p role="status" className="m-auto text-lg text-white/80">Getting your phone ready…</p>}

        {screen.name === "pair" && <PairForm notice={notice} onPaired={connect} />}

        {screen.name === "ready" && (
          <>
            <div className="my-auto">
              <h1 className="text-4xl font-bold tracking-[-0.03em]">Ready for calls</h1>
              <p className="mt-4 text-xl text-white/85">This phone is connected for {pairing?.guardianName}. Keep this page open and it will ring when your child’s teacher has something to share.</p>
              <div aria-live="polite">
                {notice && <p className="mt-6 text-lg font-medium text-sun-light">{notice}</p>}
                {offline && <Problem>No connection right now, so this phone can’t ring. Still trying.</Problem>}
              </div>
            </div>
            <button type="button" onClick={() => { setNotice(null); setScreen({ name: "callIn" }); }} className={`${round} bg-sun text-ink hover:bg-sun-light`}>
              <Phone className="size-6" aria-hidden />
              Ask About My Child
            </button>
            <button type="button" onClick={() => connect(null)} className="mt-4 min-h-12 self-center font-semibold text-white underline underline-offset-4">Disconnect This Phone</button>
          </>
        )}

        {screen.name === "callIn" && <CallInForm phone={pairing?.phone} onCall={({ callJobId, ...call }) => begin(callJobId, call)} onBack={() => setScreen({ name: "ready" })} />}

        {screen.name === "ringing" && (
          <>
            <div role="alert" className="my-auto text-center">
              <span className="relative mx-auto grid size-28 place-items-center rounded-full bg-sun text-ink">
                <span className="absolute inset-0 animate-ping rounded-full bg-sun/40 [animation-duration:2s]" aria-hidden />
                <PhoneCall className="relative size-12" aria-hidden />
              </span>
              <p className="mt-9 text-xl text-white/85">Incoming call</p>
              <h1 className="mt-1 text-4xl font-bold tracking-[-0.03em]">Your child’s class teacher</h1>
              <p className="mt-3 text-xl text-white/85">An AI assistant is calling for the teacher.</p>
            </div>
            {notice && <Problem>{notice}</Problem>}
            <button type="button" autoFocus disabled={busy} onClick={() => takeCall(screen.callJobId)} className={`${round} mt-5 bg-[#a8e0b9] text-ink hover:bg-[#c0ebcd]`}>
              <Phone className="size-6" aria-hidden />
              {busy ? "Answering…" : "Answer"}
            </button>
          </>
        )}

        {screen.name === "call" && <InCall title="Teacher’s AI assistant" practice={screen.practice} connected={screen.connected} lines={lines} onEnd={() => hangUp.current?.()} />}

        {screen.name === "ended" && (
          <>
            <div role="status" className="my-auto">
              <h1 className="text-4xl font-bold tracking-[-0.03em]">{endings[screen.reason][0]}</h1>
              <p className="mt-4 text-xl text-white/85">{endings[screen.reason][1]}</p>
            </div>
            <button type="button" autoFocus onClick={() => setScreen({ name: "ready" })} className={`${round} bg-sun text-ink hover:bg-sun-light`}>Done</button>
          </>
        )}
      </div>
    </main>
  );
}

function PairForm({ notice, onPaired }: { notice: string | null; onPaired: (pairing: Pairing) => void }) {
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const id = useId();

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setProblem(null);
    const phone = String(data.get("phone"));
    const reply = await pair(phone, String(data.get("pin")));
    setBusy(false);
    if (reply.ok) onPaired({ ...reply.data, phone });
    else setProblem(reply.error ?? "This phone couldn’t be connected. Check your internet and try again.");
  }

  return (
    <form onSubmit={submit} className="my-auto py-8">
      <h1 className="text-4xl font-bold tracking-[-0.03em]">Connect your phone</h1>
      <p className="mt-4 text-xl text-white/85">{notice ?? "Enter the mobile number you gave the teacher, and the PIN your child’s teacher gave you."}</p>
      <NumberAndPin id={id} />
      {problem && <Problem>{problem}</Problem>}
      <button type="submit" disabled={busy} className={`${round} mt-8 bg-sun text-ink hover:bg-sun-light`}>{busy ? "Connecting…" : "Connect Phone"}</button>
    </form>
  );
}

function NumberAndPin({ id, phone }: { id: string; phone?: string }) {
  return (
    <>
      <label htmlFor={`${id}-phone`} className="mt-8 block text-lg font-semibold">Mobile number</label>
      <input id={`${id}-phone`} name="phone" type="tel" inputMode="tel" autoComplete="tel-national" required maxLength={20} defaultValue={phone} className={field} />
      <label htmlFor={`${id}-pin`} className="mt-5 block text-lg font-semibold">4-digit PIN</label>
      <input id={`${id}-pin`} name="pin" type="password" inputMode="numeric" autoComplete="off" required pattern="[0-9]{4}" maxLength={4} title="4 digits" autoFocus={Boolean(phone)} className={`${field} tracking-[0.3em]`} />
    </>
  );
}

function CallInForm({ phone, onCall, onBack }: { phone?: string; onCall: (call: AnsweredCall & { callJobId: number }) => void; onBack: () => void }) {
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const id = useId();

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setProblem(null);
    const reply = await callIn(String(data.get("phone")), String(data.get("pin")));
    if (reply.ok) return onCall(reply.data);
    setBusy(false);
    setProblem(reply.error ?? "The assistant couldn’t be called. Check your internet and try again.");
  }

  return (
    <form onSubmit={submit} className="my-auto py-8">
      <h1 className="text-4xl font-bold tracking-[-0.03em]">Ask about my child</h1>
      <p className="mt-4 text-xl text-white/85">The teacher’s AI assistant answers. Your PIN keeps your child’s feedback private.</p>
      <NumberAndPin id={id} phone={phone} />
      {problem && <Problem>{problem}</Problem>}
      <button type="submit" disabled={busy} className={`${round} mt-8 bg-[#a8e0b9] text-ink hover:bg-[#c0ebcd]`}><Phone className="size-6" aria-hidden />{busy ? "Calling…" : "Call"}</button>
      <button type="button" disabled={busy} onClick={onBack} className="mx-auto mt-4 block min-h-12 px-4 font-semibold text-white underline underline-offset-4">Back</button>
    </form>
  );
}
