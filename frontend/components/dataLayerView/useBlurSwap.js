import { useEffect, useState } from "react";

/** Time to blur out, and again to blur in. Keep in step with `--swap-ms` in the CSS module. */
export const SWAP_MS = 260;

/**
 * Holds the previous step on screen just long enough to blur it out, then swaps in the new
 * one and blurs it in. Returns the step to render and the phase ("in" | "out") to style with.
 * With reduced motion the swap is immediate.
 */
export function useBlurSwap(value) {
  const [shown, setShown] = useState(value);
  const [phase, setPhase] = useState("in");

  useEffect(() => {
    if (value === shown) return undefined;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(value);
      return undefined;
    }
    setPhase("out");
    const swap = setTimeout(() => {
      setShown(value);
      setPhase("in");
    }, SWAP_MS);
    return () => clearTimeout(swap);
  }, [value, shown]);

  return { shown, phase };
}
