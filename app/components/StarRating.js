"use client";
import { useRef, useState } from "react";

const STARS = [1, 2, 3, 4, 5];

function Star({ filled }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6">
      <path
        d="M12 2.8l2.84 5.76 6.36.92-4.6 4.49 1.09 6.33L12 17.31 6.31 20.3l1.09-6.33-4.6-4.49 6.36-.92z"
        className={filled ? "fill-amber-400 stroke-amber-500" : "fill-transparent stroke-gray-400"}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Five-star rating control. Choosing the current rating again clears it (onChange(null)).
 * Arrow keys move the rating; Delete/Backspace clears it.
 */
export default function StarRating({ value = null, onChange, disabled = false, disabledNote, error }) {
  const [hover, setHover] = useState(null);
  const buttons = useRef([]);
  const shown = hover ?? value ?? 0;

  const choose = (star) => {
    if (disabled || typeof onChange !== "function") return;
    onChange(star === value ? null : star);
  };

  const onKeyDown = (event) => {
    if (disabled) return;
    const current = value ?? 0;
    let next = null;
    if (event.key === "ArrowRight" || event.key === "ArrowUp") next = Math.min(5, current + 1);
    else if (event.key === "ArrowLeft" || event.key === "ArrowDown") next = Math.max(1, current - 1);
    else if (event.key === "Home") next = 1;
    else if (event.key === "End") next = 5;
    else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      if (value !== null) onChange(null);
      return;
    } else return;
    event.preventDefault();
    if (next !== value) onChange(next);
    buttons.current[next - 1]?.focus();
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div
        role="radiogroup"
        aria-label="Rate this output"
        aria-disabled={disabled || undefined}
        className={`inline-flex items-center ${disabled ? "opacity-40" : ""}`}
        onMouseLeave={() => setHover(null)}
        onKeyDown={onKeyDown}
      >
        {STARS.map((star) => {
          const checked = value === star;
          return (
            <button
              key={star}
              ref={(node) => { buttons.current[star - 1] = node; }}
              type="button"
              role="radio"
              aria-checked={checked}
              aria-label={`Rate ${star} star${star === 1 ? "" : "s"}${checked ? " (click again to clear)" : ""}`}
              title={checked ? "Click again to clear" : `${star} star${star === 1 ? "" : "s"}`}
              tabIndex={disabled ? -1 : (checked || (value === null && star === 1) ? 0 : -1)}
              disabled={disabled}
              onMouseEnter={() => !disabled && setHover(star)}
              onFocus={() => !disabled && setHover(null)}
              onClick={() => choose(star)}
              className="p-0.5 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 disabled:cursor-not-allowed"
            >
              <Star filled={star <= shown} />
            </button>
          );
        })}
      </div>
      {disabled && disabledNote && <span className="text-xs text-gray-500">{disabledNote}</span>}
      {!disabled && value === null && hover === null && <span className="text-xs text-gray-400">Not rated</span>}
      {error && <span className="text-xs text-red-600">{error}</span>}
    </div>
  );
}
