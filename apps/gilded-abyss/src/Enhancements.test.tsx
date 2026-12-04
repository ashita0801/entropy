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

function setup(engine: Engine = resetDemo(), now = DEMO_NOW) {
  let id = 0;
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
  const setValue = (element: HTMLInputElement, value: string) =>
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(element, value);
      element.dispatchEvent(new Event('input', { bubbles: true }));
    });
  const replayInputs = () => [...container.querySelectorAll<HTMLInputElement>('[data-testid="policy-replay"] input')];
  const submit = () => act(() => $<HTMLFormElement>('[data-testid="policy-replay"] form').requestSubmit());
  return { engine, container, $, text, setValue, replayInputs, submit };
}

describe('the Decay and the ghost', () => {
  it('is pristine now, decays when the leaks are projected, names its causes, and records nothing', () => {
    // Now is 20 December, so the slider's +14 days (3 January) passes both review dates (27 and 28 December).
    const ui = setup(resetDemo(), Date.UTC(2026, 11, 20, 12));
    const before = ui.engine.history().length;
    expect(ui.$('[data-testid="decay-caption"]').getAttribute('data-level')).toBe('0');
    expect(document.querySelector('.decay-layer')).toBeNull();
    const slider = ui.$<HTMLInputElement>('.observatory input[type="range"]');
    ui.setValue(slider, slider.max);
    const caption = ui.text('[data-testid="decay-caption"]');
    expect(caption).toContain('2 leaking contracts');
    expect(caption).toContain('projected, not recorded');
    expect(document.querySelector('.decay-layer')?.getAttribute('data-level')).toBe('2');
    act(() => [...ui.container.querySelectorAll<HTMLButtonElement>('[data-testid="ghost-panel"] button')][0]!.click());
    expect(ui.text('[data-testid="ghost-changes"]')).toContain('"AetherStream Ultra" becomes a leak.');
    act(() => ui.$<HTMLButtonElement>('.decay-toggle').click());
    expect(document.querySelector('.decay-layer')).toBeNull();
    expect(ui.engine.history()).toHaveLength(before);
  });
});

describe('policy replay panel', () => {
  it('replays under a different hourly value, shows the changes with causes, and records nothing', () => {
    const ui = setup();
    const before = JSON.stringify(ui.engine.history());
    const [, , hourly] = ui.replayInputs();
    ui.setValue(hourly!, '50.00');
    ui.submit();
    expect(ui.text('[data-testid="replay-summary"]')).toContain('Hypothetical scenario, not recorded');
    expect(ui.text('[data-testid="replay-summary"]')).toMatch(/\d+ derived values? would change/);
    expect(ui.text('[data-metric="total:monthlyHours"]')).toContain('1.2 work-hours');
    expect(ui.text('[data-metric="total:monthlyHours"]')).toContain('0.6 work-hours');
    expect(ui.container.querySelectorAll('[data-metric="total:monthlyHours"] .replay-causes li').length).toBeGreaterThan(0);
    expect(JSON.stringify(ui.engine.history())).toBe(before);
  });

  it('shows validation errors, then returns to the recorded rules', () => {
    const ui = setup();
    const [maxCost] = ui.replayInputs();
    ui.setValue(maxCost!, 'abc');
    ui.submit();
    expect(ui.container.querySelector('[data-testid="policy-replay"] [role="alert"]')).not.toBeNull();
    act(() => [...ui.container.querySelectorAll<HTMLButtonElement>('[data-testid="policy-replay"] button')].find((b) => b.textContent === 'Return to recorded rules')!.click());
    expect(ui.container.querySelector('[data-testid="policy-replay"] [role="alert"]')).toBeNull();
    expect(ui.replayInputs()[0]!.value).toBe('1000.00');
    expect(ui.text('[data-testid="replay-summary"]')).toBe('');
  });
});
