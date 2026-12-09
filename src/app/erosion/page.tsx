import type { Metadata } from "next";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { ErosionWorkspace } from "@/components/erosion/ErosionWorkspace";

export const metadata: Metadata = {
  title: "Code terrain · Data Stage",
  description:
    "Experimental: a repository as 3D terrain. Commits raise files, neglect erodes them below a relevance water table.",
};

export default function ErosionPage() {
  return (
    <main className="flex flex-1 flex-col">
      <ErrorBoundary>
        <ErosionWorkspace />
      </ErrorBoundary>
    </main>
  );
}
