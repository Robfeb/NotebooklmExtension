import { describe, expect, it } from 'vitest';
import { en } from '../src/i18n/locales/en';
import { es } from '../src/i18n/locales/es';
import { translate } from '../src/i18n';
import type { MessageKey } from '../src/i18n/locales/en';

describe('i18n', () => {
  it('has matching keys in en and es', () => {
    expect(Object.keys(es).sort()).toEqual(Object.keys(en).sort());
  });

  it('interpolates params in both locales', () => {
    const english = translate('en', 'confirmDelete', { name: 'X', parent: 'Y' });
    const spanish = translate('es', 'confirmDelete', { name: 'X', parent: 'Y' });
    expect(english).toContain('X');
    expect(english).toContain('Y');
    expect(spanish).toContain('X');
    expect(spanish).toContain('Y');
    expect(spanish).not.toContain('{name}');
  });

  it('falls back to the key itself for unknown keys', () => {
    expect(translate('es', 'doesNotExist' as MessageKey)).toBe('doesNotExist');
  });

  it('every key translates to a non-empty string in both locales', () => {
    for (const key of Object.keys(en) as MessageKey[]) {
      expect(translate('en', key).length).toBeGreaterThan(0);
      expect(translate('es', key).length).toBeGreaterThan(0);
    }
  });
});
