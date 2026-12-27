import { ClipboardList, Megaphone, Mic, Phone, Users } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { routes } from "@/lib/site";

const link = "inline-flex h-11 items-center gap-2 rounded-full px-4 font-semibold transition hover:bg-ink/5 max-sm:px-3";

export function AppHeader() {
  return (
    <header className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-5 pt-5 sm:px-8">
      <Link href={routes.home} aria-label="After Bell, home" className="whitespace-nowrap rounded-xl">
        <Logo />
      </Link>
      <nav aria-label="Class" className="flex">
        <Link href={routes.students} className={link}>
          <Users className="size-5" aria-hidden />
          <span className="max-md:sr-only">Your class</span>
        </Link>
        <Link href={routes.messages} className={link}>
          <Megaphone className="size-5" aria-hidden />
          <span className="max-md:sr-only">Messages</span>
        </Link>
        <Link href={routes.calls} className={link}>
          <Phone className="size-5" aria-hidden />
          <span className="max-md:sr-only">Call list</span>
        </Link>
        <Link href={routes.report} className={link}>
          <ClipboardList className="size-5" aria-hidden />
          <span className="max-md:sr-only">Report</span>
        </Link>
        {/* No room on a phone, where Home has the big Record button. */}
        <Link href={routes.classroom} className={`${link} max-sm:hidden`}>
          <Mic className="size-5" aria-hidden />
          <span className="max-md:sr-only">New recording</span>
        </Link>
      </nav>
    </header>
  );
}
