"use client";

import dynamic from "next/dynamic";

// Canvas code must never run during static prerendering.
const LiveRace = dynamic(() => import("./LiveRace").then((m) => m.LiveRace), {
  ssr: false,
  loading: () => (
    <div className="aspect-video w-full rounded-[6px] bg-white/95" />
  ),
});

/** The lit stage: the live renderer, a lip and a row of footlights. */
export function HeroStage() {
  return (
    <div className="relative">
      <div
        aria-hidden
        className="pointer-events-none absolute -inset-x-[10%] -top-48 bottom-0 bg-[radial-gradient(45%_42%_at_50%_42%,rgba(255,200,97,0.17),transparent_100%)]"
      />
      <div className="relative shadow-[0_40px_120px_-30px_rgba(255,200,97,0.35)]">
        <LiveRace />
      </div>
      <div
        aria-hidden
        className="relative mx-[-2%] mt-3 h-2 rounded-full bg-[#2d2756]"
      >
        <div className="absolute inset-x-[6%] -top-1 flex justify-between">
          {Array.from({ length: 11 }, (_, i) => (
            <span
              key={i}
              className="size-1.5 rounded-full bg-[#ffc861] shadow-[0_0_14px_4px_rgba(255,200,97,0.45)]"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
