import { contrastRatio, relativeLuminance } from './contrast';
import { palettes, type ColorTokens } from './tokens';

describe('contrastRatio', () => {
  it('matches known values', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
    expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
  });
  it('rejects malformed colours', () => {
    expect(() => relativeLuminance('red')).toThrow(RangeError);
  });
});

type Key = keyof ColorTokens;
const TEXT_ON: [Key, Key[]][] = [
  ['text', ['bg', 'surface', 'surfaceRaised']],
  ['textMuted', ['bg', 'surface', 'surfaceRaised']],
  ['primaryText', ['bg', 'surface']],
  ['danger', ['bg', 'surface']],
  ['warning', ['bg', 'surface']],
  ['success', ['bg', 'surface']],
  ['onPrimary', ['primary']],
];

describe.each(Object.entries(palettes))('%s palette', (_name, p) => {
  it.each(TEXT_ON.flatMap(([fg, bgs]) => bgs.map((bg) => [fg, bg] as const)))(
    '%s on %s meets WCAG AA (4.5:1)',
    (fg, bg) => {
      expect(contrastRatio(p[fg], p[bg])).toBeGreaterThanOrEqual(4.5);
    },
  );
  it.each(['surface', 'bg'] as const)('control borders on %s meet 3:1', (bg) => {
    expect(contrastRatio(p.borderStrong, p[bg])).toBeGreaterThanOrEqual(3);
  });
  it('chart series is visible on surfaces (3:1)', () => {
    expect(contrastRatio(p.chart, p.surface)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(p.chart, p.bg)).toBeGreaterThanOrEqual(3);
  });
  it('focus ring is visible on surfaces (3:1)', () => {
    expect(contrastRatio(p.focus, p.surface)).toBeGreaterThanOrEqual(3);
  });
});
