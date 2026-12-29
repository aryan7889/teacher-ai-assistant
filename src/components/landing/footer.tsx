import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button-link";
import { Logo } from "@/components/ui/logo";
import { Reveal } from "@/components/ui/reveal";
import { navLinks, routes, site } from "@/lib/site";

const links = [
  ...navLinks.map(({ label, id }) => ({ label, href: `/#${id}` })),
  { label: "Talk to the Assistant", href: routes.enquiry },
  { label: "Sign In", href: routes.signIn },
];

export function Footer() {
  return (
    <footer className="relative overflow-hidden rounded-t-[2.5rem] bg-ink px-5 text-white sm:px-8">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 h-80 w-[60rem] max-w-full -translate-x-1/2 rounded-full bg-sun/20 blur-3xl"
      />
      <div className="relative mx-auto max-w-6xl">
        <Reveal className="flex flex-col items-center py-24 text-center lg:py-32">
          <h2 className="max-w-3xl text-4xl font-bold leading-[1.05] tracking-[-0.03em] sm:text-6xl">
            Get your evening back.
          </h2>
          <p className="mt-5 max-w-lg text-lg leading-relaxed text-white/80">
            For schools and coaching centres. After Bell talks to parents and brings you what needs a person.
          </p>
          <ButtonLink href={routes.getStarted} className="mt-9">
            Get Started
            <ArrowRight className="size-5 transition-transform duration-300 group-hover:translate-x-1" aria-hidden />
          </ButtonLink>
        </Reveal>

        <div className="flex flex-col gap-6 border-t border-white/15 py-8 md:flex-row md:items-center md:justify-between">
          <Logo />
          <nav aria-label="Footer">
            <ul className="-mx-3 flex flex-wrap">
              {links.map(({ label, href }) => (
                <li key={href}>
                  <Link href={href} className="block rounded-full px-3 py-2 text-white/80 transition-colors hover:text-white">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        <p className="pb-8 text-sm text-white/70">
          © {new Date().getFullYear()} {site.name}. The classroom film is AI-generated.
        </p>
      </div>
    </footer>
  );
}
