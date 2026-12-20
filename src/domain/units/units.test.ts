import {
  ceilTo,
  clamp,
  cmToInches,
  inchesToCm,
  kcalToKj,
  kgToLb,
  kjToKcal,
  lbToKg,
  roundTo,
} from './convert';
import { parseLocaleNumber } from './parseNumber';

describe('conversions', () => {
  it('uses exact definitions', () => {
    expect(lbToKg(1)).toBe(0.45359237);
    expect(inchesToCm(1)).toBe(2.54);
    expect(kcalToKj(1)).toBe(4.184);
  });
  it.each([0, 1, 80, 142.5, 300])('round-trips %p', (v) => {
    expect(lbToKg(kgToLb(v))).toBeCloseTo(v, 10);
    expect(inchesToCm(cmToInches(v))).toBeCloseTo(v, 10);
    expect(kjToKcal(kcalToKj(v))).toBeCloseTo(v, 10);
  });
  it('known values', () => {
    expect(kgToLb(100)).toBeCloseTo(220.462, 3);
    expect(kjToKcal(2000)).toBeCloseTo(478.0, 1);
  });
});

describe('roundTo / ceilTo / clamp', () => {
  it('removes float noise', () => {
    expect(roundTo(0.1 + 0.2, 0.1)).toBe(0.3);
    expect(roundTo(82.25, 0.5)).toBe(82.5);
    expect(roundTo(2759.25, 10)).toBe(2760);
    expect(roundTo(-2.5, 1)).toBe(-2);
  });
  it('ceilTo does not bump exact multiples', () => {
    expect(ceilTo(2070, 10)).toBe(2070);
    expect(ceilTo(2069.25, 10)).toBe(2070);
    expect(ceilTo(957.75, 10)).toBe(960);
    expect(ceilTo(2.5, 2.5)).toBe(2.5);
  });
  it('rejects bad steps', () => {
    expect(() => roundTo(1, 0)).toThrow(RangeError);
    expect(() => ceilTo(1, -1)).toThrow(RangeError);
  });
  it('clamps', () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-1, 0, 3)).toBe(0);
    expect(clamp(2, 0, 3)).toBe(2);
    expect(() => clamp(1, 3, 0)).toThrow(RangeError);
  });
});

describe('parseLocaleNumber', () => {
  it.each([
    ['82,5', 82.5],
    ['82.5', 82.5],
    ['82', 82],
    ['82,', 82],
    [' 2 500 ', 2500],
    ['2\u00A0500,5', 2500.5],
    ['1.234,5', 1234.5],
    ['-3,5', -3.5],
    ['\u22123,5', -3.5],
    [',5', 0.5],
  ])('comma locale: %p → %p', (input, expected) => {
    expect(parseLocaleNumber(input, ',')).toBe(expected);
  });

  it.each([
    ['82.5', 82.5],
    ['82,5', 82.5],
    ['2,500', 2500],
    ['12,345.5', 12345.5],
    ['.5', 0.5],
    ['82.', 82],
    ['1 000', 1000],
  ])('dot locale: %p → %p', (input, expected) => {
    expect(parseLocaleNumber(input, '.')).toBe(expected);
  });

  it.each([
    '',
    ' ',
    '-',
    'abc',
    '8a',
    '1,2,3',
    '1..2',
    '1.2.3',
    '82,5.3',
    'NaN',
    'Infinity',
    '1e3',
  ])('rejects %p', (input) => {
    expect(parseLocaleNumber(input, ',')).toBeNull();
    expect(parseLocaleNumber(input, '.')).toBeNull();
  });
});
