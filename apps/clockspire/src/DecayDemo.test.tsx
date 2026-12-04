import { DEMO_NOW, resetDemo } from '@entropy/core';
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

function setup() {
  let id = 0;
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<App engine={resetDemo()} clock={() => DEMO_NOW} newId={() => `id-${++id}`} showThreshold={false} />));
  const buttons = () => [...container.querySelectorAll<HTMLButtonElement>('button')];
  const click = (text: string) => {
    const b = buttons().find((x) => x.textContent?.trim() === text || x.getAttribute('aria-label') === text);
    if (!b) throw new Error(`no button ${text}`);
    act(() => b.click());
  };
  const text = (sel: string) => container.querySelector(sel)?.textContent ?? '';
  const level = () => Number(container.querySelector('[data-testid="decay-caption"]')?.getAttribute('data-level'));
  const slider = () => container.querySelector<HTMLInputElement>('.observatory input[type="range"]')!;
  return { container, click, text, level, slider };
}

describe('Decay demo (demo data) and the non-camera day-scrub', () => {
  it('decays when scrubbed forward, returns to the recorded present, and recovers after real actions', () => {
    const ui = setup();
    ui.click('Load Decay Demo');
    ui.click('Open Decay demo');
    expect(ui.text('[data-testid="world-kind"]')).toBe('Decay demo world (demo data)');
    expect(ui.level()).toBe(1);
    expect(document.querySelector('.decay-layer')).toBeNull();

    // One test-button press moves the Observatory exactly one day (24 one-hour steps).
    ui.click('One day forward');
    expect(Number(ui.slider().value)).toBe(24);
    for (let i = 0; i < 11; i += 1) ui.click('One day forward');
    expect(Number(ui.slider().value)).toBe(12 * 24);
    expect(ui.level()).toBe(3);
    expect(ui.text('[data-testid="decay-caption"]')).toContain('projected, not recorded');
    expect(ui.text('[data-testid="decay-caption"]')).toContain('overdue tasks');
    expect(document.querySelector('.decay-layer')?.getAttribute('data-level')).toBe('3');

    ui.click('Return to now');
    expect(Number(ui.slider().value)).toBe(0);
    expect(ui.level()).toBe(1);
    expect(ui.text('[data-testid="decay-caption"]')).not.toContain('projected');

    ui.click('Complete Pay the Lantern Oil Bill');
    for (let i = 0; i < 12; i += 1) ui.click('One day forward');
    expect(ui.level()).toBe(2);
  });

  it('clamps the day-scrub to the Observatory range', () => {
    const ui = setup();
    ui.click('Load Decay Demo');
    ui.click('Open Decay demo');
    for (let i = 0; i < 20; i += 1) ui.click('One day back');
    expect(Number(ui.slider().value)).toBe(Number(ui.slider().min));
  });
});
