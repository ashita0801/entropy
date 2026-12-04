---
name: write-adr
description: Record an ENTROPY design or product decision in docs/DECISIONS.md with its exact status, so docs never claim more than the evidence.
---

# Record a decision

Use whenever the owner approves a rule, a contract change, a policy value or a scope change, or when Kiro makes a technical choice others must know.

1. Add a row to `docs/DECISIONS.md` with the next `DEC-` number: the decision in one or two plain sentences, with exact names (commands, events, files, values).
2. Status uses only these words, in order of strength: Proposed, Owner-approved (with date), Implemented, Tested (automated tests in this repository), Verified in the integrated application (real browser on the integrated host, with the run). Never write a stronger status than the evidence.
3. If it supersedes an earlier decision, say which one and what changed. Keep the old row.
4. If something was rejected, name the rejected option and why in one clause.
5. If the decision changes a contract or engine rule, also check `docs/INVARIANTS.md` and the invariant generator.
6. Add a matching row to `docs/KIRO_USAGE.md` when Kiro did the work: problem, ask, result, verification, impact.
