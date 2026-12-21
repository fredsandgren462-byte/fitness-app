/**
 * ALL design tokens live here. Components never hard-code colours, sizes or spacing.
 * Contrast of every text/background pair is checked in tokens.test.ts (WCAG AA).
 */

export interface ColorTokens {
  bg: string;
  surface: string;
  surfaceRaised: string;
  border: string;
  /** Borders of inputs and other controls: ≥ 3:1 against surface (WCAG 1.4.11). */
  borderStrong: string;
  text: string;
  textMuted: string;
  primary: string;
  onPrimary: string;
  /** Primary used as text/icon colour on bg/surface. */
  primaryText: string;
  danger: string;
  warning: string;
  success: string;
  focus: string;
  overlay: string;
  /** Chart series line/bars: ≥ 3:1 on surface, lightness kept in the chart band per mode. */
  chart: string;
  /** Chart gridlines and axes: hairline, recessive. */
  chartGrid: string;
  /** Wash behind a target range (e.g. 10–20 sets). */
  chartBand: string;
}

const dark: ColorTokens = {
  bg: '#0E1116',
  surface: '#171B22',
  surfaceRaised: '#202631',
  border: '#2C3440',
  borderStrong: '#6B7686',
  text: '#F2F4F7',
  textMuted: '#A7B0BD',
  primary: '#4CC38A',
  onPrimary: '#06140D',
  primaryText: '#5ED39A',
  danger: '#FF8A80',
  warning: '#F5B841',
  success: '#5ED39A',
  focus: '#8AB4FF',
  overlay: 'rgba(0,0,0,0.6)',
  chart: '#3DB47E',
  chartGrid: '#2C3440',
  chartBand: 'rgba(167,176,189,0.16)',
};

const light: ColorTokens = {
  bg: '#F6F7F9',
  surface: '#FFFFFF',
  surfaceRaised: '#EDF0F4',
  border: '#D5DAE1',
  borderStrong: '#7D8796',
  text: '#111418',
  textMuted: '#525C69',
  primary: '#12784A',
  onPrimary: '#FFFFFF',
  primaryText: '#0F6B42',
  danger: '#B3261E',
  warning: '#875200',
  success: '#0F6B42',
  focus: '#1F5FD1',
  overlay: 'rgba(0,0,0,0.4)',
  chart: '#12784A',
  chartGrid: '#D5DAE1',
  chartBand: 'rgba(82,92,105,0.12)',
};

export const palettes = { dark, light } as const;
export type ColorScheme = keyof typeof palettes;

export const spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radii = { sm: 8, md: 12, lg: 16, pill: 999 } as const;

/** Sizes in points at the default text size; Dynamic Type scales them (allowFontScaling). */
export const typography = {
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
  label: { fontSize: 15, lineHeight: 20, fontWeight: '600' },
  body: { fontSize: 17, lineHeight: 24, fontWeight: '400' },
  bodyStrong: { fontSize: 17, lineHeight: 24, fontWeight: '600' },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700' },
  headline: { fontSize: 28, lineHeight: 34, fontWeight: '700' },
  number: { fontSize: 34, lineHeight: 40, fontWeight: '700', fontVariant: ['tabular-nums'] },
} as const;
export type TypographyVariant = keyof typeof typography;

/** Apple HIG minimum hit target. */
export const MIN_TAP_TARGET = 44;
/** Our default control height: comfortably above the minimum for one-handed use. */
export const CONTROL_HEIGHT = 52;
