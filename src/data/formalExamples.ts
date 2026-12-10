/**
 * Bundled Formal Lab examples: three theorems for the Math Proof Studio and
 * three spec-vs-implementation templates for the Code Spec Playground.
 *
 * Core Lean 4 only (no Mathlib, no Batteries), so checks stay fast. Every
 * source here is checked by real Lean with `pnpm lean:record`, which writes
 * the recordings the app shows when no local runner is up
 * (`public/formal/<id>.json`). Edit a source → re-run `pnpm lean:record`.
 *
 * Sources are plain strings: avoid backticks and "${" in the Lean text.
 */
import type { FormalExample } from "../core/formal/types";

const INFINITE_PRIMES = String.raw`/-!
# Euclid: there are infinitely many primes

For every n there is a prime p > n. Take any prime factor p of n! + 1.
If p ≤ n then p divides n!, so p divides (n! + 1) − n! = 1, which is absurd.

Core Lean has no Nat.Prime or factorial, so both are defined here.
-/
namespace FormalLab

/-- p is prime: at least 2, and its only divisors are 1 and p. -/
def IsPrime (p : Nat) : Prop := 2 ≤ p ∧ ∀ m, m ∣ p → m = 1 ∨ m = p

/-- n! -/
def fact : Nat → Nat
  | 0 => 1
  | n + 1 => (n + 1) * fact n

theorem fact_pos (n : Nat) : 0 < fact n := by
  induction n with
  | zero => decide
  | succ n ih => exact Nat.mul_pos (Nat.succ_pos n) ih

/-- Every m with 1 ≤ m ≤ n divides n!. -/
theorem dvd_fact {m n : Nat} (hm : 0 < m) (hmn : m ≤ n) : m ∣ fact n := by
  induction n with
  | zero => omega
  | succ n ih =>
    rw [fact]
    rcases Nat.lt_or_eq_of_le hmn with h | h
    · exact Nat.dvd_trans (ih (by omega)) (Nat.dvd_mul_left (fact n) (n + 1))
    · rw [h]
      exact Nat.dvd_mul_right (n + 1) (fact n)

/-- Every n ≥ 2 has a prime factor (strong induction on n). -/
theorem exists_prime_dvd (n : Nat) (hn : 2 ≤ n) : ∃ p, IsPrime p ∧ p ∣ n := by
  by_cases hp : IsPrime n
  · exact ⟨n, hp, Nat.dvd_refl n⟩
  · have ⟨m, hmn, hm1, hmn'⟩ : ∃ m, m ∣ n ∧ m ≠ 1 ∧ m ≠ n := by
      apply Classical.byContradiction
      intro hnone
      apply hp
      refine ⟨hn, fun m hm => ?_⟩
      apply Classical.byContradiction
      intro hne
      exact hnone ⟨m, hm, fun h => hne (Or.inl h), fun h => hne (Or.inr h)⟩
    have hm0 : 0 < m := Nat.pos_of_dvd_of_pos hmn (by omega)
    have hle : m ≤ n := Nat.le_of_dvd (by omega) hmn
    have ⟨p, hp', hpm⟩ := exists_prime_dvd m (by omega)
    exact ⟨p, hp', Nat.dvd_trans hpm hmn⟩
termination_by n
decreasing_by omega

theorem infinitely_many_primes (n : Nat) : ∃ p, n < p ∧ IsPrime p := by
  have h2 : 2 ≤ fact n + 1 := by
    have := fact_pos n
    omega
  have ⟨p, hp, hdvd⟩ := exists_prime_dvd (fact n + 1) h2
  refine ⟨p, ?_, hp⟩
  apply Classical.byContradiction
  intro hle
  have hp2 := hp.1
  have hfact : p ∣ fact n := dvd_fact (by omega) (by omega)
  have hone : p ∣ 1 := (Nat.dvd_add_right hfact).mp hdvd
  have := Nat.le_of_dvd (by decide) hone
  omega

end FormalLab
`;

const GAUSS_SUM = String.raw`/-!
# Gauss: 0 + 1 + ⋯ + n = n(n + 1) / 2

Stated without division: 2 · (0 + 1 + ⋯ + n) = n · (n + 1).
Proof by induction on n.
-/
namespace FormalLab

/-- 0 + 1 + ⋯ + n -/
def sumTo : Nat → Nat
  | 0 => 0
  | n + 1 => sumTo n + (n + 1)

theorem gauss_sum (n : Nat) : 2 * sumTo n = n * (n + 1) := by
  induction n with
  | zero => rfl
  | succ n ih =>
    rw [sumTo, Nat.mul_add, ih]
    rw [Nat.mul_comm n (n + 1), Nat.mul_comm 2 (n + 1), ← Nat.mul_add]

end FormalLab
`;

const DE_MORGAN = String.raw`/-!
# De Morgan's laws in constructive logic

Three of the four directions hold without classical reasoning, so these
proofs use no axioms at all. The fourth, ¬(p ∧ q) → ¬p ∨ ¬q, needs the law
of excluded middle and is deliberately left out.
-/
namespace FormalLab

theorem not_or_iff (p q : Prop) : ¬(p ∨ q) ↔ ¬p ∧ ¬q := by
  constructor
  · intro h
    exact ⟨fun hp => h (Or.inl hp), fun hq => h (Or.inr hq)⟩
  · intro ⟨hnp, hnq⟩ h
    cases h with
    | inl hp => exact hnp hp
    | inr hq => exact hnq hq

theorem not_and_of_not_or_not (p q : Prop) : ¬p ∨ ¬q → ¬(p ∧ q) := by
  intro h ⟨hp, hq⟩
  cases h with
  | inl hnp => exact hnp hp
  | inr hnq => exact hnq hq

end FormalLab
`;

const SORTED_DEDUP = String.raw`/-!
# Verified sorting & deduplication

Specification: keep the first copy of each value, scanning everything kept
so far (simple, quadratic). Implementation: on a sorted list, duplicates are
adjacent, so one pass comparing neighbours is enough (linear).

Proved: the fast version keeps exactly the same values, and turns a sorted
list into a strictly increasing one (so no duplicates are left).
-/
namespace FormalLab

/-! ## Specification -/

def specDedup : List Nat → List Nat
  | [] => []
  | x :: xs => if x ∈ specDedup xs then specDedup xs else x :: specDedup xs

/-! ## Implementation -/

def fastDedup : List Nat → List Nat
  | [] => []
  | [x] => [x]
  | x :: y :: rest =>
    if x = y then fastDedup (y :: rest) else x :: fastDedup (y :: rest)

/-! ## Correctness -/

theorem mem_specDedup (l : List Nat) (a : Nat) : a ∈ specDedup l ↔ a ∈ l := by
  induction l generalizing a with
  | nil => simp [specDedup]
  | cons x xs ih =>
    unfold specDedup
    split <;> simp_all

theorem mem_fastDedup (l : List Nat) (a : Nat) : a ∈ fastDedup l ↔ a ∈ l := by
  fun_induction fastDedup l <;> simp_all

/-- Same values as the specification. -/
theorem fastDedup_same_values (l : List Nat) (a : Nat) :
    a ∈ fastDedup l ↔ a ∈ specDedup l := by
  rw [mem_fastDedup, mem_specDedup]

/-- Sorted in, strictly increasing out. -/
theorem fastDedup_strict (l : List Nat) (h : l.Pairwise (· ≤ ·)) :
    (fastDedup l).Pairwise (· < ·) := by
  fun_induction fastDedup l with
  | case1 => simp
  | case2 x => simp
  | case3 y rest ih =>
    exact ih (List.pairwise_cons.mp h).2
  | case4 x y rest hxy ih =>
    have hy := (List.pairwise_cons.mp h).2
    refine List.pairwise_cons.mpr ⟨fun z hz => ?_, ih hy⟩
    have hxz : x ≤ z := (List.pairwise_cons.mp h).1 z ((mem_fastDedup _ z).mp hz)
    have hxy' : x ≤ y := (List.pairwise_cons.mp h).1 y (by simp)
    rcases (List.mem_cons.mp ((mem_fastDedup _ z).mp hz)) with hzy | hzr
    · omega
    · have := (List.pairwise_cons.mp hy).1 z hzr
      omega

/-! ## Evaluation: comparisons made on sorted inputs with duplicates -/

/-- Comparisons the specification makes (each membership test scans the kept list). -/
def specSteps : List Nat → Nat
  | [] => 0
  | x :: xs =>
    let kept := specDedup xs
    let scan := match kept.idxOf? x with
      | some i => i + 1
      | none => kept.length
    specSteps xs + scan

/-- Comparisons the fast version makes: one per neighbouring pair. -/
def fastSteps : List Nat → Nat
  | [] => 0
  | [_] => 0
  | _ :: y :: rest => 1 + fastSteps (y :: rest)

/-- 0, 0, 1, 1, 2, 2, …: n values, each repeated twice. -/
def input (n : Nat) : List Nat := (List.range n).map (· / 2)

#eval fastDedup (input 10)
#eval [10, 20, 40, 80, 160].map fun n => (n, specSteps (input n), fastSteps (input n))

end FormalLab
`;

const DOCUMENT_WORKFLOW = String.raw`/-!
# Finite state machine safety: no approval without review

A document moves Draft → Review → Approved, or Review → Rejected → Draft.
Proved for every possible sequence of actions: a document that starts as a
draft and ends up approved passed through Review on the way.
-/
namespace FormalLab

/-! ## Specification -/

inductive DocState where
  | draft | review | approved | rejected
  deriving DecidableEq, Repr

inductive Action where
  | submit | approve | reject | revise
  deriving DecidableEq, Repr

/-- The allowed transitions; any other action leaves the state unchanged. -/
def step : DocState → Action → DocState
  | .draft, .submit => .review
  | .review, .approve => .approved
  | .review, .reject => .rejected
  | .rejected, .revise => .draft
  | s, _ => s

/-! ## Implementation: states and actions packed as numbers, one lookup table -/

def DocState.code : DocState → Nat
  | .draft => 0 | .review => 1 | .approved => 2 | .rejected => 3

def DocState.ofCode : Nat → DocState
  | 1 => .review | 2 => .approved | 3 => .rejected | _ => .draft

def Action.code : Action → Nat
  | .submit => 0 | .approve => 1 | .reject => 2 | .revise => 3

/-- Row = state, column = action. -/
def table : Array Nat := #[1, 0, 0, 0,  1, 2, 3, 1,  2, 2, 2, 2,  3, 3, 3, 0]

def fastStep (s : DocState) (a : Action) : DocState :=
  DocState.ofCode (table.getD (s.code * 4 + a.code) 0)

/-! ## Correctness -/

/-- The table agrees with the specification on all 16 inputs. -/
theorem fastStep_eq_step (s : DocState) (a : Action) : fastStep s a = step s a := by
  cases s <;> cases a <;> rfl

def run (s : DocState) : List Action → DocState
  | [] => s
  | a :: as => run (step s a) as

/-- Every state visited, starting with s. -/
def trace (s : DocState) : List Action → List DocState
  | [] => [s]
  | a :: as => s :: trace (step s a) as

theorem approved_only_from_review (s : DocState) (a : Action)
    (h : step s a = .approved) : s = .review ∨ s = .approved := by
  cases s <;> cases a <;> simp_all [step]

theorem review_before_approved (as : List Action) :
    ∀ s, s ≠ .approved → run s as = .approved → .review ∈ trace s as := by
  induction as with
  | nil =>
    intro s hs h
    exact absurd h hs
  | cons a as ih =>
    intro s hs h
    rw [trace, List.mem_cons]
    by_cases hr : s = .review
    · exact Or.inl hr.symm
    · right
      apply ih (step s a)
      · intro hstep
        rcases approved_only_from_review s a hstep with h' | h'
        · exact hr h'
        · exact hs h'
      · exact h

/-- The safety property: from Draft, Approved is never reached without Review. -/
theorem draft_never_bypasses_review (as : List Action)
    (h : run .draft as = .approved) : .review ∈ trace .draft as :=
  review_before_approved as .draft (by decide) h

/-! ## Evaluation -/

def allStates : List DocState := [.draft, .review, .approved, .rejected]
def allActions : List Action := [.submit, .approve, .reject, .revise]

-- Every transition that changes the state: (from, action, to).
#eval allStates.flatMap fun s =>
  (allActions.filter fun a => step s a ≠ s).map fun a => (s, a, step s a)

#eval trace .draft [.submit, .reject, .revise, .submit, .approve]

end FormalLab
`;

const LEDGER = String.raw`/-!
# Total, bounds-safe ledger reducer

Two classic runtime failures, ruled out at compile time:
1. Out-of-bounds reads. Every array index below carries a proof that it is in
   range, so the compiled code cannot panic.
2. Overdrafts. A transaction that would take the balance below zero is
   rejected, and Lean proves the balance stays ≥ 0 for every input.
-/
namespace FormalLab

/-! ## Specification -/

structure Ledger where
  balance : Int
  accepted : Nat
  rejected : Nat
  deriving Repr

def applyTx (l : Ledger) (amount : Int) : Ledger :=
  if 0 ≤ l.balance + amount then
    { l with balance := l.balance + amount, accepted := l.accepted + 1 }
  else
    { l with rejected := l.rejected + 1 }

/-- Reference: replay a list of amounts one by one. -/
def specReplay (l : Ledger) : List Int → Ledger
  | [] => l
  | a :: as => specReplay (applyTx l a) as

/-! ## Implementation -/

def empty : Ledger := ⟨0, 0, 0⟩

/-- Fold over a packed array. -/
def replay (txs : Array Int) : Ledger := txs.foldl applyTx empty

/-- Sum of txs[i], txs[i+1], …. The index proof h makes txs[i] safe;
    delete "h :" and Lean refuses to compile the read. -/
def sumFrom (txs : Array Int) (i : Nat) : Int :=
  if h : i < txs.size then txs[i] + sumFrom txs (i + 1) else 0
termination_by txs.size - i

/-! ## Correctness -/

theorem replay_eq_spec (txs : Array Int) : replay txs = specReplay empty txs.toList := by
  rw [replay, ← Array.foldl_toList]
  generalize empty = l
  induction txs.toList generalizing l with
  | nil => rfl
  | cons a as ih => exact ih (applyTx l a)

theorem applyTx_nonneg (l : Ledger) (a : Int) (h : 0 ≤ l.balance) :
    0 ≤ (applyTx l a).balance := by
  unfold applyTx
  split <;> simp_all

/-- No input can drive the balance negative. -/
theorem replay_nonneg (txs : Array Int) : 0 ≤ (replay txs).balance := by
  unfold replay
  apply Array.foldl_induction (motive := fun _ (l : Ledger) => 0 ≤ l.balance)
  · decide
  · intro _ l h
    exact applyTx_nonneg l _ h

/-! ## Evaluation -/

def sample : Array Int := #[100, -30, -90, 45, -200, 60, -75]

#eval replay sample
#eval sumFrom sample 0

end FormalLab
`;

export const FORMAL_EXAMPLES: readonly FormalExample[] = [
  {
    id: "infinite-primes",
    workspace: "math",
    title: "Infinitude of primes",
    summary: "Euclid: for every n there is a prime larger than n.",
    source: INFINITE_PRIMES,
  },
  {
    id: "gauss-sum",
    workspace: "math",
    title: "Sum of the first n naturals",
    summary: "2 · (0 + 1 + ⋯ + n) = n(n + 1), by induction.",
    source: GAUSS_SUM,
  },
  {
    id: "de-morgan",
    workspace: "math",
    title: "De Morgan's laws (constructive)",
    summary: "The three directions that need no classical logic.",
    source: DE_MORGAN,
  },
  {
    id: "sorted-dedup",
    workspace: "code",
    title: "Verified sorting & deduplication",
    summary:
      "A linear dedup for sorted lists keeps the same values and leaves no duplicates.",
    source: SORTED_DEDUP,
  },
  {
    id: "document-workflow",
    workspace: "code",
    title: "State machine: no approval without review",
    summary:
      "Draft → Review → Approved can never skip Review, for any action sequence.",
    source: DOCUMENT_WORKFLOW,
  },
  {
    id: "ledger-reducer",
    workspace: "code",
    title: "Bounds-safe ledger reducer",
    summary:
      "Proven array indices and a balance that provably never goes negative.",
    source: LEDGER,
  },
];

export function getFormalExample(id: string): FormalExample | undefined {
  return FORMAL_EXAMPLES.find((e) => e.id === id);
}
