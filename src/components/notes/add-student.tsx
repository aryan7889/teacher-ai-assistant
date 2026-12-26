"use client";

import { UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { StudentFields } from "./note-card";
import { primary, secondary } from "./review";

export function AddStudent() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const router = useRouter();
  const id = useId();

  if (!open) return <button type="button" onClick={() => setOpen(true)} className={`${secondary} mt-6`}><UserPlus className="size-5" aria-hidden />Add a Student</button>;
  return (
    <form
      className="mt-6 grid gap-4 rounded-3xl bg-white p-5 shadow-card sm:p-6"
      onSubmit={async (event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        setBusy(true);
        setProblem(null);
        const response = await fetch("/api/students", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: data.get("name"), className: data.get("className") }),
        }).catch(() => null);
        setBusy(false);
        if (response?.ok) {
          setOpen(false);
          router.refresh();
        } else setProblem((await response?.json().catch(() => null))?.error ?? "The student wasn’t saved. Check that the app is running, then try again.");
      }}
    >
      <StudentFields id={id} />
      {problem && <p role="alert" className="font-medium text-[#9c3522]">{problem}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={primary}>Add Student</button>
        <button type="button" onClick={() => setOpen(false)} className={secondary}>Cancel</button>
      </div>
    </form>
  );
}
