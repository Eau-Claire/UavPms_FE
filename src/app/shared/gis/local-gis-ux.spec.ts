import { describe, expect, it, vi } from 'vitest';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { countOutsideCoverage, resolveLocalMapMode, setLocalGisLines } from './local-gis';
import {
  buildAssetTowerLayers,
  buildRegionNodeLayers,
  buildSpanLayers,
  GIS_LINE_NONE_COLOR,
  GIS_LINE_PALETTE,
  GIS_SEVERITY_COLORS,
  lineColorFor,
  severityLevel,
  spanLineWidthExpression,
  towerCircleRadiusExpression,
} from './gis-style';

/** FE-REQ-206-gis-ux — hàm thuần dùng chung cho mọi bản đồ local (Phần A). */

const INSIDE = { latitude: 10.78, longitude: 106.7 };
const OUTSIDE_NORTH = { latitude: 21.0, longitude: 105.8 };
const OUTSIDE_WEST = { latitude: 10.5, longitude: 99.0 };

function hexToHue(hex: string): number {
  const value = hex.replace('#', '');
  const r = parseInt(value.slice(0, 2), 16) / 255;
  const g = parseInt(value.slice(2, 4), 16) / 255;
  const b = parseInt(value.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (delta === 0) return -1; // xám: không có hue
  let hue: number;
  if (max === r) hue = ((g - b) / delta) % 6;
  else if (max === g) hue = (b - r) / delta + 2;
  else hue = (r - g) / delta + 4;
  return (hue * 60 + 360) % 360;
}

function fakeLineMap() {
  const sources = new Map<string, { data: unknown; setData: ReturnType<typeof vi.fn> }>();
  const layers = new Map<string, Record<string, unknown>>();
  const map = {
    getSource: vi.fn((id: string) => sources.get(id)),
    addSource: vi.fn((id: string, spec: { data: unknown }) => {
      const entry = {
        data: spec.data,
        setData: vi.fn((next: unknown) => {
          entry.data = next;
        }),
      };
      sources.set(id, entry);
    }),
    getLayer: vi.fn((id: string) => layers.get(id)),
    addLayer: vi.fn((layer: Record<string, unknown>) => {
      layers.set(String(layer['id']), layer);
    }),
    setPaintProperty: vi.fn(),
    on: vi.fn(),
  };
  return { map, sources, layers };
}

describe('FE-REQ-206 FR-001 fallback: PMTiles luôn được giữ khi có điểm ngoài vùng phủ', () => {
  it('trả pmtiles dù có điểm ngoài vùng; chỉ trả schematic khi được yêu cầu', () => {
    expect(resolveLocalMapMode([INSIDE, OUTSIDE_NORTH])).toBe('pmtiles');
    expect(resolveLocalMapMode([OUTSIDE_NORTH, OUTSIDE_WEST])).toBe('pmtiles');
    expect(resolveLocalMapMode([], 'pmtiles')).toBe('pmtiles');
    expect(resolveLocalMapMode([INSIDE], 'schematic')).toBe('schematic');
  });
});

describe('FE-REQ-206 FR-002 đếm điểm ngoài vùng bản đồ nội bộ', () => {
  it('đếm đúng số điểm hợp lệ nằm ngoài vùng phủ, bỏ qua tọa độ hỏng', () => {
    expect(countOutsideCoverage([INSIDE, OUTSIDE_NORTH, OUTSIDE_WEST])).toBe(2);
    expect(countOutsideCoverage([INSIDE])).toBe(0);
    expect(countOutsideCoverage([])).toBe(0);
    expect(
      countOutsideCoverage([
        { latitude: Number.NaN, longitude: 106 },
        { latitude: 95, longitude: 106 },
      ]),
    ).toBe(0);
  });
});

// FE-REQ-207 supersede (Human Owner 2026-12-07): bỏ case cluster source/layer/schematic; giữ bán kính theo zoom.
describe('FE-REQ-206 FR-003 bán kính cột theo zoom', () => {
  it('bán kính cột lẻ nội suy tuyến tính z9:3 → z12:5 → z15:8', () => {
    expect(towerCircleRadiusExpression()).toEqual([
      'interpolate',
      ['linear'],
      ['zoom'],
      9,
      3,
      12,
      5,
      15,
      8,
    ]);
  });
});

describe('FE-REQ-206 FR-005 / HC-04 màu tuyến', () => {
  it('bảng 8 màu đúng như Human Owner duyệt', () => {
    expect(GIS_LINE_PALETTE).toEqual([
      '#1d4f91',
      '#0891b2',
      '#7c3aed',
      '#0f766e',
      '#4d7c0f',
      '#475569',
      '#a21caf',
      '#0369a1',
    ]);
    expect(GIS_LINE_NONE_COLOR).toBe('#94a3b8');
  });

  it('cùng id luôn cùng màu, màu luôn thuộc bảng; id rỗng → màu trung tính', () => {
    const ids = ['3f2a-01', 'line-b', 'LN-110-HCM-171', '00000000-0000-0000-0000-000000000042'];
    for (const id of ids) {
      expect(lineColorFor(id)).toBe(lineColorFor(id));
      expect(GIS_LINE_PALETTE).toContain(lineColorFor(id));
    }
    expect(lineColorFor('')).toBe(GIS_LINE_NONE_COLOR);
    expect(lineColorFor(null)).toBe(GIS_LINE_NONE_COLOR);
    expect(lineColorFor(undefined)).toBe(GIS_LINE_NONE_COLOR);
  });

  it('phân bố nhiều tuyến ra nhiều màu (41 tuyến dùng ≥ 6 màu khác nhau)', () => {
    const colors = new Set(Array.from({ length: 41 }, (_, i) => lineColorFor(`line-${i}`)));
    expect(colors.size).toBeGreaterThanOrEqual(6);
  });

  it('không màu tuyến nào thuộc họ đỏ/cam/vàng (dành cho lỗi)', () => {
    for (const color of GIS_LINE_PALETTE) {
      const hue = hexToHue(color);
      const isWarm = hue >= 0 && (hue <= 60 || hue >= 330);
      expect(isWarm, `${color} hue=${hue}`).toBe(false);
    }
  });
});

describe('FE-REQ-206 FR-006 khoảng cột theo màu tuyến, độ rộng theo zoom', () => {
  it('độ rộng nội suy z10:1 → z15:3', () => {
    expect(spanLineWidthExpression()).toEqual(['interpolate', ['linear'], ['zoom'], 10, 1, 15, 3]);
  });

  it('setLocalGisLines gắn màu theo từng feature (bỏ đường < 2 đỉnh mà không lệch màu)', () => {
    const { map, sources, layers } = fakeLineMap();
    const a: [number, number] = [106.7, 10.78];
    const b: [number, number] = [106.71, 10.79];
    const c: [number, number] = [106.72, 10.8];

    setLocalGisLines(map as unknown as MapLibreMap, [[a, b], [c], [b, c]], {
      sourceId: 'gis-span-lines',
      featureColors: ['#1d4f91', '#0891b2', '#7c3aed'],
      width: spanLineWidthExpression(),
    });

    const data = sources.get('gis-span-lines')?.data as {
      features: { properties: { color?: string } }[];
    };
    expect(data.features.map((feature) => feature.properties.color)).toEqual([
      '#1d4f91',
      '#7c3aed',
    ]);
    const paint = layers.get('gis-span-lines')?.['paint'] as Record<string, unknown>;
    expect(paint['line-color']).toEqual(['coalesce', ['get', 'color'], expect.any(String)]);
    expect(paint['line-width']).toEqual(spanLineWidthExpression());
  });

  it('hồi quy: chữ ký cũ (1 màu, width số) vẫn vẽ màu cố định', () => {
    const { map, layers } = fakeLineMap();
    setLocalGisLines(
      map as unknown as MapLibreMap,
      [
        [
          [106.7, 10.78],
          [106.71, 10.79],
        ],
      ],
      { sourceId: 'legacy', color: '#10387d', width: 2 },
    );
    const paint = layers.get('legacy')?.['paint'] as Record<string, unknown>;
    expect(paint['line-color']).toBe('#10387d');
    expect(paint['line-width']).toBe(2);
  });
});

describe('FE-REQ-206 FR-007 mức severity và lỗi trên cột', () => {
  it('ngưỡng: < 2.5 thấp, 2.5 – < 4 trung bình, ≥ 4 cao', () => {
    expect(severityLevel(0)).toBe('low');
    expect(severityLevel(2.49)).toBe('low');
    expect(severityLevel(2.5)).toBe('medium');
    expect(severityLevel(3)).toBe('medium');
    expect(severityLevel(3.99)).toBe('medium');
    expect(severityLevel(4)).toBe('high');
    expect(severityLevel(4.5)).toBe('high');
    expect(severityLevel(5)).toBe('high');
  });

  it('màu severity vàng / cam / đỏ', () => {
    expect(GIS_SEVERITY_COLORS).toEqual({ low: '#ca8a04', medium: '#ea580c', high: '#b91c1c' });
  });
  // FE-REQ-207 supersede (Human Owner 2026-12-07): bỏ case tóm tắt Emergency, icon RGBA, layer vòng Emergency.
});

describe('FE-REQ-206 HC-01 không URL ngoài trong source/layer mới', () => {
  // FE-REQ-207 supersede (Human Owner 2026-12-07): builder cluster/lỗi đã bỏ → kiểm tra builder thay thế.
  it('layer cột, khoảng cột, nút vùng không chứa http(s)://', () => {
    const serialized = JSON.stringify([
      buildAssetTowerLayers('gis-towers', { withText: true }),
      buildSpanLayers('gis-spans'),
      buildRegionNodeLayers('gis-nodes', { withText: true }),
    ]);
    expect(serialized).not.toMatch(/https?:\/\//i);
  });
});
