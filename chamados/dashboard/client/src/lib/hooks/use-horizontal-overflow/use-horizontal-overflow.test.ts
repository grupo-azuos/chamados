import { describe, expect, it } from 'vitest';

import { overflowOf, stepOf } from './use-horizontal-overflow.svelte';

describe('overflowOf', () => {
  // feliz
  it('says there is more on the right at the start, on both sides in the middle, on the left at the end', () => {
    expect(overflowOf({ scrollLeft: 0, clientWidth: 600, scrollWidth: 1800 })).toEqual({ start: false, end: true });
    expect(overflowOf({ scrollLeft: 500, clientWidth: 600, scrollWidth: 1800 })).toEqual({ start: true, end: true });
    expect(overflowOf({ scrollLeft: 1200, clientWidth: 600, scrollWidth: 1800 })).toEqual({ start: true, end: false });
  });

  // triste
  it('shows no arrow when everything fits, even with a rounding pixel left over', () => {
    expect(overflowOf({ scrollLeft: 0, clientWidth: 600, scrollWidth: 600 })).toEqual({ start: false, end: false });
    expect(overflowOf({ scrollLeft: 0, clientWidth: 600, scrollWidth: 601 })).toEqual({ start: false, end: false });
  });
});

describe('stepOf', () => {
  // feliz
  it('walks one column: its width plus the gap', () => {
    const node = document.createElement('div');
    node.style.columnGap = '16px';
    const column = document.createElement('section');
    Object.defineProperty(column, 'offsetWidth', { value: 320 });
    node.append(column);

    expect(stepOf(node)).toBe(336);
  });

  // triste
  it('walks most of the box when there is no column to measure', () => {
    const node = document.createElement('div');
    Object.defineProperty(node, 'clientWidth', { value: 500 });

    expect(stepOf(node)).toBe(400);
  });
});
