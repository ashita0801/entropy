import { DEMO_NOW, resetDemo } from '@entropy/core';
import { createHoldDetector, hintStage, HINT_TIMES_MS, HOLD_EXIT_MS } from '@entropy/ui';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = '';
  vi.useRealTimers();
});

function setup() {
  const engine = resetDemo();
  let id = 0;
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<App engine={engine} clock={() => DEMO_NOW} newId={() => `id-${++id}`} showThreshold={false} />));
  const button = (text: string) => [...container.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === text);
  const click = (text: string) => act(() => button(text)!.click());
  const layer = () => container.querySelector<HTMLElement>('[data-testid="lightless"]');
  const enter = () => {
    click('Enter the Lightless Hour: walk the stopped clocks by candlelight');
    click('Light my candle');
  };
  return { engine, container, button, click, layer, enter };
}

describe('the Lightless Hour rules', () => {
  it('hints escalate at the configured times, and reduced motion shows the exit at once', () => {
    expect(hintStage(0, false)).toBe(0);
    expect(hintStage(HINT_TIMES_MS.lean, false)).toBe(1);
    expect(hintStage(HINT_TIMES_MS.caption, false)).toBe(2);
    expect(hintStage(HINT_TIMES_MS.button, false)).toBe(3);
    expect(hintStage(0, true)).toBe(3);
  });

  it('the hold exits only after holding still for the full time', () => {
    const hold = createHoldDetector();
    hold.down(100, 100, 0);
    expect(hold.done(HOLD_EXIT_MS - 1)).toBe(false);
    expect(hold.done(HOLD_EXIT_MS)).toBe(true);
    hold.move(140, 100);
    expect(hold.done(HOLD_EXIT_MS * 2)).toBe(false);
    hold.down(0, 0, 0);
    hold.up();
    expect(hold.done(HOLD_EXIT_MS)).toBe(false);
  });
});

describe('the Lightless Hour in Clockspire', () => {
  it('reveals real neglected tasks; decoys do not exit; the keyboard exit does; nothing is recorded', () => {
    const ui = setup();
    const before = JSON.stringify(ui.engine.history());
    ui.enter();
    expect(ui.layer()).not.toBeNull();
    expect(ui.layer()!.textContent).toContain('"Pay Cloud Server Invoice" waits in the dark (overdue).');
    for (const label of ['Return to light', 'Light switch', 'A spare wick']) {
      const decoy = ui.container.querySelector<HTMLButtonElement>(`.lightless-decoy[class*="decoy-"]:not(.lightless-keyboard-exit)`);
      expect(decoy).not.toBeNull();
      act(() => [...ui.container.querySelectorAll<HTMLButtonElement>('.lightless-decoy')].find((b) => b.textContent === label)!.click());
      expect(ui.layer()).not.toBeNull();
    }
    expect(ui.container.querySelectorAll('.lightless-decoy[class*=" is-"]')).toHaveLength(3);
    const exit = ui.container.querySelector<HTMLButtonElement>('.lightless-keyboard-exit')!;
    expect(document.activeElement).toBe(exit);
    act(() => exit.click());
    expect(ui.layer()).toBeNull();
    expect(JSON.stringify(ui.engine.history())).toBe(before);
  });

  it('holding the flame still for two seconds brings the light back', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'] });
    const ui = setup();
    ui.enter();
    act(() => ui.layer()!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 200, clientY: 200 })));
    act(() => vi.advanceTimersByTime(HOLD_EXIT_MS - 300));
    expect(ui.layer()).not.toBeNull();
    act(() => vi.advanceTimersByTime(500));
    expect(ui.layer()).toBeNull();
  });

  it('after the hint times a caption and then a plain exit appear', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'] });
    const ui = setup();
    ui.enter();
    act(() => vi.advanceTimersByTime(HINT_TIMES_MS.caption));
    expect(ui.layer()!.textContent).toContain('Hold the flame to let it go out.');
    expect(ui.button('Return to light (the real way out)')).toBeUndefined();
    act(() => vi.advanceTimersByTime(HINT_TIMES_MS.button - HINT_TIMES_MS.caption));
    const plain = ui.button('Return to light (the real way out)');
    expect(plain).toBeDefined();
    act(() => plain!.click());
    expect(ui.layer()?.getAttribute('data-stage') ?? 'closed').toBe('closed');
  });
});
