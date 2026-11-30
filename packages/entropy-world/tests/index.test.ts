import { describe, expect, it } from 'vitest';
import { WORLD_PACKAGE } from '../src/index';

describe('@entropy/world public entry', () => {
  it('exports its package identifier', () => {
    expect(WORLD_PACKAGE).toBe('@entropy/world');
  });
});
