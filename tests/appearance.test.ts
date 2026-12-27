import { describe, expect, it } from 'vitest';
import {
  DEFAULT_APPEARANCE,
  idealAccentForeground,
  normalizeAppearance,
  readableAccentText,
  resolveAppearance,
} from '../src/domain/appearance';
import { emptyStorageData } from '../src/types/models';
import { buildBackupPayload, mergeStates } from '../src/storage/backupService';
import {
  InMemoryStorageBackend,
  StorageService,
} from '../src/storage/storageService';

describe('appearance settings', () => {
  it('defaults missing settings and normalizes valid values', () => {
    expect(normalizeAppearance(undefined)).toEqual(DEFAULT_APPEARANCE);
    expect(
      normalizeAppearance({
        accentColor: '#FFFFFF',
        theme: 'dark',
        density: 'compact',
        panelSide: 'left',
        pageFilterBar: false,
      }),
    ).toEqual({
      accentColor: '#ffffff',
      theme: 'dark',
      density: 'compact',
      panelSide: 'left',
      pageFilterBar: false,
    });
    expect(normalizeAppearance({ theme: 'dark' }).pageFilterBar).toBe(true);
  });

  it('falls back safely for every invalid field', () => {
    expect(
      normalizeAppearance({
        accentColor: 'red',
        theme: 'sepia',
        density: 'dense',
        panelSide: 'top',
      }),
    ).toEqual(DEFAULT_APPEARANCE);
  });

  it('resolves light, dark and system palettes with accent variables', () => {
    const settings = { ...DEFAULT_APPEARANCE, accentColor: '#123456' };
    expect(resolveAppearance({ ...settings, theme: 'light' }, true).dark).toBe(false);
    expect(resolveAppearance({ ...settings, theme: 'dark' }, false).dark).toBe(true);
    expect(resolveAppearance({ ...settings, theme: 'system' }, true).dark).toBe(true);
    const resolved = resolveAppearance({ ...settings, theme: 'dark' }, false);
    expect(resolved.cssVars['--nlf-accent']).toBe('#123456');
    expect(resolved.cssVars['--nlf-bg']).toBe('#202124');
    expect(resolved.colorScheme).toBe('dark');
  });

  it('chooses contrasting foreground and readable accent text', () => {
    expect(idealAccentForeground('#000000')).toBe('#ffffff');
    expect(idealAccentForeground('#ffffff')).toBe('#1f1f1f');
    expect(idealAccentForeground('invalid')).toBe('#ffffff');
    expect(readableAccentText('#ffffff', '#ffffff', '#1f1f1f')).not.toBe('#ffffff');
    expect(readableAccentText('#0b57d0', '#202124', '#e8eaed')).not.toBe('#0b57d0');
    expect(readableAccentText('#0b57d0', '#ffffff', '#1f1f1f')).toBe('#0b57d0');
  });

  it('persists settings and migrates old state without appearance', async () => {
    const backend = new InMemoryStorageBackend();
    const service = new StorageService(backend);
    await service.init();
    expect(service.getState().appearance).toEqual(DEFAULT_APPEARANCE);
    await service.setAppearance({
      accentColor: '#ABCDEF',
      theme: 'dark',
      density: 'compact',
      panelSide: 'left',
    });
    const reloaded = new StorageService(backend);
    await reloaded.init();
    expect(reloaded.getState().appearance).toEqual({
      accentColor: '#abcdef',
      theme: 'dark',
      density: 'compact',
      panelSide: 'left',
      pageFilterBar: true,
    });
  });

  it('keeps appearance local across backups and merges', () => {
    const current = {
      ...emptyStorageData(),
      appearance: { ...DEFAULT_APPEARANCE, theme: 'dark' as const },
    };
    const incoming = {
      ...emptyStorageData(),
      appearance: { ...DEFAULT_APPEARANCE, theme: 'light' as const },
    };
    expect('appearance' in buildBackupPayload(current)).toBe(false);
    expect(mergeStates(current, incoming).appearance.theme).toBe('dark');
  });
});
