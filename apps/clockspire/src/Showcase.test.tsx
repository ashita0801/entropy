/** The main demo in Clockspire: real buttons on the showcase seed (owner checklist). */
import { DEMO_NOW, resetShowcaseDemo, SHOWCASE_IDS as S, type Engine } from '@entropy/core';
import { consciousChoiceNullPresence, TICK_LINES } from '@entropy/world';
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

function setup(engine: Engine = resetShowcaseDemo()) {
  let id = 0;
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<App engine={engine} clock={() => DEMO_NOW} newId={() => `id-${++id}`} showThreshold={false} />));
  const click = (label: string) => {
    const b = container.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`) ?? [...container.querySelectorAll<HTMLButtonElement>('button')].find((x) => x.textContent?.trim() === label);
    if (!b) throw new Error(`no button ${label}`);
    act(() => b.click());
  };
  const text = () => container.textContent ?? '';
  const task = (taskId: string) => engine.stateAt(DEMO_NOW).tasks.find((t) => t.id === taskId)!;
  return { engine, container, click, text, task };
}

describe('Clockspire main demo', () => {
  it('shows nine active tasks, one Drifter, and Tick concerned about the overdue bill', () => {
    const ui = setup();
    expect(ui.text()).toContain('Active tasks (9)');
    expect(ui.text()).toContain('Drifters (1)');
    expect(ui.text()).toContain(TICK_LINES.concerned);
    expect(ui.text()).toContain('Pay the Electricity Bill');
  });

  it('completing the overdue bill changes Tick from concerned to alert (the report is due within 24 hours)', () => {
    const ui = setup();
    ui.click('Complete Pay the Electricity Bill');
    expect(ui.task(S.electricity).status).toBe('completed');
    expect(ui.text()).toContain(TICK_LINES.alert);
    expect(ui.text()).not.toContain(TICK_LINES.concerned);
  });

  it('postponing another task makes a second Drifter; release and complete work on their own tasks', () => {
    const ui = setup();
    ui.click('Postpone Book the Train Tickets');
    expect(ui.text()).toContain('Drifters (2)');
    ui.click('Release Learn Watercolour Basics');
    expect(ui.task(S.watercolour).status).toBe('released');
    ui.click('Complete Water the Herb Garden');
    expect(ui.task(S.herbs).status).toBe('completed');
  });

  it('the Conscious Choice targets exist, and the Null fades only after both steps succeed', () => {
    const engine = resetShowcaseDemo();
    expect(consciousChoiceNullPresence(engine.stateAt(DEMO_NOW))).toBe('present');
    engine.submit({ type: 'ProtectTask', commandId: 'p', issuedAt: DEMO_NOW, taskId: S.report, consciousChoiceId: 'c' });
    expect(consciousChoiceNullPresence(engine.stateAt(DEMO_NOW))).toBe('present');
    engine.submit({ type: 'ReleaseTask', commandId: 'r', issuedAt: DEMO_NOW, taskId: S.watercolour, consciousChoiceId: 'c' });
    expect(consciousChoiceNullPresence(engine.stateAt(DEMO_NOW))).toBe('faint');
  });
});
