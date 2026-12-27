"use client";

import { CircleAlert, Phone, PhoneCall, PhoneOff } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Logo } from "@/components/ui/logo";
import { startCall } from "@/lib/voice/client/start-call";
import type { EndReason, Role } from "@/lib/voice/client/types";
import type { AnsweredCall } from "@/lib/voice/server/session";
import { answer, callIn, complete, loadPairing, pair, ringing, savePairing, type Pairing } from "./api";
import { ring } from "./ring";

type Line = { role: Role; content: string };
type Screen =
  | { name: "loading" | "pair" | "ready" | "callIn" }
  | { name: "ringing"; callJobId: number }
  | { name: "call"; practice: boolean; connected: boolean }
  | { name: "ended"; reason: EndReason };

const POLL_MS = 2000;
const round = "inline-flex min-h-16 w-full items-center justify-center gap-3 rounded-full px-8 text-xl font-semibold transition duration-300 ease-settle active:scale-[0.98] disabled:opacity-60";
const field = "mt-1.5 min-h-14 w-full rounded-2xl border border-white/40 bg-white px-4 text-xl text-ink";

const endings: Record<EndReason, [title: string, text: string]> = {
  agent: ["Call ended", "Thank you. The teacher will see your reply."],
  stopped: ["Call ended", "The teacher will see what you said. If you didn’t hear everything, you may be called again."],
  time_limit: ["Time is up", "Calls are kept short. The teacher will see what you said."],
  no_microphone: ["The microphone is off", "The assistant couldn’t hear you, so the call didn’t start. Allow the microphone for this page in your browser. You may be called again."],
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

        {screen.name === "call" && <InCall screen={screen} lines={lines} onEnd={() => hangUp.current?.()} />}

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

function Problem({ children }: { children: React.ReactNode }) {
  return <p role="alert" className="mt-6 flex items-start gap-2.5 text-lg font-medium text-[#ffc2b3]"><CircleAlert className="mt-0.5 size-6 shrink-0" aria-hidden />{children}</p>;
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
      <p className="mt-4 text-xl text-white/85">{notice ?? "Enter the number the school has for you, and the PIN your child’s teacher gave you."}</p>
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

function InCall({ screen, lines, onEnd }: { screen: Extract<Screen, { name: "call" }>; lines: Line[]; onEnd: () => void }) {
  const [seconds, setSeconds] = useState(0);
  const captions = useRef<HTMLDivElement>(null);
  const { connected, practice } = screen;

  useEffect(() => {
    if (!connected) return;
    const from = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - from) / 1000)), 500);
    return () => clearInterval(timer);
  }, [connected]);
  useEffect(() => {
    // In braces, because newer browsers return a promise here and React would take it for a clean-up.
    captions.current?.scrollTo({ top: captions.current.scrollHeight });
  }, [lines]);

  return (
    <>
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Teacher’s AI assistant</h1>
        <p className="mt-1 text-lg text-white/85">
          {connected ? <>Connected <span className="tabular-nums">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</span></> : <span role="status">Connecting…</span>}
        </p>
        {practice && <p className="mt-3 rounded-2xl bg-white/10 px-4 py-2.5">Practice call. Both sides are scripted and there is no sound.</p>}
      </header>
      <div ref={captions} role="log" aria-label="Live captions" tabIndex={0} className="my-5 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto rounded-3xl bg-white/5 p-5">
        {!lines.length && <p className="m-auto text-center text-xl text-white/80">{connected ? "The assistant speaks first. The words of the call appear here." : practice ? "One moment." : "If your browser asks, allow the microphone."}</p>}
        {lines.map(({ role, content }, i) => (
          <div key={i} className={role === "bot" ? "mr-6" : "ml-6 text-right"}>
            <p className={`font-semibold ${role === "bot" ? "text-sun" : "text-[#a8e0b9]"}`}>{role === "bot" ? "Assistant" : "You"}</p>
            <p className="mt-0.5 text-xl leading-snug">{content}</p>
          </div>
        ))}
      </div>
      <button type="button" onClick={onEnd} className={`${round} bg-[#ffb4a3] text-ink hover:bg-[#ffc9bc]`}>
        <PhoneOff className="size-6" aria-hidden />
        End Call
      </button>
    </>
  );
}
