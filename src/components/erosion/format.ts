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
  if (days < 730) return `${Math.round(days / 30)} months earlier`;
  return `${Math.round(days / 365)} years earlier`;
}

/** Sparkline caption for a window split into `buckets` equal bars. */
export function bucketLabel(windowMs: number, buckets = 52) {
  const days = windowMs / buckets / DAY_MS;
  const weeks = Math.round(days / 7);
  const every =
    days < 1.5
      ? "Daily"
      : days < 5
        ? `${Math.round(days)}-day`
        : weeks === 1
          ? "Weekly"
          : days < 70
            ? `${weeks}-week`
            : `${Math.round(days / 30.4)}-month`;
  return `${every} commits · fixes · elevation`;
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
