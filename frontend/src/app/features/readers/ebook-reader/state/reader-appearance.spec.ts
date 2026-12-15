import {describe, expect, it} from 'vitest';

import {resolveReaderAppearance} from './reader-appearance';

describe('resolveReaderAppearance', () => {
  it.each(['light', 'dark', 'system'] as const)('keeps the stored %s appearance', (appearance) => {
    expect(resolveReaderAppearance({appearance, isDark: appearance !== 'dark'})).toBe(appearance);
  });

  it('falls back to isDark when the appearance is missing or unknown', () => {
    expect(resolveReaderAppearance({isDark: true})).toBe('dark');
    expect(resolveReaderAppearance({appearance: null, isDark: false})).toBe('light');
    expect(resolveReaderAppearance({appearance: 'sepia', isDark: true})).toBe('dark');
  });

  it('returns null when nothing usable is stored', () => {
    expect(resolveReaderAppearance({})).toBeNull();
    expect(resolveReaderAppearance({appearance: 'sepia'})).toBeNull();
  });
});
