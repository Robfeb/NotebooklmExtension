export type AppearanceTheme = 'system' | 'light' | 'dark';
export type AppearanceDensity = 'comfortable' | 'compact';
export type PanelSide = 'left' | 'right';

export interface AppearanceSettings {
  accentColor: string;
  theme: AppearanceTheme;
  density: AppearanceDensity;
  panelSide: PanelSide;
  pageFilterBar: boolean;
}

export const DEFAULT_APPEARANCE: Readonly<AppearanceSettings> = Object.freeze({
  accentColor: '#0b57d0',
  theme: 'system',
  density: 'comfortable',
  panelSide: 'right',
  pageFilterBar: true,
});

export const ACCENT_COLORS = [
  '#0b57d0',
  '#7b1fa2',
  '#00796b',
  '#2e7d32',
  '#e37400',
  '#c5221f',
  '#c2185b',
  '#455a64',
] as const;

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

export function isValidAccentColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_COLOR.test(value);
}

/** Normalizes persisted or imported settings; unknown values fall back safely. */
export function normalizeAppearance(raw: unknown): AppearanceSettings {
  const value =
    typeof raw === 'object' && raw !== null && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  return {
    accentColor: isValidAccentColor(value.accentColor)
      ? value.accentColor.toLowerCase()
      : DEFAULT_APPEARANCE.accentColor,
    theme:
      value.theme === 'light' || value.theme === 'dark' || value.theme === 'system'
        ? value.theme
        : DEFAULT_APPEARANCE.theme,
    density:
      value.density === 'compact' || value.density === 'comfortable'
        ? value.density
        : DEFAULT_APPEARANCE.density,
    panelSide:
      value.panelSide === 'left' || value.panelSide === 'right'
        ? value.panelSide
        : DEFAULT_APPEARANCE.panelSide,
    pageFilterBar:
      typeof value.pageFilterBar === 'boolean'
        ? value.pageFilterBar
        : DEFAULT_APPEARANCE.pageFilterBar,
  };
}

export interface ResolvedAppearance {
  dark: boolean;
  colorScheme: 'light' | 'dark';
  cssVars: Record<string, string>;
}

interface Palette {
  bg: string;
  fg: string;
  muted: string;
  border: string;
  hover: string;
  danger: string;
  shadow: string;
  toastBg: string;
  toastFg: string;
}

const LIGHT: Palette = {
  bg: '#ffffff',
  fg: '#1f1f1f',
  muted: '#5f6368',
  border: '#dadce0',
  hover: '#f1f3f4',
  danger: '#b3261e',
  shadow: '0 6px 24px rgba(0, 0, 0, 0.18)',
  toastBg: '#1f1f1f',
  toastFg: '#ffffff',
};

const DARK: Palette = {
  bg: '#202124',
  fg: '#e8eaed',
  muted: '#9aa0a6',
  border: '#5f6368',
  hover: '#303134',
  danger: '#f28b82',
  shadow: '0 6px 24px rgba(0, 0, 0, 0.55)',
  toastBg: '#e8eaed',
  toastFg: '#202124',
};

function relativeLuminance(hexColor: string): number {
  const channels = [1, 3, 5].map((start) => parseInt(hexColor.slice(start, start + 2), 16) / 255);
  const linear = channels.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(a: string, b: string): number {
  const first = relativeLuminance(a);
  const second = relativeLuminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

/** WCAG contrast ratio against white and near-black, used for accent labels. */
export function idealAccentForeground(hexColor: string): '#ffffff' | '#1f1f1f' {
  if (!isValidAccentColor(hexColor)) return '#ffffff';
  const luminance = relativeLuminance(hexColor);
  const contrastWhite = 1.05 / (luminance + 0.05);
  const contrastDark = (luminance + 0.05) / 0.0513;
  return contrastWhite >= contrastDark ? '#ffffff' : '#1f1f1f';
}

function mixHex(a: string, b: string, amount: number): string {
  const channels = [1, 3, 5].map((start) => {
    const first = parseInt(a.slice(start, start + 2), 16);
    const second = parseInt(b.slice(start, start + 2), 16);
    return Math.round(first + (second - first) * amount)
      .toString(16)
      .padStart(2, '0');
  });
  return `#${channels.join('')}`;
}

/** Keeps accent hues while guaranteeing readable text on the active palette. */
export function readableAccentText(accent: string, background: string, fallback: string): string {
  if (!isValidAccentColor(accent)) return fallback;
  const normalized = accent.toLowerCase();
  if (contrastRatio(normalized, background) >= 4.5) return normalized;
  const target = relativeLuminance(background) > 0.5 ? '#000000' : '#ffffff';
  for (let step = 1; step <= 10; step += 1) {
    const candidate = mixHex(normalized, target, step / 10);
    if (contrastRatio(candidate, background) >= 4.5) return candidate;
  }
  return fallback;
}

export function resolveAppearance(
  raw: AppearanceSettings,
  systemDark: boolean,
): ResolvedAppearance {
  const settings = normalizeAppearance(raw);
  const dark = settings.theme === 'dark' || (settings.theme === 'system' && systemDark);
  const palette = dark ? DARK : LIGHT;
  return {
    dark,
    colorScheme: dark ? 'dark' : 'light',
    cssVars: {
      '--nlf-bg': palette.bg,
      '--nlf-fg': palette.fg,
      '--nlf-muted': palette.muted,
      '--nlf-border': palette.border,
      '--nlf-hover': palette.hover,
      '--nlf-accent': settings.accentColor,
      '--nlf-accent-text': readableAccentText(settings.accentColor, palette.bg, palette.fg),
      '--nlf-accent-fg': idealAccentForeground(settings.accentColor),
      '--nlf-danger': palette.danger,
      '--nlf-shadow': palette.shadow,
      '--nlf-toast-bg': palette.toastBg,
      '--nlf-toast-fg': palette.toastFg,
    },
  };
}
