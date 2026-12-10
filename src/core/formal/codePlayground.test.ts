import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { getFormalExample } from "../../data/formalExamples";
import {
  buildPlayground,
  joinSpecImpl,
  layoutStateMachine,
  splitSpecImpl,
} from "./codePlayground";
import {
  parseLeanValue,
  splitTopLevel,
  stateTrace,
  stepTable,
  transitionList,
} from "./leanValue";
import { buildProofDocument } from "./proofDocument";
import type { LeanCheck } from "./types";

const recording = (id: string) =>
  JSON.parse(
    readFileSync(join(process.cwd(), "public", "formal", `${id}.json`), "utf8"),
  ) as LeanCheck;

describe("parseLeanValue", () => {
  it("reads numbers, lists, arrays, tuples and strings", () => {
    expect(parseLeanValue("-190")).toEqual({
      kind: "num",
      value: -190,
      text: "-190",
    });
    expect(parseLeanValue("#[1, -2] ")).toEqual({
      kind: "list",
      array: true,
      items: [
        { kind: "num", value: 1, text: "1" },
        { kind: "num", value: -2, text: "-2" },
      ],
    });
    expect(parseLeanValue('("a\\"b", [])')).toEqual({
      kind: "tuple",
      items: [
        { kind: "str", value: 'a"b' },
        { kind: "list", array: false, items: [] },
      ],
    });
  });

  it("reads structures and constructor applications", () => {
    expect(
      parseLeanValue("{ balance := 100, owner := some (Foo.bar 2) }"),
    ).toEqual({
      kind: "struct",
      fields: [
        { name: "balance", value: { kind: "num", value: 100, text: "100" } },
        {
          name: "owner",
          value: {
            kind: "ctor",
            name: "some",
            short: "some",
            args: [
              {
                kind: "ctor",
                name: "Foo.bar",
                short: "bar",
                args: [{ kind: "num", value: 2, text: "2" }],
              },
            ],
          },
        },
      ],
    });
  });

  it("rejects text that isn't a value", () => {
    expect(parseLeanValue("unknown identifier 'x'")).toBeNull();
    expect(parseLeanValue("[1, 2")).toBeNull();
    expect(parseLeanValue("")).toBeNull();
  });
});

describe("shape detectors", () => {
  it("names step-table columns from the #eval tuple", () => {
    const v = parseLeanValue("[(10, 15, 9), (20, 55, 19), (40, 210, 39)]")!;
    expect(
      stepTable(
        v,
        "#eval [10, 20, 40].map fun n => (n, specSteps (input n), fastSteps (input n))",
      ),
    ).toEqual({
      xLabel: "n",
      x: [10, 20, 40],
      series: [
        { name: "specSteps", values: [15, 55, 210] },
        { name: "fastSteps", values: [9, 19, 39] },
      ],
    });
    // Unreadable command: generic names.
    expect(stepTable(v)?.series.map((s) => s.name)).toEqual([
      "column 2",
      "column 3",
    ]);
    // First column must grow.
    expect(stepTable(parseLeanValue("[(2, 1), (1, 3)]")!)).toBeNull();
    expect(stepTable(parseLeanValue("[0, 1, 2]")!)).toBeNull();
  });

  it("finds transitions and traces of one enum type", () => {
    expect(
      transitionList(parseLeanValue("[(S.a, A.go, S.b), (S.b, A.back, S.a)]")!),
    ).toEqual([
      { from: "a", action: "go", to: "b" },
      { from: "b", action: "back", to: "a" },
    ]);
    expect(transitionList(parseLeanValue("[(S.a, A.go, T.b)]")!)).toBeNull();
    expect(stateTrace(parseLeanValue("[S.a, S.b, S.a]")!)).toEqual([
      "a",
      "b",
      "a",
    ]);
    expect(stateTrace(parseLeanValue("[S.a, T.b]")!)).toBeNull();
    expect(stateTrace(parseLeanValue("[S.a]")!)).toBeNull();
  });

  it("splits at top-level commas only", () => {
    expect(splitTopLevel("n, f (a, b), ⟨c, d⟩")).toEqual([
      "n",
      "f (a, b)",
      "⟨c, d⟩",
    ]);
  });
});

describe("layoutStateMachine", () => {
  const layout = layoutStateMachine([
    { from: "draft", action: "submit", to: "review" },
    { from: "review", action: "approve", to: "approved" },
    { from: "review", action: "reject", to: "rejected" },
    { from: "rejected", action: "revise", to: "draft" },
    { from: "rejected", action: "reopen", to: "draft" },
  ]);

  it("layers states by distance from the start", () => {
    const at = Object.fromEntries(layout.nodes.map((n) => [n.id, n]));
    expect([at.draft.layer, at.review.layer, at.approved.layer]).toEqual([
      0, 1, 2,
    ]);
    expect(at.rejected.layer).toBe(2);
    expect(at.approved.x).toBe(at.rejected.x);
    expect(at.approved.y).not.toBe(at.rejected.y);
  });

  it("merges parallel moves and marks back edges", () => {
    expect(layout.edges).toHaveLength(4);
    expect(layout.edges.find((e) => e.from === "rejected")).toEqual({
      from: "rejected",
      to: "draft",
      label: "revise / reopen",
      back: true,
    });
    expect(layout.edges.filter((e) => e.back)).toHaveLength(1);
  });
});

describe("splitSpecImpl", () => {
  it("splits at the Implementation heading and joins back exactly", () => {
    for (const id of ["sorted-dedup", "document-workflow", "ledger-reducer"]) {
      const src = getFormalExample(id)!.source;
      const split = splitSpecImpl(src)!;
      expect(split.impl.startsWith("/-! ## Implementation")).toBe(true);
      expect(split.spec).toContain("## Specification");
      expect(src.split("\n")[split.implStartLine - 1]).toMatch(
        /^\/-! ## Implementation/,
      );
      expect(joinSpecImpl(split.spec, split.impl)).toBe(src);
    }
    expect(splitSpecImpl("theorem t : True := trivial")).toBeNull();
  });
});

describe("buildPlayground on the recorded templates", () => {
  it("sorted-dedup: sections, theorems and a step chart", () => {
    const p = buildPlayground(buildProofDocument(recording("sorted-dedup")));
    expect(p.sections.map((s) => s.title)).toEqual([
      "Specification",
      "Implementation",
      "Correctness",
      "Evaluation: comparisons made on sorted inputs with duplicates",
    ]);
    expect(p.theorems.every((t) => t.status === "verified")).toBe(true);
    const chart = p.evals.find((e) => e.steps)?.steps;
    expect(chart).toEqual({
      xLabel: "n",
      x: [10, 20, 40, 80, 160],
      series: [
        { name: "specSteps", values: [15, 55, 210, 820, 3240] },
        { name: "fastSteps", values: [9, 19, 39, 79, 159] },
      ],
    });
    expect(p.machine).toBeNull();
  });

  it("document-workflow: state machine and its trace", () => {
    const p = buildPlayground(
      buildProofDocument(recording("document-workflow")),
    );
    expect(p.machine?.nodes.map((n) => n.id)).toEqual([
      "draft",
      "review",
      "approved",
      "rejected",
    ]);
    expect(
      p.machine?.edges.map((e) => `${e.from}-${e.label}->${e.to}`),
    ).toEqual([
      "draft-submit->review",
      "review-approve->approved",
      "review-reject->rejected",
      "rejected-revise->draft",
    ]);
    expect(p.trace).toEqual([
      "draft",
      "review",
      "rejected",
      "draft",
      "review",
      "approved",
    ]);
  });

  it("ledger-reducer: structured values, no special visual", () => {
    const p = buildPlayground(buildProofDocument(recording("ledger-reducer")));
    expect(p.evals.map((e) => e.value?.kind)).toEqual(["struct", "num"]);
    expect(p.evals.every((e) => !e.steps && !e.transitions)).toBe(true);
  });
});
