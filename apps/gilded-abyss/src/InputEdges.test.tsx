/**
 * Edge cases in what a visitor types into the Gilded Abyss forms (added 2026-12-04, docs/TEST_PLAN.md).
 * A wrong value must never record anything, and must get the same plain hint as any other invalid amount.
 */
import { DEMO_NOW, resetDemo, type Engine } from '@entropy/core';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { PLAIN_MESSAGES } from '@entropy/ui';
import { App } from './App';
import { parseAmount } from './format';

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
  const setValue = (selector: string, value: string) =>
    act(() => {
      const element = $<HTMLInputElement>(selector);
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(element, value);
      element.dispatchEvent(new Event('input', { bubbles: true }));
    });
  const submit = (form: string) => act(() => $<HTMLFormElement>(form).requestSubmit());
  const message = () => container.querySelector('#message')?.textContent ?? '';
  return { engine, setValue, submit, message };
}

/** Fills a form, submits it, and returns the message shown and how many events were added. */
function attempt(ui: ReturnType<typeof setup>, form: string, fields: Record<string, string>) {
  const before = ui.engine.history().length;
  for (const [selector, value] of Object.entries(fields)) ui.setValue(selector, value);
  ui.submit(form);
  return { message: ui.message(), added: ui.engine.history().length - before };
}

describe('amount parsing (parseAmount)', () => {
  it.each([
    ['999999999.99', 99_999_999_999],
    ['0.01', 1],
    ['7', 700],
    ['  7.5\t', 750],
    ['007', 700],
  ])('parses %j as %i cents', (input, cents) => {
    expect(parseAmount(input)).toBe(cents);
  });

  it.each(['1000000000', '12.', '.5', '1e3', '+5', '1 000', '12.5.0', '１２', 'NaN', 'Infinity'])('rejects %j', (input) => {
    expect(parseAmount(input)).toBeUndefined();
  });
});

describe('a zero amount gets the same plain hint as any invalid amount, and records nothing', () => {
  const reference = () => {
    const ui = setup();
    return attempt(ui, '#new-entry', { '#entry-amount': 'abc', '#entry-label': 'Tea' }).message;
  };

  it.each(['0', '0.00', '0.0'])('income or expense amount %j', (amount) => {
    const hint = reference();
    act(() => root?.unmount());
    const ui = setup();
    const result = attempt(ui, '#new-entry', { '#entry-amount': amount, '#entry-label': 'Tea' });
    expect(result.added).toBe(0);
    expect(result.message).toBe(hint);
  });

  it('subscription amount "0"', () => {
    const hint = reference();
    act(() => root?.unmount());
    const ui = setup();
    const result = attempt(ui, '#new-subscription', { '#sub-name': 'Free trial', '#sub-amount': '0' });
    expect(result.added).toBe(0);
    expect(result.message).toBe(hint);
  });

  it('monthly budget limit "0" (already handled; kept as a guard)', () => {
    const hint = reference();
    act(() => root?.unmount());
    const ui = setup();
    const result = attempt(ui, '#budget-form', { '#budget-amount': '0' });
    expect(result.added).toBe(0);
    expect(result.message).toBe(hint);
  });
});

describe('each wrong input gets its own plain message', () => {
  it.each([
    ['blank label', '#new-entry', { '#entry-amount': '5', '#entry-label': '   ' }, PLAIN_MESSAGES.label],
    ['empty label', '#new-entry', { '#entry-amount': '5', '#entry-label': '' }, PLAIN_MESSAGES.label],
    ['blank subscription name', '#new-subscription', { '#sub-name': '  ', '#sub-amount': '5' }, PLAIN_MESSAGES.name],
    ['bad subscription amount', '#new-subscription', { '#sub-name': 'Music', '#sub-amount': 'five' }, PLAIN_MESSAGES.amount],
    ['bad budget limit', '#budget-form', { '#budget-amount': '-3' }, PLAIN_MESSAGES.amount],
  ])('%s', (_name, form, fields, expected) => {
    const ui = setup();
    const result = attempt(ui, form, fields);
    expect(result.added).toBe(0);
    expect(result.message).toBe(expected);
  });
});

describe('the same mistake twice is announced twice', () => {
  it('each refusal bumps the message counter that the error sound listens to (data-note)', () => {
    const ui = setup();
    const note = () => Number(document.querySelector('#message')?.getAttribute('data-note'));
    attempt(ui, '#new-entry', { '#entry-amount': '0', '#entry-label': 'Tea' });
    const first = note();
    attempt(ui, '#new-entry', { '#entry-amount': '0', '#entry-label': 'Tea' });
    expect(ui.message()).toBe(PLAIN_MESSAGES.amount);
    expect(note()).toBeGreaterThan(first);
  });
});

describe('other wrong input in the forms records nothing', () => {
  it.each([
    ['negative amount', { '#entry-amount': '-5', '#entry-label': 'Tea' }],
    ['comma decimal', { '#entry-amount': '12,50', '#entry-label': 'Tea' }],
    ['three decimals', { '#entry-amount': '1.234', '#entry-label': 'Tea' }],
    ['empty amount', { '#entry-amount': '', '#entry-label': 'Tea' }],
    ['blank label', { '#entry-amount': '5', '#entry-label': '   ' }],
  ])('%s', (_name, fields) => {
    const ui = setup();
    const result = attempt(ui, '#new-entry', fields);
    expect(result.added).toBe(0);
    expect(result.message).not.toBe('');
    expect(result.message).not.toContain('Invalid command');
  });

  it('the largest accepted amount is recorded exactly, to the cent', () => {
    const ui = setup();
    const result = attempt(ui, '#new-entry', { '#entry-amount': '999999999.99', '#entry-label': 'Lottery' });
    expect(result.added).toBe(1);
    expect(ui.engine.history().at(-1)).toMatchObject({ type: 'ExpenseAdded', payload: { amountCents: 99_999_999_999, label: 'Lottery' } });
  });

  it('submitting the same valid entry twice records two separate entries (two clicks are two records)', () => {
    const ui = setup();
    expect(attempt(ui, '#new-entry', { '#entry-amount': '3', '#entry-label': 'Coffee' }).added).toBe(1);
    expect(attempt(ui, '#new-entry', { '#entry-amount': '3', '#entry-label': 'Coffee' }).added).toBe(1);
  });
});
