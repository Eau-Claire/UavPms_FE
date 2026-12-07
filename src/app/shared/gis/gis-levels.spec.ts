import { describe, expect, it } from 'vitest';
import type { LayerSpecification } from 'maplibre-gl';
import * as gisStyle from './gis-style';
import {
  assignRegionAbbreviations,
  buildAssetTowerLayers,
  buildLineBadgeIcon,
  buildLineLabelLayers,
  buildRegionNodeIcon,
  buildRegionNodeLayers,
  buildSpanLayers,
  GIS_LINE_BADGE_HEIGHT_PX,
  GIS_LINE_BADGE_ICON_ID,
  GIS_LINE_BADGE_WIDTH_PX,
  GIS_NEUTRAL_NODE_COLOR,
  GIS_SEVERITY_LABELS,
  GIS_SEVERITY_LEVELS,
  lineBadgeLabel,
  SPAN_HIT_WIDTH_PX,
  GIS_REGION_NODE_ICON_ID,
  GIS_REGION_NODE_RADIUS_PX,
  GIS_SEVERITY_COLORS,
  GIS_TOWER_NORMAL_FILL,
  GIS_TOWER_NORMAL_STROKE,
  GIS_ZOOM_BANDS,
  maxSeverityLevel,
  severityFillColor,
  regionAbbreviation,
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
    expect(province.type).toBe('symbol');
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
    // G3: dây hiển thị + lớp trong suốt làm vùng bấm, cùng từ zoom 11.
    const spans = buildSpanLayers('spans');
    expect(spans).toHaveLength(2);
    expect(spans.every((layer) => layer.type === 'line' && layer.minzoom === 11)).toBe(true);
    const towers = buildAssetTowerLayers('towers', { withText: true });
    const points = byId(towers, '-points');
    const labels = byId(towers, '-labels');
    expect(points.type).toBe('circle');
    expect(points.minzoom).toBe(13);
    expect(labels.minzoom).toBe(14);
  });

  it('nền schematic (không glyph) không có layer chữ (text-field); nút vùng chỉ còn icon', () => {
    const all = [
      ...buildRegionNodeLayers('nodes', { withText: false }),
      ...buildLineLabelLayers('line-labels', { withText: false }),
      ...buildAssetTowerLayers('towers', { withText: false }),
    ];
    expect(all.length).toBeGreaterThan(0);
    expect(JSON.stringify(all)).not.toContain('text-field');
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

  it('icon-image chỉ dùng đĩa nút vùng (G2) và thẻ tuyến (G3), không icon lỗi; không source cluster', () => {
    const nodes = JSON.stringify(buildRegionNodeLayers('nodes', { withText: true }));
    const iconEntry = `"icon-image":"${GIS_REGION_NODE_ICON_ID}"`;
    expect(nodes.match(/"icon-image":"([^"]+)"/g)).toEqual([iconEntry, iconEntry]);
    expect(nodes).not.toContain('cluster');
    const badges = JSON.stringify(buildLineLabelLayers('line-labels', { withText: true }));
    expect(badges.match(/"icon-image":"([^"]+)"/g)).toEqual([
      `"icon-image":"${GIS_LINE_BADGE_ICON_ID}"`,
    ]);
    expect(badges).not.toContain('cluster');
    const json = JSON.stringify([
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
    expect(severityFillColor('watch', GIS_TOWER_NORMAL_FILL)).toBe(GIS_SEVERITY_COLORS.watch);
    expect(severityFillColor('emergency', GIS_TOWER_NORMAL_FILL)).toBe(
      GIS_SEVERITY_COLORS.emergency,
    );
    expect(severityFillColor(null, GIS_TOWER_NORMAL_FILL)).toBe(GIS_TOWER_NORMAL_FILL);
  });
});

describe('FE-REQ-207 G4 2 mức lỗi (góp ý UI Human Owner 2026-12-07)', () => {
  it('chỉ 2 mức, nhãn "Cần theo dõi" / "Khẩn cấp" (mức nhẹ → nặng)', () => {
    expect(GIS_SEVERITY_LEVELS).toEqual(['watch', 'emergency']);
    expect(GIS_SEVERITY_LABELS).toEqual({ watch: 'Cần theo dõi', emergency: 'Khẩn cấp' });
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
    const paint = (byId(buildSpanLayers('spans'), '-lines') as { paint: Record<string, unknown> })
      .paint;
    expect(paint['line-color']).toEqual(['get', 'color']);
    expect(paint['line-width']).toEqual(spanLayerWidthExpression());
  });

  it('G3: lớp vùng bấm trong suốt rộng ~12px, không đổi nét vẽ hiển thị', () => {
    expect(SPAN_HIT_WIDTH_PX).toBe(12);
    const hit = byId(buildSpanLayers('spans'), '-hit') as { paint: Record<string, unknown> };
    expect(hit.paint['line-width']).toBe(SPAN_HIT_WIDTH_PX);
    expect(hit.paint['line-opacity']).toBe(0);
  });
});

describe('FE-REQ-207 G3 thẻ tuyến số lộ (góp ý UI Human Owner 2026-12-07)', () => {
  it('lineBadgeLabel: số lộ cuối mã; sai mẫu → 4 ký tự cuối; ngắn hơn giữ nguyên', () => {
    expect(lineBadgeLabel('LN-110-HCM-182')).toBe('182');
    expect(lineBadgeLabel('LN-110-BD-010')).toBe('010');
    expect(lineBadgeLabel('TUYEN_NAM')).toBe('_NAM');
    expect(lineBadgeLabel('AB')).toBe('AB');
    expect(lineBadgeLabel('')).toBe('');
  });

  it('thẻ là symbol: ảnh chữ nhật bo góc local, chữ số lộ, màu theo mức, né chồng + sortKey; ẩn từ zoom 13 (cột ưu tiên)', () => {
    const layers = buildLineLabelLayers('line-labels', { withText: true });
    expect(layers).toHaveLength(1);
    const badge = byId(layers, '-badges') as LayerSpecification & {
      layout: Record<string, unknown>;
      paint: Record<string, unknown>;
    };
    expect(badge.type).toBe('symbol');
    expect(badge.minzoom).toBe(11);
    expect(badge.maxzoom).toBe(13);
    expect(badge.layout['icon-image']).toBe(GIS_LINE_BADGE_ICON_ID);
    expect(badge.layout['icon-rotation-alignment']).toBe('viewport');
    expect(badge.layout['icon-allow-overlap']).toBe(false);
    expect(badge.layout['text-allow-overlap']).toBe(false);
    expect(badge.layout['symbol-sort-key']).toEqual(['get', 'sortKey']);
    expect(badge.layout['text-field']).toEqual(['get', 'badge']);
    expect(badge.paint['icon-color']).toEqual(['get', 'color']);
  });

  it('ảnh thẻ ~28×14px sinh tại chỗ: tỉ lệ 2:1, tâm đặc, góc bo trong suốt', () => {
    expect(GIS_LINE_BADGE_WIDTH_PX).toBe(28);
    expect(GIS_LINE_BADGE_HEIGHT_PX).toBe(14);
    const image = buildLineBadgeIcon();
    expect(image.width).toBe(image.height * 2);
    expect(image.data.length).toBe(image.width * image.height * 4);
    const center = Math.floor(image.height / 2) * image.width + Math.floor(image.width / 2);
    expect(image.data[center * 4 + 3]).toBe(255);
    expect(image.data[3]).toBe(0);
  });
});

describe('FE-REQ-207 FR-004 mức cao nhất', () => {
  it('maxSeverityLevel bỏ null, lấy mức cao nhất; rỗng → null', () => {
    expect(maxSeverityLevel([])).toBeNull();
    expect(maxSeverityLevel([null, null])).toBeNull();
    expect(maxSeverityLevel(['watch', null])).toBe('watch');
    expect(maxSeverityLevel(['watch', 'emergency', null])).toBe('emergency');
  });
});

describe('FE-REQ-207 G2 viết tắt nút Tỉnh/Phường (góp ý UI Human Owner 2026-12-07, thay FR-009)', () => {
  it('chữ cái đầu mỗi từ sau khi bỏ tiền tố Phường/Xã/Thành phố/Tỉnh, bỏ dấu, viết hoa', () => {
    expect(regionAbbreviation('Phường Thạnh Mỹ Tây')).toBe('TMT');
    expect(regionAbbreviation('Thành phố Hồ Chí Minh')).toBe('HCM');
    expect(regionAbbreviation('Tỉnh Bình Dương')).toBe('BD');
    expect(regionAbbreviation('Xã Tân Nhựt')).toBe('TN');
    expect(regionAbbreviation('Xã Đức Hòa')).toBe('DH');
    expect(regionAbbreviation('Hồ Chí Minh')).toBe('HCM');
  });

  it('bỏ phần trong ngoặc "(khu … cũ)"', () => {
    expect(regionAbbreviation('Phường Bình Thạnh (khu Bình Thạnh cũ)')).toBe('BT');
    expect(regionAbbreviation('Phường An Khánh (khu Thủ Thiêm cũ)')).toBe('AK');
  });

  it('tên 1 từ → 3 chữ cái đầu (1 chữ cái không phân biệt được); số giữ nguyên; rỗng → ""', () => {
    expect(regionAbbreviation('Phường Trống')).toBe('TRO');
    expect(regionAbbreviation('Xã Gò')).toBe('GO');
    expect(regionAbbreviation('Phường 12')).toBe('12');
    expect(regionAbbreviation('')).toBe('');
  });

  it('trùng viết tắt trong cùng cấp cha → thêm số theo thứ tự tên (TH, TH2); khác cha giữ nguyên', () => {
    const result = assignRegionAbbreviations([
      { id: 'b', name: 'Phường Tân Hưng', groupKey: 'p1' },
      { id: 'a', name: 'Phường Tân Hòa', groupKey: 'p1' },
      { id: 'c', name: 'Phường Thạnh Hội', groupKey: 'p1' },
      { id: 'd', name: 'Xã Tân Hiệp', groupKey: 'p2' },
    ]);
    expect(result.get('a')).toBe('TH');
    expect(result.get('b')).toBe('TH2');
    expect(result.get('c')).toBe('TH3');
    expect(result.get('d')).toBe('TH');
  });
});

describe('FE-REQ-207 G2 nút nhỏ gọn, né chồng', () => {
  it('bán kính nút 14–16px', () => {
    expect(GIS_REGION_NODE_RADIUS_PX).toBeGreaterThanOrEqual(14);
    expect(GIS_REGION_NODE_RADIUS_PX).toBeLessThanOrEqual(16);
  });

  it('nút là symbol: icon đĩa tròn local + chữ viết tắt, không cho đè, ưu tiên theo sortKey', () => {
    for (const suffix of ['-province', '-ward']) {
      const layer = byId(buildRegionNodeLayers('nodes', { withText: true }), suffix);
      const layout = (layer as { layout: Record<string, unknown> }).layout;
      const paint = (layer as { paint: Record<string, unknown> }).paint;
      expect(layer.type).toBe('symbol');
      expect(layout['icon-image']).toBe(GIS_REGION_NODE_ICON_ID);
      expect(layout['icon-allow-overlap']).toBe(false);
      expect(layout['text-allow-overlap']).toBe(false);
      expect(layout['symbol-sort-key']).toEqual(['get', 'sortKey']);
      expect(layout['text-field']).toEqual(['get', 'label']);
      expect(paint['icon-halo-color']).toEqual(['get', 'color']);
    }
  });

  it('ảnh đĩa tròn sinh tại chỗ (không URL): vuông, tâm đặc, góc trong suốt', () => {
    const image = buildRegionNodeIcon();
    expect(image.width).toBe(image.height);
    expect(image.data.length).toBe(image.width * image.height * 4);
    const center = Math.floor(image.height / 2) * image.width + Math.floor(image.width / 2);
    expect(image.data[center * 4 + 3]).toBe(255);
    expect(image.data[3]).toBe(0);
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
