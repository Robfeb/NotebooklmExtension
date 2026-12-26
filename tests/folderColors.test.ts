import { describe, expect, it } from 'vitest';
import { FOLDER_COLORS, isValidFolderColor } from '../src/domain/folderColors';

describe('folderColors', () => {
  it('validates hex colors', () => {
    expect(isValidFolderColor('#0b57d0')).toBe(true);
    expect(isValidFolderColor('#FFF')).toBe(false);
    expect(isValidFolderColor('red')).toBe(false);
    expect(isValidFolderColor('#0b57d00')).toBe(false);
  });

  it('exposes a preset palette of valid colors', () => {
    expect(FOLDER_COLORS.length).toBeGreaterThan(0);
    for (const c of FOLDER_COLORS) expect(isValidFolderColor(c)).toBe(true);
  });
});
