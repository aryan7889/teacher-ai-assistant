"use client";

import { useEffect, useRef, useState } from "react";

const layer = "absolute inset-0 size-full object-cover object-[52%_0%]";

/**
 * She waves once, then rests and blinks. The welcome clip ends on the frame the
 * resting loop starts from, so the change between them cannot be seen.
 */
export function TeacherFilm({ onReady }: { onReady: () => void }) {
  const welcome = useRef<HTMLVideoElement>(null);
  const resting = useRef<HTMLVideoElement>(null);
  const [greeted, setGreeted] = useState(false);

  useEffect(() => {
    // The poster stays up; the stylesheet hides the welcome clip.
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return onReady();
    const el = welcome.current!;
    el.muted = resting.current!.muted = true; // React does not render the attribute; autoplay needs it.
    const ready = () => onReady();
    if (el.readyState >= 3) ready();
    else el.addEventListener("canplay", ready, { once: true });
    el.play().catch(ready); // Blocked autoplay leaves the poster.
    return () => el.removeEventListener("canplay", ready);
  }, [onReady]);

  function rest() {
    const el = resting.current!;
    el.play().then(() => setGreeted(true), () => setGreeted(true));
  }

  return (
    <div aria-hidden className="absolute inset-0">
      <video ref={resting} className={layer} poster="/media/teacher-listening.webp" muted loop playsInline preload="auto" disablePictureInPicture tabIndex={-1}>
        <source src="/media/teacher-listening-1024.mp4" type="video/mp4" media="(max-width: 767px)" />
        <source src="/media/teacher-listening-1600.mp4" type="video/mp4" />
      </video>
      <video ref={welcome} onEnded={rest} onError={rest} className={`${layer} motion-reduce:hidden ${greeted ? "invisible" : ""}`} poster="/media/teacher-welcome.webp" muted playsInline preload="auto" disablePictureInPicture tabIndex={-1}>
        <source src="/media/teacher-welcome-1024.mp4" type="video/mp4" media="(max-width: 767px)" />
        <source src="/media/teacher-welcome-1600.mp4" type="video/mp4" />
      </video>
    </div>
  );
}
