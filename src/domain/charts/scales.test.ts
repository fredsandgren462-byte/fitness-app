import { linePath, linearScale, nearestIndex, niceTicks } from './scales';

describe('linearScale', () => {
  it('maps the domain onto the range, including inverted (SVG y grows down)', () => {
    const y = linearScale([0, 100], [200, 0]);
    expect(y(0)).toBe(200);
    expect(y(50)).toBe(100);
    expect(y(100)).toBe(0);
  });
  it('puts a flat domain in the middle', () => {
    expect(linearScale([5, 5], [0, 10])(5)).toBe(5);
  });
});

describe('niceTicks', () => {
  it('picks round steps', () => {
    expect(niceTicks(0, 100)).toEqual([0, 20, 40, 60, 80, 100]);
    expect(niceTicks(92.3, 108.9)).toEqual([90, 95, 100, 105, 110]);
    expect(niceTicks(0.12, 0.87, 4)).toEqual([0, 0.5, 1]);
  });
  it('handles a flat series, reversed input and nonsense', () => {
    expect(niceTicks(100, 100).length).toBeGreaterThan(1);
    expect(niceTicks(100, 100)[0]).toBeLessThan(100);
    expect(niceTicks(10, 0)).toEqual(niceTicks(0, 10));
    expect(niceTicks(0, 0)).toEqual([-1, -0.5, 0, 0.5, 1]);
    expect(niceTicks(NaN, 5)).toEqual([]);
  });
});

describe('linePath', () => {
  it('builds an SVG path', () => {
    expect(linePath([])).toBe('');
    expect(
      linePath([
        { x: 0, y: 10 },
        { x: 5.123, y: 2 },
      ]),
    ).toBe('M0 10 L5.12 2');
  });
});

describe('nearestIndex', () => {
  it('finds the closest x, ties to the left, and handles edges', () => {
    const xs = [0, 10, 20, 40];
    expect(nearestIndex([], 5)).toBe(-1);
    expect(nearestIndex(xs, -5)).toBe(0);
    expect(nearestIndex(xs, 4)).toBe(0);
    expect(nearestIndex(xs, 5)).toBe(0);
    expect(nearestIndex(xs, 6)).toBe(1);
    expect(nearestIndex(xs, 31)).toBe(3);
    expect(nearestIndex(xs, 99)).toBe(3);
    expect(nearestIndex([7], 0)).toBe(0);
  });
});
