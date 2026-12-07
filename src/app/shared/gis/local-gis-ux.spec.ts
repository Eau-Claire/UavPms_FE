import { describe, expect, it, vi } from 'vitest';
import type { FeatureCollection, Point } from 'geojson';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { countOutsideCoverage, resolveLocalMapMode, setLocalGisLines } from './local-gis';
import {
  buildDefectIconImage,
  buildDefectLayers,
  buildTowerClusterSource,
  buildTowerLayers,
  defectIconImageId,
  GIS_DEFECT_ICON_SIZE_PX,
  GIS_LINE_NONE_COLOR,
  GIS_LINE_PALETTE,
  GIS_SEVERITY_COLORS,
  lineColorFor,
  severityLevel,
  spanLineWidthExpression,
  summarizeTowerDefects,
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

describe('FE-REQ-206 FR-003 cột gom cụm + bán kính theo zoom', () => {
  const data: FeatureCollection<Point> = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { id: 't1', code: 'VT01', color: '#1d4f91' },
        geometry: { type: 'Point', coordinates: [106.7, 10.78] },
      },
    ],
  };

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

  it('source cột bật cluster với clusterRadius 40, clusterMaxZoom 13 và giữ nguyên dữ liệu', () => {
    const source = buildTowerClusterSource(data);
    expect(source.type).toBe('geojson');
    expect(source.cluster).toBe(true);
    expect(source.clusterRadius).toBe(40);
    expect(source.clusterMaxZoom).toBe(13);
    expect(source.data).toEqual(data);
  });

  it('layer: cụm có số đếm, cột lẻ circle màu tuyến viền trắng 1.5px, nhãn mã cột từ zoom 14', () => {
    const layers = buildTowerLayers('gis-towers', { withText: true });
    const byId = new Map(
      layers.map((layer) => [layer.id, layer as unknown as Record<string, unknown>]),
    );

    const clusters = byId.get('gis-towers-clusters')!;
    expect(clusters['type']).toBe('circle');
    expect(clusters['source']).toBe('gis-towers');
    expect(clusters['filter']).toEqual(['has', 'point_count']);

    const count = byId.get('gis-towers-cluster-count')!;
    expect(count['type']).toBe('symbol');
    expect(JSON.stringify(count['layout'])).toContain('point_count');

    const points = byId.get('gis-towers-points')!;
    const paint = points['paint'] as Record<string, unknown>;
    expect(points['type']).toBe('circle');
    expect(points['filter']).toEqual(['!', ['has', 'point_count']]);
    expect(paint['circle-radius']).toEqual(towerCircleRadiusExpression());
    expect(paint['circle-color']).toEqual(['get', 'color']);
    expect(paint['circle-stroke-color']).toBe('#ffffff');
    expect(paint['circle-stroke-width']).toBe(1.5);

    const labels = byId.get('gis-towers-labels')!;
    expect(labels['type']).toBe('symbol');
    expect(labels['minzoom']).toBe(14);
    expect(labels['filter']).toEqual(['!', ['has', 'point_count']]);
    expect(JSON.stringify(labels['layout'])).toContain('"code"');
  });

  it('nền schematic (không glyph) chỉ dùng layer circle, không layer chữ', () => {
    const layers = buildTowerLayers('gis-towers', { withText: false });
    expect(layers.map((layer) => layer.id)).toEqual(['gis-towers-clusters', 'gis-towers-points']);
    expect(layers.every((layer) => layer.type === 'circle')).toBe(true);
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

  it('tóm tắt cột: lấy mức cao nhất; cảnh báo mở = Emergency; không có gì → null', () => {
    expect(summarizeTowerDefects([3, 4.5, 1], false)).toEqual({
      level: 'high',
      emergency: false,
      openCount: 3,
    });
    expect(summarizeTowerDefects([3], false)).toEqual({
      level: 'medium',
      emergency: false,
      openCount: 1,
    });
    expect(summarizeTowerDefects([3], true)).toEqual({
      level: 'high',
      emergency: true,
      openCount: 1,
    });
    expect(summarizeTowerDefects([], true)).toEqual({
      level: 'high',
      emergency: true,
      openCount: 0,
    });
    expect(summarizeTowerDefects([], false)).toEqual({
      level: null,
      emergency: false,
      openCount: 0,
    });
  });

  it('icon lỗi ≤ 18px tạo cục bộ (RGBA), góc trong suốt, có pixel đúng màu severity', () => {
    expect(GIS_DEFECT_ICON_SIZE_PX).toBeLessThanOrEqual(18);
    const image = buildDefectIconImage(GIS_SEVERITY_COLORS.high);
    expect(image.width).toBe(GIS_DEFECT_ICON_SIZE_PX);
    expect(image.height).toBe(GIS_DEFECT_ICON_SIZE_PX);
    expect(image.data.length).toBe(image.width * image.height * 4);
    expect(image.data[3]).toBe(0);
    let hasSeverityPixel = false;
    for (let i = 0; i < image.data.length; i += 4) {
      if (
        image.data[i] === 0xb9 &&
        image.data[i + 1] === 0x1c &&
        image.data[i + 2] === 0x1c &&
        image.data[i + 3] === 255
      ) {
        hasSeverityPixel = true;
        break;
      }
    }
    expect(hasSeverityPixel).toBe(true);
  });

  it('layer lỗi: vòng Emergency (circle) + icon theo mức đặt phía trên cột', () => {
    const layers = buildDefectLayers('gis-defects');
    const byId = new Map(
      layers.map((layer) => [layer.id, layer as unknown as Record<string, unknown>]),
    );
    const ring = byId.get('gis-defects-emergency-ring')!;
    expect(ring['type']).toBe('circle');
    expect(ring['filter']).toEqual(['==', ['get', 'emergency'], true]);
    const icons = byId.get('gis-defects-icons')!;
    expect(icons['type']).toBe('symbol');
    const layout = icons['layout'] as Record<string, unknown>;
    expect(JSON.stringify(layout['icon-image'])).toContain('defectLevel');
    expect(layout['icon-allow-overlap']).toBe(true);
    expect(Array.isArray(layout['icon-offset'])).toBe(true);
    expect((layout['icon-offset'] as number[])[1]).toBeLessThan(0);
    expect(defectIconImageId('high')).not.toBe(defectIconImageId('low'));
  });
});

describe('FE-REQ-206 HC-01 không URL ngoài trong source/layer mới', () => {
  it('cluster source, tower layers, defect layers không chứa http(s)://', () => {
    const serialized = JSON.stringify([
      buildTowerClusterSource({ type: 'FeatureCollection', features: [] }),
      buildTowerLayers('gis-towers', { withText: true }),
      buildDefectLayers('gis-defects'),
    ]);
    expect(serialized).not.toMatch(/https?:\/\//i);
  });
});
