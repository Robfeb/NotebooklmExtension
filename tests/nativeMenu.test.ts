import { describe, expect, it } from 'vitest';
import { isPlausibleMenuButton } from '../src/adapter/nativeMenu';
import type { MenuButtonInfo } from '../src/adapter/nativeMenu';

function info(partial: Partial<MenuButtonInfo>): MenuButtonInfo {
  return {
    ariaLabel: null,
    ariaHaspopup: null,
    disabled: false,
    ariaHidden: null,
    visible: true,
    ...partial,
  };
}

describe('isPlausibleMenuButton', () => {
  it('accepts aria-haspopup="menu"', () => {
    expect(isPlausibleMenuButton(info({ ariaHaspopup: 'menu' }))).toBe(true);
  });

  it('accepts common menu aria-labels in English and Spanish', () => {
    expect(isPlausibleMenuButton(info({ ariaLabel: 'More actions' }))).toBe(true);
    expect(isPlausibleMenuButton(info({ ariaLabel: 'Más acciones' }))).toBe(true);
    expect(isPlausibleMenuButton(info({ ariaLabel: 'Open menu' }))).toBe(true);
  });

  it('rejects unrelated or missing labels', () => {
    expect(isPlausibleMenuButton(info({ ariaLabel: 'Open notebook' }))).toBe(false);
    expect(isPlausibleMenuButton(info({}))).toBe(false);
  });

  it('rejects disabled, hidden or invisible buttons', () => {
    expect(isPlausibleMenuButton(info({ ariaHaspopup: 'menu', disabled: true }))).toBe(false);
    expect(isPlausibleMenuButton(info({ ariaHaspopup: 'menu', ariaHidden: 'true' }))).toBe(false);
    expect(isPlausibleMenuButton(info({ ariaHaspopup: 'menu', visible: false }))).toBe(false);
  });
});
