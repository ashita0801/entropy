import { describe, expect, it } from 'vitest';
import { CORE_PACKAGE } from '../src/index';

describe('@entropy/core public entry', () => {
  it('exports its package identifier', () => {
    expect(CORE_PACKAGE).toBe('@entropy/core');
  });
});
