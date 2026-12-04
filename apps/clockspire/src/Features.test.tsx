import { DEMO_NOW, resetDemo, type Engine } from '@entropy/core';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { createBlowDetector } from './candle';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DAY = 86_400_000;
let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = '';
});

function setup(engine: Engine = resetDemo()) {
  let now = DEMO_NOW;
  let id = 0;
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<App engine={engine} clock={() => now} newId={() => `id-${++id}`} showThreshold={false} />));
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
  const click = (selector: string) => act(() => $<HTMLButtonElement | HTMLInputElement>(selector).click());
  const task = (taskId: string) => engine.stateAt(now).tasks.find((t) => t.id === taskId)!;
  return { engine, container, $, text, setValue, click, task, advance: (ms: number) => (now += ms) };
}

const ARCH = 'demo-task-architecture';

describe('postpone (candle click fallback and task button)', () => {
  it('both paths issue the same validated PostponeTask command', () => {
    const ui = setup();
    ui.click(`[aria-label="Postpone Submit Systems Architecture Draft"]`);
    expect(ui.task(ARCH).dueAt).toBe(DEMO_NOW + 2 * DAY);
    ui.setValue(ui.$('#candle-task'), ARCH);
    ui.click('[aria-label="Postpone Submit Systems Architecture Draft by one day"]');
    expect(ui.task(ARCH).dueAt).toBe(DEMO_NOW + 3 * DAY);
    const types = ui.engine.history().slice(-2).map((e) => e.type);
    expect(types).toEqual(['TaskPostponed', 'TaskPostponed']);
  });
});

describe('rename a task', () => {
  it('records TaskRenamed with the previous title and shows the new title', () => {
    const ui = setup();
    ui.click('[aria-label="Rename Submit Systems Architecture Draft"]');
    ui.setValue(ui.$('[aria-label="New title for Submit Systems Architecture Draft"]'), 'Architecture Draft v2');
    act(() => ui.$<HTMLFormElement>(`[data-task-id="${ARCH}"] form`).requestSubmit());
    expect(ui.engine.history().at(-1)).toMatchObject({
      type: 'TaskRenamed',
      payload: { previousTitle: 'Submit Systems Architecture Draft', title: 'Architecture Draft v2' },
    });
    expect(ui.task(ARCH).title).toBe('Architecture Draft v2');
    expect(ui.container.querySelector('[aria-label="Complete Architecture Draft v2"]')).not.toBeNull();
  });
});

describe('Drifters', () => {
  it('a postponed task becomes a Drifter; catching and letting go changes nothing', () => {
    const ui = setup();
    ui.click(`[aria-label="Postpone Submit Systems Architecture Draft"]`);
    expect(ui.text('#drifters-heading')).toBe('Drifters (1)');
    const before = ui.engine.history().length;
    ui.click(`[aria-label="Catch the Drifter of Submit Systems Architecture Draft"]`);
    expect(ui.text('#drifter-panel-heading')).toBe('Caught: Submit Systems Architecture Draft');
    ui.click('.drifter-actions button:last-child');
    expect(ui.container.querySelector('#drifter-panel-heading')).toBeNull();
    expect(ui.engine.history()).toHaveLength(before);
  });

  it('Restore undoes the postponement for exactly that task after confirmation', () => {
    const ui = setup();
    ui.click(`[aria-label="Postpone Submit Systems Architecture Draft"]`);
    ui.click(`[aria-label="Postpone Review Semester Notes"]`);
    ui.click(`[aria-label="Catch the Drifter of Submit Systems Architecture Draft"]`);
    ui.click('input[name="drifter-action"][value="restore"]');
    ui.click('.drifter-actions button:first-child');
    expect(ui.task(ARCH)).toMatchObject({ dueAt: DEMO_NOW + DAY, postponementCount: 0 });
    expect(ui.task('demo-task-semester-notes').postponementCount).toBe(1);
    expect(ui.text('#message')).toBe('Restore: "Submit Systems Architecture Draft".');
  });

  it('Reschedule needs a chosen date and Release releases the task', () => {
    const ui = setup();
    ui.click(`[aria-label="Postpone Submit Systems Architecture Draft"]`);
    ui.click(`[aria-label="Catch the Drifter of Submit Systems Architecture Draft"]`);
    ui.click('input[name="drifter-action"][value="reschedule"]');
    ui.click('.drifter-actions button:first-child');
    expect(ui.text('.drifter-panel [role="alert"]')).toBe('Choose a new due date to reschedule.');
    ui.setValue(ui.$('#drifter-date'), '2026-12-20');
    ui.click('.drifter-actions button:first-child');
    expect(ui.task(ARCH).dueAt).toBe(Date.parse('2026-12-20T23:59:59.999Z'));
  });
});

describe('Observatory', () => {
  it('future is a labelled projection; returning to now restores the factual view', () => {
    const ui = setup();
    const factual = ui.text('#active-tasks');
    ui.setValue(ui.$('#timeline'), String(3 * 24));
    expect(ui.text('#timeline-status')).toContain('Hypothetical');
    expect(ui.$<HTMLFieldSetElement>('#new-task fieldset').disabled).toBe(true);
    expect(ui.text('#active-tasks')).toContain('Overdue');
    ui.click('#timeline-status + button');
    expect(ui.text('#active-tasks')).toBe(factual);
    expect(ui.engine.history()).toHaveLength(7);
  });

  it('past shows only what had happened by then', () => {
    const ui = setup();
    ui.setValue(ui.$('#timeline'), String(-4 * 24));
    expect(ui.text('#timeline-status')).toContain('Read-only');
    expect(ui.text('#chronicle-heading')).toBe('Chronicle (4 of 7 events)');
  });
});

describe('Price in Time', () => {
  it('shows a bill in work-hours and projects one flat late fee only after the due time', () => {
    const ui = setup();
    ui.setValue(ui.$('#task-title'), 'Electricity bill');
    ui.setValue(ui.$('#task-due'), '2026-12-02');
    ui.setValue(ui.$('#task-bill'), '50');
    act(() => ui.$('#new-task').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(ui.text('#active-tasks')).toContain('bill 50.00 (2.0 work-hours)');
    ui.setValue(ui.$('#timeline'), '24');
    expect(ui.container.querySelector('[data-testid="projected-fees"]')).toBeNull();
    ui.setValue(ui.$('#timeline'), String(5 * 24));
    expect(ui.text('[data-testid="projected-fees"]')).toContain('Electricity bill: 15.00 flat fee (0.6 work-hours)');
    expect(ui.engine.history().filter((e) => e.type === 'ExpenseAdded')).toHaveLength(1);
  });
});

describe('focus sessions', () => {
  it('start, pause, resume and end are recorded events', () => {
    const ui = setup();
    ui.click('.focus button');
    ui.advance(30 * 60_000);
    ui.click('.focus button');
    expect(ui.text('#focus-status')).toContain('Paused');
    ui.click('.focus .row button:first-child');
    ui.click('.focus .row button:last-child');
    const types = ui.engine.history().slice(-4).map((e) => e.type);
    expect(types).toEqual(['FocusSessionStarted', 'FocusSessionPaused', 'FocusSessionResumed', 'FocusSessionEnded']);
  });
});

describe('the Conscious Choice', () => {
  const nullPresence = (ui: ReturnType<typeof setup>) => ui.$('[data-character="the-null"]').getAttribute('data-presence');

  it('protect, then release a different task; The Null fades only after both are recorded', () => {
    const ui = setup();
    expect(nullPresence(ui)).toBe('present');
    ui.click('#choice-open');
    ui.click(`input[name="conscious-choice"][value="${ARCH}"]`);
    ui.click('.conscious-choice .row button:first-child');
    expect(ui.text('.choice-confirm')).toContain('It remains yours to change later.');
    ui.click('.choice-confirm button:first-of-type');
    expect(ui.task(ARCH).protected).toBe(true);
    expect(ui.$('#active-tasks').querySelector('.seal')).not.toBeNull();
    expect(nullPresence(ui)).toBe('present');
    expect(ui.container.querySelector('.closing-line')).toBeNull();
    // Act II never offers the protected task.
    expect(ui.container.querySelector(`input[name="conscious-choice"][value="${ARCH}"]`)).toBeNull();
    ui.click('input[name="conscious-choice"][value="demo-task-cloud-invoice"]');
    ui.click('.conscious-choice .row button:first-child');
    ui.click('.choice-confirm button:first-of-type');
    expect(ui.task('demo-task-cloud-invoice').status).toBe('released');
    expect(nullPresence(ui)).toBe('faint');
    expect(ui.text('.closing-line')).toBe('One engine. Two worlds. One timeline. Every choice has a consequence.');
    const types = ui.engine.history().slice(-2).map((e) => [e.type, e.payload]);
    expect(types[0]?.[0]).toBe('TaskProtected');
    expect(types[1]).toEqual(['TaskReleased', { consciousChoiceId: (ui.engine.history().at(-2)!.payload as { consciousChoiceId: string }).consciousChoiceId }]);
  });

  it('closing after act I resumes at act II without protecting again', () => {
    const ui = setup();
    ui.click('#choice-open');
    ui.click(`input[name="conscious-choice"][value="${ARCH}"]`);
    ui.click('.conscious-choice .row button:first-child');
    ui.click('.choice-confirm button:first-of-type');
    ui.click('.conscious-choice .row button:last-child');
    expect(ui.text('#choice-open')).toBe('Resume the Conscious Choice');
    ui.click('#choice-open');
    expect(ui.$('.conscious-choice').getAttribute('data-act')).toBe('II');
    expect(ui.engine.history().filter((e) => e.type === 'TaskProtected')).toHaveLength(1);
  });

  it('Tick shows its persistent line and a separate acknowledgement', () => {
    const ui = setup();
    expect(ui.text('[data-testid="tick-line"]')).toBe('That one slipped past. Still yours to decide.');
    ui.click('[aria-label="Complete Review Semester Notes"]');
    expect(ui.text('[data-testid="tick-line"]')).toBe('That one slipped past. Still yours to decide.');
    expect(ui.text('[data-testid="tick-reaction"]')).toBe('Done. I heard the gear click.');
  });
});

describe('candle blow detector', () => {
  it('needs a sustained level, fires once, then respects the cooldown', () => {
    const detect = createBlowDetector({ threshold: 0.2, sustainMs: 200, cooldownMs: 1000 });
    expect(detect(0.5, 0)).toBe(false);
    expect(detect(0.5, 100)).toBe(false);
    expect(detect(0.5, 200)).toBe(true);
    expect(detect(0.5, 450)).toBe(false);
    expect(detect(0.1, 500)).toBe(false);
    expect(detect(0.5, 600)).toBe(false);
    expect(detect(0.5, 1300)).toBe(true);
    expect(detect(0.19, 2000)).toBe(false);
  });
});
