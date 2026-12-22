import type { ReactNode } from "react";
import { motion } from "framer-motion";

/** Fades and lifts its children into place the first time they scroll into view. */
export function Reveal({
  children,
  delay = 0,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-70px" }}
      transition={{ duration: 0.6, delay, ease: [0.21, 0.65, 0.3, 1] }}
    >
      {children}
    </motion.div>
  );
}

/** Eyebrow + title + lead paragraph shared by every section. */
export function SectionHeading({
  eyebrow,
  title,
  lead,
  onDark = false,
}: {
  eyebrow: string;
  title: string;
  lead?: string;
  onDark?: boolean;
}) {
  return (
    <Reveal className="max-w-2xl">
      <p
        className={`text-xs font-bold uppercase tracking-[0.18em] ${
          onDark ? "text-leaf" : "text-primary"
        }`}
      >
        {eyebrow}
      </p>
      <h2
        className={`mt-3 text-3xl sm:text-4xl lg:text-[2.75rem] leading-[1.08] text-balance ${
          onDark ? "text-white" : "text-foreground"
        }`}
      >
        {title}
      </h2>
      {lead && (
        <p className={`mt-4 text-base sm:text-lg leading-relaxed ${onDark ? "text-white/70" : "text-muted-foreground"}`}>
          {lead}
        </p>
      )}
    </Reveal>
  );
}
