import { useEffect, useState } from "react";

/**
 * Returns the current epoch ms, refreshed every `intervalMs`. Use to drive
 * live-updating relative timestamps ("Updated 1m ago") without polling timers
 * scattered through the UI.
 */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = window.setInterval(tick, intervalMs);
    // Timers stall while the tab is hidden or the laptop sleeps, so catch up the moment we're looked at again.
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    window.addEventListener("pageshow", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
      window.removeEventListener("pageshow", tick);
    };
  }, [intervalMs]);
  return now;
}
