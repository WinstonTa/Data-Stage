/**
 * Canonical origin, resolved at build time (the app is a static export).
 * Set NEXT_PUBLIC_SITE_URL once a custom domain is attached; on Vercel the
 * production domain is picked up automatically for every deployment.
 */
export const SITE_URL = new URL(
  process.env.NEXT_PUBLIC_SITE_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "http://localhost:3000"),
);

export const SITE_NAME = "Data Stage";

export const SITE_DESCRIPTION =
  "Turn spreadsheets and exports into motion: bar chart races, friend networks, 3D cities and code terrain. Runs entirely in your browser.";

/** Public routes, for the sitemap. */
export const ROUTES = ["/", "/race", "/graph", "/city", "/erosion"] as const;
