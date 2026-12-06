"use client";

import { useEffect, useState } from "react";

const FORMAT = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });

/** A number that counts up once on first view. The final value is always in the accessible text. */
export function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(value);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || value === 0) return;
    const start = performance.now();
    const duration = 900;
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - progress) ** 3;
      setShown(progress === 1 ? value : Math.round(value * eased));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return (
    <>
      <span aria-hidden="true">{FORMAT.format(shown)}</span>
      <span className="sr-only">{FORMAT.format(value)}</span>
    </>
  );
}
