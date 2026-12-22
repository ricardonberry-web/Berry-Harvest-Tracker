import { useId } from "react";
import { APP_NAME } from "@/lib/brand";

/** The MirtiloTrack blueberry mark. Same artwork as /favicon.svg. */
export function LogoMark({ className = "w-8 h-8" }: { className?: string }) {
  const gradientId = useId();
  return (
    <svg viewBox="0 0 64 64" className={className} role="img" aria-label={APP_NAME}>
      <defs>
        <radialGradient id={gradientId} cx="38%" cy="32%" r="75%">
          <stop offset="0" stopColor="#5b55f5" />
          <stop offset="1" stopColor="#2a2399" />
        </radialGradient>
      </defs>
      <path d="M33 17C31 8 36 2 45 1c2 9-3 15-12 16Z" fill="#22a84f" />
      <path d="M31 18C24 17 18 12 17 5c8 0 14 5 14 13Z" fill="#35c466" />
      <circle cx="32" cy="38" r="23" fill={`url(#${gradientId})`} />
      <polygon
        points="32,26 34.35,31.76 40.56,32.22 35.8,36.24 37.29,42.28 32,39 26.71,42.28 28.2,36.24 23.44,32.22 29.65,31.76"
        fill="#1c1670"
      />
    </svg>
  );
}

/** Wordmark. `onDark` is for the indigo bands, where "Track" turns leaf green. */
export function Wordmark({ className = "", onDark = false }: { className?: string; onDark?: boolean }) {
  return (
    <span
      className={`font-display font-bold tracking-tight transition-colors ${
        onDark ? "text-white" : "text-foreground"
      } ${className}`}
    >
      Mirtilo<span className={onDark ? "text-leaf" : "text-primary"}>Track</span>
    </span>
  );
}
