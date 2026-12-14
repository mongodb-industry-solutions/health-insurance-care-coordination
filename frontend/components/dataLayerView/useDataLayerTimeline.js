import { useCallback, useEffect, useMemo, useState } from "react";
import { STEPS, liveIndexFromEvents } from "@/lib/const/walkthroughSteps";

/** How long a guided step holds before Play moves on. */
const AUTOPLAY_MS = 4000;

/**
 * Which step the walkthrough is showing.
 *
 * Two modes share one view. In `guided` the presenter owns the pace (Back, Next, Play,
 * Replay, the numbered circles). In `live` the index comes from the real run's events, so the
 * page follows the agents and only ever moves forward.
 *
 * @param {object} props.run  The `useAuthorizationRun` state.
 * @param {boolean} props.enabled  Whether the page is on screen; Play pauses when it is not.
 */
export function useDataLayerTimeline({ run, enabled }) {
  const [mode, setMode] = useState("guided");
  const [guidedIndex, setGuidedIndex] = useState(0);
  const [playing, setPlaying] = useState(false);

  const liveIndex = useMemo(() => liveIndexFromEvents(run.events), [run.events]);
  const lastIndex = STEPS.length - 1;
  const index = mode === "live" ? liveIndex : guidedIndex;

  const clamp = useCallback((value) => Math.min(Math.max(value, 0), lastIndex), [lastIndex]);

  // Moving by hand always pauses Play.
  const jump = useCallback(
    (value) => {
      setPlaying(false);
      setGuidedIndex(clamp(value));
    },
    [clamp]
  );
  const next = useCallback(() => jump(guidedIndex + 1), [jump, guidedIndex]);
  const previous = useCallback(() => jump(guidedIndex - 1), [jump, guidedIndex]);

  // Play advances on a timer and stops by itself at the last step.
  useEffect(() => {
    if (!enabled || mode !== "guided" || !playing) return undefined;
    if (guidedIndex >= lastIndex) {
      setPlaying(false);
      return undefined;
    }
    const timer = setTimeout(() => setGuidedIndex((value) => value + 1), AUTOPLAY_MS);
    return () => clearTimeout(timer);
  }, [enabled, mode, playing, guidedIndex, lastIndex]);

  const replay = useCallback(() => {
    setMode("guided");
    setGuidedIndex(0);
    setPlaying(true);
  }, []);

  const chooseMode = useCallback((value) => {
    setMode(value);
    setPlaying(false);
  }, []);

  return {
    mode,
    chooseMode,
    index,
    step: STEPS[index],
    playing,
    autoplayMs: AUTOPLAY_MS,
    togglePlaying: () => setPlaying((value) => !value),
    jump,
    next,
    previous,
    replay,
    atStart: index === 0,
    atEnd: index === lastIndex,
  };
}
