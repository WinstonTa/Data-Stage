import type { Metadata } from "next";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { Workspace } from "@/components/workspace/Workspace";

export const metadata: Metadata = {
  title: "Bar chart race",
  description:
    "Drop a wide CSV, fix the columns, preview the race at 60 fps and export a 1080p MP4 or PNG.",
};

export default function RacePage() {
  return (
    <main className="flex flex-1 flex-col">
      <ErrorBoundary>
        <Workspace />
      </ErrorBoundary>
    </main>
  );
}
