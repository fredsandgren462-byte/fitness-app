import { stockholm } from '../../test/timezones';
import { createFormatters } from './format';
import { createI18n } from './instance';
import { formattingLocale, pickLanguage } from './language';
import { NAMESPACES, resources, SUPPORTED_LANGUAGES } from './resources';
import type { DayKey } from '@/domain/time/dayKey';

type Tree = { [k: string]: string | Tree };
const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/;

function flatten(tree: Tree, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(tree)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') out[key] = v;
    else Object.assign(out, flatten(v, key));
  }
  return out;
}

const placeholders = (s: string) => [...s.matchAll(/{{\s*(\w+)\s*}}/g)].map((m) => m[1]).sort();

describe.each(SUPPORTED_LANGUAGES.filter((l) => l !== 'en'))('%s translations', (lang) => {
  const categories = new Intl.PluralRules(lang).resolvedOptions().pluralCategories;

  it.each([...NAMESPACES])(
    'namespace %s has every English key, with the same placeholders',
    (ns) => {
      const en = flatten(resources.en[ns] as unknown as Tree);
      const other = flatten(resources[lang][ns] as unknown as Tree);

      const base = (k: string) => k.replace(PLURAL_SUFFIX, '');
      const enBases = new Set(Object.keys(en).map(base));
      const otherBases = new Set(Object.keys(other).map(base));
      expect([...otherBases].sort()).toEqual([...enBases].sort());

      for (const [key, value] of Object.entries(other)) {
        expect(value.trim()).not.toBe('');
        const enValue = en[key] ?? en[`${base(key)}_other`];
        expect({ key, placeholders: placeholders(value) }).toEqual({
          key,
          placeholders: placeholders(enValue ?? ''),
        });
      }

      // Every plural key has every plural form this language needs.
      const pluralBases = new Set(
        Object.keys(other)
          .filter((k) => PLURAL_SUFFIX.test(k))
          .map(base),
      );
      for (const b of pluralBases) {
        for (const c of categories) expect(Object.keys(other)).toContain(`${b}_${c}`);
      }
    },
  );
});

describe('English source', () => {
  it.each([...NAMESPACES])('namespace %s has no empty strings', (ns) => {
    for (const v of Object.values(flatten(resources.en[ns] as unknown as Tree)))
      expect(v.trim()).not.toBe('');
  });
});

describe('pickLanguage', () => {
  it('prefers an explicit supported choice', () => {
    expect(pickLanguage('sv', ['en-US'])).toBe('sv');
  });
  it('falls back to the first supported device language', () => {
    expect(pickLanguage(null, ['fi-FI', 'sv-FI', 'en-GB'])).toBe('sv');
    expect(pickLanguage('xx', ['en-GB'])).toBe('en');
  });
  it('defaults to English', () => {
    expect(pickLanguage(null, [])).toBe('en');
    expect(pickLanguage(null, ['fi-FI'])).toBe('en');
  });
  it('keeps the regional device tag for formatting', () => {
    expect(formattingLocale('sv', ['en-US', 'sv-FI'])).toBe('sv-FI');
    expect(formattingLocale('sv', ['en-US'])).toBe('sv');
  });
});

describe('i18next instance', () => {
  it('translates, interpolates and pluralises', () => {
    const i18n = createI18n('sv');
    expect(i18n.t('tabs.today')).toBe('Idag');
    expect(i18n.t('settings:demo.description', { count: 1 })).toContain('1 dag ');
    expect(i18n.t('settings:demo.description', { count: 90 })).toContain('90 dagar');
    expect(i18n.t('units.kg', { value: '82,5' })).toBe('82,5 kg');
  });
  it('switches language at runtime', async () => {
    const i18n = createI18n('en');
    expect(i18n.t('tabs.food')).toBe('Food');
    await i18n.changeLanguage('sv');
    expect(i18n.t('tabs.food')).toBe('Mat');
  });
});

describe('createFormatters', () => {
  it('formats Swedish numbers with a decimal comma and space grouping', () => {
    const f = createFormatters('sv-SE');
    expect(f.decimalSeparator).toBe(',');
    expect(f.decimal(82.5)).toBe('82,5');
    expect(f.number(2760).replace(/\s/g, ' ')).toBe('2 760');
  });
  it('formats English numbers', () => {
    const f = createFormatters('en-US');
    expect(f.decimalSeparator).toBe('.');
    expect(f.number(2760)).toBe('2,760');
    expect(f.decimal(80)).toBe('80');
  });
  it('formats a calendar day without shifting it', () => {
    expect(createFormatters('en-GB').day('2026-12-20' as DayKey)).toBe('Sunday 20 December');
    expect(createFormatters('sv-SE').day('2026-03-29' as DayKey)).toBe('söndag 29 mars');
    expect(stockholm(Date.parse('2026-03-29T12:00:00Z'))).toBe(120); // DST day still prints correctly
  });
  it('formats a wall-clock time in the locale style', () => {
    expect(createFormatters('sv-SE').time(18, 5)).toBe('18:05');
    expect(createFormatters('en-US').time(18, 5).replace(/\s/g, ' ')).toBe('6:05 PM');
  });
});
