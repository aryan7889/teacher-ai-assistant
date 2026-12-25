"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ButtonLink } from "@/components/ui/button-link";
import { Logo } from "@/components/ui/logo";
import { navLinks, routes } from "@/lib/site";

/** The section crossing the middle of the viewport. */
function useActiveSection() {
  const [active, setActive] = useState<string>(navLinks[0].id);
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) setActive(entry.target.id);
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    for (const { id } of navLinks) {
      const section = document.getElementById(id);
      if (section) observer.observe(section);
    }
    return () => observer.disconnect();
  }, []);
  return active;
}

export function Navbar() {
  const [open, setOpen] = useState(false);
  const active = useActiveSection();
  const header = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      toggle.current?.focus();
    };
    const onPointer = (event: PointerEvent) => {
      if (!header.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  return (
    <header ref={header} className="pointer-events-none fixed inset-x-0 top-0 z-50 px-3 pt-3 text-white sm:px-6 sm:pt-4">
      <div className="mx-auto max-w-6xl animate-rise">
        <div className="glass pointer-events-auto flex h-16 bg-ink/80 items-center justify-between rounded-full pl-4 pr-3">
          <Link href="/#home" aria-label="Teacher AI, home" className="flex rounded-full">
            <Logo />
          </Link>

          <nav aria-label="Main" className="hidden lg:block">
            <ul className="flex items-center gap-1">
              {navLinks.map(({ label, id }) => (
                <li key={id}>
                  <Link
                    href={`/#${id}`}
                    aria-current={active === id ? "location" : undefined}
                    className="block rounded-full px-4 py-2 text-[0.9375rem] font-medium text-white/80 transition-colors duration-300 hover:bg-white/10 hover:text-white aria-[current]:bg-white/15 aria-[current]:text-white"
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="flex items-center gap-1.5">
            <Link
              href={routes.signIn}
              className="hidden rounded-full px-4 py-2 text-[0.9375rem] font-medium text-white/90 transition-colors hover:bg-white/10 hover:text-white sm:block"
            >
              Sign In
            </Link>
            <ButtonLink href={routes.getStarted} size="sm" className="max-[359px]:hidden">
              Get Started
            </ButtonLink>
            <button
              ref={toggle}
              type="button"
              onClick={() => setOpen((value) => !value)}
              aria-expanded={open}
              aria-controls="mobile-menu"
              aria-label={open ? "Close menu" : "Open menu"}
              className="grid size-10 place-items-center rounded-full transition-colors hover:bg-white/10 lg:hidden"
            >
              {open ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
          </div>
        </div>

        <nav
          id="mobile-menu"
          aria-label="Mobile"
          inert={!open}
          className={`mt-2 origin-top rounded-3xl border border-white/15 bg-ink p-3 shadow-lift transition duration-300 ease-settle lg:hidden ${
            open ? "pointer-events-auto opacity-100" : "-translate-y-2 scale-[0.98] opacity-0"
          }`}
        >
          <ul>
            {[
              ...navLinks.map(({ label, id }) => ({ label, href: `/#${id}` })),
              { label: "Sign In", href: routes.signIn },
            ].map(({ label, href }) => (
              <li key={href}>
                <Link
                  href={href}
                  onClick={() => setOpen(false)}
                  className="block rounded-2xl px-4 py-3 text-lg font-medium hover:bg-white/10"
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  );
}
