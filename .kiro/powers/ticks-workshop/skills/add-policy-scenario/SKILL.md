---
name: add-policy-scenario
description: Add or change a replayable policy field for ENTROPY policy replay (Engine Lens "what if the rules were different?") without changing recorded history or the engine's own policies.
---

# Add a policy scenario field

Use when a policy value should become adjustable in policy replay (`packages/entropy-core/src/policyReplay.ts`, `packages/entropy-ui/src/PolicyReplayPanel.tsx`).

1. Confirm the value already exists in a frozen, versioned policy in `packages/entropy-core/src/policy.ts` or `projection.ts` (`SUBSCRIPTION_LEAK_POLICY`, `PRICE_IN_TIME_POLICY`). Do not invent a policy. A new policy needs owner approval and a `docs/DECISIONS.md` entry.
2. List exactly which derived values the field can change. A value recorded in an event (for example a postponed due date) can never change under replay; say so.
3. Add the field to `PolicySet` and `DEFAULT_POLICY_SET` (equal to the recorded policy), and recompute only those derived values in `policyReplay.ts`. Never edit the engine's constants or `stateAt`.
4. Give the field a label, unit, minimum and maximum in the panel, with a validation message.
5. Tests: the default set reproduces recorded derived values exactly; the field changes the expected values; the event log is byte-identical before and after replay (invariant I4); recorded state is unchanged (I5).
6. Update the table in `.kiro/specs/enhancement-pack/design.md` (policy field and the values it drives).
7. Verify: `pnpm test:invariants`, `pnpm check`.
