"use client";
import { useEffect, useState } from "react";

export function formatElapsed(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

/** Shows m:ss since `since` (a Date.now() timestamp), ticking every second. */
export default function ElapsedTime({ since }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!since) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [since]);

  if (!since) return null;
  return <span className="tabular-nums">{formatElapsed(now - since)}</span>;
}
