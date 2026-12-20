export type DecimalSeparator = '.' | ',';

const SPACE_GROUP_RE = /[\s\u00A0\u202F]/g;
const COMMA_THOUSANDS_RE = /^-?\d{1,3}(,\d{3})+(\.\d+)?$/;
const DOT_THOUSANDS_RE = /^-?\d{1,3}(\.\d{3})+(,\d+)?$/;
const PLAIN_RE = /^-?(\d+\.?\d*|\.\d+)$/;

/**
 * Parse a number typed by the user in their locale.
 *
 * Forgiving on purpose, because people type on a phone keypad:
 * - spaces (incl. no-break spaces) are thousands separators: "2 500" → 2500
 * - in a comma-decimal locale (sv, de, fr…): "82,5" → 82.5, and "82.5" is also accepted;
 *   "1.234,5" → 1234.5
 * - in a dot-decimal locale (en): "82.5" → 82.5, "2,500" → 2500, and a lone comma that is not
 *   a thousands separator is read as a decimal comma: "82,5" → 82.5
 * - "82." (mid-typing) → 82
 * Returns null for anything else.
 */
export function parseLocaleNumber(
  input: string,
  decimalSeparator: DecimalSeparator,
): number | null {
  let s = input
    .trim()
    .replace(/\u2212/g, '-')
    .replace(SPACE_GROUP_RE, '');
  if (s === '' || s === '-') return null;

  const commas = (s.match(/,/g) ?? []).length;
  const dots = (s.match(/\./g) ?? []).length;

  if (decimalSeparator === ',') {
    if (commas > 0 && dots > 0) {
      if (!DOT_THOUSANDS_RE.test(s)) return null;
      s = s.replace(/\./g, '').replace(',', '.');
    } else if (commas === 1) {
      s = s.replace(',', '.');
    } else if (commas > 1) {
      return null;
    }
  } else {
    if (commas > 0 && COMMA_THOUSANDS_RE.test(s)) {
      s = s.replace(/,/g, '');
    } else if (commas === 1 && dots === 0) {
      s = s.replace(',', '.');
    } else if (commas > 0) {
      return null;
    }
  }

  if (!PLAIN_RE.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
