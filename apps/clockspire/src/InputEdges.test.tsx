/**
 * Edge cases in what a visitor types into the Clockspire task form (added 2026-12-04, docs/TEST_PLAN.md).
 * A wrong value must never record anything and must show a message; a valid one is stored exactly.
 */
import { createEngine, createInMemoryEventStore } from '@entropy/core';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { PLAIN_MESSAGES } from '@entropy/ui';
import { App } from './App';
import { dueAtFromDateInput, parseAmount } from './format';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOW = Date.UTC(2026, 11, 1, 9, 0);
let root: Root | undefined;

afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = '';
});

function setup() {
  let id = 0;
  const engine = createEngine(createInMemoryEventStore());
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<App engine={engine} clock={() => NOW} newId={() => `id-${++id}`} />));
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
      element.dispatchEvent(new Event('change', { bubbles: true }));
    });
  /** Fills the task form, submits it, and returns the message and how many events were added. */
  const create = (fields: { title?: string; due?: string; bill?: string }) => {
    const before = engine.history().length;
    setValue('#task-title', fields.title ?? '');
    setValue('#task-due', fields.due ?? '');
    setValue('#task-bill', fields.bill ?? '');
    act(() => {
      $('#new-task').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    return { message: container.querySelector('#message')?.textContent ?? '', added: engine.history().length - before };
  };
  return { engine, create };
}

describe('bill amount parsing (parseAmount)', () => {
  it.each([
    ['12', 1200],
    ['12.5', 1250],
    ['0.01', 1],
    [' 86.40 ', 8640],
  ])('parses %j as %i cents', (input, cents) => {
    expect(parseAmount(input)).toBe(cents);
  });

  it.each(['0', '0.00', '-1', '1,000', '12.345', '12.', '.5', 'abc', ''])('rejects %j (zero is not a bill)', (input) => {
    expect(parseAmount(input)).toBeUndefined();
  });
});

describe('due date from the date field (dueAtFromDateInput)', () => {
  it('is the end of that day in UTC, including a leap day', () => {
    expect(dueAtFromDateInput('2026-12-31')).toBe(Date.UTC(2026, 11, 31, 23, 59, 59, 999));
    expect(dueAtFromDateInput('2028-02-29')).toBe(Date.UTC(2028, 1, 29, 23, 59, 59, 999));
  });

  it('is empty for an empty or unreadable value', () => {
    expect(dueAtFromDateInput('')).toBeUndefined();
    expect(dueAtFromDateInput('not a date')).toBeUndefined();
  });
});

describe('task form', () => {
  it('stores a trimmed title and says so in the message', () => {
    const ui = setup();
    const result = ui.create({ title: '   Buy milk   ' });
    expect(result.added).toBe(1);
    expect(ui.engine.history().at(-1)).toMatchObject({ type: 'TaskCreated', payload: { title: 'Buy milk' } });
    expect(result.message).toContain('Buy milk');
  });

  it.each([
    ['a blank title', { title: '    ' }],
    ['a title over 120 characters', { title: 'x'.repeat(121) }],
    ['a bill of zero', { title: 'Pay', due: '2026-12-05', bill: '0' }],
    ['a bill that is not a number', { title: 'Pay', due: '2026-12-05', bill: 'twelve' }],
    ['a bill without a due date', { title: 'Pay', bill: '12' }],
  ])('records nothing for %s and shows a message', (_name, fields) => {
    const ui = setup();
    const result = ui.create(fields);
    expect(result.added).toBe(0);
    expect(result.message).not.toBe('');
    expect(result.message).not.toContain('Invalid command');
  });

  it.each([
    ['a blank title', { title: '    ' }, PLAIN_MESSAGES.title],
    ['an empty title', { title: '' }, PLAIN_MESSAGES.title],
    ['a bill without a due date', { title: 'Pay', bill: '12' }, PLAIN_MESSAGES.billNeedsDate],
    ['a title over 120 characters', { title: 'x'.repeat(121) }, PLAIN_MESSAGES.title],
  ])('%s gets its own plain message', (_name, fields, expected) => {
    const ui = setup();
    const result = ui.create(fields);
    expect(result.added).toBe(0);
    expect(result.message).toBe(expected);
  });

  it('a bill of zero gets the same plain bill hint as any other invalid bill', () => {
    const zero = setup().create({ title: 'Pay', due: '2026-12-05', bill: '0' }).message;
    act(() => root?.unmount());
    const words = setup().create({ title: 'Pay', due: '2026-12-05', bill: 'twelve' }).message;
    expect(zero).toBe(words);
  });

  it('a task due today is due at the end of today, so it is not overdue in the morning', () => {
    const ui = setup();
    ui.create({ title: 'Today', due: '2026-12-01' });
    const task = ui.engine.stateAt(NOW).tasks[0];
    expect(task).toMatchObject({ dueAt: Date.UTC(2026, 11, 1, 23, 59, 59, 999), overdue: false });
  });

  it('a due date in the past is allowed when creating (the task starts overdue)', () => {
    const ui = setup();
    expect(ui.create({ title: 'Late already', due: '2026-11-20' }).added).toBe(1);
    expect(ui.engine.stateAt(NOW).tasks[0]?.overdue).toBe(true);
  });

  it('a billed task keeps its exact amount', () => {
    const ui = setup();
    ui.create({ title: 'Electricity', due: '2026-12-05', bill: '86.40' });
    expect(ui.engine.history().at(-1)).toMatchObject({ payload: { title: 'Electricity', bill: { amountCents: 8640 } } });
  });
});
