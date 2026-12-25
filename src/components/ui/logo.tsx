import { site } from "@/lib/site";

/** Open book with a spark above the spine. Matches `app/icon.svg`. */
export function Logo() {
  return (
    <span className="inline-flex items-center gap-2.5 font-display text-lg font-semibold tracking-tight">
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden>
        <rect width="32" height="32" rx="9" className="fill-sun" />
        <path
          className="fill-ink"
          d="M6.5 22.5c3.4-1.5 6.6-1.3 9.5.9 2.9-2.2 6.1-2.4 9.5-.9V12.8c-3.4-1.5-6.6-1.3-9.5.9-2.9-2.2-6.1-2.4-9.5-.9z"
        />
        <path className="fill-ink" d="M16 3.8l1.2 3.1 3.1 1.2-3.1 1.2L16 12.4l-1.2-3.1-3.1-1.2 3.1-1.2z" />
      </svg>
      {site.name}
    </span>
  );
}
