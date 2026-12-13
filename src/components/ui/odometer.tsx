"use client";

import { useRef, useState, type CSSProperties } from "react";

const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

/**
 * Rolls each digit of a formatted value ("$12,480", "3.42x", "18.5%") into place.
 * First render rolls up from zero; later changes roll from the old digit to the new one.
 * Screen readers get the plain value; the rolling digits are decoration.
 */
export function Odometer({ value, className }: { value: string; className?: string }) {
  const [entering, setEntering] = useState(true);
  const ended = useRef(0);
  const chars = value.split("");
  const digitCount = chars.filter((c) => /\d/.test(c)).length;
  // Key columns from the right so the ones, tens, hundreds... keep their column when the length changes.
  let digitIndex = 0;
  return (
    <span className={className}>
      <span className="sr-only">{value}</span>
      <span aria-hidden="true" className={entering ? "odo-enter inline-flex" : "inline-flex"} onAnimationEnd={() => {
          ended.current += 1;
          if (ended.current >= digitCount) setEntering(false);
        }}>
        {chars.map((ch, i) => {
          const key = `${chars.length - i}`;
          if (!/\d/.test(ch)) {
            return (
              <span key={key} className="inline-block">
                {ch}
              </span>
            );
          }
          const order = digitIndex++;
          return (
            <span key={key} className="odo-col">
              <span className="odo-strip" style={{ "--d": Number(ch), "--i": order } as CSSProperties}>
                {DIGITS.map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </span>
            </span>
          );
        })}
      </span>
    </span>
  );
}
