import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { palettes, radii, spacing, typography, type ColorScheme, type ColorTokens } from './tokens';

export type ThemePreference = 'system' | 'dark' | 'light';

export interface Theme {
  scheme: ColorScheme;
  colors: ColorTokens;
  spacing: typeof spacing;
  radii: typeof radii;
  typography: typeof typography;
}

/** Dark mode first: used when the system gives no preference. */
export function resolveScheme(
  pref: ThemePreference,
  system: string | null | undefined,
): ColorScheme {
  if (pref !== 'system') return pref;
  return system === 'light' ? 'light' : 'dark';
}

export function buildTheme(scheme: ColorScheme): Theme {
  return { scheme, colors: palettes[scheme], spacing, radii, typography };
}

const ThemeContext = createContext<Theme>(buildTheme('dark'));

export function ThemeProvider({
  preference,
  children,
}: {
  preference: ThemePreference;
  children: ReactNode;
}) {
  const system = useColorScheme();
  const scheme = resolveScheme(preference, system);
  const theme = useMemo(() => buildTheme(scheme), [scheme]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}
