import { describe, expect, it } from 'vitest';
import { spanPath } from '../../../../shared/gis/span-route';

describe('FE-REQ-216 actual span geometry', () => {
  const positions = new Map<string, readonly [number, number]>([
    ['a', [106.6, 10.7]], ['b', [106.7, 10.8]], ['c', [106.8, 10.9]],
  ]);
  it('FR-004: preserves the actual span line rather than a straight chord', () => {
    const coordinates = [[106.6, 10.7], [106.63, 10.75], [106.7, 10.8]] as const;
    expect(spanPath({ geometry: { type: 'LineString', coordinates } }, positions)).toEqual(coordinates);
  });
  it('FR-004: falls back only to the actual span endpoints', () => {
    expect(spanPath({ fromTowerId: 'a', toTowerId: 'b' }, positions))
      .toEqual([[106.6, 10.7], [106.7, 10.8]]);
    expect(spanPath({ fromTowerId: 'a', toTowerId: 'missing' }, positions)).toEqual([]);
  });
});
