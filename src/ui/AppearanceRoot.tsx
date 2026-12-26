import { useEffect, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import type { AppearanceSettings } from '../domain/appearance';
import { resolveAppearance } from '../domain/appearance';

function systemPrefersDark(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)').matches
    : false;
}

interface AppearanceRootProps {
  appearance: AppearanceSettings;
  className?: string;
  children?: ComponentChildren;
}

/** Applies persisted settings as CSS variables and responds to OS theme changes. */
export function AppearanceRoot({ appearance, className = '', children }: AppearanceRootProps) {
  const [systemDark, setSystemDark] = useState(systemPrefersDark);

  useEffect(() => {
    if (appearance.theme !== 'system' || typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const update = (): void => setSystemDark(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, [appearance.theme]);

  const resolved = resolveAppearance(appearance, systemDark);
  const classes = [
    'nlf-app',
    className,
    resolved.dark ? 'nlf-theme-dark' : 'nlf-theme-light',
    `nlf-density-${appearance.density}`,
    appearance.panelSide === 'left' ? 'nlf-panel-left' : 'nlf-panel-right',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div class={classes} style={{ ...resolved.cssVars, colorScheme: resolved.colorScheme }}>
      {children}
    </div>
  );
}
