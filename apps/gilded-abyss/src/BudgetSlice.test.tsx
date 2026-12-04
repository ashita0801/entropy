import { createEngine, createInMemoryEventStore, DEMO_NOW, resetDemo } from '@entropy/core';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { formatCents, formatCentsCount, formatDuration, parseAmount } from './format';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;

afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = '';
});

function setup() {
  let now = Date.UTC(2026, 11, 1, 9, 0);
  let id = 0;
  const engine = createEngine(createInMemoryEventStore());
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<App engine={engine} clock={() => now} newId={() => `id-${++id}`} />));

  const $ = <T extends Element>(selector: string) => {
    const element = container.querySelector<T>(selector);
    if (!element) throw new Error(`missing ${selector}`);
    return element;
  };
  const text = (selector: string) => container.querySelector(selector)?.textContent ?? '';
  const setValue = (element: HTMLInputElement | HTMLSelectElement, value: string) => {
    const proto = element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    act(() => {
      Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(element, value);
      element.dispatchEvent(new Event('input', { bubbles: true }));
      element.dispatchEvent(new Event('change', { bubbles: true }));
    });
  };
  const submit = (selector: string) =>
    act(() => {
      $(selector).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
  const click = (selector: string) => act(() => $<HTMLButtonElement>(selector).click());
  const advance = (ms: number) => {
    now += ms;
  };
  const record = (kind: 'income' | 'expense', amount: string, label: string) => {
    setValue($('#entry-kind'), kind);
    setValue($('#entry-amount'), amount);
    setValue($('#entry-label'), label);
    submit('#new-entry');
    advance(60_000);
  };
  const totals = () => ({
    income: text('#income-total'),
    expenses: text('#expense-total'),
    balance: text('#recorded-balance'),
    monthly: text('#monthly-commitments'),
  });

  return { engine, $, text, setValue, submit, click, advance, record, totals };
}

describe('Gilded Abyss budget slice (EA-6)', () => {
  it('records income and expenses, adds and cancels a subscription, and updates the totals', () => {
    const ui = setup();
    expect(ui.totals()).toEqual({ income: '0.00', expenses: '0.00', balance: '0.00', monthly: '0.00' });

    ui.record('income', '2500', 'Salary');
    ui.record('expense', '45.5', 'Groceries');
    expect(ui.totals()).toMatchObject({ income: '2500.00', expenses: '45.50', balance: '2454.50' });

    ui.setValue(ui.$('#sub-name'), 'Music stream');
    ui.setValue(ui.$('#sub-amount'), '9.99');
    ui.submit('#new-subscription');
    ui.advance(60_000);
    ui.setValue(ui.$('#sub-name'), 'Cloud backup');
    ui.setValue(ui.$('#sub-amount'), '2.99');
    ui.submit('#new-subscription');
    ui.advance(60_000);
    expect(ui.totals()).toMatchObject({ monthly: '12.98', balance: '2454.50' });

    ui.click('[aria-label="Cancel Music stream"]');
    expect(ui.totals()).toMatchObject({ monthly: '2.99', balance: '2454.50' });
    expect(ui.text('#cancelled-subscriptions')).toContain('Music stream');
    expect(ui.text('#active-subscriptions')).not.toContain('Music stream');
    expect(ui.engine.history().map((event) => event.type)).toEqual([
      'IncomeAdded',
      'ExpenseAdded',
      'SubscriptionAdded',
      'SubscriptionAdded',
      'SubscriptionCancelled',
    ]);
  });

  it('rejects an unparseable amount and an empty label in the UI with plain messages, writing nothing', () => {
    const ui = setup();
    ui.record('expense', '12,50', 'Lunch');
    expect(ui.text('#message')).toBe('Enter an amount such as 12 or 12.50.');
    ui.record('expense', '12.50', '  ');
    // Plain wording since 2026-12-04 (PLAIN_MESSAGES in @entropy/ui), never the engine's developer text.
    expect(ui.text('#message')).toBe('Enter a label for this entry (up to 120 characters), such as Groceries.');
    expect(ui.engine.history()).toHaveLength(0);
  });

  it('rewinds to an earlier recorded time read-only, then returns to now', () => {
    const ui = setup();
    ui.record('income', '100', 'Gift');
    ui.setValue(ui.$('#sub-name'), 'News');
    ui.setValue(ui.$('#sub-amount'), '5');
    ui.submit('#new-subscription');
    ui.advance(60_000);
    ui.click('[aria-label="Cancel News"]');
    const before = ui.engine.history();

    // Selecting an Engine Lens bead shows the world exactly as it was at that event.
    ui.click('[data-event-seq="1"]');
    expect(ui.text('#timeline-status')).toBe('Viewing the recorded state at 2026-12-01 09:01 UTC. Read-only.');
    expect(ui.totals()).toMatchObject({ income: '100.00', monthly: '5.00' });
    expect(ui.$<HTMLButtonElement>('[aria-label="Cancel News"]').disabled).toBe(true);
    expect(ui.$<HTMLFieldSetElement>('#new-entry fieldset').disabled).toBe(true);

    ui.click('#timeline-status + button');
    expect(ui.totals()).toMatchObject({ income: '100.00', monthly: '0.00' });
    expect(ui.engine.history()).toBe(before);
  });
});

describe('amount formatting', () => {
  it.each([
    ['12', 1200],
    ['12.5', 1250],
    ['12.05', 1205],
    [' 0.99 ', 99],
  ])('parses %s as %i cents', (input, cents) => {
    expect(parseAmount(input)).toBe(cents);
  });

  it.each(['', '12,50', '1.234', '-3', 'abc'])('rejects %j', (input) => {
    expect(parseAmount(input)).toBeUndefined();
  });

  it('formats integer cents without floating-point rounding', () => {
    expect([formatCents(0), formatCents(5), formatCents(245_450), formatCents(-1_205)]).toEqual(['0.00', '0.05', '2454.50', '-12.05']);
  });
});

describe('D-02 subscription signals with the demo seed', () => {
  function renderAt(engine: ReturnType<typeof resetDemo>, now: number) {
    const container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    act(() => root?.render(<App engine={engine} clock={() => now} newId={() => 'unused'} />));
    const signal = (subId: string, name: string) =>
      container.querySelector(`[data-testid="signals-${subId}"] [data-signal="${name}"]`)?.textContent ?? '';
    return { container, signal };
  }

  it('at DEMO_NOW, shows both seeded subscriptions as "Not a leak", with separate cost and age explanations', () => {
    const { signal } = renderAt(resetDemo(), DEMO_NOW);
    const aether = 'demo-subscription-aetherstream';
    expect(signal(aether, 'cost-amount')).toBe('1,800 cents per month');
    expect(signal(aether, 'cost')).toBe('Met: 1,800 cents per month is at or below the 100,000-cent monthly limit.');
    expect(signal(aether, 'age')).toBe('4 days');
    expect(signal(aether, 'review-age')).toBe('Not met yet: one calendar month since added is reached at 2026-12-27 12:00 UTC.');
    expect(signal(aether, 'leak')).toBe('Not a leak: a leak needs both conditions on an active subscription; the review age condition is not met.');

    const sandbox = 'demo-subscription-dev-sandbox';
    expect(signal(sandbox, 'cost-amount')).toBe('1,200 cents per month');
    expect(signal(sandbox, 'cost')).toBe('Met: 1,200 cents per month is at or below the 100,000-cent monthly limit.');
    expect(signal(sandbox, 'age')).toBe('3 days');
    expect(signal(sandbox, 'review-age')).toBe('Not met yet: one calendar month since added is reached at 2026-12-28 12:00 UTC.');
    expect(signal(sandbox, 'leak')).toBe('Not a leak: a leak needs both conditions on an active subscription; the review age condition is not met.');
  });

  it('after DEMO_NOW, at AetherStream\'s review due instant (2026-12-27 12:00 UTC), labels only AetherStream a leak and cancels nothing', () => {
    const engine = resetDemo();
    const before = engine.history();
    const { container, signal } = renderAt(engine, Date.UTC(2026, 11, 27, 12, 0, 0));
    const aether = 'demo-subscription-aetherstream';
    expect(signal(aether, 'review-age')).toBe('Met: one calendar month since added was reached at 2026-12-27 12:00 UTC.');
    expect(signal(aether, 'leak')).toBe('Leak: the subscription is active and both the cost and review-age conditions are met.');
    expect(signal('demo-subscription-dev-sandbox', 'leak')).toContain('Not a leak');
    expect(container.querySelector('#active-subscriptions')?.textContent).toContain('AetherStream Ultra');
    expect(engine.history()).toBe(before);
    expect(engine.history().some((event) => event.type === 'SubscriptionCancelled')).toBe(false);
  });
});

describe('signal formatting', () => {
  it.each([
    [0, '0 hours'],
    [3_600_000, '1 hour'],
    [86_400_000, '1 day'],
    [4 * 86_400_000, '4 days'],
    [86_400_000 + 6 * 3_600_000, '1 day 6 hours'],
  ])('formats %i ms as %s', (ms, text) => {
    expect(formatDuration(ms)).toBe(text);
  });

  it('formats integer cents with separators and no currency', () => {
    expect([formatCentsCount(0), formatCentsCount(1_800), formatCentsCount(100_000), formatCentsCount(1_234_567)]).toEqual(['0', '1,800', '100,000', '1,234,567']);
  });
});
