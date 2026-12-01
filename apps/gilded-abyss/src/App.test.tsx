import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { CONTRACTS_PACKAGE } from '@entropy/contracts';
import { CORE_PACKAGE } from '@entropy/core';
import { App } from './App';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = '';
});

function render(): HTMLElement {
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<App />));
  return container;
}

describe('Gilded Abyss shell', () => {
  it('renders its marker and values from the shared contracts and core packages', () => {
    const container = render();
    expect(container.querySelector('h1')?.textContent).toBe('Gilded Abyss');
    const shared = container.querySelector('[data-testid="shared-packages"]')?.textContent ?? '';
    expect(shared).toContain(CONTRACTS_PACKAGE);
    expect(shared).toContain(CORE_PACKAGE);
  });
});
