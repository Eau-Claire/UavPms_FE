import { describe, expect, it } from 'vitest';
import type { LayerSpecification } from 'maplibre-gl';
import * as gisStyle from './gis-style';
import {
  buildAssetTowerLayers,
  buildLineLabelLayers,
  buildRegionNodeLayers,
  buildSpanLayers,
  GIS_NEUTRAL_NODE_COLOR,
  GIS_SEVERITY_COLORS,
  GIS_TOWER_NORMAL_FILL,
  GIS_TOWER_NORMAL_STROKE,
  GIS_ZOOM_BANDS,
  MAX_LABEL_CHARS,
  maxSeverityLevel,
  severityFillColor,
  shortRegionLabel,
  spanLayerWidthExpression,
  TOWER_DEFECT_RADIUS_BUMP_PX,
  towerLayerRadiusExpression,
  zoomBandFor,
} from './gis-style';

/** FE-REQ-207-gis-anchor — hàm thuần: tầng zoom, màu trạng thái tài sản, nhãn rút gọn, layer mới. */

function hexToHue(hex: string): number {
  const value = hex.replace('#', '');
  const r = parseInt(value.slice(0, 2), 16) / 255;
  const g = parseInt(value.slice(2, 4), 16) / 255;
  const b = parseInt(value.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (delta === 0) return -1;
  let hue: number;
  if (max === r) hue = ((g - b) / delta) % 6;
  else if (max === g) hue = (b - r) / delta + 2;
  else hue = (r - g) / delta + 4;
  return (hue * 60 + 360) % 360;
}

const isWarmHue = (hex: string): boolean => {
  const hue = hexToHue(hex);
  return hue >= 0 && (hue <= 60 || hue >= 330);
};

function byId(layers: readonly LayerSpecification[], suffix: string): LayerSpecification {
  const layer = layers.find((item) => item.id.endsWith(suffix));
  if (!layer) throw new Error(`missing layer ${suffix}`);
  return layer;
}

describe('FE-REQ-207 FR-008 tầng zoom (Q1: nửa mở)', () => {
  it('GIS_ZOOM_BANDS = tỉnh < 9, phường 9 – < 11, tuyến 11 – < 13, cột ≥ 13', () => {
    expect(GIS_ZOOM_BANDS).toEqual({ provinceMax: 9, wardMax: 11, lineMax: 13 });
  });

  it('zoomBandFor tại các ranh giới', () => {
    expect(zoomBandFor(5)).toBe('province');
    expect(zoomBandFor(8.9)).toBe('province');
    expect(zoomBandFor(9)).toBe('ward');
    expect(zoomBandFor(10.9)).toBe('ward');
    expect(zoomBandFor(11)).toBe('line');
    expect(zoomBandFor(12.9)).toBe('line');
    expect(zoomBandFor(13)).toBe('tower');
    expect(zoomBandFor(17)).toBe('tower');
  });

  it('layer nút: tỉnh maxzoom 9, phường minzoom 9 / maxzoom 11, lọc theo level', () => {
    const layers = buildRegionNodeLayers('nodes', { withText: true });
    const province = byId(layers, '-province');
    const ward = byId(layers, '-ward');
    expect(province.type).toBe('circle');
    expect(province.maxzoom).toBe(9);
    expect(province.minzoom ?? 0).toBe(0);
    expect(ward.minzoom).toBe(9);
    expect(ward.maxzoom).toBe(11);
    expect(JSON.stringify((province as { filter?: unknown }).filter)).toContain('province');
    expect(JSON.stringify((ward as { filter?: unknown }).filter)).toContain('ward');
    const labels = layers.filter((layer) => layer.type === 'symbol');
    expect(labels).toHaveLength(2);
    expect(labels.every((layer) => JSON.stringify(layer).includes('"label"'))).toBe(true);
  });

  it('layer nhãn tuyến minzoom 11 / maxzoom 13; dây minzoom 11; cột minzoom 13, nhãn mã cột minzoom 14', () => {
    for (const layer of buildLineLabelLayers('line-labels', { withText: true })) {
      expect(layer.minzoom).toBe(11);
      expect(layer.maxzoom).toBe(13);
    }
    const spans = buildSpanLayers('spans');
    expect(spans).toHaveLength(1);
    expect(spans[0].type).toBe('line');
    expect(spans[0].minzoom).toBe(11);
    const towers = buildAssetTowerLayers('towers', { withText: true });
    const points = byId(towers, '-points');
    const labels = byId(towers, '-labels');
    expect(points.type).toBe('circle');
    expect(points.minzoom).toBe(13);
    expect(labels.minzoom).toBe(14);
  });

  it('nền schematic (không glyph) không có layer symbol', () => {
    const all = [
      ...buildRegionNodeLayers('nodes', { withText: false }),
      ...buildLineLabelLayers('line-labels', { withText: false }),
      ...buildAssetTowerLayers('towers', { withText: false }),
    ];
    expect(all.length).toBeGreaterThan(0);
    expect(all.some((layer) => layer.type === 'symbol')).toBe(false);
  });
});

describe('FE-REQ-207 FR-005 không còn cluster / icon lỗi / Emergency', () => {
  it('gis-style không export builder cluster, icon lỗi, vòng Emergency', () => {
    const exported = Object.keys(gisStyle);
    for (const name of [
      'buildTowerClusterSource',
      'buildTowerLayers',
      'buildDefectLayers',
      'buildDefectIconImage',
      'defectIconImageId',
      'summarizeTowerDefects',
    ]) {
      expect(exported).not.toContain(name);
    }
  });

  it('layer mới không dùng icon-image, không source cluster', () => {
    const json = JSON.stringify([
      ...buildRegionNodeLayers('nodes', { withText: true }),
      ...buildLineLabelLayers('line-labels', { withText: true }),
      ...buildSpanLayers('spans'),
      ...buildAssetTowerLayers('towers', { withText: true }),
    ]);
    expect(json).not.toContain('icon-image');
    expect(json).not.toContain('cluster');
  });
});

describe('FE-REQ-207 FR-006 cột: trắng viền #475569, có lỗi tô màu mức và to hơn 1px', () => {
  it('hằng màu cột bình thường', () => {
    expect(GIS_TOWER_NORMAL_FILL).toBe('#ffffff');
    expect(GIS_TOWER_NORMAL_STROKE).toBe('#475569');
  });

  it('layer cột đọc màu nền/viền từ feature', () => {
    const points = byId(buildAssetTowerLayers('towers', { withText: true }), '-points');
    const paint = (points as { paint: Record<string, unknown> }).paint;
    expect(paint['circle-color']).toEqual(['get', 'fill']);
    expect(paint['circle-stroke-color']).toEqual(['get', 'stroke']);
    expect(paint['circle-radius']).toEqual(towerLayerRadiusExpression());
  });

  it('bán kính z9:3 → z12:5 → z15:8 cộng radiusBump; lỗi +1px', () => {
    expect(TOWER_DEFECT_RADIUS_BUMP_PX).toBe(1);
    expect(towerLayerRadiusExpression()).toEqual([
      'interpolate',
      ['linear'],
      ['zoom'],
      9,
      ['+', 3, ['get', 'radiusBump']],
      12,
      ['+', 5, ['get', 'radiusBump']],
      15,
      ['+', 8, ['get', 'radiusBump']],
    ]);
  });

  it('severityFillColor: có mức → màu mức; null → màu trung tính truyền vào', () => {
    expect(severityFillColor('low', GIS_TOWER_NORMAL_FILL)).toBe(GIS_SEVERITY_COLORS.low);
    expect(severityFillColor('medium', GIS_TOWER_NORMAL_FILL)).toBe(GIS_SEVERITY_COLORS.medium);
    expect(severityFillColor('high', GIS_TOWER_NORMAL_FILL)).toBe(GIS_SEVERITY_COLORS.high);
    expect(severityFillColor(null, GIS_TOWER_NORMAL_FILL)).toBe(GIS_TOWER_NORMAL_FILL);
  });
});

describe('FE-REQ-207 FR-007 dây: lỗi → rộng ×2', () => {
  it('độ rộng z10:1 → z15:3 nhân widthFactor', () => {
    expect(spanLayerWidthExpression()).toEqual([
      'interpolate',
      ['linear'],
      ['zoom'],
      10,
      ['*', 1, ['get', 'widthFactor']],
      15,
      ['*', 3, ['get', 'widthFactor']],
    ]);
    const paint = (buildSpanLayers('spans')[0] as { paint: Record<string, unknown> }).paint;
    expect(paint['line-color']).toEqual(['get', 'color']);
    expect(paint['line-width']).toEqual(spanLayerWidthExpression());
  });
});

describe('FE-REQ-207 FR-004 mức cao nhất', () => {
  it('maxSeverityLevel bỏ null, lấy mức cao nhất; rỗng → null', () => {
    expect(maxSeverityLevel([])).toBeNull();
    expect(maxSeverityLevel([null, null])).toBeNull();
    expect(maxSeverityLevel(['low', null, 'medium'])).toBe('medium');
    expect(maxSeverityLevel(['medium', 'high', 'low'])).toBe('high');
  });
});

describe('FE-REQ-207 FR-009 nhãn rút gọn', () => {
  it('MAX_LABEL_CHARS = 14', () => {
    expect(MAX_LABEL_CHARS).toBe(14);
  });

  it('bỏ tiền tố Thành phố / Tỉnh / Phường / Xã', () => {
    expect(shortRegionLabel('Phường Bình Thạnh', 'HCM-BT')).toEqual({
      label: 'Bình Thạnh',
      abbreviated: false,
    });
    expect(shortRegionLabel('Thành phố Hồ Chí Minh', 'HCM')).toEqual({
      label: 'Hồ Chí Minh',
      abbreviated: false,
    });
    expect(shortRegionLabel('Tỉnh Bình Dương', 'BD')).toEqual({
      label: 'Bình Dương',
      abbreviated: false,
    });
    expect(shortRegionLabel('Xã Tân Nhựt', 'HCM-TN')).toEqual({
      label: 'Tân Nhựt',
      abbreviated: false,
    });
  });

  it('tên còn dài hơn 14 ký tự → dùng mã vùng; thiếu mã → giữ tên', () => {
    expect(shortRegionLabel('Phường Tân Sơn Nhất Mới', 'HCM-TSN')).toEqual({
      label: 'HCM-TSN',
      abbreviated: true,
    });
    expect(shortRegionLabel('Phường Tân Sơn Nhất Mới', '')).toEqual({
      label: 'Tân Sơn Nhất Mới',
      abbreviated: false,
    });
  });
});

describe('FE-REQ-207 HC-01 / HC-04', () => {
  it('layer mới không chứa URL ngoài', () => {
    const json = JSON.stringify([
      ...buildRegionNodeLayers('nodes', { withText: true }),
      ...buildLineLabelLayers('line-labels', { withText: true }),
      ...buildSpanLayers('spans'),
      ...buildAssetTowerLayers('towers', { withText: true }),
    ]);
    expect(json).not.toMatch(/https?:\/\//);
  });

  it('màu trung tính (cột, nút) không thuộc họ đỏ/cam/vàng', () => {
    expect(isWarmHue(GIS_TOWER_NORMAL_STROKE)).toBe(false);
    expect(isWarmHue(GIS_NEUTRAL_NODE_COLOR)).toBe(false);
  });
});
