import { DEMO_NOW, resetDemo, type Engine } from '@entropy/core';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './App';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = '';
});

function setup(engine: Engine = resetDemo()) {
  let id = 0;
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<App engine={engine} clock={() => DEMO_NOW} newId={() => `id-${++id}`} />));
  const $ = <T extends Element>(selector: string) => {
    const element = container.querySelector<T>(selector);
    if (!element) throw new Error(`missing ${selector}`);
    return element;
  };
  const text = (selector: string) => container.querySelector(selector)?.textContent ?? '';
  const setValue = (element: HTMLInputElement, value: string) =>
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(element, value);
      element.dispatchEvent(new Event('input', { bubbles: true }));
    });
  const click = (selector: string) => act(() => $<HTMLButtonElement>(selector).click());
  return { engine, container, $, text, setValue, click };
}

describe('monthly budget', () => {
  it('shows recorded expenses and subscriptions as separate sub-totals against the limit', () => {
    const ui = setup();
    expect(ui.text('#budget-limit')).toBe('No limit set');
    expect(ui.text('#budget-recorded')).toBe('145.00');
    expect(ui.text('#budget-subscriptions')).toBe('30.00');
    expect(ui.text('#budget-committed')).toBe('175.00');
    ui.setValue(ui.$('#budget-amount'), '150');
    act(() => ui.$<HTMLFormElement>('#budget-form').requestSubmit());
    expect(ui.engine.history().at(-1)).toMatchObject({ type: 'MonthlyBudgetLimitSet', payload: { limitCents: 15_000 } });
    expect(ui.text('#budget-limit')).toBe('150.00');
    expect(ui.text('#budget-remaining')).toBe('25.00');
    expect(ui.text('[data-testid="monthly-budget"]')).toContain('Over the limit by');
    // No subscription was turned into an expense.
    expect(ui.engine.history().filter((e) => e.type === 'ExpenseAdded')).toHaveLength(1);
  });
});

describe('ledger void', () => {
  it('asks for confirmation, then appends a reversal and keeps the original entry', () => {
    const ui = setup();
    const before = ui.engine.history().length;
    ui.click('[aria-label="Void Takeout and Supplies"]');
    ui.click('.void-confirm button:last-of-type'); // Keep
    expect(ui.engine.history()).toHaveLength(before);
    ui.click('[aria-label="Void Takeout and Supplies"]');
    ui.click('.void-confirm button:first-of-type'); // Confirm void
    const last = ui.engine.history().at(-1)!;
    expect(last).toMatchObject({ type: 'LedgerEntryVoided', payload: { kind: 'expense', amountCents: 14_500 } });
    expect(ui.text('#expense-total')).toBe('0.00');
    expect(ui.text('#ledger')).toContain('Takeout and Supplies');
    expect(ui.text('#ledger')).toContain('Voided');
    expect(ui.container.querySelector('[aria-label="Void Takeout and Supplies"]')).toBeNull();
  });
});

describe('What if I cancel?', () => {
  it('previews avoided charges without recording anything', () => {
    const ui = setup();
    const before = ui.engine.history().length;
    ui.click('[aria-label="What if I cancel AetherStream Ultra?"]');
    const preview = ui.text('.cancel-preview');
    expect(preview).toContain('Hypothetical');
    expect(ui.text('[data-preview="avoided"]')).toContain('3 × 18.00 = 54.00');
    expect(ui.text('[data-preview="monthly"]')).toBe('30.00 → 12.00');
    expect(ui.engine.history()).toHaveLength(before);
    expect(ui.engine.stateAt(DEMO_NOW).budget.subscriptions.every((s) => s.status === 'active')).toBe(true);
  });
});
