import { describe, expect, it } from 'vitest';
import { CONTRACTS_PACKAGE } from '../src/index';

describe('@entropy/contracts public entry', () => {
  it('exports its package identifier', () => {
    expect(CONTRACTS_PACKAGE).toBe('@entropy/contracts');
  });
});
