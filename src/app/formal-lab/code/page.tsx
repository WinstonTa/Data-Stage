import type { Metadata } from "next";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { FormalLabWorkspace } from "@/components/formal/FormalLabWorkspace";

export const metadata: Metadata = {
  title: "Code Spec Playground",
  description:
    "Experimental: write an implementation next to its specification and let Lean prove they agree.",
};

export default function CodeSpecPlaygroundPage() {
  return (
    <main className="flex flex-1 flex-col">
      <ErrorBoundary>
        <FormalLabWorkspace studio="code" />
      </ErrorBoundary>
    </main>
  );
}
