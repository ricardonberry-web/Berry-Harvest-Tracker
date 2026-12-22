import { useEffect, useRef } from "react";
import { animate, useInView, useReducedMotion } from "framer-motion";
import { fmt } from "@/lib/demo";

/** Counts from 0 to `value` once, when it first scrolls into view. */
export function CountUp({
  value,
  decimals = 0,
  duration = 1.4,
  className = "",
}: {
  value: number;
  decimals?: number;
  duration?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  const reduced = useReducedMotion();

  useEffect(() => {
    const node = ref.current;
    if (!node || !inView) return;
    if (reduced) {
      node.textContent = fmt(value, decimals);
      return;
    }
    const controls = animate(0, value, {
      duration,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => {
        node.textContent = fmt(latest, decimals);
      },
    });
    return () => controls.stop();
  }, [inView, value, decimals, duration, reduced]);

  return (
    <span ref={ref} className={`tabular ${className}`}>
      {fmt(0, decimals)}
    </span>
  );
}
