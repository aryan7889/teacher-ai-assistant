import Image from "next/image";
import Link from "next/link";
import { Logo } from "@/components/ui/logo";

type Props = {
  title: string;
  intro: string;
  switchPrompt: string;
  switchLabel: string;
  switchHref: string;
  children: React.ReactNode;
};

export function AuthShell({ title, intro, switchPrompt, switchLabel, switchHref, children }: Props) {
  return (
    <div className="on-light grid min-h-svh lg:grid-cols-2">
      <main className="flex flex-col px-5 py-6 sm:px-10">
        <Link href="/" aria-label="Teacher AI, home" className="w-fit rounded-xl">
          <Logo />
        </Link>
        <div className="m-auto w-full max-w-md animate-rise py-12">
          <h1 className="text-4xl font-bold leading-[1.05] tracking-[-0.03em] sm:text-5xl">{title}</h1>
          <p className="mt-4 text-lg leading-relaxed text-ink-soft">{intro}</p>
          {children}
          <p className="mt-8 text-ink-soft">
            {switchPrompt}{" "}
            <Link href={switchHref} className="font-semibold text-blazer underline underline-offset-4 hover:text-ink">
              {switchLabel}
            </Link>
          </p>
        </div>
      </main>
      <div className="relative m-3 hidden overflow-hidden rounded-[2rem] lg:block">
        <Image
          src="/media/classroom-close.webp"
          alt=""
          fill
          preload
          sizes="50vw"
          className="object-cover object-[54%_50%]"
        />
      </div>
    </div>
  );
}
