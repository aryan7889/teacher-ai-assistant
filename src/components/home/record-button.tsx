"use client";

import { Mic } from "lucide-react";
import { useClassEntry } from "@/components/classroom/class-entry";

/** Opens the classroom and starts recording there. */
export function RecordButton() {
  const { enter } = useClassEntry();
  return (
    <button
      type="button"
      onClick={(event) => enter(event.currentTarget.getBoundingClientRect())}
      className="flex min-h-32 items-center justify-center gap-4 rounded-3xl bg-ink px-6 text-2xl font-semibold text-white shadow-card transition duration-300 ease-settle hover:bg-blazer active:scale-[0.99]"
    >
      <span className="grid size-14 shrink-0 place-items-center rounded-full bg-sun text-ink"><Mic className="size-7" aria-hidden /></span>
      Record Your Class
    </button>
  );
}
