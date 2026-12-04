import { DEMO_NOW, resetDemo } from '@entropy/core';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, expect, it } from 'vitest';
import { App } from './App';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = '';
});

it('Morvex reflects the real D-02 signals, and speaks of dissolution only after an accepted cancellation', () => {
  const engine = resetDemo();
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  let id = 0;
  act(() => root?.render(<App engine={engine} clock={() => DEMO_NOW} newId={() => `m-${++id}`} />));
  const line = () => container.querySelector('[data-testid="morvex-line"]')?.textContent;
  expect(line()).toBe('Small, yes. But not old enough to call a leak.');
  act(() => container.querySelector<HTMLButtonElement>('[aria-label="Cancel AetherStream Ultra"]')!.click());
  expect(line()).toBe('A contract dissolved, by your hand. I only keep the ledger.');
  expect(engine.stateAt(DEMO_NOW).budget.subscriptions.find((s) => s.name === 'AetherStream Ultra')?.status).toBe('cancelled');
});
