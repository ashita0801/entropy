/** Gaps from docs/TEST_PLAN.md: Gilded Abyss reveals, decay captions, the Decay demo in this realm. */
import { decayOf, DEMO_NOW, project, resetDecayDemo, resetDemo, type Decay } from '@entropy/core';
import { describeDecay, lightlessReveals } from '@entropy/ui';
import { describe, expect, it } from 'vitest';
import { formatCents } from './format';

describe('Lightless Hour reveals in Gilded Abyss', () => {
  it('reveals each active contract, marks leaks, and the recorded coverage', () => {
    const at = Date.UTC(2026, 11, 28, 13);
    const reveals = lightlessReveals(resetDemo().stateAt(at), 'gilded-abyss', formatCents);
    expect(reveals.map((r) => r.text)).toEqual([
      '"AetherStream Ultra" drains 18.00 a month, unreviewed.',
      '"Unused Dev Sandbox" drains 12.00 a month, unreviewed.',
      expect.stringMatching(/^Your recorded balance covers \d+\.\d months of contracts\. Then what\?$/),
    ]);
  });

  it('says nothing hides when there is nothing to reveal', () => {
    const empty = resetDemo();
    empty.submit({ type: 'CancelSubscription', commandId: 'a', issuedAt: DEMO_NOW, subscriptionId: 'demo-subscription-aetherstream' });
    empty.submit({ type: 'CancelSubscription', commandId: 'b', issuedAt: DEMO_NOW, subscriptionId: 'demo-subscription-dev-sandbox' });
    expect(lightlessReveals(empty.stateAt(DEMO_NOW), 'gilded-abyss', formatCents)).toEqual([{ id: 'none', text: 'Nothing hides here. Yet.' }]);
  });
});

describe('Decay captions', () => {
  it('name every signal with counts, singular and plural', () => {
    const decay: Decay = {
      realm: 'gilded-abyss',
      asOf: 0,
      level: 2,
      total: 3,
      signals: [
        { kind: 'leaking-subscription', count: 2, entityIds: ['a', 'b'] },
        { kind: 'over-budget', count: 1, entityIds: ['monthly-budget'] },
      ],
    };
    expect(describeDecay(decay)).toBe('Decay 2 of 4 (Fading): 2 leaking contracts, over the monthly budget.');
    expect(describeDecay({ ...decay, level: 0, total: 0, signals: [] })).toBe('Decay 0 of 4: nothing is neglected.');
  });

  it('in the Decay demo, Gilded Abyss reaches an overdue bill and both leaks within +13 days, on top of the exceeded budget', () => {
    const engine = resetDecayDemo();
    const decay = decayOf(project(engine.history(), { fromAsOf: DEMO_NOW, toAsOf: DEMO_NOW + 13 * 86_400_000 }).at, 'gilded-abyss');
    expect(describeDecay(decay)).toBe('Decay 3 of 4 (Crumbling): 2 leaking contracts, 1 overdue bill, over the monthly budget.');
  });
});
