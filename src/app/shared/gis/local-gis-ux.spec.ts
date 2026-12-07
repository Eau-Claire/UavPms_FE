import { describe, expect, it, vi } from 'vitest';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { countOutsideCoverage, resolveLocalMapMode, setLocalGisLines } from './local-gis';
import {
  buildAssetTowerLayers,
  buildRegionNodeLayers,
  buildSpanLayers,
  GIS_EMERGENCY_SEVERITY,
  GIS_LINE_COLOR,
  GIS_SEVERITY_COLORS,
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

// FE-REQ-207 G5 (góp ý UI Human Owner 2026-12-07): bỏ bảng 8 màu categorical theo tuyến → mọi tuyến 1 màu tím.
describe('FE-REQ-206 FR-005 / HC-04 màu tuyến (FE-REQ-207 G5: 1 màu)', () => {
  it('mọi tuyến cùng 1 màu tím trung tính; không còn bảng màu theo tuyến', async () => {
    expect(GIS_LINE_COLOR).toBe('#7c3aed');
    const style = await import('./gis-style');
    expect(Object.keys(style)).not.toContain('GIS_LINE_PALETTE');
    expect(Object.keys(style)).not.toContain('lineColorFor');
  });

  it('màu dây không thuộc họ đỏ/cam/vàng (dành cho lỗi)', () => {
    const hue = hexToHue(GIS_LINE_COLOR);
    const isWarm = hue >= 0 && (hue <= 60 || hue >= 330);
    expect(isWarm, `${GIS_LINE_COLOR} hue=${hue}`).toBe(false);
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

// FE-REQ-207 G4 (góp ý UI Human Owner 2026-12-07): 2 mức theo dữ liệu thật (severity 3.0 / 4.5), bỏ vàng.
describe('FE-REQ-206 FR-007 mức severity và lỗi trên cột (FE-REQ-207 G4: 2 mức)', () => {
  it('ngưỡng: ≥ GIS_EMERGENCY_SEVERITY (4) khẩn cấp; > 0 cần theo dõi; null / 0 → none', () => {
    expect(GIS_EMERGENCY_SEVERITY).toBe(4);
    expect(severityLevel(null)).toBe('none');
    expect(severityLevel(undefined)).toBe('none');
    expect(severityLevel(0)).toBe('none');
    expect(severityLevel(1)).toBe('watch');
    expect(severityLevel(3)).toBe('watch');
    expect(severityLevel(3.99)).toBe('watch');
    expect(severityLevel(4)).toBe('emergency');
    expect(severityLevel(4.5)).toBe('emergency');
    expect(severityLevel(5)).toBe('emergency');
  });

  // FE-REQ-207 bản chốt cuối theo mockup Human Owner 2026-12-07: màu ký hiệu bản đồ #ea580c / #b91c1c (FR-012).
  it('màu ký hiệu: cần theo dõi cam #ea580c, khẩn cấp đỏ #b91c1c; không còn vàng', () => {
    expect(GIS_SEVERITY_COLORS).toEqual({ watch: '#ea580c', emergency: '#b91c1c' });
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
