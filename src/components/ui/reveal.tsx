"use client";

import * as m from "motion/react-m";

type Props = {
  children: React.ReactNode;
  className?: string;
  /** Seconds to wait once in view. Use it to stagger siblings. */
  delay?: number;
};

export function Reveal({ children, className, delay = 0 }: Props) {
  return (
    <m.div
      data-reveal
      className={className}
      initial={{ opacity: 0, y: 32 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.8, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </m.div>
  );
}
