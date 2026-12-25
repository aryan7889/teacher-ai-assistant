"use client";

import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const DESKTOP = "(min-width: 768px)";

/**
 * The looping classroom film. The file starts and ends at rest on the same
 * frame, so the native `loop` restart is invisible. It pauses off screen, stays
 * on the poster for reduced motion, and can always be stopped by the visitor.
 */
export function ClassroomFilm() {
  const video = useRef<HTMLVideoElement>(null);
  const stoppedByVisitor = useRef(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    el.muted = true; // React does not render the attribute; autoplay needs it.
    stoppedByVisitor.current = matchMedia("(prefers-reduced-motion: reduce)").matches;

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) el.pause();
      else if (!stoppedByVisitor.current) el.play().catch(() => {}); // Blocked autoplay leaves the poster.
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  function toggle() {
    const el = video.current;
    if (!el) return;
    stoppedByVisitor.current = !el.paused;
    if (el.paused) el.play().catch(() => {});
    else el.pause();
  }

  return (
    <>
      <video
        ref={video}
        className="absolute inset-0 size-full object-cover object-[52%_0%]"
        poster="/media/classroom-poster.webp"
        muted
        loop
        playsInline
        preload="metadata"
        aria-label="A teacher in a navy blazer walks up and waves in a sunlit classroom while students turn from the blackboard to look."
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      >
        <source media={DESKTOP} src="/media/classroom-1600.av1.mp4" type='video/mp4; codecs="av01.0.08M.08"' />
        <source media={DESKTOP} src="/media/classroom-1600.mp4" type="video/mp4" />
        <source src="/media/classroom-1024.mp4" type="video/mp4" />
      </video>
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? "Pause classroom animation" : "Play classroom animation"}
        className="glass absolute right-4 top-[6.5rem] z-20 grid size-11 place-items-center rounded-full text-white transition-colors hover:bg-ink/80 sm:right-6 lg:top-[45%] xl:right-10"
      >
        {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
      </button>
    </>
  );
}
