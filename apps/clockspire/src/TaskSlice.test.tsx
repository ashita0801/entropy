import { createEngine, createInMemoryEventStore } from '@entropy/core';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './App';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DAY = 86_400_000;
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
  const activeTitles = () =>
    [...container.querySelectorAll('#active-tasks .item-title')].map((element) => element.textContent);

  return { engine, $, text, setValue, submit, click, advance, activeTitles };
}

describe('Clockspire task slice (EA-5)', () => {
  it('creates, re-prioritises, completes and releases tasks through the UI', () => {
    const ui = setup();

    ui.setValue(ui.$('#task-title'), 'Write the opening scene');
    ui.setValue(ui.$('#task-importance'), '3');
    ui.setValue(ui.$('#task-due'), '2026-12-03');
    ui.submit('#new-task');
    expect(ui.activeTitles()).toEqual(['Write the opening scene']);
    expect(ui.text('#message')).toBe('Task "Write the opening scene" created.');
    expect(ui.text('#active-tasks')).toContain('due 2026-12-03');
    expect(ui.$<HTMLInputElement>('#task-title').value).toBe('');

    ui.advance(60_000);
    ui.setValue(ui.$('[aria-label="Importance of Write the opening scene"]'), '1');
    expect(ui.$<HTMLSelectElement>('[aria-label="Importance of Write the opening scene"]').value).toBe('1');

    ui.advance(60_000);
    ui.setValue(ui.$('#task-title'), 'Archive old notes');
    ui.submit('#new-task');
    ui.advance(60_000);
    ui.click('[aria-label="Release Archive old notes"]');
    ui.advance(60_000);
    ui.click('[aria-label="Complete Write the opening scene"]');

    expect(ui.activeTitles()).toEqual([]);
    expect(ui.text('#closed-tasks')).toContain('Write the opening sceneCompleted');
    expect(ui.text('#closed-tasks')).toContain('Archive old notesReleased');
    expect(ui.engine.history().map((event) => event.type)).toEqual([
      'TaskCreated',
      'TaskPriorityChanged',
      'TaskCreated',
      'TaskReleased',
      'TaskCompleted',
    ]);
    expect(ui.text('#chronicle-heading')).toBe('Chronicle (5 of 5 events)');
  });

  it('shows a rejected command and writes nothing', () => {
    const ui = setup();
    ui.setValue(ui.$('#task-title'), '   ');
    ui.submit('#new-task');
    expect(ui.$('#message').getAttribute('role')).toBe('alert');
    // Plain wording since 2026-12-04 (PLAIN_MESSAGES in @entropy/ui), never the engine's developer text.
    expect(ui.text('#message')).toBe('Enter a title for the task (up to 120 characters).');
    expect(ui.engine.history()).toHaveLength(0);
  });

  it('marks an active task overdue once the clock passes its due date', () => {
    const ui = setup();
    ui.setValue(ui.$('#task-title'), 'Renew passport');
    ui.setValue(ui.$('#task-due'), '2026-12-01');
    ui.submit('#new-task');
    expect(ui.text('#active-tasks')).not.toContain('Overdue');
    // Same engine, a clock one day later: the due time (end of 2026-12-01 UTC) has passed.
    act(() => root?.render(<App engine={ui.engine} clock={() => Date.UTC(2026, 11, 1, 9, 0) + DAY} />));
    expect(ui.text('#active-tasks')).toContain('Overdue');
  });

  it('rewinds to an earlier recorded time read-only, then returns to now', () => {
    const ui = setup();
    ui.setValue(ui.$('#task-title'), 'First');
    ui.submit('#new-task');
    ui.advance(60_000);
    ui.setValue(ui.$('#task-title'), 'Second');
    ui.submit('#new-task');
    ui.advance(60_000);
    ui.click('[aria-label="Complete First"]');
    const before = ui.engine.history();

    // Selecting an Engine Lens bead shows the world exactly as it was at that event.
    ui.click('[data-event-seq="0"]');
    expect(ui.text('#timeline-status')).toBe('Viewing the recorded state at 2026-12-01 09:00 UTC. Read-only.');
    expect(ui.text('[data-testid="lens-explanation"]')).toContain('Task created: First');
    expect(ui.activeTitles()).toEqual(['First']);
    expect(ui.$<HTMLFieldSetElement>('#new-task fieldset').disabled).toBe(true);
    expect(ui.$<HTMLButtonElement>('[aria-label="Complete First"]').disabled).toBe(true);
    expect(ui.text('#chronicle-heading')).toBe('Chronicle (1 of 3 events)');

    ui.click('[data-event-seq="1"]');
    expect(ui.activeTitles()).toEqual(['First', 'Second']);

    ui.click('#timeline-status + button');
    expect(ui.text('#timeline-status')).toBe('Viewing now. Commands are enabled.');
    expect(ui.activeTitles()).toEqual(['Second']);
    expect(ui.engine.history()).toBe(before);
  });
});
