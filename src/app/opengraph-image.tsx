import { ImageResponse } from "next/og";

export const alt = "Data Stage: put your data on stage";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-static";

const BARS = [
  { w: 0.92, c: "#4f46e5", n: "Brewtopia" },
  { w: 0.78, c: "#f59e0b", n: "Latte Da" },
  { w: 0.64, c: "#10b981", n: "Daily Grind" },
  { w: 0.52, c: "#ec4899", n: "Mocha Motion" },
  { w: 0.41, c: "#06b6d4", n: "Drip Drop" },
];

/**
 * Loads the display face as TTF (Satori can't read woff2). Without a
 * browser User-Agent, Google Fonts serves TrueType. Falls back to the
 * built-in font if the network is unavailable at build time.
 */
async function displayFont(): Promise<ArrayBuffer | null> {
  try {
    const css = await fetch(
      "https://fonts.googleapis.com/css2?family=Big+Shoulders:opsz,wght@72,900",
    ).then((r) => r.text());
    const url = css.match(
      /src: url\((.+?)\) format\('(?:truetype|opentype)'\)/,
    )?.[1];
    return url ? await fetch(url).then((r) => r.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

export default async function Image() {
  const font = await displayFont();
  const display = font ? "Big Shoulders" : "sans-serif";

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        background: "#17132e",
        color: "#f4f1ff",
        padding: "64px 72px",
        backgroundImage:
          "radial-gradient(60% 70% at 72% 0%, rgba(255,200,97,0.22), transparent 70%)",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: 520,
        }}
      >
        <div style={{ fontFamily: display, fontSize: 40, fontWeight: 900 }}>
          Data Stage
        </div>
        <div
          style={{
            fontFamily: display,
            fontSize: 132,
            fontWeight: 900,
            lineHeight: 0.86,
          }}
        >
          Put your data on stage.
        </div>
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          flex: 1,
          marginLeft: 48,
          padding: "36px 40px",
          background: "#ffffff",
          borderRadius: 8,
          boxShadow: "0 30px 90px -20px rgba(255,200,97,0.45)",
        }}
      >
        {BARS.map((b) => (
          <div
            key={b.n}
            style={{ display: "flex", alignItems: "center", margin: "9px 0" }}
          >
            <div
              style={{
                width: `${b.w * 100}%`,
                height: 58,
                background: b.c,
                borderRadius: 6,
                display: "flex",
                alignItems: "center",
                paddingLeft: 16,
                color: "#ffffff",
                fontSize: 24,
                fontWeight: 600,
              }}
            >
              {b.n}
            </div>
          </div>
        ))}
      </div>
    </div>,
    {
      ...size,
      fonts: font
        ? [{ name: "Big Shoulders", data: font, weight: 900, style: "normal" }]
        : undefined,
    },
  );
}
