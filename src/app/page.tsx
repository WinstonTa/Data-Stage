import { Building2, ChartBarBig, Mountain, Waypoints } from "lucide-react";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import type { ComponentType, ReactNode } from "react";
import { HeroStage } from "@/components/landing/HeroStage";
import {
  CityArt,
  CsvPreview,
  GraphArt,
  TerrainArt,
} from "@/components/landing/StageArt";

export const metadata: Metadata = {
  title: { absolute: "Data Stage: put your data on stage" },
};

export const viewport: Viewport = {
  themeColor: "#17132e",
};

interface Stage {
  href: string;
  name: string;
  icon: ComponentType<{ className?: string }>;
  beta?: boolean;
  bring: string;
  get: string;
  note: string;
  cta: string;
  art: ReactNode;
}

const STAGES: Stage[] = [
  {
    href: "/race",
    name: "Bar chart race",
    icon: ChartBarBig,
    bring:
      "A wide CSV: one row per thing, one column per year, month or match.",
    get: "A 1080p MP4 at 30 or 60 fps, or a PNG of any moment.",
    note: "Columns are guessed for you and stay editable, cell by cell. A missing value holds the last known one, so a gap never drops a bar.",
    cta: "Open the bar race",
    art: <CsvPreview />,
  },
  {
    href: "/graph",
    name: "Friend graph",
    icon: Waypoints,
    bring: "Your Discord friends export, as an edge list of mutual friends.",
    get: "A network map of your friend groups and a metrics CSV for every friend.",
    note: "Groups are found automatically. Friends who connect separate groups are ringed as bridges.",
    cta: "Open the friend graph",
    art: <GraphArt />,
  },
  {
    href: "/city",
    name: "City 3D",
    icon: Building2,
    beta: true,
    bring: "A city from the list, a Google Maps link or a pair of coordinates.",
    get: "Every building and road as a clickable object with its OpenStreetMap id, exportable as CSV.",
    note: "Seven downtowns ship with the app. Anywhere else loads live from OpenStreetMap.",
    cta: "Open City 3D",
    art: <CityArt />,
  },
  {
    href: "/erosion",
    name: "Code terrain",
    icon: Mountain,
    beta: true,
    bring: "A git log export of any repository. File names only, no code.",
    get: "A landscape you can scrub through: busy files rise, neglected ones erode, bug-fix churn breaks into crags.",
    note: "Three sample repositories are included if you want to look around first.",
    cta: "Open Code terrain",
    art: <TerrainArt />,
  },
];

const STEPS = [
  {
    title: "Drop your CSV",
    body: "Or start from the sample. The header row, names and periods are detected for you.",
  },
  {
    title: "Check the columns",
    body: "Edit any cell in the table. Values that aren't numbers are flagged in red.",
  },
  {
    title: "Shape the race",
    body: "Title, number of bars, speed, number format, colors and icons per row.",
  },
  {
    title: "Export",
    body: "The video is rendered frame by frame, so it matches the preview exactly.",
  },
];

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-footlight";

export default function LandingPage() {
  return (
    <div className="bg-house text-paper flex flex-1 flex-col overflow-x-clip">
      <header className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-6 pt-6">
        <Link
          href="/"
          className={`font-display text-2xl font-extrabold tracking-tight ${focusRing}`}
        >
          Data Stage
        </Link>
        <nav aria-label="Workspaces">
          <ul className="text-haze flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {STAGES.map((s) => (
              <li key={s.href}>
                <Link
                  href={s.href}
                  className={`hover:text-paper transition-colors ${focusRing}`}
                >
                  {s.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <main className="flex-1">
        <section className="mx-auto w-full max-w-6xl px-6 pt-16 pb-24 sm:pt-24">
          <div className="grid items-end gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            <h1 className="font-display text-[clamp(4rem,11vw,9.5rem)] leading-[0.84] font-black tracking-[-0.015em]">
              Put your data on stage.
            </h1>
            <div className="max-w-md pb-2">
              <p className="text-haze text-lg leading-relaxed">
                Data Stage turns spreadsheets and exports into motion: bar chart
                races, friend networks, cities and code history. Everything runs
                in your browser, so your files stay on your machine.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
                <Link
                  href="/race"
                  className={`bg-footlight text-house rounded-full px-6 py-3 text-base font-semibold transition-[filter] hover:brightness-110 ${focusRing}`}
                >
                  Make a bar chart race
                </Link>
                <a
                  href="#stages"
                  className={`text-paper decoration-footlight/60 hover:decoration-footlight font-medium underline decoration-2 underline-offset-[6px] ${focusRing}`}
                >
                  See all four workspaces
                </a>
              </div>
            </div>
          </div>

          <div className="mt-16 sm:mt-20">
            <HeroStage />
            <p className="text-haze mt-6 text-center text-sm">
              Not a recording. This is the sample project playing live in the
              renderer that exports your video.
            </p>
          </div>
        </section>

        <section
          id="stages"
          aria-labelledby="stages-title"
          className="bg-house-deep scroll-mt-8 border-y border-white/5 py-24"
        >
          <div className="mx-auto w-full max-w-6xl px-6">
            <h2
              id="stages-title"
              className="font-display max-w-3xl text-5xl leading-[0.95] font-extrabold sm:text-6xl"
            >
              Four stages for the files you already have.
            </h2>
            <p className="text-haze mt-5 max-w-xl text-lg">
              Each workspace reads one kind of file and gives you something to
              watch, click through and export.
            </p>

            <div className="mt-20 flex flex-col gap-28">
              {STAGES.map((s, i) => (
                <article
                  key={s.href}
                  aria-labelledby={`stage-${i}`}
                  className="grid grid-cols-1 items-center gap-10 lg:grid-cols-2 lg:gap-16 [&>*]:min-w-0"
                >
                  <div className={i % 2 ? "lg:order-2" : undefined}>
                    <div className="flex items-center gap-3">
                      <s.icon className="text-footlight size-6" />
                      <h3
                        id={`stage-${i}`}
                        className="font-display text-4xl font-bold"
                      >
                        {s.name}
                      </h3>
                      {s.beta ? (
                        <span className="text-haze rounded-full border border-white/15 px-2 py-0.5 text-xs">
                          Beta
                        </span>
                      ) : null}
                    </div>
                    <dl className="mt-7 grid gap-5 sm:grid-cols-[6.5rem_1fr]">
                      <dt className="text-haze text-sm leading-7">You bring</dt>
                      <dd className="text-lg leading-7">{s.bring}</dd>
                      <dt className="text-haze text-sm leading-7">You get</dt>
                      <dd className="text-lg leading-7">{s.get}</dd>
                    </dl>
                    <p className="text-haze mt-6 max-w-prose leading-relaxed">
                      {s.note}
                    </p>
                    <Link
                      href={s.href}
                      className={`border-footlight/70 hover:bg-footlight hover:text-house mt-8 inline-block rounded-full border px-5 py-2.5 font-medium transition-colors ${focusRing}`}
                    >
                      {s.cta}
                    </Link>
                  </div>
                  <div
                    className={
                      i === 0
                        ? "lg:px-4"
                        : "bg-house rounded-[6px] border border-white/8 p-2"
                    }
                  >
                    {s.art}
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section
          aria-labelledby="steps-title"
          className="mx-auto w-full max-w-6xl px-6 py-24"
        >
          <h2
            id="steps-title"
            className="font-display max-w-2xl text-5xl leading-[0.95] font-extrabold sm:text-6xl"
          >
            From spreadsheet to video in four steps.
          </h2>
          <ol className="mt-14 grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, i) => (
              <li key={step.title} className="border-t border-white/15 pt-5">
                <span className="font-display text-footlight text-5xl font-black">
                  {i + 1}
                </span>
                <h3 className="mt-3 text-lg font-semibold">{step.title}</h3>
                <p className="text-haze mt-2 leading-relaxed">{step.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section
          aria-labelledby="privacy-title"
          className="mx-auto w-full max-w-6xl px-6 pb-28"
        >
          <div className="bg-house-raised grid gap-10 rounded-[6px] p-8 sm:p-12 lg:grid-cols-[1fr_1.1fr]">
            <h2
              id="privacy-title"
              className="font-display text-5xl leading-[0.95] font-extrabold sm:text-6xl"
            >
              Your data stays in the room.
            </h2>
            <div className="space-y-5 text-lg leading-relaxed">
              <p>
                There is no upload and no account. Your browser reads the file,
                projects save to this browser&apos;s own storage, and videos are
                encoded on your machine.
              </p>
              <p className="text-haze text-base">
                One exception: when City 3D loads a place outside the bundled
                cities, it asks OpenStreetMap&apos;s Overpass service for that
                area&apos;s buildings and roads.
              </p>
              <p className="text-haze text-base">
                MP4 export works best in Chrome or Edge. Other browsers export
                WebM where they can, and every browser can preview and save
                PNGs.
              </p>
            </div>
          </div>

          <div className="mt-20 flex flex-col items-start gap-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="font-display text-4xl font-extrabold">
              Ready when your data is.
            </p>
            <Link
              href="/race"
              className={`bg-footlight text-house rounded-full px-6 py-3 text-base font-semibold transition-[filter] hover:brightness-110 ${focusRing}`}
            >
              Make a bar chart race
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/5">
        <div className="text-haze mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-sm">
          <span className="font-display text-paper text-lg font-bold">
            Data Stage
          </span>
          <span>
            City data ©{" "}
            <a
              href="https://www.openstreetmap.org/copyright"
              className={`hover:text-paper underline underline-offset-4 ${focusRing}`}
            >
              OpenStreetMap contributors
            </a>
          </span>
        </div>
      </footer>
    </div>
  );
}
