import { NYXARA_THRESHOLD_LINE } from '@entropy/world';
import { createEngine, createInMemoryEventStore } from '@entropy/core';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App, TICK_ACKNOWLEDGE_MS } from './App';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;

afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = '';
  vi.useRealTimers();
});

function setup(options: { showThreshold?: boolean; newIds?: readonly string[] } = {}) {
  let now = Date.UTC(2026, 11, 1, 9, 0);
  let id = 0;
  const newId = () => {
    const n = id++;
    return options.newIds?.[n] ?? `id-${n}`;
  };
  const engine = createEngine(createInMemoryEventStore());
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() =>
    root?.render(<App engine={engine} clock={() => now} newId={newId} showThreshold={options.showThreshold ?? false} />),
  );

  const $ = <T extends Element>(selector: string) => {
    const element = container.querySelector<T>(selector);
    if (!element) throw new Error(`missing ${selector}`);
    return element;
  };
  const setValue = (element: HTMLInputElement | HTMLSelectElement, value: string) => {
    const proto = element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    act(() => {
      Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(element, value);
      element.dispatchEvent(new Event('input', { bubbles: true }));
      element.dispatchEvent(new Event('change', { bubbles: true }));
    });
  };
  const createTask = (title: string, due?: string) => {
    setValue($('#task-title'), title);
    if (due !== undefined) setValue($('#task-due'), due);
    act(() => {
      $('#new-task').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
  };
  const click = (selector: string) => act(() => $<HTMLButtonElement>(selector).click());
  /** Tick's persistent state and transient reaction, e.g. "concerned+acknowledged". */
  const tick = () => {
    const el = $('[data-character="tick"]');
    const reaction = el.getAttribute('data-reaction');
    return reaction === 'none' ? el.getAttribute('data-state') : `${el.getAttribute('data-state')}+${reaction}`;
  };
  const advance = (ms: number) => {
    now += ms;
  };

  return { engine, container, $, setValue, createTask, click, tick, advance };
}

describe('Clockspire Threshold', () => {
  it('shows Nyxara and the approved line, and Enter Clockspire dismisses it', () => {
    const ui = setup({ showThreshold: true });
    expect(ui.$('#threshold-line').textContent).toBe(NYXARA_THRESHOLD_LINE);
    expect(ui.$('#threshold [data-character="nyxara"] img').getAttribute('alt')).toContain('Nyxara');
    expect(ui.$('#threshold-enter').textContent).toBe('Enter Clockspire');

    ui.click('#threshold-enter');
    expect(ui.container.querySelector('#threshold')).toBeNull();
    expect(document.activeElement).toBe(ui.$('h1'));
    expect(ui.engine.history()).toHaveLength(0);
  });

  it('can be skipped', () => {
    const ui = setup({ showThreshold: true });
    ui.click('#threshold-skip');
    expect(ui.container.querySelector('#threshold')).toBeNull();
    expect(ui.engine.history()).toHaveLength(0);
  });

  it('does not block the working app while it is shown', () => {
    const ui = setup({ showThreshold: true });
    ui.createTask('Reachable');
    expect(ui.$('#threshold')).toBeTruthy();
    expect(ui.$('#active-tasks').textContent).toContain('Reachable');
  });
});

describe('Characters in Clockspire', () => {
  it('render as labelled, non-focusable images; decorative SVG is hidden; SVG ids are unique', () => {
    const ui = setup({ showThreshold: true });
    const characters = [...ui.container.querySelectorAll('[data-character]')];
    expect(characters.map((element) => element.getAttribute('data-character')).sort()).toEqual([
      'nyxara',
      'the-null',
      'tick',
    ]);
    for (const img of ui.container.querySelectorAll('[data-character] img')) {
      expect(img.getAttribute('alt')).toBeTruthy();
    }
    const theNull = ui.$('[data-character="the-null"]');
    expect(theNull.getAttribute('role')).toBe('img');
    expect(theNull.getAttribute('aria-label')).toContain('The Null');
    for (const svg of ui.container.querySelectorAll('svg')) {
      expect(svg.getAttribute('focusable')).toBe('false');
      const labelled = svg.getAttribute('role') === 'img' && Boolean(svg.getAttribute('aria-label'));
      expect(labelled || svg.getAttribute('aria-hidden') === 'true').toBe(true);
    }
    expect(ui.container.querySelectorAll('[tabindex="0"], a[href]')).toHaveLength(0);
    const ids = [...ui.container.querySelectorAll('svg [id]')].map((element) => element.id);
    expect(new Set(ids).size).toBe(ids.length);
    // Tier 4 resolver: present until a Conscious Choice is complete.
    expect(theNull.getAttribute('data-presence')).toBe('present');
  });

  it('Tick\'s label follows the selected state', () => {
    const ui = setup();
    expect(ui.$('[data-character="tick"] img').getAttribute('alt')).toContain('at rest');
    ui.createTask('Due today', '2026-12-01');
    expect(ui.$('[data-character="tick"] img').getAttribute('alt')).toContain('a task is due soon');
  });

  it('Tick acknowledges an accepted completion, then the app clears it', () => {
    vi.useFakeTimers();
    const ui = setup();
    expect(ui.tick()).toBe('idle');
    ui.createTask('Finish draft');
    ui.advance(60_000);
    ui.click('[aria-label="Complete Finish draft"]');
    expect(ui.tick()).toBe('idle+acknowledged');

    act(() => vi.advanceTimersByTime(TICK_ACKNOWLEDGE_MS));
    expect(ui.tick()).toBe('idle');
    expect(ui.engine.history().map((event) => event.type)).toEqual(['TaskCreated', 'TaskCompleted']);
  });

  it('Tick does not acknowledge a rejected completion', () => {
    const ui = setup();
    ui.createTask('Already done');
    // Completed outside the UI, so the rendered Complete button is now stale and its command is rejected.
    const taskId = ui.engine.history()[0]?.entityId ?? '';
    expect(
      ui.engine.submit({ type: 'CompleteTask', taskId, commandId: 'outside', issuedAt: Date.UTC(2026, 11, 1, 9, 0) })
        .status,
    ).toBe('accepted');
    ui.click('[aria-label="Complete Already done"]');
    expect(ui.$('#message').getAttribute('role')).toBe('alert');
    expect(ui.tick()).toBe('idle');
  });

  it('Tick does not acknowledge a duplicate command, even one that returns a TaskCompleted event', () => {
    const ui = setup({ newIds: ['task-a', 'create-a', 'task-b', 'create-b', 'reused'] });
    ui.createTask('A');
    ui.createTask('B');
    const done = ui.engine.submit({ type: 'CompleteTask', taskId: 'task-a', commandId: 'reused', issuedAt: Date.UTC(2026, 11, 1, 9, 0) });
    expect(done.status).toBe('accepted');
    // The UI's next command reuses commandId "reused"; the engine answers with the original TaskCompleted event.
    ui.click('[aria-label="Complete B"]');
    expect(ui.engine.history().filter((event) => event.type === 'TaskCompleted')).toHaveLength(1);
    expect(ui.tick()).toBe('idle');
    // Neutral feedback, never a success message.
    expect(ui.$('#message').className).toContain('info');
    expect(ui.$('#message').textContent).toBe('Already recorded. Nothing new was added.');
  });

  it('a rejected command after an accepted completion clears the acknowledgement', () => {
    const ui = setup();
    ui.createTask('One');
    ui.click('[aria-label="Complete One"]');
    expect(ui.tick()).toBe('idle+acknowledged');
    ui.createTask('   ');
    expect(ui.$('#message').getAttribute('role')).toBe('alert');
    expect(ui.tick()).toBe('idle');
  });

  it('a historical timeline view never shows a new acknowledgement', () => {
    const ui = setup();
    ui.createTask('Old');
    ui.advance(60_000);
    ui.click('[aria-label="Complete Old"]');
    expect(ui.tick()).toBe('idle+acknowledged');
    ui.setValue(ui.$('#timeline'), '1');
    expect(ui.$('#timeline-status').textContent).toContain('Read-only');
    expect(ui.tick()).toBe('idle');
    ui.setValue(ui.$('#timeline'), '2');
    expect(ui.tick()).toBe('idle');
  });

  it('mandatory: completing Task A keeps Tick concerned while Task B is overdue', () => {
    const ui = setup();
    ui.createTask('Task B', '2026-12-01');
    ui.createTask('Task A');
    ui.advance(86_400_000);
    ui.setValue(ui.$('#task-title'), 'x');
    expect(ui.tick()).toBe('concerned');
    ui.click('[aria-label="Complete Task A"]');
    expect(ui.$('#closed-tasks').textContent).toContain('Task A');
    expect(ui.tick()).toBe('concerned+acknowledged');
    expect(ui.$('[data-character="tick"] img').getAttribute('alt')).toContain('concerned: a task is overdue');
  });

  it('Tick is alert for a task due soon and concerned once it is overdue', () => {
    const ui = setup();
    ui.createTask('Due today', '2026-12-01');
    expect(ui.tick()).toBe('alert');
    ui.advance(86_400_000);
    ui.setValue(ui.$('#task-title'), 'x'); // any re-render reads the advanced clock
    expect(ui.$('#active-tasks').textContent).toContain('Overdue');
    expect(ui.tick()).toBe('concerned');
  });
});
