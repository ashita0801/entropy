/** The main demo in Gilded Abyss: real buttons on the showcase seed (owner checklist). */
import { DEMO_NOW, resetShowcaseDemo, SHOWCASE_IDS as S, type Engine } from '@entropy/core';
import { MORVEX_LINES } from '@entropy/world';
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
  act(() => root?.render(<App engine={engine} clock={() => DEMO_NOW} newId={() => `id-${++id}`} />));
  const $ = (sel: string) => container.querySelector(sel);
  const click = (label: string) => {
    const b = container.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`) ?? [...container.querySelectorAll<HTMLButtonElement>('button')].find((x) => x.textContent?.trim() === label);
    if (!b) throw new Error(`no button ${label}`);
    act(() => b.click());
  };
  return { engine, container, $, click, text: () => container.textContent ?? '' };
}

describe('runway while looking at another time (DEC-38)', () => {
  const slide = (ui: ReturnType<typeof setup>, hours: number) =>
    act(() => {
      const slider = ui.container.querySelector<HTMLInputElement>('#timeline')!;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(slider, String(hours));
      slider.dispatchEvent(new Event('input', { bubbles: true }));
      slider.dispatchEvent(new Event('change', { bubbles: true }));
    });

  it('a projected time shows no runway figure and says why; now and the past still show it', () => {
    const ui = setup();
    expect(ui.$('#runway-months')?.textContent).toBe('3.4 months');
    slide(ui, 48);
    expect(ui.$('#runway')?.textContent).toBe('Runway is not estimated for a projected time: nothing after now has been recorded. Return to now to see it.');
    expect(ui.$('#runway-months')).toBeNull();
    slide(ui, -24);
    expect(ui.$('#runway-months')?.textContent).toMatch(/^\d\.\d months$/);
    slide(ui, 0);
    expect(ui.$('#runway-months')?.textContent).toBe('3.4 months');
  });
});

describe('Gilded Abyss main demo', () => {
  it('shows incomes, expenses, four active contracts with the three leak cases, and an exceeded budget', () => {
    const ui = setup();
    // four salaries (three earlier, DEC-38) and the freelance job
    expect(ui.$('#income-total')?.textContent).toBe('17450.00');
    expect(ui.$('#active-subscriptions')?.querySelectorAll('li.contract')).toHaveLength(4);
    expect(ui.$('[data-subscription-id="showcase-sub-moonlit-melodies"]')?.className).toContain('contract-leak');
    expect(ui.$('[data-subscription-id="showcase-sub-starlit-cloud"]')?.className).not.toContain('contract-leak');
    expect(ui.$('[data-subscription-id="showcase-sub-atelier-pro"]')?.className).not.toContain('contract-leak');
    expect(ui.text()).toContain('Over the limit by');
    expect(ui.text()).toContain(MORVEX_LINES.leak);
    // three complete months of history are seeded, so the runway is estimated (DEC-38)
    expect(ui.$('#runway')?.textContent).toContain('Estimated runway at recent spending.');
    expect(ui.$('#runway')?.textContent).not.toContain('not yet estimable');
    expect(ui.$('#runway-months')?.textContent).toBe('3.4 months');
    expect(ui.$('#runway-basis')?.textContent).toContain('Recorded balance 10375.65');
  });

  it('void the duplicate charge, preview and then cancel the expensive contract: Morvex reacts and the budget recovers', () => {
    const ui = setup();
    const before = ui.$('#expense-total')?.textContent;
    ui.click('Void Groceries (charged twice by mistake)');
    act(() => (ui.container.querySelector('.void-confirm button') as HTMLButtonElement).click());
    expect(ui.$('#expense-total')?.textContent).not.toBe(before);
    const log = ui.engine.history().length;
    ui.click('What if I cancel Atelier Pro Suite?');
    expect(ui.$(`[data-testid="preview-${S.atelier}"]`)?.textContent).toContain('Hypothetical');
    expect(ui.engine.history()).toHaveLength(log);
    ui.click('Cancel Atelier Pro Suite');
    expect(ui.text()).toContain(MORVEX_LINES.dissolved);
    expect(ui.text()).not.toContain('Over the limit by');
    // balance 10,439.85 (duplicate voided) over a burn of 1,779.38 (Atelier cancelled) = 5.87 months
    expect(ui.$('#runway-months')?.textContent).toBe('5.9 months');
  });
});
