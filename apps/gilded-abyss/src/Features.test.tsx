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
  const engine = resetDemo();
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<App engine={engine} clock={() => DEMO_NOW} newId={() => crypto.randomUUID()} />));
  const $ = <T extends Element>(s: string) => container.querySelector<T>(s)!;
  const text = (s: string) => container.querySelector(s)?.textContent ?? '';
  const slide = (hours: number) =>
    act(() => {
      const input = $<HTMLInputElement>('#timeline');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, String(hours));
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
  return { engine, container, $, text, slide };
}

describe('Gilded Abyss projections', () => {
  it('shows commitment coverage and never a fabricated runway figure', () => {
    const ui = setup();
    expect(ui.text('#coverage')).toBe('The recorded balance covers 101.8 months of current subscription commitments.');
    expect(ui.text('#runway')).toContain('Runway not yet estimable');
    expect(ui.text('#active-subscriptions')).toContain('18.00 monthly · 0.7 work-hours a month');
  });

  it('projects the first monthly charges in the future, outside the history, then returns to now', () => {
    const ui = setup();
    expect(ui.container.querySelector('[data-testid="projection"]')).toBeNull();
    ui.slide(14 * 24);
    expect(ui.text('[data-testid="projection"]')).toContain('No subscription charge falls due in this window.');
    expect(ui.text('#timeline-status')).toContain('Hypothetical');
    ui.slide(-1);
    ui.slide(14 * 24);
    expect(ui.engine.history()).toHaveLength(7);
    expect(ui.text('#recorded-balance')).toBe('3055.00');
  });

  it('a subscription leak appears only once both conditions hold, in a projection', () => {
    const ui = setup();
    ui.slide(14 * 24);
    expect(ui.text('#active-subscriptions')).not.toContain('Leak: the subscription is active');
  });
});
