import { DAY_MS, type GeologicalClass } from "@/core/erosion/types";

const DATE = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

export const formatDate = (ms: number) => DATE.format(ms);

/** "today", "3 days ago", "5 weeks ago" — relative to the scrubber time. */
export function formatAgo(ms: number, now: number) {
  const days = Math.max(0, Math.floor((now - ms) / DAY_MS));
  if (days === 0) return "same day";
  if (days < 14) return `${days} day${days === 1 ? "" : "s"} earlier`;
  if (days < 70) return `${Math.round(days / 7)} weeks earlier`;
  return `${Math.round(days / 30)} months earlier`;
}

export const halfLifeDays = (decayPerDay: number) => Math.LN2 / decayPerDay;

/** Swatch colours for each class, matching the terrain shader's materials. */
export const CLASS_COLORS: Record<GeologicalClass, string> = {
  "evergreen-peak": "#e2e8f0",
  "volatile-crag": "#f59e0b",
  "sandstone-ridge": "#64748b",
  "eroding-slope": "#94a3b8",
  "submerged-relic": "#0284c7",
};
