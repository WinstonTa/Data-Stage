import type { Metadata } from "next";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { FormalLabWorkspace } from "@/components/formal/FormalLabWorkspace";

export const metadata: Metadata = {
  title: "Math Proof Studio",
  description:
    "Experimental: write Lean 4 proofs, check them with Lean, and read them typeset as a paper.",
};

export default function FormalLabPage() {
  return (
    <main className="flex flex-1 flex-col">
      <ErrorBoundary>
        <FormalLabWorkspace studio="math" />
      </ErrorBoundary>
    </main>
  );
}
